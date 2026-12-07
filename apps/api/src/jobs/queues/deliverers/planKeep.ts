import type postgres from 'postgres'
import { z } from 'zod'
import type { ActivityLog } from '#auth/activity'
import { withSystemScope } from '#db/scoped/index'
import { keepWithinPlan } from '#saas/storeBilling/index'
import { GiveUp, type Deliverer } from '../outbox-relay'

const payload = z.strictObject({ storeId: z.guid() })

/** `plan.keep`: a partner's plan change kept within its new limits (SAAS §6.2); a failure is retried by the relay. */
export const planKeepDeliverer = (sql: postgres.Sql, activity: ActivityLog, now: () => Date = () => new Date()): Deliverer => ({
  deliver: async (effect) => {
    const parsed = payload.safeParse(effect.payload)
    if (!parsed.success) throw new GiveUp('bad_payload')
    await withSystemScope(sql, (tx) => keepWithinPlan(tx, activity, parsed.data.storeId, now()))
  },
})
