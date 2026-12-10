import { PhoneInput as SharedPhoneInput, type PhoneInputProps as SharedProps } from '@dripfunnel/shared/ui'
import { locale, messages } from '../../messages'

export type PhoneInputProps = Omit<SharedProps, 'locale' | 'countryLabel'>

/** The shared phone field in the portal's language. */
export const PhoneInput = (props: PhoneInputProps) => <SharedPhoneInput {...props} locale={locale} countryLabel={messages.phone.countryCode} />
