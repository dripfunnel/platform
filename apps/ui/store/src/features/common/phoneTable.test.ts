import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Here, not beside shared/ui/phone.ts: the shared package has no Node types to typecheck node:fs.
describe('the shared copy of storefront-core’s table', () => {
  it('stays the same as core’s, from the calling codes down', () => {
    const below = (file: URL) => readFileSync(file, 'utf8').replaceAll('\r\n', '\n').split('// ITU-T E.164 calling codes')[1]
    const core = below(new URL('../../../../../../packages/storefront-core/src/checkout/phone.ts', import.meta.url))
    expect(core).toBeTruthy()
    expect(below(new URL('../../../../shared/ui/phone.ts', import.meta.url))).toBe(core)
  })
})
