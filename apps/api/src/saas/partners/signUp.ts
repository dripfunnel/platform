import { z } from 'zod'
import type { ActivityLog, RequestFacts } from '#auth/activity'
import { countryOf } from '#core/countries'
import { isE164 } from '#core/sms'
import type { ScopedSql } from '#db/scoped/index'
import { insertNamedPartner, insertPartnerInvitation, insertPartnerUser, selectSignedUpPartner, upsertSetupItem } from '#db/scoped/partners'
import { copyPlanAsDefault, selectHousePlanToCopy } from '#db/scoped/plans'
import { queueSideEffect } from '#saas/outbox/index'
import { planAudit } from '#saas/partnerPlans/index'
import { invitationDays, partnerAudit } from './service'

// Partner sign-up on the platform host (SAAS.md §3.2): the request only queues this kind, and its
// deliverer creates the partner, so a taken name or a known email never shows in the answer (ACCESS.md §4).
export const partnerSignUpRequestKind = 'partner_signup.request'

export const partnerSignUpInput = z.strictObject({
  company: z.string().trim().min(1).max(120),
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().pipe(z.email().max(254)),
  country: z.string().refine((code) => countryOf(code) !== null),
  phone: z.string().trim().refine(isE164),
})

export type PartnerSignUpInput = z.infer<typeof partnerSignUpInput>

// A name another partner holds gets the first free "Name (2)"… instead; the Owner can rename it in Settings.
const nameTries = 5
const candidateName = (company: string, attempt: number) => (attempt === 1 ? company : `${company} (${attempt})`)

const emailLimitReached = (error: unknown) =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === '23514' && 'message' in error && error.message === 'partner_user: email not accepted'

/**
 * The Draft partner, its Owner with sign-up's number, DripFunnel's default plan as its own and the Owner's invitation
 * email, or null when nothing was made:
 * no free name, or the email already on three partners' teams (0011's limit). Runs as app_system;
 * a redelivered request finds the partner it made, stamped with the request's time.
 */
export const createSignedUpPartner = async (tx: ScopedSql, input: PartnerSignUpInput, phoneVerifiedAt: Date | null, facts: RequestFacts, activity: ActivityLog, at: Date): Promise<{ partnerId: string } | null> => {
  const made = await selectSignedUpPartner(tx, input.email, at)
  if (made) return { partnerId: made }
  try {
    return await tx.savepoint(async (sp) => {
      let partnerId: string | null = null
      let name = input.company
      for (let attempt = 1; attempt <= nameTries && !partnerId; attempt += 1) {
        name = candidateName(input.company, attempt)
        partnerId = await insertNamedPartner(sp, { name, country: input.country, createdAt: at })
      }
      if (!partnerId) return null
      const ownerId = await insertPartnerUser(sp, { partnerId, email: input.email, name: input.name, role: 'partner-owner', status: 'invited', phone: { number: input.phone, verifiedAt: phoneVerifiedAt } })
      const invitationId = await insertPartnerInvitation(sp, {
        partnerId,
        partnerUserId: ownerId,
        sentAt: at,
        expiresAt: new Date(at.getTime() + invitationDays * 24 * 60 * 60 * 1000),
        invitedByKind: 'self',
        invitedByLabel: input.name,
      })
      await upsertSetupItem(sp, { partnerId, item: 'company', status: 'done', detail: `${name}, ${input.country}`, doneByKind: 'partner_user', doneByLabel: input.name, doneAt: at })
      await queueSideEffect(sp, {
        kind: 'email',
        idempotencyKey: `partner-sign-up:${invitationId}`,
        payload: { template: 'partner-sign-up', partnerInvitationId: invitationId, to: input.email, partnerName: name },
        partnerId,
        storeId: null,
      })
      await activity.record(sp, {
        occurredAt: at,
        category: 'write',
        action: partnerAudit.createPartner,
        result: 'success',
        actorKind: 'partner_user',
        actorId: ownerId,
        actorLabel: `${input.name} <${input.email}>`,
        partnerId,
        target: { type: 'partner', id: partnerId, label: name },
        changes: [{ field: 'country', before: null, after: input.country }],
        reason: null,
        api: 'platform',
        visibility: 'partner',
        ...facts,
      })
      const housePlan = await selectHousePlanToCopy(sp)
      if (housePlan) {
        const plan = await copyPlanAsDefault(sp, housePlan, partnerId)
        await activity.record(sp, {
          occurredAt: at,
          category: 'write',
          action: planAudit.createPlan,
          result: 'success',
          actorKind: 'job',
          actorId: null,
          actorLabel: null,
          partnerId,
          target: { type: 'plan', id: plan.id, label: plan.name },
          changes: [],
          reason: null,
          api: 'platform',
          visibility: 'partner',
          ...facts,
        })
      }
      return { partnerId }
    })
  } catch (error) {
    if (emailLimitReached(error)) return null
    throw error
  }
}
