import { describe, expect, it } from 'vitest'
import { gstinOf } from './checkout'

describe('gstinOf', () => {
  it('takes a GSTIN as typed, in any case and with spaces, and answers it as the engine keeps it', () => {
    expect(gstinOf(' 27abcde1234f1z5 ')).toBe('27ABCDE1234F1Z5')
    expect(gstinOf('27ABC DE1234 F1Z5')).toBe('27ABCDE1234F1Z5')
  })

  it('refuses anything that isn’t one', () => {
    for (const bad of ['', '27ABCDE1234F1Z', '27ABCDE1234F0Z5', '27ABCDE1234F1X5', 'AB1234567890123']) expect(gstinOf(bad), bad).toBeNull()
  })
})
