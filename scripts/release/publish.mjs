import { execFileSync } from 'node:child_process'
import { appendFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { corePackage } from './changesets.mjs'

// The release workflow's steps (docs/code/ARCHITECTURE.md §5): `pack` packs core once if its version
// isn't published yet, `publish` publishes that same tarball, and `tag` tags any published version.

export const tagFor = (version) => `${corePackage}@${version}`
/** Versions up to 4.0.0 were published as @dripfunnel/storefront-core, which the registry no longer serves (#1996). */
export const oldTagFor = (version) => `@dripfunnel/storefront-core@${version}`

/** The newest commit whose own change set core's version to `version`; `history` is newest first. */
export const releaseCommit = (history, version) => history.find((c) => c.version === version && c.parentVersion !== version)?.sha

/** 0.0.0 is the version before any release card; it is never published. */
export const releasable = (version) => version !== '0.0.0'

/** Reads `npm view`'s outcome: a version, or absent on E404; any other failure is thrown. */
export const publishedVersion = (view) => {
  if (view.ok) return JSON.parse(view.stdout || 'null')
  if (/E404|404 Not Found/.test(view.stderr)) return null
  throw new Error(`npm view failed: ${view.stderr.trim()}`)
}

const run = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })

const npmView = (spec) => {
  try {
    return { ok: true, stdout: run('npm', ['view', spec, 'version', '--json']), stderr: '' }
  } catch (error) {
    return { ok: false, stdout: '', stderr: String(error.stderr ?? error.message) }
  }
}

const output = (pairs) => {
  const file = process.env.GITHUB_OUTPUT
  const lines = Object.entries(pairs).map(([k, v]) => `${k}=${v}`).join('\n') + '\n'
  if (file) appendFileSync(file, lines)
  else process.stdout.write(lines)
}

const corePath = 'packages/storefront-core/package.json'
const coreVersion = () => JSON.parse(readFileSync(corePath, 'utf8')).version

/** A dev build is `<version>-dev.<run>`: never committed, published under the `dev` dist-tag. */
export const devVersion = (version, run) => `${version}-dev.${run}`
const devRun = () => process.env.DEV_RUN

/** The dist-tag a run publishes under: `dev` when DEV_RUN is set, else `latest`. */
export const distTag = (run) => (run ? 'dev' : 'latest')

/** Dev builds publish from any version, `0.0.0` included; main's builds never publish `0.0.0`. */
export const packVersion = (version, run) => (run ? devVersion(version, run) : releasable(version) ? version : null)

const pack = () => {
  const current = coreVersion()
  const version = packVersion(current, devRun())
  if (!version) {
    console.log(`${corePackage} is at ${current}: nothing is released before a release card bumps it.`)
    output({ release: 'false' })
    return
  }
  if (devRun()) {
    const manifest = JSON.parse(readFileSync(corePath, 'utf8'))
    writeFileSync(corePath, JSON.stringify({ ...manifest, version }, null, 2) + '\n')
  }
  if (publishedVersion(npmView(`${corePackage}@${version}`)) === version) {
    console.log(`${tagFor(version)} is already published; nothing to release.`)
    output({ release: 'false' })
    return
  }
  if (!devRun() && run('git', ['ls-remote', '--tags', 'origin', `refs/tags/${oldTagFor(version)}`]).trim()) {
    console.log(`${oldTagFor(version)} was released before core's new name; nothing to release until a release card bumps it.`)
    output({ release: 'false' })
    return
  }
  const dir = join(process.cwd(), '.release')
  mkdirSync(dir, { recursive: true })
  run('pnpm', ['--filter', corePackage, 'pack', '--pack-destination', dir])
  const tarball = readdirSync(dir).find((f) => f.endsWith(`-${version}.tgz`))
  if (!tarball) throw new Error(`No tarball for ${version} in ${dir}`)
  output({ release: 'true', version, tarball: join(dir, tarball) })
}

const publish = () => {
  const { TARBALL: tarball, VERSION: version } = process.env
  if (!tarball || !version) throw new Error('TARBALL and VERSION are required')
  run('npm', ['publish', tarball, '--access', 'restricted', '--tag', distTag(devRun())])
  console.log(`Published ${tagFor(version)}.`)
}

// Runs on every release run, so a tag push that failed after publishing is retried next time. It
// tags the commit that set the version (the release card's), not whatever main is at now.
const tag = () => {
  const version = coreVersion()
  if (!releasable(version) || publishedVersion(npmView(`${corePackage}@${version}`)) !== version) return
  const name = tagFor(version)
  if (run('git', ['ls-remote', '--tags', 'origin', `refs/tags/${name}`]).trim()) return
  const versionAt = (rev) => {
    try {
      return JSON.parse(run('git', ['show', `${rev}:packages/storefront-core/package.json`])).version
    } catch {
      return null
    }
  }
  const shas = run('git', ['log', '--format=%H', '--', 'packages/storefront-core/package.json']).split('\n').filter(Boolean)
  const sha = releaseCommit(shas.map((s) => ({ sha: s, version: versionAt(s), parentVersion: versionAt(`${s}^`) })), version)
  if (!sha) throw new Error(`No commit sets ${corePackage} to ${version}`)
  run('git', ['tag', name, sha])
  run('git', ['push', 'origin', name])
  console.log(`Tagged ${name}.`)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const step = { pack, publish, tag }[process.argv[2] ?? '']
  if (!step) {
    console.error('Usage: publish.mjs pack|publish|tag')
    process.exit(2)
  }
  step()
}
