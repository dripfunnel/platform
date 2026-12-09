import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { readFileSync } from 'node:fs'
import type { ReactNode } from 'react'
import { renderToString } from 'react-dom/server'
import { afterRefusedSend } from '@dripfunnel/shared/ui'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { groupedKey, sendSignUpCode, signUp, verifySignUpCode } from '../../api/auth'
import { fill, messages } from '../../messages'
import { AcceptInvite } from './AcceptInvite'
import { acceptInviteStates, credentialsView, sampleInvitation, sampleSecret, sampleUri, signInReducer, signInStates, signUpStates, type AcceptInviteState } from './authStates'
import { qrPath } from './QrCode'
import { ResetPassword } from './ResetPassword'
import { refusalWords, SignIn } from './SignIn'
import { refusalWords as signUpRefusalWords, SignUp } from './SignUp'

const textOf = (html: string) => html.replace(/<[^>]+>/g, '').replace(/&#x27;/g, '’').replace(/&amp;/g, '&')

// The screens read ?state= from the router's location, so each render gets its own memory history.
const render = async (element: ReactNode, search = '') => {
  const router = createRouter({ routeTree: createRootRoute({ component: () => element }), history: createMemoryHistory({ initialEntries: [`/${search}`] }) })
  await router.load()
  return renderToString(<RouterProvider router={router} />)
}
const signInAt = (search: string, props: { next?: string; outcome?: string } = {}) => render(<SignIn search={props} />, search)

const inviteAt = (state: AcceptInviteState) => render(<AcceptInvite search={{}} loaded={sampleInvitation(state)} />, `?state=${state}`)

const signIn = messages.signIn
const invite = messages.acceptInvite

describe('the sign-in screen', () => {
  it('starts with email and password, offers forgot password, and points newcomers at their invitation', async () => {
    const html = await signInAt('')
    const text = textOf(html)
    expect(text).toContain(signIn.credentials.title)
    expect(html).toContain('type="password"')
    expect(html).toMatch(/autocomplete="current-password"/i)
    expect(text).toContain(signIn.credentials.forgot)
    expect(text).toContain(messages.auth.footer)
  })

  const titles: Record<(typeof signInStates)[number], string> = {
    wrong: signIn.credentials.title,
    notConnected: signIn.credentials.title,
    code: signIn.code.title,
    wrongCode: signIn.code.title,
    expiredCode: signIn.code.title,
    locked: signIn.code.title,
    enrol: invite.twoFactor.title,
    rateLimited: signIn.credentials.title,
    forgot: signIn.forgot.title,
    sent: signIn.sent.title,
    expired: signIn.expired.title,
  }
  it.each(signInStates)('renders the %s state through ?state=', async (state) => {
    expect(textOf(await signInAt(`?state=${state}`))).toContain(titles[state])
  })

  it('tells a refused password and an unknown email the same thing', async () => {
    const text = textOf(await signInAt('?state=wrong'))
    expect(text).toContain(signIn.credentials.refused)
    expect(signIn.credentials.refused).not.toMatch(/account|exist|unknown/i)
  })

  it('shows the lock as an alert and disables the code form', async () => {
    const html = await signInAt('?state=locked')
    expect(html).toMatch(/role="alert"[^>]*>Too many wrong codes/)
    expect(html).toMatch(/<input[^>]*autocomplete="one-time-code"[^>]*disabled=""/i)
  })

  it('makes a user whose partner requires 2-factor enrol before the console, with no Skip', async () => {
    const text = textOf(await signInAt('?state=enrol'))
    expect(text).toContain(invite.twoFactor.bodyRequired)
    expect(text).toContain('JBSW Y3DP EHPK 3PXP')
    expect(text).not.toContain(invite.twoFactor.skip)
    expect(text).not.toContain(invite.twoFactor.step)
  })

  it('words a lock with the minutes the API says are left, and the tries left on a wrong code', () => {
    expect(refusalWords('LOCKED', undefined, 7)).toContain('paused for 7 minutes')
    expect(refusalWords('WRONG_CODE', 1)).toBe('That code isn’t right. 1 try left.')
    expect(refusalWords('RATE_LIMITED')).toBe(messages.auth.rateLimited)
    expect(refusalWords('INVITATION_USED')).toBe(messages.auth.notConnected)
  })

  it('reads ?outcome=expired as the Worker’s real result', async () => {
    expect(textOf(await signInAt('', { outcome: 'expired' }))).toContain(signIn.expired.title)
  })
})

describe('accepting an invitation', () => {
  it.each(['expired', 'used', 'replaced', 'invalid'] as const)('explains a %s link and offers only sign in', async (state) => {
    const text = textOf(await inviteAt(state))
    expect(text).toContain(invite.links[state].title)
    expect(text).toContain(messages.auth.goToSignIn)
    expect(text).not.toContain(invite.name)
  })

  it('shows the Owner invitation from DripFunnel with the partner, role and fixed email', async () => {
    const owner = { partner: 'Kaufladen Digital', role: 'partner-owner', email: 'jonas@kaufladen.de', invitedBy: 'DripFunnel', signedUp: false, secondFactorRequired: false } as const
    const text = textOf(await render(<AcceptInvite search={{ token: 'tok' }} loaded={{ ok: true, invitation: owner }} />))
    expect(text).toContain('Join Kaufladen Digital')
    expect(text).toContain('DripFunnel invited you to be the Owner')
    expect(text).toContain('jonas@kaufladen.de')
    expect(text).toContain('The email can’t be changed')
  })

  it('lets a long email wrap inside the card instead of widening it (#1587)', async () => {
    const email = 'firstname.lastname+jewellerystore@example.com'
    const invitation = { partner: 'Jewellery store', role: 'partner-owner', email, invitedBy: 'DripFunnel', signedUp: false, secondFactorRequired: false } as const
    expect(textOf(await render(<AcceptInvite search={{ token: 'tok' }} loaded={{ ok: true, invitation }} />))).toContain(email)
    // happy-dom has no layout, so this reads the rule that keeps an unbreakable word from stretching the card's column.
    const css = readFileSync(new URL('./auth.css', import.meta.url), 'utf8').replace(/\s+/g, ' ')
    const rule = /\.df-auth-summary dd \{([^}]*)\}/.exec(css)?.[1] ?? ''
    expect(rule).toContain('min-width: 0;')
    expect(rule).toContain('overflow-wrap: anywhere;')
  })

  it('shows a team invitation from the Owner by name', async () => {
    const text = textOf(await inviteAt('member'))
    expect(text).toContain('Jonas Weber, the Owner invited you')
    expect(text).toContain(messages.shell.roles['partner-admin'])
  })

  it('offers to skip 2-factor unless the partner requires it', async () => {
    const optional = textOf(await inviteAt('twoFactor'))
    expect(optional).toContain(invite.twoFactor.title)
    expect(optional).toContain(invite.twoFactor.skip)
    const required = textOf(await inviteAt('required'))
    expect(required).toContain(invite.twoFactor.bodyRequired)
    expect(required).not.toContain(invite.twoFactor.skip)
  })

  it('draws the QR code of the issued otpauth URI, with its label, beside the typed key', async () => {
    const html = await inviteAt('twoFactor')
    const { d } = qrPath(sampleUri)
    expect(html).toMatch(new RegExp(`<svg[^>]*role="img"[^>]*aria-label="${invite.twoFactor.qrLabel}"`))
    expect(html).toContain(`d="${d}"`)
    expect(textOf(html)).toContain(invite.twoFactor.keyLabel)
    expect(textOf(html)).toContain(groupedKey(sampleSecret))
  })

  it('says sign-in is not connected rather than blaming the link', async () => {
    const html = await render(<AcceptInvite search={{}} loaded={{ ok: false, code: 'NOT_CONNECTED' }} />)
    expect(textOf(html)).toContain(messages.auth.notConnected)
    expect(textOf(html)).not.toContain(invite.links.invalid.body)
  })

  it('covers every harness state', async () => {
    for (const state of acceptInviteStates) expect(await inviteAt(state)).not.toBe('')
  })
})

