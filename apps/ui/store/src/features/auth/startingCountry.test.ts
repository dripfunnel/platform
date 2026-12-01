import { describe, expect, it } from 'vitest'
import { startingCountry, timeZoneCountry } from './startingCountry'

const country = (code: string, currency: string) => ({ code, name: code, currency })
const offered = [country('AU', 'AUD'), country('IN', 'INR'), country('US', 'USD')]

describe('timeZoneCountry', () => {
  it('names the country of a zone, a whole area included', () => {
    expect(timeZoneCountry('Asia/Kolkata')).toBe('IN')
    expect(timeZoneCountry('Australia/Perth')).toBe('AU')
    expect(timeZoneCountry('America/Indiana/Indianapolis')).toBe('US')
    expect(timeZoneCountry('Asia/Kathmandu')).toBe('')
  })
})

describe('startingCountry', () => {
  it("starts on Cloudflare's country when the partner offers it", () => {
    expect(startingCountry(offered, 'AU', 'Asia/Kolkata')).toBe('AU')
  })

  it("falls back to the time zone's country, then the United States", () => {
    expect(startingCountry(offered, 'DE', 'Asia/Kolkata')).toBe('IN')
    expect(startingCountry(offered, null, 'Europe/Berlin')).toBe('US')
  })

  it('takes the first offered country when the United States is not offered', () => {
    expect(startingCountry([country('IN', 'INR'), country('GB', 'GBP')], undefined, 'Europe/Berlin')).toBe('IN')
    expect(startingCountry([], null, 'Asia/Kolkata')).toBe('')
  })
})
