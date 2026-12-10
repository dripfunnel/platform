import { readCapped } from '#core/http'
import { logEvent } from '#core/log'
import { StripeRefused, StripeUnavailable } from '#integrations/stripe/index'
import { settleFromStripePlanWebhook, type PlanBillingDeps } from '#saas/storeBilling/index'

// hooks.<host>/stripe/partner/<partner> (#1943; SAAS §7.5): plan payments on the partner's own Stripe account, signed with
// the webhook secret it gave us. An event only says what to read back; 400 for a bad signature, 503 to be sent again.

const pathPattern = /^\/stripe\/partner\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/
const maxBodyBytes = 256 * 1024

export const stripePlanHookOf = (pathname: string): { partnerId: string } | null => {
  const partnerId = pathPattern.exec(pathname)?.[1]
  return partnerId ? { partnerId } : null
}

export const handleStripePlanHook = async (request: Request, hook: { partnerId: string }, deps: PlanBillingDeps, allow: (key: string) => Promise<boolean>): Promise<Response> => {
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { allow: 'POST' } })
  if (!(await allow(`stripe-plan-hook:${request.headers.get('cf-connecting-ip') ?? 'unknown'}:${hook.partnerId}`))) return new Response(null, { status: 429 })
  const read = await readCapped(request, maxBodyBytes)
  if (!read.ok) return new Response(null, { status: 413 })
  const body = new TextDecoder().decode(read.bytes)
  try {
    const outcome = await settleFromStripePlanWebhook(deps, hook.partnerId, body, request.headers.get('stripe-signature'))
    logEvent({ event: 'plan_payment_webhook', api: 'hooks', code: `stripe_${outcome}` })
    // A partner with no keys answers as a bad signature does, so an address can't be probed for whether it exists.
    if (outcome === 'invalid') return new Response(null, { status: 400 })
    return Response.json({ received: true })
  } catch (error) {
    // Stripe refusing the read-back (an object this key can't see) won't change on a retry.
    if (error instanceof StripeRefused) {
      logEvent({ event: 'plan_payment_webhook', api: 'hooks', code: 'provider_refused' })
      return Response.json({ received: true })
    }
    if (!(error instanceof StripeUnavailable)) throw error
    logEvent({ event: 'plan_payment_webhook', api: 'hooks', code: 'provider_unavailable' })
    return new Response(null, { status: 503 })
  }
}
