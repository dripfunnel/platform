import { describe, expect, it } from 'vitest'
import { messages } from '../../messages'
import { brandPresets } from './brandPresets'

// The API's rule (apps/api src/saas/partnerBranding/contrast.ts, SAAS.md §3.3), restated so a theme it
// would refuse at publish fails here instead.
const luminance = (hex: string) => {
  const channel = (index: number) => {
    const value = Number.parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16) / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2)
}
const ratio = (a: string, b: string) => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05)
}

describe('brandPresets', () => {
  it.each(brandPresets)('$key passes white text on the primary and dark text on the accent at 4.5:1', (preset) => {
    expect(ratio(preset.primary, '#FFFFFF')).toBeGreaterThanOrEqual(4.5)
    expect(ratio(preset.accent, '#14181F')).toBeGreaterThanOrEqual(4.5)
  })

  it('gives every theme a distinct key, colour pair and name', () => {
    expect(new Set(brandPresets.map((preset) => preset.key)).size).toBe(brandPresets.length)
    expect(new Set(brandPresets.map((preset) => `${preset.primary}${preset.accent}`.toUpperCase())).size).toBe(brandPresets.length)
    for (const preset of brandPresets) expect(messages.branding.look.presets[preset.key]).toBeTruthy()
  })
})
