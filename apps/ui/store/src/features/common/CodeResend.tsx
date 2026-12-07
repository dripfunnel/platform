import { afterRefusedSend as afterRefused, CodeResend as Panel, type CodeResendProps, type RefusedSend } from '@dripfunnel/shared/ui'
import type { CodeChannel, CodeChannels } from '../../api/auth'
import { messages } from '../../messages'

export { noCodeChannels, resendWaitSeconds, unknownCodeChannels, useResendWait, type SentCode } from '@dripfunnel/shared/ui'

// The shared panel (shared/ui/CodeResend.tsx) in the portal's own words.
export const CodeResend = (props: Omit<CodeResendProps, 'words'>) => <Panel words={messages.codeResend} {...props} />

export const afterRefusedSend = (refusal: RefusedSend, asked: CodeChannel | undefined, channels: CodeChannels, noneLeft: string) => afterRefused(refusal, asked, channels, noneLeft, messages.codeResend)
