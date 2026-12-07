import { z } from 'zod'
import type { RequestFacts } from '#auth/activity'
import { codeMatches } from '#auth/codeCheck'
import { hashSessionId, newSessionId } from '#auth/session'
import { chooseCodeChannel, codeChannels, hashSmsCode, maxSmsCodeAttempts, newSmsCode, notifyWaitSeconds, phoneHint, smsCodeMs } from '#auth/storeCodes'
import { selectHousePartner } from '#db/scoped/demoStores'
import { withSystemScope, type ScopedSql } from '#db/scoped/index'
import { insertOutbox } from '#db/scoped/outbox'
import { countPartnerSignupWrongCode, deletePartnerSignup, insertPartnerSignup, selectPartnerSignupForUpdate, setPartnerSignupCode, type PartnerSignupRow } from '#db/scoped/partnerSignups'
import { countSignupTextsSince, insertSignupText, selectTextsTo } from '#db/scoped/signup'
import { partnerSignUpInput, partnerSignUpRequestKind, type PartnerSignUpInput } from '#saas/partners/index'
import { queuePortalCode } from '#saas/portalCodes/index'
import { json, readBody, refuse, type Refusal } from './authHttp'
import type { PlatformAuthDeps } from './auth'

// Partner sign-up (SAAS.md §3.2). Every valid form gets the same answer: the partner is made off the request path,
// and its Owner's invitation email is the only sign it worked (ACCESS.md §4). While DripFunnel's WhatsApp sends
// codes, the number's code comes first, sent as the house partner's, as merchant sign-up's is (§4.1).

const signUpMs = 24 * 60 * 60 * 1000
const textsPerNumberPerDay = 3
const textsPerHour = 200
const tokenInput = { token: z.string().max(128) }
const sendInput = z.strictObject({ ...tokenInput, channel: z.enum(codeChannels).optional() })
const verifyInput = z.strictObject({ ...tokenInput, code: z.string().max(16) })

const queueSignUp = (tx: ScopedSql, input: PartnerSignUpInput, phoneVerifiedAt: Date | null, now: Date, facts: RequestFacts) =>
  insertOutbox(tx, {
    kind: partnerSignUpRequestKind,
    idempotencyKey: crypto.randomUUID(),
    payload: { input, phoneVerifiedAt: phoneVerifiedAt?.toISOString() ?? null, requestedAt: now.toISOString(), ...facts },
    partnerId: null,
    storeId: null,
  })

/** The form: queues the sign-up, or while the number needs its code, holds it and answers the token the next steps carry. */
export const signUpPartner = async (request: Request, deps: PlatformAuthDeps, facts: RequestFacts) => {
  const input = await readBody(request, partnerSignUpInput)
  if (!input) return refuse({ code: 'SIGN_UP_INVALID' })
  if (!(await deps.allowAttempt(`signup:${input.email.toLowerCase()}`))) return refuse({ code: 'RATE_LIMITED' })
  const now = deps.now()
  const token = newSessionId()
  const step = await withSystemScope(deps.sql, async (tx) => {
    const house = await selectHousePartner(tx)
    if (!house || !(await deps.codeChannels.forPartner(tx, house.id, input.phone)).whatsapp) {
      await queueSignUp(tx, input, null, now, facts)
      return 'done' as const
    }
    await insertPartnerSignup(tx, { tokenHash: await hashSessionId(token), ...input, expiresAt: new Date(now.getTime() + signUpMs) })
    return 'phone' as const
  })
  return json(200, step === 'done' ? { ok: true, step } : { ok: true, step, token })
}

const withSignUp = async <T>(deps: PlatformAuthDeps, token: string, work: (tx: ScopedSql, s: PartnerSignupRow, houseId: string) => Promise<T | Refusal>): Promise<T | Refusal> => {
  const tokenHash = await hashSessionId(token)
  return withSystemScope(deps.sql, async (tx) => {
    const s = await selectPartnerSignupForUpdate(tx, tokenHash, deps.now())
    const house = s ? await selectHousePartner(tx) : null
    return s && house ? work(tx, s, house.id) : { code: 'SIGN_UP_EXPIRED' as const }
  })
}

