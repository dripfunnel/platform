import { describe, expect, it } from 'vitest'
import { SmsRefused, SmsUnavailable, type OutgoingSms } from '#core/sms'
import { checkNotifyAccount, notifySender } from './api'

const keys = { accessKeyId: 'AKIAABCDEFGHIJKLMNOP', secretAccessKey: 'a'.repeat(40), region: 'ap-south-1', configurationId: 'notify-a03ff6c485d24405821789c2eee5ea86', now: () => new Date('2026-11-30T09:00:00Z') }
const code: OutgoingSms = { to: '+919845022113', text: 'Kesari Threads: 482913 is your sign-in code.', dlt: null, oneTimeCode: { code: '482913', brand: 'Kesari Threads' } }

const answering = (status: number, body: unknown, seen: Request[] = [], headers: Record<string, string> = {}) =>
  (async (input: RequestInfo | URL, init?: RequestInit) => {
    seen.push(new Request(input, init))
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { 'content-type': 'application/x-amz-json-1.0', ...headers } })
  }) as typeof fetch

const error = (type: string) => ({ __type: `com.amazonaws.pinpointsmsvoicev2#${type}`, message: 'Phone number +9198… is invalid' })

describe('the Notify sender', () => {
  it('sends the code and the sender’s name through the configuration, signed for sms-voice in the account’s region', async () => {
    const seen: Request[] = []
    expect(await notifySender({ ...keys, fetchImpl: answering(200, { MessageId: 'msg-42', TemplateId: 'nt-1' }, seen) }).send(code)).toEqual({ providerId: 'msg-42' })
    const request = seen[0]
    expect(request?.url).toBe('https://sms-voice.ap-south-1.amazonaws.com/')
    expect(request?.headers.get('x-amz-target')).toBe('PinpointSMSVoiceV2.SendNotifyTextMessage')
    expect(request?.headers.get('content-type')).toBe('application/x-amz-json-1.0')
    expect(request?.headers.get('authorization')).toMatch(/^AWS4-HMAC-SHA256 Credential=AKIAABCDEFGHIJKLMNOP\/20261130\/ap-south-1\/sms-voice\/aws4_request, SignedHeaders=content-type;host;x-amz-date;x-amz-target, /)
    expect(await request?.json()).toEqual({ NotifyConfigurationId: 'notify-a03ff6c485d24405821789c2eee5ea86', DestinationPhoneNumber: '+919845022113', TemplateVariables: { brandName: 'Kesari Threads', code: '482913' } })
  })

  it('refuses a text that carries no code before any call', async () => {
    const seen: Request[] = []
    await expect(notifySender({ ...keys, fetchImpl: answering(200, {}, seen) }).send({ ...code, oneTimeCode: undefined })).rejects.toEqual(new SmsRefused('notify_codes_only'))
    expect(seen).toHaveLength(0)
  })

  it('keeps only AWS’s error type from a refusal, from the body or the header', async () => {
    await expect(notifySender({ ...keys, fetchImpl: answering(400, error('ValidationException')) }).send(code)).rejects.toEqual(new SmsRefused('notify_ValidationException'))
    await expect(notifySender({ ...keys, fetchImpl: answering(400, '', [], { 'x-amzn-errortype': 'ServiceQuotaExceededException:http://internal.amazon.com/' }) }).send(code)).rejects.toEqual(
      new SmsRefused('notify_ServiceQuotaExceededException'),
    )
  })

  it('retries throttling, a refused key, an unknown configuration, an outage and no answer', async () => {
    for (const type of ['ThrottlingException', 'AccessDeniedException', 'ResourceNotFoundException']) {
      await expect(notifySender({ ...keys, fetchImpl: answering(400, error(type)) }).send(code)).rejects.toBeInstanceOf(SmsUnavailable)
    }
    await expect(notifySender({ ...keys, fetchImpl: answering(403, error('UnrecognizedClientException')) }).send(code)).rejects.toBeInstanceOf(SmsUnavailable)
    await expect(notifySender({ ...keys, fetchImpl: answering(503, '') }).send(code)).rejects.toBeInstanceOf(SmsUnavailable)
    const failing = (async () => {
      throw new TypeError('network')
    }) as typeof fetch
    await expect(notifySender({ ...keys, fetchImpl: failing }).send(code)).rejects.toBeInstanceOf(SmsUnavailable)
  })
})

describe('the Notify account check', () => {
  it('describes the configuration and sends nothing', async () => {
    const seen: Request[] = []
    expect(await checkNotifyAccount({ ...keys, fetchImpl: answering(200, { NotifyConfigurations: [] }, seen) })).toBe('ok')
    expect(seen[0]?.headers.get('x-amz-target')).toBe('PinpointSMSVoiceV2.DescribeNotifyConfigurations')
    expect(await seen[0]?.json()).toEqual({ NotifyConfigurationIds: ['notify-a03ff6c485d24405821789c2eee5ea86'] })
  })

  it('calls a refused key or an unknown configuration rejected, and throttling or an outage unavailable', async () => {
    expect(await checkNotifyAccount({ ...keys, fetchImpl: answering(400, error('AccessDeniedException')) })).toBe('rejected')
    expect(await checkNotifyAccount({ ...keys, fetchImpl: answering(400, error('ResourceNotFoundException')) })).toBe('rejected')
    expect(await checkNotifyAccount({ ...keys, fetchImpl: answering(400, error('ValidationException')) })).toBe('rejected')
    expect(await checkNotifyAccount({ ...keys, fetchImpl: answering(400, '') })).toBe('rejected')
    expect(await checkNotifyAccount({ ...keys, fetchImpl: answering(400, error('ThrottlingException')) })).toBe('unavailable')
    expect(await checkNotifyAccount({ ...keys, fetchImpl: answering(503, '') })).toBe('unavailable')
  })
})
