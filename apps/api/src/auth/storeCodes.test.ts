import { describe, expect, it } from 'vitest'
import { hashBackupCode, newBackupCodes, notifyWaitSeconds } from './storeCodes'

describe('the wait between SMS codes on an AWS Notify route', () => {
  const at = (s: number) => new Date(Date.UTC(2026, 10, 30, 9, 0, s))
  it('lets the first go at once, then waits 30 s after one and 60 s after two', () => {
    expect(notifyWaitSeconds([], at(0))).toBe(0)
    expect(notifyWaitSeconds([at(0)], at(0))).toBe(30)
    expect(notifyWaitSeconds([at(0)], at(29))).toBe(1)
    expect(notifyWaitSeconds([at(0)], at(30))).toBe(0)
    expect(notifyWaitSeconds([at(0), at(30)], at(40))).toBe(50)
    expect(notifyWaitSeconds([at(30), at(0)], at(90))).toBe(0)
    expect(notifyWaitSeconds([at(0), at(30), at(90)], at(100))).toBe(50)
  })
})

describe('backup codes', () => {
  it('hashes the same code differently for two people, and alike however it is typed', async () => {
    const [code = ''] = newBackupCodes()
    const a = await hashBackupCode('11111111-1111-4111-8111-111111111111', code)
    expect(await hashBackupCode('22222222-2222-4222-8222-222222222222', code)).not.toBe(a)
    expect(await hashBackupCode('11111111-1111-4111-8111-111111111111', ` ${code.toUpperCase()} `)).toBe(a)
  })

  it('gives ten distinct codes in the xxxx-xxxx shape', () => {
    const codes = newBackupCodes()
    expect(new Set(codes).size).toBe(10)
    expect(codes.every((c) => /^[a-z2-9]{4}-[a-z2-9]{4}$/.test(c))).toBe(true)
  })
})