describe('resetting a password from the emailed link', () => {
  const reset = messages.resetPassword
  const resetAt = (search: string, token?: string) => render(<ResetPassword search={token ? { token } : {}} />, search)

  it('asks for one new password with the invitation page’s rule', async () => {
    const html = await resetAt('', 'tok')
    const text = textOf(html)
    expect(text).toContain(reset.title)
    expect(text).toContain(reset.passwordHint)
    expect(html).toMatch(/autocomplete="new-password"/i)
    expect(html.match(/type="password"/g)).toHaveLength(1)
  })

  it('says a link without a token, or one the API refused, does not work, and leads to sign-in', async () => {
    for (const html of [await resetAt(''), await resetAt('?state=invalid', 'tok')]) {
      expect(textOf(html)).toContain(reset.invalid.title)
      expect(textOf(html)).toContain(messages.auth.goToSignIn)
      expect(html).not.toContain('type="password"')
    }
  })

  it('confirms the change and sends the person to sign in', async () => {
    const text = textOf(await resetAt('?state=done', 'tok'))
    expect(text).toContain(reset.done.title)
    expect(text).toContain(messages.auth.goToSignIn)
  })
})

describe('partner sign-up (SAAS.md §3.2)', () => {
  const words = messages.signUp

  it('is offered from sign-in, and no Google sign-in anywhere signed out', async () => {
    const html = await signInAt('')
    expect(html).toContain('href="/sign-up"')
    expect(textOf(html)).toContain(signIn.credentials.signUp)
    const signedOut = JSON.stringify({ auth: messages.auth, signIn: messages.signIn, signUp: messages.signUp, acceptInvite: messages.acceptInvite })
    expect(signedOut).not.toMatch(/google/i)
  })

  it('asks for company, name, work email, a mobile number and a country DripFunnel sells in, with a way back to sign in', async () => {
    const html = await render(<SignUp />)
    const text = textOf(html)
    for (const label of [words.company, words.name, words.email, words.phone, words.phoneHelp, words.country]) expect(text).toContain(label)
    expect(html).toMatch(/autocomplete="email"/i)
    expect(html).toMatch(/<input(?=[^>]*type="tel")(?=[^>]*autocomplete="tel")[^>]*>/i)
    expect(html).toContain(`aria-label="${words.countryCode}"`)
    expect(html).toContain('<option value="IN">India</option>')
    expect(html).not.toContain('value="XX"')
    expect(html).toContain('href="/sign-in"')
  })

  const expected: Record<(typeof signUpStates)[number], string> = {
    code: fill(words.codeResend.sentWhatsapp, { hint: '•••• 5678' }),
    sent: words.sent.title,
    invalid: words.invalid,
    notConnected: messages.auth.notConnected,
    rateLimited: messages.auth.rateLimited,
  }
  it.each(signUpStates)('renders the %s state through ?state=', async (state) => {
    expect(textOf(await render(<SignUp />, `?state=${state}`))).toContain(expected[state])
  })

  it('asks for the number’s code with the one-time-code field and a way to start again', async () => {
    const html = await render(<SignUp />, '?state=code')
    expect(textOf(html)).toContain(words.code.title)
    expect(html).toMatch(/autocomplete="one-time-code"/i)
    expect(textOf(html)).toContain(words.code.startAgain)
  })

  it('words the invitation page as the person’s own sign-up, with no inviter', async () => {
    const owner = sampleInvitation('twoFactor')
    if (!owner.ok) throw new Error('no sample invitation')
    const html = await render(<AcceptInvite search={{}} loaded={{ ok: true, invitation: { ...owner.invitation, invitedBy: 'Asha Rao', signedUp: true } }} />)
    const text = textOf(html)
    expect(text).toContain(fill(invite.bodySignedUp, { partner: owner.invitation.partner }))
    expect(text).toContain(invite.emailFixed)
    expect(text).not.toContain('Invited by')
  })
})

