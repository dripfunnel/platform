import { createSessionStore, type SessionStorage } from '../../session/sessionStore'
import { t } from '../../messages'
import { createPendingStore } from './pending'
import { confirmEnrolCode, failureOf, finishEnrol, sendEnrolCode, sendSignInCode, signOut, startGoogleSignIn, startSignIn, submitBackupCode, submitCode } from './signInFlow'
import { sendSignupCode, signUpErrorText, storeDraftProblem, submitSignupCode, submitStore } from './signUpFlow'

type Call = { path: string; body: Record<string, unknown>; authorization: string | null; credentials: string | undefined }

// A fake portal host: each route answers like the Store API's (apps/api src/apis/store/auth.ts), and every call is kept.
const portal = (routes: Record<string, (body: Record<string, unknown>) => Record<string, unknown>>) => {
  const calls: Call[] = []
  const fetchImpl = ((url: string, init: { body?: string; headers?: Record<string, string>; credentials?: string }) => {
    const path = new URL(url).pathname
    const body = init.body ? (JSON.parse(init.body) as Record<string, unknown>) : {}
    calls.push({ path, body, authorization: init.headers?.authorization ?? null, credentials: init.credentials })
    const route = routes[path]
    return route ? Promise.resolve({ json: () => Promise.resolve(route(body)) }) : Promise.reject(new TypeError('Network request failed'))
  }) as unknown as typeof fetch
  return { calls, fetchImpl }
}

const refusal = (code: string, more: Record<string, unknown> = {}) => ({ ok: false, code, ...more })

const setup = (routes: Parameters<typeof portal>[0]) => {
  const kept: { token: string | null } = { token: null }
  const storage: SessionStorage = {
    read: () => Promise.resolve({ token: kept.token, last: null }),
    writeToken: (token) => Promise.resolve(void (kept.token = token)),
    writeLast: () => Promise.resolve(),
    wipe: () => Promise.resolve(void (kept.token = null)),
  }
  const { calls, fetchImpl } = portal(routes)
  const session = createSessionStore(storage)
  const pending = createPendingStore()
  return { kept, calls, session, pending, deps: { rest: { domain: 'store.example.com', fetchImpl }, session, pending } }
}

describe('signing in', () => {
  it('opens the session for a person with no second factor, and keeps its token', async () => {
    const { deps, session, pending, kept, calls } = setup({ '/api/auth/sign-in': () => ({ ok: true, step: 'done', token: 'full-token' }) })

    await expect(startSignIn(deps, ' staff@example.com ', 'a long password')).resolves.toBe('done')

    expect(session.token()).toBe('full-token')
    expect(kept.token).toBe('full-token')
    expect(pending.get()).toBeNull()
    expect(calls[0]).toMatchObject({ body: { email: 'staff@example.com', password: 'a long password' }, authorization: null })
  })

  it('never sends or keeps a cookie', async () => {
    const { deps, calls } = setup({ '/api/auth/sign-in': () => ({ ok: true, step: 'done', token: 'full-token' }) })
    await startSignIn(deps, 'a@example.com', 'a long password')
    expect(calls.every((call) => call.credentials === 'omit')).toBe(true)
  })

  it('holds a half-open session in memory only, until the second factor is given', async () => {
    const { deps, session, pending, kept } = setup({
      '/api/auth/sign-in': () => ({ ok: true, step: 'second-factor', method: 'app', token: 'pending-token' }),
    })

    await expect(startSignIn(deps, 'owner@example.com', 'a long password')).resolves.toBe('second-factor')

    expect(pending.get()).toMatchObject({ step: 'second-factor', method: 'app', token: 'pending-token' })
    expect(session.getState().status).toBe('starting')
    expect(kept.token).toBeNull()
  })
})

