import { z } from 'zod'
import { PaymentRefused } from '#core/payments'
import { StripeRefused } from '#integrations/stripe/index'
import { followStoreSubscription, type PlanBillingDeps } from '#saas/storeBilling/index'
import type { Deliverer } from '../outbox-relay'

const payload = z.strictObject({ storeId: z.guid() })

/** `plan.follow`: one store's Razorpay or partner-Stripe subscription read back (SAAS §7.4, §7.5); a provider down is retried by the relay. */
export const planFollowDeliverer = (deps: PlanBillingDeps): Deliverer => ({
  deliver: async (effect) => {
    const parsed = payload.safeParse(effect.payload)
    if (!parsed.success) throw new Error('plan.follow: bad payload')
    try {
      await followStoreSubscription(deps, parsed.data.storeId)
    } catch (error) {
      // A subscription Razorpay or Stripe refuses to read won't read on a retry either.
      if (!(error instanceof PaymentRefused || error instanceof StripeRefused)) throw error
    }
  },
})
