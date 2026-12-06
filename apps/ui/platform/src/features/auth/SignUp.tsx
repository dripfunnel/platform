// States (?state=): sent, invalid, notConnected, rateLimited. The prototype has no partner sign-up,
// so this is the sign-in card's form (SignIn.tsx) with the four fields SAAS.md §3.2 asks for.
import { looksLikeEmail, sellingCountries } from '@dripfunnel/shared/format'
import { useScreenState } from '@dripfunnel/shared/ui'
import { Link } from '@tanstack/react-router'
import { useEffect, useId, useState } from 'react'
import { signUp, type SignUpForm } from '../../api/auth'
import { harnessEnabled } from '../../harness'
import { fill, locale, messages } from '../../messages'
import './auth.css'
import { AuthFrame } from './AuthFrame'
import { signUpStates, type SignUpState } from './authStates'

const words = messages.signUp

const countries = sellingCountries(locale)

const emptyForm: SignUpForm = { company: '', name: '', email: '', country: '' }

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

export const SignUp = () => {
  const forced = useScreenState(signUpStates, harnessEnabled)
  const [form, setForm] = useState<SignUpForm>(emptyForm)
  const [sent, setSent] = useState(forced === 'sent')
  const [error, setError] = useState<string | null>(errorOf(forced))
  const [busy, setBusy] = useState(false)
  const ids = { company: useId(), name: useId(), email: useId(), country: useId() }

  useEffect(() => {
    setSent(forced === 'sent')
    setError(errorOf(forced))
  }, [forced])

  const set = (field: keyof SignUpForm) => (event: { target: { value: string } }) => setForm((f) => ({ ...f, [field]: event.target.value }))

  const submit = async () => {
    const trimmed = { company: form.company.trim(), name: form.name.trim(), email: form.email.trim(), country: form.country }
    if (!trimmed.company || !trimmed.name || !trimmed.country || !looksLikeEmail(trimmed.email)) return setError(words.missing)
    setBusy(true)
    const result = await signUp(trimmed)
    setBusy(false)
    if (result.ok) return setSent(true)
    setError(result.code === 'SIGN_UP_INVALID' ? words.invalid : result.code === 'RATE_LIMITED' ? messages.auth.rateLimited : messages.auth.notConnected)
  }

  if (sent) {
    return (
      <AuthFrame title={words.sent.title} body={fill(words.sent.body, { email: form.email.trim() || words.sent.fallback })}>
        <Link to="/sign-in" className="df-button df-button--primary df-sign-in-submit">
          {messages.auth.goToSignIn}
        </Link>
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
