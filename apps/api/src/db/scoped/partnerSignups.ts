import type { ScopedSql } from './index'

// A partner sign-up held at its number's code (SAAS.md §3.2, migrations/0446). Called in system scope.

export interface PartnerSignupRow {
  id: string
  company: string
  name: string
  email: string
  country: string
  phone: string
  code_hash: string | null
  code_expires_at: Date | null
  code_attempts: number
  expires_at: Date
}

export interface NewPartnerSignup {
  tokenHash: string
  company: string
  name: string
  email: string
  country: string
  phone: string
  expiresAt: Date
}

export const insertPartnerSignup = async (tx: ScopedSql, s: NewPartnerSignup): Promise<string> => {
  const [row] = await tx<{ id: string }[]>`
    insert into partner_signup (token_hash, company, name, email, country, phone, expires_at)
    values (${s.tokenHash}, ${s.company}, ${s.name}, ${s.email}, ${s.country}, ${s.phone}, ${s.expiresAt})
    returning id
  `
  if (!row) throw new Error('partner_signup: insert returned no row')
  return row.id
}

/** The sign-up its token names, locked for the step, while it hasn't expired. */
export const selectPartnerSignupForUpdate = async (tx: ScopedSql, tokenHash: string, now: Date): Promise<PartnerSignupRow | null> =>
  (
    await tx<PartnerSignupRow[]>`
      select id, company, name, email, country, phone, code_hash, code_expires_at, code_attempts, expires_at
      from partner_signup where token_hash = ${tokenHash} and expires_at > ${now}
      for update
    `
  )[0] ?? null

export const setPartnerSignupCode = async (tx: ScopedSql, id: string, codeHash: string, expiresAt: Date): Promise<void> => {
  await tx`update partner_signup set code_hash = ${codeHash}, code_expires_at = ${expiresAt}, code_attempts = 0 where id = ${id}`
}

export const countPartnerSignupWrongCode = async (tx: ScopedSql, id: string): Promise<void> => {
  await tx`update partner_signup set code_attempts = code_attempts + 1 where id = ${id}`
}

export const deletePartnerSignup = async (tx: ScopedSql, id: string): Promise<void> => {
  await tx`delete from partner_signup where id = ${id}`
}

/** Sign-ups nobody finished, past their day. How many rows went. */
export const deleteExpiredPartnerSignups = async (tx: ScopedSql, now: Date, limit: number): Promise<number> =>
  (await tx`delete from partner_signup where id in (select id from partner_signup where expires_at <= ${now} order by expires_at limit ${limit})`).count
