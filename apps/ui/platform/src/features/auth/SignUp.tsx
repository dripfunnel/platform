// States (?state=): code, sent, invalid, notConnected, rateLimited. The prototype has no partner sign-up,
// so this is the sign-in card's form (SignIn.tsx) with the fields SAAS.md §3.2 asks for, then the number's code.
import { looksLikeEmail, sellingCountries } from '@dripfunnel/shared/format'
import { afterRefusedSend, CodeResend, PhoneInput, useResendWait, useScreenState, type CodeChannel, type CodeChannels, type SentCode } from '@dripfunnel/shared/ui'
import { Link } from '@tanstack/react-router'
import { useEffect, useId, useState } from 'react'
import { sendSignUpCode, signUp, verifySignUpCode, type AuthRefusal, type SignUpForm } from '../../api/auth'
import { harnessEnabled } from '../../harness'
import { fill, locale, messages } from '../../messages'
import './auth.css'
import { AuthFrame } from './AuthFrame'
import { signUpStates, type SignUpState } from './authStates'
import { CodeField } from './CodeField'

const words = messages.signUp

const countries = sellingCountries(locale)

const emptyForm: SignUpForm = { company: '', name: '', email: '', country: '', phone: '' }

// Spaces, dashes and brackets as people type them; the API takes the number as +, then digits (E.164).
const phoneOf = (typed: string) => typed.replace(/[\s()-]/g, '')

type Step = { kind: 'form' } | { kind: 'code'; token: string; sent: SentCode | null; channels: CodeChannels } | { kind: 'sent' }

const sampleCode: Step = { kind: 'code', token: '', sent: { channel: 'whatsapp', hint: '•••• 5678' }, channels: { whatsapp: true, sms: true } }

const stepOf = (state: SignUpState | null): Step => (state === 'sent' ? { kind: 'sent' } : state === 'code' ? sampleCode : { kind: 'form' })

const errorOf = (state: SignUpState | null): string | null => {
  switch (state) {
    case 'invalid':
      return words.invalid
    case 'notConnected':
      return messages.auth.notConnected
    case 'rateLimited':
      return messages.auth.rateLimited
    default:
      return null
  }
}

export const refusalWords = (refusal: AuthRefusal): string => {
  switch (refusal.code) {
    case 'WRONG_CODE':
      return fill(words.code.wrong, { tries: refusal.triesLeft === 1 ? messages.signIn.code.tryOne : fill(messages.signIn.code.tries, { count: String(refusal.triesLeft ?? 0) }) })
    case 'CODE_EXPIRED':
      return words.code.expired
    case 'SIGN_UP_EXPIRED':
      return words.code.signUpExpired
    case 'RATE_LIMITED':
      return words.code.rateLimited
    case 'SIGN_UP_INVALID':
      return words.invalid
    default:
      return messages.auth.notConnected
  }
}

