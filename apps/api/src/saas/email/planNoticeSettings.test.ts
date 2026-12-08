import { describe, expect, it } from 'vitest'
import { planKeyDefs } from '#db/scoped/planKeys'
import { en } from './messages'

describe('the plan-change email (#1942)', () => {
  it('names every enforced plan setting, so none drops out of the email', () => {
    const unnamed = planKeyDefs.filter((d) => d.enforced && !en.storePlanNotice.settings[d.key]).map((d) => d.key)
    expect(unnamed).toEqual([])
  })
})
