import type postgres from 'postgres'
import { z } from 'zod'
import type { ActivityLog } from '#auth/activity'
import { withSystemScope } from '#db/scoped/index'
import { keepAfterPartnerChange, planChangeSchema } from '#saas/storeBilling/index'
import { GiveUp, type Deliverer } from '../outbox-relay'

// Rows queued before #1942 carry no `change`: they keep, and tell nothing.
const payload = z.strictObject({ storeId: z.guid(), change: planChangeSchema.optional() })

/** `plan.keep`: a partner's plan change kept within its new limits and told to the Owners (SAAS §6.2); a failure is retried by the relay. */
export const planKeepDeliverer = (sql: postgres.Sql, activity: ActivityLog, now: () => Date = () => new Date()): Deliverer => ({
  deliver: async (effect) => {
    const parsed = payload.safeParse(effect.payload)
    if (!parsed.success) throw new GiveUp('bad_payload')
    const { storeId, change } = parsed.data
    const partnerId = effect.partnerId
    if (change && !partnerId) throw new GiveUp('bad_payload')
    await withSystemScope(sql, (tx) => keepAfterPartnerChange(tx, activity, storeId, now(), change && partnerId ? { partnerId, change } : undefined))
  },
})
