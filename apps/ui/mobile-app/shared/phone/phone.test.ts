import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fixedDial } from './fixedDial'
import { flagOf } from './phone'

describe('a phone field that starts on the store’s country', () => {
  it('shows the flag and code, and gives back the number as E.164', () => {
    const field = fixedDial('', 'IN')
    expect(field.code).toBe('🇮🇳 +91')
    expect(field.shown).toBe('')
    expect(field.toValue('98450 11234')).toBe('+919845011234')
    expect(fixedDial('+919845011234', 'IN').shown).toBe('9845011234')
  })

  it('drops the trunk 0 except where the country keeps it', () => {
    expect(fixedDial('', 'GB').toValue('07946 095800')).toBe('+447946095800')
    expect(fixedDial('', 'IT').toValue('06 1234 5678')).toBe('+390612345678')
    expect(fixedDial('', 'IN').toValue('0')).toBe('')
  })

  it('shows a number with another code whole, without the code', () => {
    const field = fixedDial('+447946095800', 'IN')
    expect(field.code).toBeNull()
    expect(field.shown).toBe('+447946095800')
    expect(field.toValue('+447946095801')).toBe('+447946095801')
  })

  it('is a plain field while the country is not known', () => {
    const field = fixedDial('98450', null)
    expect(field.code).toBeNull()
    expect(field.toValue('98450 1')).toBe('98450 1')
  })

  it('draws a country’s flag from its code', () => {
    expect(flagOf('in')).toBe('🇮🇳')
  })
})

describe('the copy of storefront-core’s table', () => {
  // The mobile apps have no country list, so the copy leaves out core's countryOptions.
  it('stays the same as core’s, from the calling codes down', () => {
    const below = (file: string) =>
      readFileSync(file, 'utf8')
        .replaceAll('\r\n', '\n')
        .split('// ITU-T E.164 calling codes')[1]
        ?.replace(/\nconst sorted[\s\S]*?\n}\n/, '\n')
    const core = below(join(__dirname, '../../../../../packages/storefront-core/src/checkout/phone.ts'))
    expect(core).toBeTruthy()
    expect(below(join(__dirname, 'phone.ts'))).toBe(core)
  })
})