describe('the second factor', () => {
  const both = { whatsapp: true, sms: true }
  const twoFactor = (method: 'app' | 'sms') => ({
    '/api/auth/sign-in': () => ({ ok: true, step: 'second-factor', method, token: 'pending-token', ...(method === 'sms' ? { codeChannels: both } : {}) }),
    '/api/auth/send-code': (body: Record<string, unknown>) => ({ ok: true, hint: '•••• 0142', channel: body.channel ?? 'whatsapp', codeChannels: both }),
    '/api/auth/second-factor': (body: Record<string, unknown>) => (body.code === '123456' ? { ok: true, token: 'full-token' } : refusal('WRONG_CODE', { triesLeft: 4 })),
    '/api/auth/backup-code': (body: Record<string, unknown>) => (body.code === 'K4P2-9XQM' ? { ok: true, left: 9, token: 'full-token' } : refusal('WRONG_CODE', { triesLeft: 4 })),
  })

  it('by authenticator app: asks for the code and sends none', async () => {
    const { deps, session, calls, pending } = setup(twoFactor('app'))
    await startSignIn(deps, 'owner@example.com', 'a long password')

    expect(calls.map((call) => call.path)).toEqual(['/api/auth/sign-in'])

    await submitCode(deps, '123456')

    expect(session.token()).toBe('full-token')
    expect(pending.get()).toBeNull()
    expect(calls.at(-1)).toMatchObject({ path: '/api/auth/second-factor', authorization: 'Bearer pending-token', body: { code: '123456' } })
  })

  it('by phone: sends the code by the default channel as the step opens, and can ask again by either', async () => {
    const { deps, calls, pending } = setup(twoFactor('sms'))

    await startSignIn(deps, 'owner@example.com', 'a long password')
    expect(pending.get()).toMatchObject({ step: 'second-factor', method: 'sms', sent: { channel: 'whatsapp', hint: '•••• 0142' }, channels: both, opening: null })
    expect(calls.map((call) => call.path)).toEqual(['/api/auth/sign-in', '/api/auth/send-code'])
    expect(calls[1]?.body).toEqual({})

    await expect(sendSignInCode(deps, 'whatsapp')).resolves.toBeNull()
    expect(calls.at(-1)).toMatchObject({ path: '/api/auth/send-code', authorization: 'Bearer pending-token', body: { channel: 'whatsapp' } })

    await expect(sendSignInCode(deps, 'sms')).resolves.toBeNull()
    expect(calls.at(-1)?.body).toEqual({ channel: 'sms' })
    expect(pending.get()).toMatchObject({ sent: { channel: 'sms', hint: '•••• 0142' } })
  })

  it('opens the code step saying why when the first code could not go, offline included', async () => {
    const offline = setup({ '/api/auth/sign-in': () => ({ ok: true, step: 'second-factor', method: 'sms', codeChannels: both, token: 'pending-token' }) })
    await startSignIn(offline.deps, 'owner@example.com', 'a long password')
    expect(offline.pending.get()).toMatchObject({ step: 'second-factor', sent: null, opening: { text: 'We couldn’t reach the server. Check your connection and try again.', wait: null } })

    const closed = setup({ ...twoFactor('sms'), '/api/auth/send-code': () => refusal('CHANNEL_OFF') })
    await startSignIn(closed.deps, 'owner@example.com', 'a long password')
    expect(closed.pending.get()).toMatchObject({ sent: null, channels: { whatsapp: false, sms: false }, opening: { text: t('errors.code.CHANNEL_OFF') } })
  })

  it('waits the seconds the API gives when SMS is asked for too soon', async () => {
    const { deps, pending } = setup({ ...twoFactor('sms'), '/api/auth/send-code': (body: Record<string, unknown>) => (body.channel === 'sms' ? refusal('TOO_SOON', { seconds: 12 }) : { ok: true, hint: '•••• 0142', channel: 'whatsapp', codeChannels: both }) })
    await startSignIn(deps, 'owner@example.com', 'a long password')

    await expect(sendSignInCode(deps, 'sms')).resolves.toEqual({ text: 'Wait 12s, then ask again.', wait: 12, channels: both })
    expect(pending.get()).toMatchObject({ sent: { channel: 'whatsapp' } })
  })

  it('drops a channel the API says is off, and says to use the other', async () => {
    const { deps, pending } = setup({ ...twoFactor('sms'), '/api/auth/send-code': (body: Record<string, unknown>) => (body.channel === 'sms' ? refusal('CHANNEL_OFF') : { ok: true, hint: '•••• 0142', channel: 'whatsapp', codeChannels: both }) })
    await startSignIn(deps, 'owner@example.com', 'a long password')

    await expect(sendSignInCode(deps, 'sms')).resolves.toMatchObject({ text: t('codeResend.off.sms'), wait: null })
    expect(pending.get()).toMatchObject({ channels: { whatsapp: true, sms: false } })
  })

  it('throws any other refusal of a send, offline included, for the screen', async () => {
    const { deps } = setup({ ...twoFactor('sms'), '/api/auth/send-code': (body: Record<string, unknown>) => (body.channel ? refusal('LOCKED', { minutes: 15 }) : { ok: true, hint: '•••• 0142', channel: 'whatsapp', codeChannels: both }) })
    await startSignIn(deps, 'owner@example.com', 'a long password')
    expect(failureOf(await sendSignInCode(deps, 'sms').catch((e: unknown) => e), 'code')).toMatchObject({ locked: 15 })
  })

  it('opens the session for a phone-method person while the partner has WhatsApp and SMS off, sending no code', async () => {
    const { deps, session, calls } = setup({ ...twoFactor('sms'), '/api/auth/sign-in': () => ({ ok: true, step: 'done', token: 'full-token' }) })
    await expect(startSignIn(deps, 'owner@example.com', 'a long password')).resolves.toBe('done')
    expect(session.token()).toBe('full-token')
    expect(calls.map((call) => call.path)).toEqual(['/api/auth/sign-in'])
  })

  it('by backup code: opens the session', async () => {
    const { deps, session } = setup(twoFactor('sms'))
    await startSignIn(deps, 'owner@example.com', 'a long password')

    await submitBackupCode(deps, ' K4P2-9XQM ')

    expect(session.token()).toBe('full-token')
  })

  it('refuses a wrong code with the tries left, and stays on the step', async () => {
    const { deps, session, pending } = setup(twoFactor('app'))
    await startSignIn(deps, 'owner@example.com', 'a long password')

    const error = await submitCode(deps, '000000').catch((e: unknown) => e)

    expect(failureOf(error, 'code').message).toBe('That code doesn’t match. 4 tries left before sign-in is paused.')
    expect(pending.get()?.step).toBe('second-factor')
    expect(session.token()).toBeNull()
  })

  it('sends the person back to sign in when there is no first step behind it', async () => {
    const { deps } = setup(twoFactor('app'))
    const error = await submitCode(deps, '123456').catch((e: unknown) => e)
    expect(failureOf(error, 'code')).toMatchObject({ expired: true })
  })

  it('sends the person back to sign in when the API no longer knows the pending session', async () => {
    const { deps } = setup({ ...twoFactor('app'), '/api/auth/second-factor': () => refusal('INVALID_CREDENTIALS') })
    await startSignIn(deps, 'owner@example.com', 'a long password')
    const error = await submitCode(deps, '123456').catch((e: unknown) => e)
    expect(failureOf(error, 'code')).toMatchObject({ expired: true, message: 'Your sign-in timed out. Start again.' })
  })
})

