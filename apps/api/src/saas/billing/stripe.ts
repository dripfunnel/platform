import type postgres from 'postgres'
import { z } from 'zod'
import type { ActivityLog, RequestFacts } from '#auth/activity'
import { actingName, type PartnerCaller, partnerContextOf } from '#auth/partnerCaller'
import type { SecretBox } from '#auth/secretBox'
import { serialise, withScope, withSystemScope, type ScopedSql } from '#db/scoped/index'
import { deleteBillingGateway, insertBillingGateway, selectBillingGateway, selectBillingGateways, updateBillingGateway } from '#db/scoped/razorpayBilling'
import { forgetStripeSubscriptions, selectAnyStripeSubscription } from '#db/scoped/stripeBilling'
import { stripeKeyHintOf, stripeKeysSchema, StripeRefused, StripeUnavailable, type StripePlanBilling } from '#integrations/stripe/index'
import { partnerEntry } from '#saas/activity/index'
import type { GatewayResult } from './razorpay'

// Billing › Stripe account (#1943; SAAS §7.5): the partner's own keys its merchants pay a plan in any currency but INR
// with, live and test. Checked with Stripe before they are sealed; shown back as "sk_live_••••AbCd", never more.

export const stripeAudit = {
  connected: 'partner.stripe_connected',
  disconnected: 'partner.stripe_disconnected',
} as const

const modeInput = z.enum(['live', 'test'])

export interface PartnerStripeDeps {
  sql: postgres.Sql
  caller: PartnerCaller
  facts: RequestFacts
  activity: ActivityLog
  secrets: SecretBox | null
  stripe: StripePlanBilling
  hooksHost: string
  now: () => Date
}

export const createPartnerStripeService = ({ sql, caller, facts, activity, secrets, stripe, hooksHost, now }: PartnerStripeDeps) => {
  const partnerId = caller.partner.id
  const context = partnerContextOf(caller)
  const entry = partnerEntry(caller, facts)
  const target = { type: 'billing_gateway', id: partnerId, label: 'Stripe' }
  const lock = (tx: ScopedSql) => serialise(tx, `partner_stripe:${partnerId}`)

  const account = () =>
    withScope(sql, context, async (tx) => {
      const rows = await selectBillingGateways(tx, partnerId, 'stripe')
      return {
        webhookUrl: `https://${hooksHost}/stripe/partner/${partnerId}`,
        modes: (['live', 'test'] as const).map((mode) => {
          const row = rows.find((r) => r.mode === mode)
          return { mode, connected: !!row, keyHint: row?.key_prefix ?? null, checkedAt: row?.last_tested_at ?? null }
        }),
      }
    })

  const connect = async (rawMode: unknown, rawKeys: unknown): Promise<GatewayResult> => {
    const mode = modeInput.safeParse(rawMode)
    const keys = stripeKeysSchema.safeParse(rawKeys)
    if (!mode.success || !keys.success || !keys.data.secretKey.slice(3).startsWith(`${mode.data}_`)) return { ok: false, reason: 'INVALID_INPUT' }
    if (!secrets) return { ok: false, reason: 'NOT_CONFIGURED' }
    const api = stripe(keys.data.secretKey)
    try {
      await api.verify()
    } catch (error) {
      if (error instanceof StripeUnavailable) return { ok: false, reason: 'PROVIDER_UNAVAILABLE' }
      if (error instanceof StripeRefused) return { ok: false, reason: 'KEY_REJECTED' }
      throw error
    }
    // Only Stripe's "no such subscription" means another account; any other refusal (a restricted key without
    // Subscriptions read) rejects the key and keeps the stores' subscriptions (SAAS §7.5).
    const known = await withSystemScope(sql, (tx) => selectAnyStripeSubscription(tx, partnerId, mode.data))
    let otherAccount = false
    if (known) {
      try {
        await api.subscription(known)
      } catch (error) {
        if (error instanceof StripeUnavailable) return { ok: false, reason: 'PROVIDER_UNAVAILABLE' }
        if (!(error instanceof StripeRefused)) throw error
        if (error.code !== 'resource_missing') return { ok: false, reason: 'KEY_REJECTED' }
        otherAccount = true
      }
    }
    const at = now()
    const write = { keyEnc: await secrets.seal(JSON.stringify(keys.data)), keyPrefix: stripeKeyHintOf(keys.data.secretKey), at }
    await withScope(sql, context, async (tx) => {
      await lock(tx)
      const before = await selectBillingGateway(tx, partnerId, mode.data, 'stripe')
      if (before) await updateBillingGateway(tx, before.id, write)
      else await insertBillingGateway(tx, { ...write, partnerId, mode: mode.data, createdBy: actingName(caller), provider: 'stripe' })
      await activity.record(tx, entry({ action: stripeAudit.connected, target, reason: mode.data, changes: [{ field: 'key', before: before?.key_prefix ?? null, after: write.keyPrefix }] }))
      if (otherAccount) await forgetStripeSubscriptions(tx, partnerId, mode.data)
    })
    return { ok: true }
  }

  /** The keys are deleted and the stores forget their subscriptions, which the partner ends in Stripe (SAAS §7.5). */
  const disconnect = async (rawMode: unknown): Promise<GatewayResult> => {
    const mode = modeInput.safeParse(rawMode)
    if (!mode.success) return { ok: false, reason: 'INVALID_INPUT' }
    const removed = await withScope(sql, context, async (tx) => {
      await lock(tx)
      const row = await selectBillingGateway(tx, partnerId, mode.data, 'stripe')
      if (!row) return false
      await deleteBillingGateway(tx, row.id)
      await activity.record(tx, entry({ action: stripeAudit.disconnected, target, reason: mode.data, changes: [{ field: 'key', before: row.key_prefix, after: null }] }))
      await forgetStripeSubscriptions(tx, partnerId, mode.data)
      return true
    })
    return removed ? { ok: true } : { ok: false, reason: 'NOT_FOUND' }
  }

  return { account, connect, disconnect }
}

export type PartnerStripeService = ReturnType<typeof createPartnerStripeService>
