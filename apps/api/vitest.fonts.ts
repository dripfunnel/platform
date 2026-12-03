import { readFileSync } from 'node:fs'
import type { Plugin } from 'vite'

/** A `.ttf` import as the ArrayBuffer wrangler's `Data` rule gives the Worker (wrangler.jsonc `rules`). */
export const ttfAsData = (): Plugin => ({
  name: 'ttf-as-data',
  enforce: 'pre',
  load(id) {
    if (!id.endsWith('.ttf')) return null
    const base64 = readFileSync(id).toString('base64')
    return `const b = Buffer.from(${JSON.stringify(base64)}, 'base64'); export default b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)`
  },
})
