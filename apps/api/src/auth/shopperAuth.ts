import type postgres from 'postgres'
import { isE164 } from '#core/sms'
import { serialise, withSystemScope, type ScopedSql } from '#db/scoped/index'
import {
  countCodeAttempt,
  countRecentCodes,
  countStoreTexts,
  selectRecentTextTimes,
  endShopperSession,
  endShopperSessions,
  insertCode,
  insertShopper,
  insertShopperSession,
  linkGuestOrders,
  maxAddresses,
  proveShopper,
  saveAddress,
  selectAccountOrderIdsWithPhone,
  selectAddresses,
  selectCustomerAuth,
  selectLiveCode,
  selectProvenOrderAddresses,
  selectShopperBy,
  setCodeHash,
  setShopperPhone,
  spendCode,
  touchShopperSession,
} from '#db/scoped/shopper'
import type { ActivityEntry, ActivityLog, RequestFacts } from './activity'
import { hashPassword, minPasswordLength, verifyPassword } from './password'
import { hashSessionId, newSessionId } from './session'
import { hashSmsCode, maxSmsCodeAttempts, maxSmsCodesPer10Min, newSmsCode, notifyWaitSeconds, smsCodeMs } from './storeCodes'
import { codeMatches, type CodeCheck } from './codeCheck'
import { cleanEmail } from '#core/email'

// A store's shoppers signing in (ACCESS §2.1): email and password, a code by email or text, or both, as Settings ›
// Customer accounts says. In system scope, as no shopper exists yet; every query names the store. Answers never say
// whether an account exists, and a wrong, missing or expired code is one refusal.

export const shopperSessionMs = 30 * 86_400_000
/** Codes one store may text in ten minutes, whoever asks. */
export const maxStoreTextsPer10Min = 50
const tenMinutes = 10 * 60 * 1000

export type ShopperChannel = 'email' | 'phone'

export type CodeAsked =
  | { ok: true; codeId: string; channel: ShopperChannel; target: string; code: string | null }
  | { ok: false; reason: 'METHOD_OFF' | 'INVALID_INPUT' | 'RATE_LIMITED' }
export type SignedIn = { ok: true; token: string; customerId: string; created: boolean } | { ok: false; reason: 'METHOD_OFF' | 'INVALID_INPUT' | 'CODE_REFUSED' | 'SIGN_IN_REFUSED' | 'RATE_LIMITED' | 'WEAK_PASSWORD' }

export type PhoneChanged = { ok: true } | { ok: false; reason: 'METHOD_OFF' | 'INVALID_INPUT' | 'CODE_REFUSED' | 'RATE_LIMITED' }

export interface ShopperAuthDeps {
  sql: postgres.Sql
  storeId: string
  partnerId: string
  activity: ActivityLog
  facts: RequestFacts
  /** The sign-in limiter (SIGN_IN_RATE_LIMITER), per store and IP and per store and email. */
  allowAttempt: (key: string) => Promise<boolean>
  codeCheck?: CodeCheck
  /** Whether a text to the number goes through AWS Notify, whose codes wait longer between resends (ACCESS.md §4). */
  textsCodesOnly?: (tx: ScopedSql, phone: string) => Promise<boolean>
  now: () => Date
}

/** An email in lower case, or a number in E.164; null for one that can't be. */
export const shopperTarget = (channel: ShopperChannel, raw: string): string | null => {
  if (channel === 'email') return cleanEmail(raw)
  const phone = raw.trim().replaceAll(/[\s()-]/g, '')
  return isE164(phone) ? phone : null
}

/** An email or number as a limiter key: its digest, so no address leaves for the limiter. */
const limiterKeyOf = (target: string) => hashSessionId(`shopper-limit:${target}`)

/** Where an address is, whoever it's for: two that match are one saved address. */
const placeKey = (a: { line1: string; line2: string | null; city: string; postalCode: string | null; country: string }) =>
  [a.line1, a.line2 ?? '', a.city, a.postalCode ?? '', a.country].map((part) => part.trim().toLowerCase()).join('\n')

// Salted by the code's own row, as a merchant's are (storeCodes.ts).
export const hashShopperCode = (codeId: string, code: string) => hashSmsCode(`shopper:${codeId}`, code)

