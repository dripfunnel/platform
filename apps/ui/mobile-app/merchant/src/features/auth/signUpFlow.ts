import { isApiError } from '@dripfunnel/mobile-shared/graphql'
import { sendSignupPhoneCode, signupStore, verifySignupPhone, type CodeChannel } from '../../api/auth'
import { t } from '../../messages'
import { errorMessage } from '../../messages/errorMessage'
import { slugOf } from '../collections/collectionDraft'
import { afterRefusedSend, type RefusedSend } from '../common/codeSend'
import type { Pending, StoreDraft } from './pending'
import { ExpiredSignInError, opened, type FlowDeps, type NextScreen } from './signInFlow'

// A Google sign-up from the store step (ACCESS.md §2; PortalAuth su3, su4): Google proved the address, so there is
// no password and no email code; the store is made by the last step, and the Owner's session opens as sign-in's would.

type SignUp = Extract<Pending, { step: 'sign-up' }>

const current = ({ pending }: FlowDeps): SignUp => {
  const now = pending.get()
  if (now?.step !== 'sign-up') throw new ExpiredSignInError()
  return now
}

/** The address the store step sends: the one typed, else the one the name suggests, as the prototype fills it in. */
export const subdomainOf = (draft: StoreDraft): string => draft.subdomain.trim().toLowerCase() || slugOf(draft.storeName).slice(0, 60).replace(/-+$/, '')

/** The store step's own checks before the API's; null when it can be sent. */
export const storeDraftProblem = (draft: StoreDraft): string | null => {
  if (!draft.storeName.trim()) return t('auth.signUp.nameMissing')
  if (!subdomainOf(draft)) return t('errors.signUp.INVALID_SUBDOMAIN')
  if (!draft.country) return t('errors.signUp.COUNTRY_UNAVAILABLE')
  return null
}

/** The number's step follows while the partner's WhatsApp is on; otherwise this makes the store. */
export const submitStore = async (deps: FlowDeps, draft: StoreDraft): Promise<NextScreen | 'phone'> => {
  const signUp = current(deps)
  const answer = await signupStore(deps.rest, signUp.token, { storeName: draft.storeName.trim(), subdomain: subdomainOf(draft), country: draft.country })
  if (answer.step !== 'phone') return opened(deps, answer)
  deps.pending.set({ ...signUp, phase: 'phone', draft, channels: answer.codeChannels, sent: null })
  return 'phone'
}

/** Sends the number's code, by the channel asked for or WhatsApp first; TOO_SOON and CHANNEL_OFF come back for the screen. */
export const sendSignupCode = async (deps: FlowDeps, phone: string, asked?: CodeChannel): Promise<RefusedSend | null> => {
  const signUp = current(deps)
  try {
    const answer = await sendSignupPhoneCode(deps.rest, signUp.token, phone.trim(), asked)
    deps.pending.set({ ...signUp, sent: { channel: answer.channel, hint: answer.hint }, channels: answer.codeChannels })
    return null
  } catch (failed) {
    const refused = afterRefusedSend(failed, asked, signUp.channels, t('errors.code.CHANNEL_OFF'))
    if (!refused) throw failed
    deps.pending.set({ ...signUp, channels: refused.channels })
    return refused
  }
}

export const submitSignupCode = async (deps: FlowDeps, code: string): Promise<NextScreen> => opened(deps, await verifySignupPhone(deps.rest, current(deps).token, code.trim()))

/** Back to the store step: to change the number's way in, or because the partner turned WhatsApp off meanwhile (STEP_SKIPPED). */
export const backToStore = (deps: FlowDeps, numberOff = false): void => {
  const signUp = current(deps)
  deps.pending.set({ ...signUp, phase: 'store', sent: null, channels: numberOff ? { ...signUp.channels, whatsapp: false } : signUp.channels })
}

/** A taken address names the free ones the API suggests; everything else reads from the code. */
export const signUpErrorText = (error: unknown): string => {
  const suggestions = isApiError(error, 'SUBDOMAIN_TAKEN') && Array.isArray(error.details.suggestions) ? error.details.suggestions.filter((s): s is string => typeof s === 'string') : []
  if (suggestions.length > 0) return t('auth.signUp.taken', { suggestions: suggestions.join(` ${t('auth.signUp.or')} `) })
  return errorMessage(error, 'signUp')
}
