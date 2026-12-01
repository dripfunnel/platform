import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// happy-dom has no layout or stacking, so this reads the rule.
describe('the checklist steps', () => {
  it('keep no fill after their entrance, so the category list opens above the steps below it', () => {
    const css = readFileSync(new URL('./home.css', import.meta.url), 'utf8').replace(/\/\*[^*]*\*\//g, '').replace(/\s+/g, ' ')
    const step = /\.df-setup-step \{([^}]*)\}/.exec(css)?.[1] ?? ''
    expect(step).toMatch(/animation: df-setup-in [^;]* backwards;/)
    expect(step).not.toMatch(/z-index|transform|opacity|filter/)
  })

  it('mark the current step by its icon and badge alone, with no box, tint or glow around it', () => {
    const css = readFileSync(new URL('./home.css', import.meta.url), 'utf8')
    expect(css).not.toMatch(/\.df-setup-step--current \{/)
  })
})