export const createShopperAuth = ({ sql, storeId, partnerId, activity, facts, allowAttempt, now, codeCheck, textsCodesOnly }: ShopperAuthDeps) => {
  const entry = (action: string, customerId: string | null, result: 'success' | 'failed' = 'success'): ActivityEntry => ({
    category: action.startsWith('customer.sign') ? 'auth' : 'write',
    action,
    result,
    actorKind: customerId ? 'customer' : 'anonymous',
    actorId: customerId,
    actorLabel: null,
    partnerId,
    storeId,
    customerId,
    target: customerId ? { type: 'customer', id: customerId, label: 'Shopper' } : null,
    reason: null,
    api: 'shop',
    visibility: 'store',
    ...facts,
  })

  const allowed = async (tx: ScopedSql, channel: ShopperChannel) => {
    const auth = await selectCustomerAuth(tx, storeId)
    return channel === 'email' ? auth.email_enabled : auth.phone_enabled
  }

  /**
   * "Send me a code": the same answer whether or not the address has an account. A text's code is made now and goes in
   * the text; an email's is made when the email is sent (saas/email), so the caller queues it and never sees it.
   */
  const askCode = (tx: ScopedSql, channel: ShopperChannel, raw: string, requester: string | null): Promise<CodeAsked> =>
    (async (): Promise<CodeAsked> => {
      const target = shopperTarget(channel, raw)
      if (!target) return { ok: false, reason: 'INVALID_INPUT' }
      if (!(await allowed(tx, channel))) return { ok: false, reason: 'METHOD_OFF' }
      const since = new Date(now().getTime() - tenMinutes)
      // Per requester through the limiter, which keeps no address; a request with none (off Cloudflare) is refused.
      if (!requester || !(await allowAttempt(`shop:${storeId}:code-ip:${requester}`))) return { ok: false, reason: 'RATE_LIMITED' }
      if ((await countRecentCodes(tx, storeId, { channel, target }, since)) >= maxSmsCodesPer10Min) return { ok: false, reason: 'RATE_LIMITED' }
      // Texts cost the partner: varying the number past the per-address cap still stops at the store's (ACCESS §2.1).
      if (channel === 'phone' && (await countStoreTexts(tx, storeId, since)) >= maxStoreTextsPer10Min) return { ok: false, reason: 'RATE_LIMITED' }
      // Said as the cap is, so the storefront's words need no change.
      if (channel === 'phone' && textsCodesOnly && (await textsCodesOnly(tx, target)) && notifyWaitSeconds(await selectRecentTextTimes(tx, storeId, target, since), now()) > 0) {
        return { ok: false, reason: 'RATE_LIMITED' }
      }
      const expiresAt = new Date(now().getTime() + smsCodeMs)
      const codeId = await insertCode(tx, { storeId, channel, target, codeHash: null, expiresAt })
      if (channel === 'email') return { ok: true, codeId, channel, target, code: null }
      const code = newSmsCode()
      await setCodeHash(tx, codeId, await hashShopperCode(codeId, code), expiresAt, now())
      return { ok: true, codeId, channel, target, code }
    })()

  // How many orders, never the email or number they matched (LOGGING §3).
  const linkOrders = async (tx: ScopedSql, customerId: string) => {
    const linked = await linkGuestOrders(tx, storeId, customerId)
    if (linked.length === 0) return
    await activity.record(tx, { ...entry('customer.orders_linked', customerId), changes: [{ field: 'orders', before: null, after: String(linked.length) }] })
    await keepOrderAddresses(tx, customerId, linked)
  }

  // From each order with the account's verified email or number; the default only from one with both (ACCESS §2.1).
  const keepOrderAddresses = async (tx: ScopedSql, customerId: string, orderIds: string[]) => {
    const proven = await selectProvenOrderAddresses(tx, storeId, customerId, orderIds)
    if (proven.length === 0) return
    await serialise(tx, `customer_address:${customerId}`)
    const saved = await selectAddresses(tx, customerId)
    const kept = new Set(saved.map((a) => placeKey({ ...a, postalCode: a.postal_code })))
    // One per place, from its oldest order; the place has both when any of its orders does.
    const places = new Map<string, (typeof proven)[number]>()
    for (const { address, both } of proven) {
      const key = placeKey(address)
      if (kept.has(key)) continue
      const place = places.get(key)
      if (place) place.both ||= both
      else places.set(key, { address, both })
    }
    const fresh = [...places.values()].slice(0, maxAddresses - saved.length)
    let hasDefault = saved.some((a) => a.is_default_shipping)
    const entries: ActivityEntry[] = []
    for (const { address, both } of fresh) {
      const isDefault = !hasDefault && both
      if (isDefault) hasDefault = true
      const id = await saveAddress(tx, storeId, customerId, null, { ...address, latitude: address.latitude ?? null, longitude: address.longitude ?? null, isDefault })
      if (id) entries.push({ ...entry('customer.address_saved', customerId), target: { type: 'customer_address', id, label: 'Address' } })
    }
    await activity.recordAll(tx, entries)
  }

  const startSession = async (tx: ScopedSql, customerId: string): Promise<string> => {
    const token = newSessionId()
    await insertShopperSession(tx, { idHash: await hashSessionId(token), storeId, customerId, expiresAt: new Date(now().getTime() + shopperSessionMs), now: now() })
    return token
  }

  /** Spends the live code for this email or number when `code` is it; a wrong one costs an attempt, and 5 end the code. */
  const spendMatching = async (tx: ScopedSql, channel: ShopperChannel, target: string, code: string): Promise<boolean> => {
    const live = await selectLiveCode(tx, storeId, channel, target, now())
    if (!live || live.attempts >= maxSmsCodeAttempts || !live.code_hash) return false
    if (!codeMatches(live.code_hash === (await hashShopperCode(live.id, code)), codeCheck, channel === 'email' ? 'email' : 'text')) {
      await countCodeAttempt(tx, live.id)
      return false
    }
    await spendCode(tx, live.id, now())
    return true
  }

  /**
   * A code proves the email or number: an account is made for one that has none, signed in for one that has. A password
   * given with an email's code becomes the account's (sign-up, or a forgotten one).
   */
  const verifyCode = (channel: ShopperChannel, raw: string, code: string, extra: { name?: string | null | undefined; password?: string | null | undefined }): Promise<SignedIn> =>
    withSystemScope(sql, async (tx): Promise<SignedIn> => {
      const target = shopperTarget(channel, raw)
      const name = extra.name?.trim() || null
      if (!target || (name?.length ?? 0) > 200 || !/^\d{6}$/.test(code.trim())) return { ok: false, reason: 'INVALID_INPUT' }
      // Guessing is bounded per code (5 tries) and per requester and address here, as signIn is.
      if (!facts.ip || !(await allowAttempt(`shop:${storeId}:verify-ip:${facts.ip}`)) || !(await allowAttempt(`shop:${storeId}:verify:${channel}:${await limiterKeyOf(target)}`))) return { ok: false, reason: 'RATE_LIMITED' }
      if (extra.password && (extra.password.length < minPasswordLength || extra.password.length > 200)) return { ok: false, reason: 'WEAK_PASSWORD' }
      if (!(await allowed(tx, channel))) return { ok: false, reason: 'METHOD_OFF' }
      const refused = async (): Promise<SignedIn> => {
        // Recorded as a failed sign-in with no address, as signIn's are (LOGGING §3).
        await activity.record(tx, entry('customer.sign_in_failed', null, 'failed'))
        return { ok: false, reason: 'CODE_REFUSED' }
      }
      if (!(await spendMatching(tx, channel, target, code.trim()))) return refused()
      const passwordHash = channel === 'email' && extra.password ? await hashPassword(extra.password) : null
      const found = await selectShopperBy(tx, storeId, channel, target)
      if (found?.status === 'deleted') return refused()
      let customerId = found?.id ?? null
      if (customerId) {
        await proveShopper(tx, customerId, channel, passwordHash, now())
        if (passwordHash) {
          // A new password ends every other session, as a reset must (ACCESS §2).
          await endShopperSessions(tx, customerId, storeId, now())
          await activity.record(tx, entry('customer.password_changed', customerId))
        }
      } else {
        customerId = await insertShopper(tx, { storeId, channel, target, name, passwordHash, now: now() })
        await activity.record(tx, entry('customer.signed_up', customerId))
      }
      await linkOrders(tx, customerId)
      await activity.record(tx, entry('customer.signed_in', customerId))
      return { ok: true, token: await startSession(tx, customerId), customerId, created: !found }
    })

  /**
   * A code at the new number proves it: it becomes the signed-in account's number, verified, and the store's guest orders
   * with it link (ACCESS §2.1). A number another account holds is refused as a wrong code is, so nothing says it has one.
   */
  const changePhone = (customerId: string, raw: string, code: string): Promise<PhoneChanged> =>
    withSystemScope(sql, async (tx): Promise<PhoneChanged> => {
      const target = shopperTarget('phone', raw)
      if (!target || !/^\d{6}$/.test(code.trim())) return { ok: false, reason: 'INVALID_INPUT' }
      if (!facts.ip || !(await allowAttempt(`shop:${storeId}:verify-ip:${facts.ip}`)) || !(await allowAttempt(`shop:${storeId}:verify:phone:${await limiterKeyOf(target)}`))) return { ok: false, reason: 'RATE_LIMITED' }
      if (!(await allowed(tx, 'phone'))) return { ok: false, reason: 'METHOD_OFF' }
      const updated = (result: 'success' | 'failed'): ActivityEntry => ({ ...entry('customer.updated', customerId, result), reason: 'phone' })
      const refused = async (): Promise<PhoneChanged> => {
        await activity.record(tx, updated('failed'))
        return { ok: false, reason: 'CODE_REFUSED' }
      }
      // One change at a time per number, so two accounts can't both pass the holder check below.
      await serialise(tx, `customer_phone:${storeId}:${target}`)
      if (!(await spendMatching(tx, 'phone', target, code.trim()))) return refused()
      const holder = await selectShopperBy(tx, storeId, 'phone', target)
      if ((holder && holder.id !== customerId) || !(await setShopperPhone(tx, storeId, customerId, target, now()))) return refused()
      await linkOrders(tx, customerId)
      // Orders linked earlier by email alone now match both: an address not kept yet comes, and may be the default (ACCESS §2.1).
      await keepOrderAddresses(tx, customerId, await selectAccountOrderIdsWithPhone(tx, storeId, customerId, target))
      await activity.record(tx, updated('success'))
      return { ok: true }
    })

  /** Email and password: one refusal for an unknown email, a wrong password and an account without one (ACCESS §2). */
  const signIn = async (rawEmail: string, password: string): Promise<SignedIn> => {
    const email = shopperTarget('email', rawEmail)
    if (!email || password.length === 0 || password.length > 200) return { ok: false, reason: 'INVALID_INPUT' }
    if (!facts.ip || !(await allowAttempt(`shop:${storeId}:ip:${facts.ip}`)) || !(await allowAttempt(`shop:${storeId}:email:${await limiterKeyOf(email)}`))) return { ok: false, reason: 'RATE_LIMITED' }
    return withSystemScope(sql, async (tx): Promise<SignedIn> => {
      if (!(await allowed(tx, 'email'))) return { ok: false, reason: 'METHOD_OFF' }
      const found = await selectShopperBy(tx, storeId, 'email', email)
      const ok = await verifyPassword(password, found?.password_hash ?? null)
      if (!found || !ok || found.status !== 'active') {
        await activity.record(tx, entry('customer.sign_in_failed', found?.id ?? null, 'failed'))
        return { ok: false, reason: 'SIGN_IN_REFUSED' }
      }
      await linkOrders(tx, found.id)
      await activity.record(tx, entry('customer.signed_in', found.id))
      return { ok: true, token: await startSession(tx, found.id), customerId: found.id, created: false }
    })
  }

  const signOut = (token: string) =>
    withSystemScope(sql, async (tx) => {
      const customerId = /^[0-9a-f]{64}$/.test(token) ? await endShopperSession(tx, await hashSessionId(token), storeId, now()) : null
      if (customerId) await activity.record(tx, entry('customer.signed_out', customerId))
      return true as const
    })

  return { askCode, verifyCode, changePhone, signIn, signOut }
}

/** The signed-in shopper a session token names in this store, its session moved on; null for any other. */
export const resolveShopperSession = async (sql: postgres.Sql, storeId: string, token: string, now: Date): Promise<string | null> =>
  /^[0-9a-f]{64}$/.test(token) ? withSystemScope(sql, async (tx) => touchShopperSession(tx, await hashSessionId(token), storeId, now, new Date(now.getTime() + shopperSessionMs))) : null
