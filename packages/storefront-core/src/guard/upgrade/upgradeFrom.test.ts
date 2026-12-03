import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { brotliDecompressSync } from 'node:zlib'
import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { base64, jpeg, png, webp } from '../../../test/images'
import { validateTheme, type GuardContext, type ThemeFile } from '../index'
import { applyCodemods } from './apply'
import { notesBetween } from './notes'

// #1883: every version live stores run, upgraded through every codemod, still passes the validator. A release card keeps
// this list current and adds fixtures with scripts/release/upgrade-fixture.mjs (docs/code/ARCHITECTURE.md §5 "Releases").
const liveVersions = ['0.2.0', '0.13.0', '0.14.0', '2.0.0', '3.0.0', '3.3.0', '3.4.0']

vi.setConfig({ testTimeout: 120_000 })

const fixtures = fileURLToPath(new URL('../fixtures/upgrade-from/', import.meta.url))
const current = z.object({ version: z.string() }).parse(JSON.parse(readFileSync(fileURLToPath(new URL('../../../package.json', import.meta.url)), 'utf8'))).version

const fixtureSchema = z.strictObject({
  version: z.string(),
  themes: z.record(z.string(), z.strictObject({ files: z.record(z.string(), z.string()), media: z.array(z.string()) })),
})
const readFixture = (version: string) => fixtureSchema.parse(JSON.parse(brotliDecompressSync(readFileSync(`${fixtures}${version}.json.br`)).toString('utf8')))

// The validator reads an image's type and size only (media.ts), so each listed image is the smallest of its type.
const image = (path: string): ThemeFile => ({ path, content: base64(path.endsWith('.png') ? png() : /\.jpe?g$/.test(path) ? jpeg() : webp()), encoding: 'base64' })

const context: GuardContext = {
  locales: ['en'],
  usedPaths: [],
  mediaIds: [],
  brand: { name: 'Northstar Linen', tagline: 'Linen clothes, made slowly', email: 'hello@northstar.example', phone: '+91 98450 22113', address: ['12 Residency Road', 'Bengaluru'], socialLinks: [] },
}

describe('the starting themes of every version live stores run, upgraded to the current core', () => {
  it('has a fixture for each listed version, and none for a version off the list', () => {
    expect(readdirSync(fixtures).sort()).toEqual(liveVersions.map((v) => `${v}.json.br`).sort())
  })

  const cases = liveVersions.flatMap((version) => {
    const { themes } = readFixture(version)
    return Object.entries(themes).map(([theme, { files, media }]) => ({ version, theme, files, media }))
  })
  it.each(cases)('$theme from $version passes the validator', async ({ version, files, media }) => {
    const upgraded = applyCodemods(new Map(Object.entries(files)), notesBetween(version, current).flatMap((n) => n.codemods))
    const theme: ThemeFile[] = [...[...upgraded].map(([path, content]) => ({ path, content })), ...media.map(image)]
    const result = await validateTheme(theme, context)
    expect(result.problems.map((p) => `${p.file ?? ''}:${p.line ?? ''} ${p.rule} ${p.message}`)).toEqual([])
  })
})
