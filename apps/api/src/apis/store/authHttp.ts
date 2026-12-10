import { json, refusalResponse } from '#core/http'

export { json, readBody } from '#core/http'

// The merchant portal's /api/auth/* refusals (docs/api/ACCESS.md §4).
export type Refusal =
  | { code: 'INVALID_CREDENTIALS' | 'CODE_EXPIRED' | 'NOT_CONNECTED' | 'RATE_LIMITED' }
  | { code: 'WRONG_CODE'; triesLeft?: number }
  | { code: 'LOCKED'; minutes: number }
  | { code: 'INVALID_PHONE' }
  // A portal code's channel (ACCESS.md §4, #1506): one that is off, SMS within 20 s of WhatsApp, or a sign-up step skipped.
  | { code: 'CHANNEL_OFF' | 'STEP_SKIPPED' }
  | { code: 'TOO_SOON'; seconds: number }
  // Google sign-in (#1046): an invited address not yet joined, Google's answer refused, or no Google here.
  | { code: 'NO_ACCOUNT' | 'GOOGLE_REFUSED' | 'GOOGLE_UNAVAILABLE' }
  | { code: 'INVALID_INPUT' | 'INVALID_EMAIL' | 'INVALID_SUBDOMAIN' | 'COUNTRY_UNAVAILABLE' | 'SIGNUP_CLOSED' | 'SIGNUP_EXPIRED' }
  | { code: 'NAME_REQUIRED' | 'WEAK_PASSWORD' | 'RESET_INVALID' | 'INVITATION_USED' | 'INVITATION_REPLACED' | 'INVITATION_INVALID' | 'EMAIL_CHANGE_INVALID' }
  // The prototype's expired screen asks the inviter by name (PortalAuth `inviteBad`).
  | { code: 'INVITATION_EXPIRED'; invitedBy: string }
  // Create another store in a support session, or past a person's limit, which the portal states (#1136).
  | { code: 'FORBIDDEN' }
  | { code: 'STORE_LIMIT'; limit: number }
  // The store's plan has no room for the seat an invitation offers; the invitation stays (SAAS §6.2, #1841).
  | { code: 'PLAN_LIMIT' }

const badRequest = new Set<Refusal['code']>(['INVALID_PHONE', 'CHANNEL_OFF', 'STEP_SKIPPED', 'INVALID_INPUT', 'INVALID_EMAIL', 'INVALID_SUBDOMAIN', 'COUNTRY_UNAVAILABLE', 'SIGNUP_CLOSED', 'SIGNUP_EXPIRED', 'NAME_REQUIRED', 'WEAK_PASSWORD', 'RESET_INVALID', 'INVITATION_EXPIRED', 'INVITATION_USED', 'INVITATION_REPLACED', 'INVITATION_INVALID', 'EMAIL_CHANGE_INVALID'])

const ownStatus: Partial<Record<Refusal['code'], number>> = { FORBIDDEN: 403, STORE_LIMIT: 403, PLAN_LIMIT: 403, TOO_SOON: 429 }

export const refuse = (refusal: Refusal): Response => {
  const status = ownStatus[refusal.code]
  return status ? json(status, { ok: false, ...refusal }) : refusalResponse<Refusal>(refusal, badRequest)
}
