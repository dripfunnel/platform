import { createAuthClient, type AuthRefusal as SharedAuthRefusal } from '@dripfunnel/shared/auth'
import { identityChanged, safeNext as sharedSafeNext, type CodeChannel } from '@dripfunnel/shared/ui'
import { z } from 'zod'
import { partnerRoles } from '../features/shell/partnerRoles'

// The Platform API's /api/auth/* routes (FIRST-RELEASE.md §3, ACCESS.md §2, §4, apps/api
// src/apis/platform/auth.ts): JSON in, `{ ok, … }` or `{ ok: false, code }` out, and the session
// is the cookie they set. Every refusal is a stable code; anything else reads as NOT_CONNECTED.
export const authCodes = [
  'INVALID_CREDENTIALS',
  'WRONG_CODE',
  'CODE_EXPIRED',
  'LOCKED',
  'RATE_LIMITED',
  'NAME_REQUIRED',
  'WEAK_PASSWORD',
  'SECOND_FACTOR_REQUIRED',
  'RESET_INVALID',
  'INVITATION_EXPIRED',
  'INVITATION_USED',
  'INVITATION_REPLACED',
  'INVITATION_INVALID',
  'SIGN_UP_INVALID',
  'SIGN_UP_EXPIRED',
  'CHANNEL_OFF',
  'TOO_SOON',
  'NOT_CONNECTED',
] as const

export type AuthCode = (typeof authCodes)[number]

export type AuthRefusal = SharedAuthRefusal<AuthCode>

const invitationSchema = z.object({
  partner: z.string(),
  role: z.enum(partnerRoles),
  email: z.string(),
  // DripFunnel for the Owner's invitation, the inviter by name otherwise.
  invitedBy: z.string(),
  // The Owner of a partner that signed up itself: nobody invited them (SAAS.md §3.2).
  signedUp: z.boolean(),
  secondFactorRequired: z.boolean(),
})

export type Invitation = z.infer<typeof invitationSchema>

// The routes that change who this browser is signed in as (sharedSessionReads.ts `identityChanged`).
const { post } = createAuthClient({ codes: authCodes, identityRoutes: new Set(['sign-in', 'second-factor', 'accept-invitation', 'enrol-second-factor', 'skip-second-factor']) })

const ok = z.object({ ok: z.literal(true) })
// What follows a password: the console, a code, or enrolling one the partner requires.
const signInSteps = z.enum(['done', 'second-factor', 'enrol'])

export type SignInStep = z.infer<typeof signInSteps>

export const signIn = (email: string, password: string, next: string): Promise<{ ok: true; step: SignInStep } | AuthRefusal> =>
  post('sign-in', { email, password, next }, z.object({ ok: z.literal(true), step: signInSteps }))

export const verifySecondFactor = (code: string): Promise<{ ok: true } | AuthRefusal> => post('second-factor', { code }, ok)

// Identical whether or not the email has an account (FIRST-RELEASE §3); only RATE_LIMITED differs.
export const requestPasswordReset = (email: string): Promise<{ ok: true } | AuthRefusal> => post('request-password-reset', { email }, ok)

export type SignUpForm = Record<'company' | 'name' | 'email' | 'country' | 'phone', string>

const codeChannels = z.object({ whatsapp: z.boolean(), sms: z.boolean() })
const done = z.object({ ok: z.literal(true), step: z.literal('done') })

// Identical whether or not the company or email is known (SAAS.md §3.2); the invitation email follows. While
// DripFunnel's WhatsApp sends codes, the number's code comes first, and the token carries the sign-up to it.
export const signUp = (form: SignUpForm): Promise<{ ok: true; step: 'done' } | { ok: true; step: 'phone'; token: string } | AuthRefusal> =>
  post('sign-up', form, z.union([done, z.object({ ok: z.literal(true), step: z.literal('phone'), token: z.string() })]))

export const sendSignUpCode = (token: string, channel?: CodeChannel): Promise<{ ok: true; hint: string; channel: CodeChannel; codeChannels: z.infer<typeof codeChannels> } | AuthRefusal> =>
  post('sign-up/send-code', channel ? { token, channel } : { token }, z.object({ ok: z.literal(true), hint: z.string(), channel: z.enum(['whatsapp', 'sms']), codeChannels }))

export const verifySignUpCode = (token: string, code: string): Promise<{ ok: true; step: 'done' } | AuthRefusal> => post('sign-up/verify', { token, code }, done)

// The emailed link's token and a new password; the API signs no one in, so sign-in follows.
export const resetPassword = (token: string | undefined, password: string): Promise<{ ok: true } | AuthRefusal> =>
  token ? post('reset-password', { token, password }, ok) : Promise.resolve({ ok: false, code: 'RESET_INVALID' })

export const invitation = (token: string | undefined): Promise<{ ok: true; invitation: Invitation } | AuthRefusal> =>
  token ? post('invitation', { token }, z.object({ ok: z.literal(true), invitation: invitationSchema })) : Promise.resolve({ ok: false, code: 'INVITATION_INVALID' })

export const acceptInvitation = (token: string | undefined, name: string, password: string): Promise<{ ok: true; secondFactorRequired: boolean } | AuthRefusal> =>
  token
    ? post('accept-invitation', { token, name, password }, z.object({ ok: z.literal(true), secondFactorRequired: z.boolean() }))
    : Promise.resolve({ ok: false, code: 'INVITATION_INVALID' })

// The first call issues the secret, shown once as text and as the URI a QR code encodes.
export const startEnrolment = (): Promise<{ ok: true; secret: string; uri: string } | AuthRefusal> =>
  post('enrol-second-factor', {}, z.object({ ok: z.literal(true), secret: z.string().min(1), uri: z.string().min(1) }))

export const enrolSecondFactor = (code: string): Promise<{ ok: true } | AuthRefusal> => post('enrol-second-factor', { code }, ok)

// The partner's requirement is the session's, never a flag the caller sends (FIRST-RELEASE §14.4).
export const skipSecondFactor = (): Promise<{ ok: true } | AuthRefusal> => post('skip-second-factor', {}, ok)

// The route ends the session and redirects to `/`, which a signed-out visitor leaves for
// sign-in: a plain form post, so the browser follows it rather than a script waiting on it.
export const signOut = (): void => {
  const form = document.createElement('form')
  form.method = 'post'
  form.action = '/api/auth/sign-out'
  identityChanged()
  document.body.append(form)
  form.submit()
}

// The text key in groups of four, as authenticator apps print it.
export const groupedKey = (secret: string): string => secret.replace(/(.{4})(?=.)/g, '$1 ')

// Same-origin only (shared/ui safeNext); the console's landing page when there is nowhere to return to.
export const safeNext = (next: unknown, origin: string, fallback = '/dashboard'): string => sharedSafeNext(next, origin, fallback)