describe('moving between the sign-in steps', () => {
  const expiredStart = { ...credentialsView, expired: true }

  it('drops the session-expired words once the user moves on', () => {
    const afterForgot = signInReducer(expiredStart, { type: 'forgot' })
    expect(afterForgot.expired).toBe(false)
    expect(signInReducer(afterForgot, { type: 'back' })).toEqual(credentialsView)
    expect(signInReducer(expiredStart, { type: 'code' }).expired).toBe(false)
  })

  it('unlocks the code step when another account signs in', () => {
    const locked = signInReducer({ ...credentialsView, step: 'code' }, { type: 'locked', error: 'locked' })
    expect(locked.locked).toBe(true)
    expect(signInReducer(locked, { type: 'back' })).toEqual(credentialsView)
  })
})

describe('the sign-up code step’s calls (SAAS.md §3.2)', () => {
  const words = messages.signUp
  const answers: unknown[] = []
  const sent: { url: string; body: unknown }[] = []

  beforeEach(() => {
    sent.length = 0
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      sent.push({ url, body: JSON.parse(String(init.body)) })
      return new Response(JSON.stringify(answers.shift()))
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('carries the form’s token to send-code and verify', async () => {
    const form = { company: 'Lumen', name: 'Asha', email: 'asha@lumen.example', country: 'IN', phone: '+919812345678' }
    answers.push({ ok: true, step: 'phone', token: 't1' }, { ok: true, hint: '•••• 5678', channel: 'sms', codeChannels: { whatsapp: true, sms: true } }, { ok: true, step: 'done' })
    expect(await signUp(form)).toEqual({ ok: true, step: 'phone', token: 't1' })
    expect(await sendSignUpCode('t1', 'sms')).toEqual({ ok: true, hint: '•••• 5678', channel: 'sms', codeChannels: { whatsapp: true, sms: true } })
    expect(await verifySignUpCode('t1', '123456')).toEqual({ ok: true, step: 'done' })
    expect(sent).toEqual([
      { url: '/api/auth/sign-up', body: form },
      { url: '/api/auth/sign-up/send-code', body: { token: 't1', channel: 'sms' } },
      { url: '/api/auth/sign-up/verify', body: { token: 't1', code: '123456' } },
    ])
  })

  it('reads each refusal and words it', async () => {
    answers.push({ ok: false, code: 'TOO_SOON', seconds: 12 }, { ok: false, code: 'WRONG_CODE', triesLeft: 1 }, { ok: false, code: 'CODE_EXPIRED' }, { ok: false, code: 'SIGN_UP_EXPIRED' }, { ok: false, code: 'RATE_LIMITED' })
    const tooSoon = await sendSignUpCode('t1', 'sms')
    if (tooSoon.ok) throw new Error('expected a refusal')
    expect(afterRefusedSend(tooSoon, 'sms', { whatsapp: true, sms: true }, words.codeResend.none, words.codeResend)).toEqual({ text: fill(words.codeResend.tooSoon, { seconds: '12' }), wait: 12, channels: { whatsapp: true, sms: true } })
    const refused = [await verifySignUpCode('t1', '000000'), await verifySignUpCode('t1', '000000'), await verifySignUpCode('t1', '000000'), await sendSignUpCode('t1')]
    expect(refused.map((r) => (r.ok ? null : signUpRefusalWords(r)))).toEqual([fill(words.code.wrong, { tries: signIn.code.tryOne }), words.code.expired, words.code.signUpExpired, words.code.rateLimited])
  })
})
