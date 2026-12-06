import type { RequestFacts } from '#auth/activity'
import { withSystemScope } from '#db/scoped/index'
import { insertOutbox } from '#db/scoped/outbox'
import { partnerSignUpInput, partnerSignUpRequestKind } from '#saas/partners/index'
import { json, readBody, refuse } from './authHttp'
import type { PlatformAuthDeps } from './auth'

// Partner sign-up (SAAS.md §3.2). Every valid request gets the same answer: the partner is made
// off the request path, and its Owner's invitation email is the only sign it worked (ACCESS.md §4).
export const signUpPartner = async (request: Request, deps: PlatformAuthDeps, facts: RequestFacts) => {
  const input = await readBody(request, partnerSignUpInput)
  if (!input) return refuse({ code: 'SIGN_UP_INVALID' })
  if (!(await deps.allowAttempt(`signup:${input.email.trim().toLowerCase()}`))) return refuse({ code: 'RATE_LIMITED' })
  await withSystemScope(deps.sql, (tx) =>
    insertOutbox(tx, {
      kind: partnerSignUpRequestKind,
      idempotencyKey: crypto.randomUUID(),
      payload: { input, requestedAt: deps.now().toISOString(), ...facts },
      partnerId: null,
      storeId: null,
    }),
  )
  return json(200, { ok: true })
}
