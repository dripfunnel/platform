import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { validateTheme, type GuardContext, type ThemeFile } from '../index'
import { applyCodemods } from './apply'
import { notesBetween } from './notes'

// #1883: every version live stores run, upgraded through every codemod, still passes the validator. A release card keeps
// this list current (docs/code/ARCHITECTURE.md §5 "Releases").
const liveVersions = ['0.13.0', '0.14.0', '3.3.0', '3.4.0']

vi.setConfig({ testTimeout: 120_000 })

const fixtures = fileURLToPath(new URL('../fixtures/upgrade-from/', import.meta.url))
const current = (JSON.parse(readFileSync(fileURLToPath(new URL('../../../package.json', import.meta.url)), 'utf8')) as { version: string }).version

const walk = (dir: string, rel = ''): string[] =>
  readdirSync(join(dir, rel)).flatMap((name) => {
    const path = rel ? `${rel}/${name}` : name
    return statSync(join(dir, path)).isDirectory() ? walk(dir, path) : [path]
  })

const isMedia = (path: string) => path.startsWith('src/theme/media/')

const readTheme = (dir: string): { text: Map<string, string>; media: ThemeFile[] } => {
  const paths = walk(dir).filter((path) => path !== 'template.json')
  return {
    text: new Map(paths.filter((p) => !isMedia(p)).map((p) => [p, readFileSync(join(dir, p), 'utf8').replace(/\r\n/g, '\n')])),
    media: paths.filter(isMedia).map((path) => ({ path, content: readFileSync(join(dir, path)).toString('base64'), encoding: 'base64' })),
  }
}

const context: GuardContext = {
  locales: ['en'],
  usedPaths: [],
  mediaIds: [],
  brand: { name: 'Northstar Linen', tagline: 'Linen clothes, made slowly', email: 'hello@northstar.example', phone: '+91 98450 22113', address: ['12 Residency Road', 'Bengaluru'], socialLinks: [] },
}

const themesOf = (version: string) => readdirSync(join(fixtures, version)).filter((key) => statSync(join(fixtures, version, key)).isDirectory()).sort()

describe('the starting themes of every version live stores run, upgraded to the current core', () => {
  it('has a fixture for each listed version, and none for a version off the list', () => {
    expect(readdirSync(fixtures).sort()).toEqual([...liveVersions].sort())
  })

  const cases = liveVersions.flatMap((version) => themesOf(version).map((theme) => ({ version, theme })))
  it.each(cases)('$theme from $version passes the validator', async ({ version, theme }) => {
    const { text, media } = readTheme(join(fixtures, version, theme))
    const upgraded = applyCodemods(text, notesBetween(version, current).flatMap((n) => n.codemods))
    const files: ThemeFile[] = [...[...upgraded].map(([path, content]) => ({ path, content })), ...media]
    const result = await validateTheme(files, context)
    expect(result.problems.map((p) => `${p.file ?? ''}:${p.line ?? ''} ${p.rule} ${p.message}`)).toEqual([])
  })
})