describe('an Owner without two-step sign-in', () => {
  const enrolment = {
    '/api/auth/sign-in': () => ({ ok: true, step: 'enrol', token: 'enrol-token' }),
    '/api/auth/enrol-second-factor': (body: Record<string, unknown>) =>
      body.code === undefined ? { ok: true, hint: '•••• 0142', channel: 'whatsapp', codeChannels: { whatsapp: true, sms: true } } : body.code === '654321' ? { ok: true, done: true, backupCodes: ['AAAA-1111', 'BBBB-2222'], token: 'full-token' } : refusal('WRONG_CODE'),
  }

  it('is held at set-up: the number, the code, then the backup codes shown once, and only then signed in', async () => {
    const { deps, session, pending, calls, kept } = setup(enrolment)

    await expect(startSignIn(deps, 'owner@example.com', 'a long password')).resolves.toBe('enrol')
    expect(pending.get()).toMatchObject({ step: 'enrol', phase: 'phone' })

    await sendEnrolCode(deps, ' +919845011234 ')
    expect(pending.get()).toMatchObject({ phase: 'code', hint: '•••• 0142', phone: '+919845011234' })
    expect(calls.at(-1)).toMatchObject({ authorization: 'Bearer enrol-token', body: { method: 'sms', phone: '+919845011234' } })

    await confirmEnrolCode(deps, '654321')
    expect(pending.get()).toMatchObject({ phase: 'codes', codes: ['AAAA-1111', 'BBBB-2222'], finalToken: 'full-token' })
    expect(session.token()).toBeNull()
    expect(kept.token).toBeNull()

    await finishEnrol(deps)
    expect(session.token()).toBe('full-token')
    expect(pending.get()).toBeNull()
  })

  it('keeps the person on the code step after a wrong code', async () => {
    const { deps, pending } = setup(enrolment)
    await startSignIn(deps, 'owner@example.com', 'a long password')
    await sendEnrolCode(deps, '+919845011234')

    const error = await confirmEnrolCode(deps, '000000').catch((e: unknown) => e)

    expect(failureOf(error, 'code').message).toBe('That code doesn’t match.')
    expect(pending.get()).toMatchObject({ phase: 'code' })
  })
})

