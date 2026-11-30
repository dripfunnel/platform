import { SmsRefused, smsTimeoutMs, SmsUnavailable, type SmsAccountCheck, type SmsSender } from '#core/sms'
import { amzDate, authorization } from '#integrations/ses/index'

// A partner's or DripFunnel's AWS End User Messaging Notify configuration: one-time codes only, in AWS's own template
// (THIRD-PARTY-ACCESS §2.8, §4). https://docs.aws.amazon.com/pinpoint/latest/apireference_smsvoicev2/

export interface NotifyCredentials {
  accessKeyId: string
  secretAccessKey: string
  region: string
  configurationId: string
}

type Deps = NotifyCredentials & { fetchImpl?: typeof fetch; now?: () => Date }

interface Answer {
  status: number
  /** AWS's error type without its namespace (e.g. `ThrottlingException`): safe to log; its message can echo the number. */
  error: string | null
  body: Record<string, unknown> | null
}

const errorType = (header: string | null, body: Record<string, unknown> | null): string | null => {
  const raw = header ?? (typeof body?.['__type'] === 'string' ? body['__type'] : null)
  return raw ? (raw.split(':')[0]?.split('#').pop() ?? null) : null
}

/** One signed JSON 1.0 call; throws only when AWS gave no answer. */
const call = async ({ accessKeyId, secretAccessKey, region, fetchImpl = fetch, now = () => new Date() }: Deps, action: string, input: object, signal?: AbortSignal): Promise<Answer> => {
  const host = `sms-voice.${region}.amazonaws.com`
  const body = JSON.stringify(input)
  const headers: Record<string, string> = { 'content-type': 'application/x-amz-json-1.0', host, 'x-amz-date': amzDate(now()), 'x-amz-target': `PinpointSMSVoiceV2.${action}` }
  const signed = await authorization({ accessKeyId, secretAccessKey, region, service: 'sms-voice' }, { method: 'POST', path: '/', headers, body })
  const timeout = AbortSignal.timeout(smsTimeoutMs)
  const response = await fetchImpl(`https://${host}/`, { method: 'POST', headers: { ...headers, authorization: signed }, body, signal: signal ? AbortSignal.any([signal, timeout]) : timeout })
  const text = await response.text().catch(() => '')
  let json: Record<string, unknown> | null = null
  try {
    const parsed: unknown = JSON.parse(text)
    if (parsed && typeof parsed === 'object') json = parsed as Record<string, unknown>
  } catch {
    json = null
  }
  return { status: response.status, error: errorType(response.headers.get('x-amzn-errortype'), json), body: json }
}

// The account owner's to fix or AWS's to recover from, never the number's fault: retried until the code expires.
const retried = new Set(['ThrottlingException', 'AccessDeniedException', 'UnrecognizedClientException', 'InvalidSignatureException', 'ExpiredTokenException', 'ResourceNotFoundException', 'ConflictException', 'InternalServerException'])
const credentialRefused = new Set(['AccessDeniedException', 'UnrecognizedClientException', 'InvalidSignatureException', 'ExpiredTokenException', 'ResourceNotFoundException'])

export const notifySender = (deps: Deps): SmsSender => ({
  send: async (sms, signal) => {
    if (!sms.oneTimeCode) throw new SmsRefused('notify_codes_only')
    let answer: Answer
    try {
      answer = await call(deps, 'SendNotifyTextMessage', { NotifyConfigurationId: deps.configurationId, DestinationPhoneNumber: sms.to, TemplateVariables: { brandName: sms.oneTimeCode.brand, code: sms.oneTimeCode.code } }, signal)
    } catch {
      throw new SmsUnavailable('no answer')
    }
    if (answer.status >= 500 || answer.status === 429 || (answer.error && retried.has(answer.error))) throw new SmsUnavailable(`answered ${answer.status}`)
    // ServiceQuotaExceededException (the spend limit, or a number's daily cap) is refused: retrying only spends the quota.
    if (answer.status < 200 || answer.status >= 300) throw new SmsRefused(`notify_${answer.error ?? answer.status}`)
    // A 2xx is AWS accepting the text: retrying an unreadable answer would send it twice.
    const id = answer.body?.['MessageId']
    return { providerId: typeof id === 'string' ? id : 'unknown' }
  },
})

/** Whether AWS takes the key and knows the configuration, by describing it (`DescribeNotifyConfigurations`): nothing is sent. */
export const checkNotifyAccount = async (deps: Deps): Promise<SmsAccountCheck> => {
  let answer: Answer
  try {
    answer = await call(deps, 'DescribeNotifyConfigurations', { NotifyConfigurationIds: [deps.configurationId] })
  } catch {
    return 'unavailable'
  }
  if (answer.status >= 200 && answer.status < 300) return 'ok'
  if (answer.error && credentialRefused.has(answer.error)) return 'rejected'
  return answer.status >= 500 || answer.status === 429 || answer.error === 'ThrottlingException' ? 'unavailable' : 'rejected'
}
