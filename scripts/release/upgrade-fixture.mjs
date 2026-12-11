import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { brotliCompressSync, constants } from 'node:zlib'

// `node scripts/release/upgrade-fixture.mjs <version>`: core <version>'s starting themes, from its tag, as one upgrade
// fixture for upgradeFrom.test.ts (docs/code/ARCHITECTURE.md §5 "Releases"). Images are listed by path only.

const version = process.argv[2] ?? ''
if (!/^\d+\.\d+\.\d+$/.test(version)) {
  console.error('Usage: node scripts/release/upgrade-fixture.mjs <version>, e.g. 3.4.0')
  process.exit(1)
}
// Versions released before #1996 are tagged under core's old name.
const tagExists = (name) => execFileSync('git', ['tag', '--list', name], { encoding: 'utf8' }).trim() !== ''
const tag = [`@shopevy/storefront-core@${version}`, `@dripfunnel/storefront-core@${version}`].find(tagExists) ?? `@shopevy/storefront-core@${version}`
const themesDir = 'templates/storefront/themes/'
const out = `packages/storefront-core/src/guard/fixtures/upgrade-from/${version}.json.br`
const maxBuffer = 1 << 30

const entries = execFileSync('git', ['ls-tree', '-r', '-z', tag, themesDir], { encoding: 'utf8', maxBuffer })
  .split('\0')
  .filter(Boolean)
  .map((line) => {
    const [meta = '', path = ''] = line.split('\t')
    return { blob: meta.split(' ')[2] ?? '', path: path.slice(themesDir.length) }
  })
if (entries.length === 0) throw new Error(`${tag} has no ${themesDir}`)

const isMedia = (path) => path.split('/').slice(1, 4).join('/') === 'src/theme/media'
const texts = entries.filter((e) => !isMedia(e.path) && !e.path.endsWith('/template.json'))

// One `git cat-file --batch` for every text file: "<sha> blob <size>\n<content>\n" each.
const batch = execFileSync('git', ['cat-file', '--batch'], { input: texts.map((e) => e.blob).join('\n') + '\n', maxBuffer })
const contents = []
for (let at = 0; contents.length < texts.length; ) {
  const eol = batch.indexOf(0x0a, at)
  const size = Number(batch.subarray(at, eol).toString('utf8').split(' ')[2])
  contents.push(batch.subarray(eol + 1, eol + 1 + size).toString('utf8'))
  at = eol + 1 + size + 1
}

const themes = {}
const themeOf = (path) => {
  const [key = '', ...rest] = path.split('/')
  themes[key] ??= { files: {}, media: [] }
  return { theme: themes[key], path: rest.join('/') }
}
texts.forEach((e, i) => {
  const { theme, path } = themeOf(e.path)
  theme.files[path] = contents[i]
})
for (const e of entries.filter((x) => isMedia(x.path))) {
  const { theme, path } = themeOf(e.path)
  theme.media.push(path)
}

const json = Buffer.from(JSON.stringify({ version, themes }))
writeFileSync(out, brotliCompressSync(json, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_LGWIN]: 24, [constants.BROTLI_PARAM_SIZE_HINT]: json.length } }))
console.log(`${out}: ${Object.keys(themes).length} themes, ${texts.length} files`)