describe('a refused sign-in', () => {
  it('shows one message that does not say whether the account exists', async () => {
    const wrongPassword = setup({ '/api/auth/sign-in': () => refusal('INVALID_CREDENTIALS') })
    const noAccount = setup({ '/api/auth/sign-in': () => refusal('INVALID_CREDENTIALS') })

    const forWrongPassword = await startSignIn(wrongPassword.deps, 'owner@example.com', 'wrong password').catch((e: unknown) => failureOf(e, 'signIn'))
    const forNoAccount = await startSignIn(noAccount.deps, 'nobody@example.com', 'wrong password').catch((e: unknown) => failureOf(e, 'signIn'))

    expect(forWrongPassword).toEqual(forNoAccount)
    expect(forWrongPassword).toMatchObject({ locked: null, message: 'That email and password don’t match. Check them, or reset your password.' })
    expect(JSON.stringify(forWrongPassword).toLowerCase()).not.toMatch(/exist|no account|not found|unknown email/)
  })

  it('opens the paused-sign-in screen with the minutes the API gave', async () => {
    const { deps } = setup({ '/api/auth/sign-in': () => refusal('LOCKED', { minutes: 12 }) })
    const failure = await startSignIn(deps, 'owner@example.com', 'a long password').catch((e: unknown) => failureOf(e, 'signIn'))
    expect(failure).toMatchObject({ locked: 12 })
  })

  it('says so when there is no network, without signing anyone in', async () => {
    const { deps, session } = setup({})
    const failure = await startSignIn(deps, 'owner@example.com', 'a long password').catch((e: unknown) => failureOf(e, 'signIn'))
    expect(failure).toMatchObject({ locked: null, message: 'We couldn’t reach the server. Check your connection and try again.' })
    expect(session.token()).toBeNull()
  })
})

describe('signing out', () => {
  it('tells the API, wipes the token and says the person is signed out of every store', async () => {
    const { deps, session, kept, calls } = setup({ '/api/auth/sign-out': () => ({}) })
    await session.open('full-token')

    await signOut(deps)

    expect(calls[0]).toMatchObject({ path: '/api/auth/sign-out', authorization: 'Bearer full-token' })
    expect(kept.token).toBeNull()
    expect(session.getState()).toEqual({ status: 'signedOut', notice: 'signedOut' })
  })

  it('wipes the token even when the API cannot be reached', async () => {
    const { deps, session, kept } = setup({})
    await session.open('full-token')

    await signOut(deps)

    expect(kept.token).toBeNull()
    expect(session.token()).toBeNull()
  })
})

describe('signing in with Google', () => {
  it('sends Google’s ID token and opens the session as a password would', async () => {
    const { deps, session, calls } = setup({ '/api/auth/google/token': () => ({ ok: true, step: 'done', token: 'full-token' }) })
    await expect(startGoogleSignIn(deps, 'google-id-token')).resolves.toBe('done')
    expect(session.token()).toBe('full-token')
    expect(calls[0]).toMatchObject({ path: '/api/auth/google/token', body: { idToken: 'google-id-token' }, authorization: null, credentials: 'omit' })
  })

  it('still asks for the second factor, and holds an Owner without one at set-up', async () => {
    const twoStep = setup({ '/api/auth/google/token': () => ({ ok: true, step: 'second-factor', method: 'app', token: 'pending-token' }) })
    await expect(startGoogleSignIn(twoStep.deps, 'id')).resolves.toBe('second-factor')
    expect(twoStep.session.token()).toBeNull()
    expect(twoStep.pending.get()).toMatchObject({ step: 'second-factor', token: 'pending-token', method: 'app' })
    const owner = setup({ '/api/auth/google/token': () => ({ ok: true, step: 'enrol', token: 'pending-token' }) })
    await expect(startGoogleSignIn(owner.deps, 'id')).resolves.toBe('enrol')
  })

  it('words an invited address, a refused token, Google turned off and sign-up closed, and takes the lock to its screen', async () => {
    for (const [code, key] of [['NO_ACCOUNT', 'NO_ACCOUNT'], ['GOOGLE_REFUSED', 'GOOGLE_REFUSED'], ['GOOGLE_UNAVAILABLE', 'GOOGLE_UNAVAILABLE'], ['SIGNUP_CLOSED', 'SIGNUP_CLOSED']] as const) {
      const { deps } = setup({ '/api/auth/google/token': () => refusal(code) })
      const failed = await startGoogleSignIn(deps, 'id').catch((e: unknown) => e)
      expect(failureOf(failed, 'google').message).toBe(t(`errors.google.${key}`))
    }
    const { deps } = setup({ '/api/auth/google/token': () => refusal('LOCKED', { minutes: 12 }) })
    expect(failureOf(await startGoogleSignIn(deps, 'id').catch((e: unknown) => e), 'google').locked).toBe(12)
  })
})


