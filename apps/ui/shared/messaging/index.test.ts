import { describe, expect, it } from 'vitest'
import { accountForRoute, googleMapsKeyShape, servesRoute, smsAccountInput } from './index'

describe('an AWS Notify account', () => {
  const values = { accessKeyId: 'AKIAABCDEFGHIJKLMNOP', secretAccessKey: 'a'.repeat(40), region: 'ap-south-1', configurationId: 'notify-a03ff6c485d24405821789c2eee5ea86' }

  it('is ready to send with the key, secret, region and configuration id, and no templates', () => {
    expect(smsAccountInput('notify', values, {})).toEqual({ provider: 'notify', ...values })
    expect(smsAccountInput('notify', { ...values, configurationId: 'ncabc' }, {})).toBeNull()
    expect(smsAccountInput('notify', { ...values, configurationId: 'notify-abcdef' }, {})).toBeNull()
  })

  it('serves both routes with no DLT details, and comes after SNS when no route is picked', () => {
    const notify = { provider: 'notify' as const, templatesComplete: null }
    expect(servesRoute(notify, 'india')).toBe(true)
    expect(servesRoute(notify, 'rest')).toBe(true)
    expect(accountForRoute([notify, { provider: 'sns' as const, templatesComplete: false }], 'rest', null)?.provider).toBe('sns')
    expect(accountForRoute([notify, { provider: 'sns' as const, templatesComplete: false }], 'india', null)?.provider).toBe('notify')
  })
})

describe('googleMapsKeyShape', () => {
  it('takes "AIza" and 35 more letters, digits, dashes or underscores, and nothing else', () => {
    expect(googleMapsKeyShape.test(`AIza${'a'.repeat(35)}`)).toBe(true)
    expect(googleMapsKeyShape.test(`AIza${'Ab1_-'.repeat(7)}`)).toBe(true)
    for (const bad of ['', 'AIza', `AIza${'a'.repeat(34)}`, `AIza${'a'.repeat(36)}`, `AIzb${'a'.repeat(35)}`, `AIza${'a'.repeat(34)}!`, ` AIza${'a'.repeat(35)}`]) expect(googleMapsKeyShape.test(bad)).toBe(false)
  })
})
