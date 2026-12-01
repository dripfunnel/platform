import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { after, before, describe, it } from 'node:test'

const script = fileURLToPath(new URL('./themes-to-gate.sh', import.meta.url))
const themes = 'templates/storefront/themes'
let repo = ''

const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim()
const gate = (base, head = 'HEAD') => execFileSync('bash', [script, base, head], { cwd: repo, encoding: 'utf8' }).trim()
const write = (path, text = 'x') => {
  mkdirSync(dirname(join(repo, path)), { recursive: true })
  writeFileSync(join(repo, path), text)
}
/** Commits the given changes on top of `start` and returns the commit, leaving HEAD there. */
const change = (start, edit) => {
  git('checkout', '-q', '--detach', start)
  edit()
  git('add', '-A')
  git('commit', '-q', '--allow-empty', '-m', 'change')
  return git('rev-parse', 'HEAD')
}

let root = ''
before(() => {
  repo = mkdtempSync(join(tmpdir(), 'themes-to-gate-'))
  git('init', '-q')
  git('config', 'user.email', 'test@example.com')
  git('config', 'user.name', 'test')
  for (const key of ['baseline', 'watches', 'wellness']) write(`${themes}/${key}/template.json`)
  write('packages/storefront-core/src/index.ts')
  write('docs/README.md')
  git('add', '-A')
  git('commit', '-q', '-m', 'root')
  root = git('rev-parse', 'HEAD')
})
after(() => rmSync(repo, { recursive: true, force: true }))

describe('themes-to-gate.sh', () => {
  it('gates every theme when no base commit is known', () => {
    git('checkout', '-q', '--detach', root)
    for (const base of ['', '0000000000000000000000000000000000000000', 'deadbeefdeadbeefdeadbeefdeadbeefdeadbeef']) {
      assert.equal(gate(base), 'baseline,watches,wellness', JSON.stringify(base))
    }
  })

  it('gates only the themes whose folders changed', () => {
    const head = change(root, () => write(`${themes}/watches/src/theme/styles/theme.css`))
    assert.equal(gate(root, head), 'watches')
  })

  it('gates nothing for a change outside themes, core, the sandbox, the template, root files and CI', () => {
    const head = change(root, () => write('docs/README.md', 'changed'))
    assert.equal(gate(root, head), 'none')
  })

  it('gates the baseline for a change to what builds every theme', () => {
    for (const path of ['packages/storefront-core/src/index.ts', 'apps/sandbox/src/x.ts', 'templates/storefront/package.json', 'pnpm-lock.yaml', '.github/workflows/dev.yml', 'scripts/ci/x.sh']) {
      const head = change(root, () => write(path, 'changed'))
      assert.equal(gate(root, head), 'baseline', path)
    }
  })

  it('adds the baseline to the changed themes, once and sorted', () => {
    const head = change(root, () => {
      write(`${themes}/wellness/a.css`)
      write('packages/storefront-core/src/index.ts', 'changed')
    })
    assert.equal(gate(root, head), 'baseline,wellness')
  })

  it('leaves out a theme whose folder the change deletes', () => {
    const head = change(root, () => rmSync(join(repo, themes, 'watches'), { recursive: true }))
    assert.equal(gate(root, head), 'none')
  })

  it('counts every commit since the base, not only the last one', () => {
    const first = change(root, () => write(`${themes}/watches/a.css`))
    const second = change(first, () => write('docs/README.md', 'changed'))
    assert.equal(gate(root, second), 'watches')
  })
})