describe('a Google sign-up from Sign in', () => {
  const standing = { ok: true, step: 'store', name: 'Nadia Khan', email: 'nadia@gmail.example', countries: [{ code: 'DE', name: 'Germany', currency: 'EUR' }, { code: 'IN', name: 'India', currency: 'INR' }], suggestedCountry: 'IN', shopDomain: 'northstar.shop', codeChannels: { whatsapp: true, sms: true } }
  const started = (routes: Parameters<typeof portal>[0] = {}) =>
    setup({ '/api/auth/google/token': () => ({ ok: true, step: 'sign-up', signupToken: 'signup-token' }), '/api/auth/sign-up/resume': () => standing, ...routes })
  const draft = { storeName: 'Nadia’s Café', subdomain: '', country: 'IN' }

  it('starts at the store step on the API’s country, carrying the sign-up as a bearer', async () => {
    const { deps, pending, calls, session } = started()
    await expect(startGoogleSignIn(deps, 'id')).resolves.toBe('sign-up')
    expect(pending.get()).toMatchObject({ step: 'sign-up', token: 'signup-token', phase: 'store', email: 'nadia@gmail.example', draft: { country: 'IN' } })
    expect(calls[1]).toMatchObject({ path: '/api/auth/sign-up/resume', authorization: 'Bearer signup-token' })
    expect(session.token()).toBeNull()
  })

  it('sends the address the name suggests, then the number’s code, and opens the Owner’s session with the store made', async () => {
    const { deps, pending, calls, session } = started({
      '/api/auth/sign-up/store': () => ({ ok: true, step: 'phone', codeChannels: { whatsapp: true, sms: true } }),
      '/api/auth/sign-up/send-phone': () => ({ ok: true, hint: '•••• 1234', channel: 'whatsapp', codeChannels: { whatsapp: true, sms: true } }),
      '/api/auth/sign-up/verify-phone': () => ({ ok: true, step: 'done', storeId: 's1', token: 'owner-token' }),
    })
    await startGoogleSignIn(deps, 'id')
    await expect(submitStore(deps, draft)).resolves.toBe('phone')
    expect(calls.at(-1)).toMatchObject({ body: { storeName: 'Nadia’s Café', subdomain: 'nadia-s-cafe', country: 'IN' }, authorization: 'Bearer signup-token' })
    await expect(sendSignupCode(deps, ' +919845011234 ')).resolves.toBeNull()
    expect(pending.get()).toMatchObject({ phase: 'phone', sent: { channel: 'whatsapp', hint: '•••• 1234' } })
    await expect(submitSignupCode(deps, '123456')).resolves.toBe('done')
    expect(session.token()).toBe('owner-token')
    expect(pending.get()).toBeNull()
  })

  it('makes the store at the store step while the partner’s WhatsApp is off', async () => {
    const { deps, session } = started({ '/api/auth/sign-up/store': () => ({ ok: true, step: 'done', storeId: 's1', token: 'owner-token' }) })
    await startGoogleSignIn(deps, 'id')
    await expect(submitStore(deps, draft)).resolves.toBe('done')
    expect(session.token()).toBe('owner-token')
  })

  it('names the free addresses when one is taken, and checks the store step before sending it', async () => {
    const { deps } = started({ '/api/auth/sign-up/store': () => refusal('SUBDOMAIN_TAKEN', { suggestions: ['nadia-co', 'nadia-shop'] }) })
    await startGoogleSignIn(deps, 'id')
    expect(signUpErrorText(await submitStore(deps, draft).catch((e: unknown) => e))).toBe(t('auth.signUp.taken', { suggestions: `nadia-co ${t('auth.signUp.or')} nadia-shop` }))
    expect(storeDraftProblem({ ...draft, storeName: ' ' })).toBe(t('auth.signUp.nameMissing'))
    expect(storeDraftProblem({ ...draft, storeName: '!!!' })).toBe(t('errors.signUp.INVALID_SUBDOMAIN'))
  })
})
