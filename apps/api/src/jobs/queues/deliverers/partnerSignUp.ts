import type postgres from 'postgres'
import { z } from 'zod'
import { withSystemScope } from '#db/scoped/index'
import { activityLog } from '#saas/activity/index'
import { createSignedUpPartner, partnerSignUpInput } from '#saas/partners/index'
import type { Deliverer } from '../outbox-relay'

const payload = z.strictObject({
  input: partnerSignUpInput,
  phoneVerifiedAt: z.iso.datetime().nullable(),
  requestedAt: z.iso.datetime(),
  requestId: z.string().nullable(),
  ip: z.string().nullable(),
  userAgent: z.string().nullable(),
})

/**
 * `partner_signup.request`: makes the Draft partner off the request path (SAAS.md §3.2). The outbox
 * runs a row once and retries only a throw, so nothing made is made twice.
 */
export const partnerSignUpDeliverer = (sql: postgres.Sql): Deliverer => ({
  deliver: async (effect) => {
    const parsed = payload.safeParse(effect.payload)
    if (!parsed.success) throw new Error('partner_signup.request: bad payload')
    const { input, phoneVerifiedAt, requestedAt, ...facts } = parsed.data
    await withSystemScope(sql, (tx) => createSignedUpPartner(tx, input, phoneVerifiedAt ? new Date(phoneVerifiedAt) : null, facts, activityLog, new Date(requestedAt)))
  },
})