export const SignUp = () => {
  const forced = useScreenState(signUpStates, harnessEnabled)
  const [form, setForm] = useState<SignUpForm>(emptyForm)
  const [step, setStep] = useState<Step>(stepOf(forced))
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(errorOf(forced))
  const [busy, setBusy] = useState(false)
  const [wait, startWait] = useResendWait()
  const ids = { company: useId(), name: useId(), email: useId(), country: useId(), phone: useId(), phoneHelp: useId() }

  useEffect(() => {
    setStep(stepOf(forced))
    setError(errorOf(forced))
  }, [forced])

  const set = (field: keyof SignUpForm) => (event: { target: { value: string } }) => setForm((f) => ({ ...f, [field]: event.target.value }))

  // The number's code, by WhatsApp first; a refusal about the channel or the wait stays on this step (ACCESS.md §4).
  const sendCode = async (token: string, channels: CodeChannels, sent: SentCode | null, asked?: CodeChannel) => {
    const answer = await sendSignUpCode(token, asked)
    if (!answer.ok) {
      const after = afterRefusedSend(answer, asked, channels, words.codeResend.none, words.codeResend)
      if (after?.wait) startWait(after.wait)
      setStep({ kind: 'code', token, sent, channels: after?.channels ?? channels })
      return setError(after?.text ?? refusalWords(answer))
    }
    setError(null)
    startWait()
    setStep({ kind: 'code', token, sent: { channel: answer.channel, hint: answer.hint }, channels: answer.codeChannels })
  }

  const submit = async () => {
    const trimmed = { company: form.company.trim(), name: form.name.trim(), email: form.email.trim(), country: form.country, phone: phoneOf(form.phone) }
    if (!trimmed.company || !trimmed.name || !trimmed.country || !looksLikeEmail(trimmed.email) || !/^\+[1-9]\d{6,14}$/.test(trimmed.phone)) return setError(words.missing)
    setBusy(true)
    const result = await signUp(trimmed)
    if (result.ok && result.step === 'phone') await sendCode(result.token, { whatsapp: true, sms: true }, null)
    setBusy(false)
    if (!result.ok) return setError(refusalWords(result))
    if (result.step === 'done') setStep({ kind: 'sent' })
  }

  const confirm = async (token: string) => {
    if (code.length !== 6) return setError(words.code.incomplete)
    setBusy(true)
    const result = await verifySignUpCode(token, code)
    setBusy(false)
    if (result.ok) return setStep({ kind: 'sent' })
    setCode('')
    setError(refusalWords(result))
  }

  const startAgain = () => {
    setCode('')
    setError(null)
    setStep({ kind: 'form' })
  }

  if (step.kind === 'sent') {
    return (
      <AuthFrame title={words.sent.title} body={fill(words.sent.body, { email: form.email.trim() || words.sent.fallback })}>
        <Link to="/sign-in" className="df-button df-button--primary df-sign-in-submit">
          {messages.auth.goToSignIn}
        </Link>
      </AuthFrame>
    )
  }

  if (step.kind === 'code') {
    return (
      <AuthFrame title={words.code.title} body={words.code.body} error={error}>
        <form
          className="df-sign-in-form"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            void confirm(step.token)
          }}
        >
          <CodeField value={code} onChange={setCode} disabled={busy} />
          <CodeResend
            sent={step.sent}
            channels={step.channels}
            wait={wait}
            busy={busy}
            words={words.codeResend}
            onSend={(channel) => {
              setBusy(true)
              void sendCode(step.token, step.channels, step.sent, channel).finally(() => setBusy(false))
            }}
          />
          <button type="submit" className="df-button df-button--primary df-sign-in-submit" disabled={busy}>
            {words.code.submit}
          </button>
          <button type="button" className="df-sign-in-link" onClick={startAgain}>
            {words.code.startAgain}
          </button>
        </form>
      </AuthFrame>
    )
  }

  return (
    <AuthFrame title={words.title} body={words.body} error={error}>
      <form
        className="df-sign-in-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        <div className="df-field">
          <label htmlFor={ids.company}>{words.company}</label>
          <input id={ids.company} type="text" autoComplete="organization" maxLength={120} value={form.company} onChange={set('company')} />
        </div>
        <div className="df-field">
          <label htmlFor={ids.name}>{words.name}</label>
          <input id={ids.name} type="text" autoComplete="name" maxLength={120} value={form.name} onChange={set('name')} />
        </div>
        <div className="df-field">
          <label htmlFor={ids.email}>{words.email}</label>
          <input id={ids.email} type="email" autoComplete="email" maxLength={254} value={form.email} onChange={set('email')} />
        </div>
        <div className="df-field">
          <label htmlFor={ids.phone}>{words.phone}</label>
          <PhoneInput id={ids.phone} aria-describedby={ids.phoneHelp} value={form.phone} onValue={(phone) => setForm((f) => ({ ...f, phone }))} country={form.country || undefined} locale={locale} countryLabel={words.countryCode} />
          <p id={ids.phoneHelp} className="df-field-hint">
            {words.phoneHelp}
          </p>
        </div>
        <div className="df-field">
          <label htmlFor={ids.country}>{words.country}</label>
          <select id={ids.country} autoComplete="country" value={form.country} onChange={set('country')}>
            <option value="" disabled>
              {words.countryPlaceholder}
            </option>
            {countries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className="df-button df-button--primary df-sign-in-submit" disabled={busy}>
          {words.submit}
        </button>
        <Link to="/sign-in" className="df-sign-in-link">
          {words.haveAccount}
        </Link>
      </form>
    </AuthFrame>
  )
}