const isRefusal = (v: object): v is Refusal => 'code' in v

/** A code to the number, by WhatsApp first and by SMS on request after 20 seconds (ACCESS.md §4). */
export const sendSignUpCode = async (request: Request, deps: PlatformAuthDeps) => {
  const input = await readBody(request, sendInput)
  if (!input) return refuse({ code: 'SIGN_UP_EXPIRED' })
  const now = deps.now()
  const outcome = await withSignUp(deps, input.token, async (tx, s, houseId) => {
    const open = await deps.codeChannels.forPartner(tx, houseId, s.phone)
    const texts = await selectTextsTo(tx, houseId, s.phone, new Date(now.getTime() - 10 * 60_000))
    const channel = chooseCodeChannel(input.channel, open, texts.last, now)
    if (typeof channel !== 'string') return channel
    // Per number and in all, both channels together, so codes can't be pumped to numbers nobody here owns.
    if ((await countSignupTextsSince(tx, houseId, new Date(now.getTime() - signUpMs), { phone: s.phone })) >= textsPerNumberPerDay) return { code: 'RATE_LIMITED' as const }
    if ((await countSignupTextsSince(tx, houseId, new Date(now.getTime() - 60 * 60_000), {})) >= textsPerHour) return { code: 'RATE_LIMITED' as const }
    if (channel === 'sms' && (await deps.codeChannels.smsCodesOnly(tx, houseId, s.phone))) {
      const seconds = notifyWaitSeconds(texts.smsTimes, now)
      if (seconds > 0) return { code: 'TOO_SOON' as const, seconds }
    }
    const code = newSmsCode()
    const expiresAt = new Date(now.getTime() + smsCodeMs)
    await setPartnerSignupCode(tx, s.id, await hashSmsCode(`partner-signup:${s.id}`, code), expiresAt)
    await insertSignupText(tx, { partnerId: houseId, phone: s.phone, channel, sentAt: now })
    await queuePortalCode(tx, { partnerId: houseId, channel, to: s.phone, purpose: 'verify_phone', code, expiresAt, brand: async () => 'DripFunnel', idempotencyKey: `partner-signup-phone:${s.id}:${now.toISOString()}` })
    return { hint: phoneHint(s.phone), channel, codeChannels: open }
  })
  return isRefusal(outcome) ? refuse(outcome) : json(200, { ok: true, ...outcome })
}

/** The code proves the number; the sign-up is queued with it, as the form queues one when no code is asked. */
export const verifySignUpCode = async (request: Request, deps: PlatformAuthDeps, facts: RequestFacts) => {
  const input = await readBody(request, verifyInput)
  if (!input) return refuse({ code: 'SIGN_UP_EXPIRED' })
  const now = deps.now()
  const outcome = await withSignUp(deps, input.token, async (tx, s) => {
    if (!s.code_hash || !s.code_expires_at || s.code_expires_at <= now || s.code_attempts >= maxSmsCodeAttempts) return { code: 'CODE_EXPIRED' as const }
    if (!codeMatches((await hashSmsCode(`partner-signup:${s.id}`, input.code)) === s.code_hash, deps.codeCheck, 'text')) {
      await countPartnerSignupWrongCode(tx, s.id)
      return { code: 'WRONG_CODE' as const, triesLeft: Math.max(0, maxSmsCodeAttempts - s.code_attempts - 1) }
    }
    await queueSignUp(tx, { company: s.company, name: s.name, email: s.email, country: s.country, phone: s.phone }, now, now, facts)
    await deletePartnerSignup(tx, s.id)
    return { done: true }
  })
  return isRefusal(outcome) ? refuse(outcome) : json(200, { ok: true, step: 'done' })
}
