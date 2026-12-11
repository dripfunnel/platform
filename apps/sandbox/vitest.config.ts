import { defineConfig } from 'vitest/config'
import { oldModuleNames } from './src/gate/bundle'

// publish.test.ts and themes.test.ts each take whole sites through a headless browser; sharing the CPU, they time out.
// Themes on core's old name resolve as the image's builds resolve them (gate/bundle.ts, #1996).
export default defineConfig({ resolve: { alias: oldModuleNames }, test: { fileParallelism: false } })
