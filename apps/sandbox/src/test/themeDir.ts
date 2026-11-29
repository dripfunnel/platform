import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// Classic and Market are no longer starting themes, but stores made from them keep them, so core's upgrades are still
// tested on them as they shipped (storefront ARCHITECTURE §2.3).
const retired = new Set(['classic', 'market'])
const here = dirname(fileURLToPath(import.meta.url))

/** A theme's folder, or a file in it; built with `resolve`, since happy-dom's `URL` is not the one `fileURLToPath` takes. */
export const themeDir = (key: string, ...path: string[]) =>
  retired.has(key) ? resolve(here, '../../fixtures/themes', key, ...path) : resolve(here, '../../../../templates/storefront/themes', key, ...path)
