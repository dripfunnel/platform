import js from '@eslint/js'
import globals from 'globals'
import tseslint from 'typescript-eslint'

const apiLayers = [
  ['core', []],
  ['db', ['core']],
  ['auth', ['core', 'db']],
  ['engine', ['core', 'db', 'auth']],
  ['integrations', ['core', 'db', 'auth', 'engine']],
  ['saas', ['core', 'db', 'auth', 'engine', 'integrations']],
]
const allApiFolders = ['core', 'db', 'auth', 'engine', 'integrations', 'saas', 'apis', 'hooks', 'jobs']

const forbidFolders = (folders) => ({
  regex: `^(#(${folders.join('|')})(/|$)|(\\.\\./)+(${folders.join('|')})(/|$))`,
  message: 'Layer rule: import only from your own layer or lower (docs/api/README.md §4).',
})

const uiApps = ['admin', 'platform', 'store']

const mobileApps = ['merchant', 'shop', 'delivery']
const mobileForbidden = ['@dripfunnel/*', '!@dripfunnel/mobile-shared', '**/apps/**', '**/shared/**']
const otherMobileApps = (own) => mobileApps.filter((app) => app !== own).flatMap((app) => [`**/${app}`, `**/${app}/**`])

// A relative import can only be told apart from the app's own src/api/ (docs/ui/README.md §2)
// by how far up it climbs: from a file `depth` folders below apps/ui/<app>/, apps/api is
// exactly depth + 2 levels up. So each depth gets its own pattern.
const uiMaxDepth = 8
const noApiImports = (depth) => ({
  regex: `^(@dripfunnel/api|(\\.\\./)+apps/api|(\\.\\./){${depth + 2}}api)(/|$)`,
  message: 'Clients know the API only through apps/api/schema/*.graphql.',
})

export default tseslint.config(
  {
    ignores: ['**/node_modules/**', '**/dist/**', '**/out/**', '**/.next/**', '**/.wrangler/**', '**/.turbo/**', '**/*.gen.ts', '**/next-env.d.ts', 'templates/**', 'packages/storefront-core/src/guard/fixtures/**', 'apps/sandbox/fixtures/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    languageOptions: { globals: { ...globals.es2023 } },
    rules: {
      'no-restricted-syntax': ['error', { selector: 'ExportDefaultDeclaration', message: 'Use named exports.' }],
    },
  },
  {
    files: ['**/*.config.{js,ts,mjs}', 'apps/api/src/index.ts', 'store-proxy/src/index.ts'],
    rules: { 'no-restricted-syntax': 'off' },
  },
  {
    files: ['**/*.config.{js,ts,mjs}', 'scripts/**', 'apps/api/scripts/**'],
    languageOptions: { globals: { ...globals.node } },
  },
  {
    files: ['apps/api/src/**/*.ts'],
    languageOptions: { globals: { ...globals.serviceworker } },
    rules: {
      'no-restricted-globals': ['error', { name: 'process', message: 'Bindings arrive through env; never read process.env.' }],
    },
  },
  ...apiLayers.map(([layer, allowed]) => ({
    files: [`apps/api/src/${layer}/**/*.ts`],
    rules: {
      'no-restricted-imports': ['error', { patterns: [forbidFolders(allApiFolders.filter((f) => f !== layer && !allowed.includes(f)))] }],
    },
  })),
  {
    files: uiApps.map((app) => `apps/ui/${app}/**/*.{ts,tsx}`),
    languageOptions: { globals: { ...globals.browser } },
  },
  ...Array.from({ length: uiMaxDepth + 1 }, (_, depth) => ({
    files: uiApps.map((app) => `apps/ui/${app}/${'*/'.repeat(depth)}*.{ts,tsx}`),
    rules: { 'no-restricted-imports': ['error', { patterns: [noApiImports(depth)] }] },
  })),
  {
    files: ['apps/ui/shared/**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.browser } },
    rules: {
      'no-restricted-imports': ['error', { patterns: [{ group: ['**/apps/**', ...['api', ...uiApps].flatMap((app) => [`@dripfunnel/${app}`, `**/${app}`, `**/${app}/**`])], message: 'shared/ never imports from the apps.' }] }],
    },
  },
  {
    // Expo Router reads each route file's default export (docs/mobile-app/merchant/ARCHITECTURE.md §3).
    files: ['apps/ui/mobile-app/merchant/src/app/**/*.tsx', 'apps/ui/mobile-app/shop/src/app/**/*.tsx', 'apps/ui/mobile-app/delivery/src/app/**/*.tsx'],
    rules: { 'no-restricted-syntax': 'off' },
  },
  ...mobileApps.map((app) => ({
    files: [`apps/ui/mobile-app/${app}/**/*.{ts,tsx}`],
    rules: {
      'no-restricted-imports': ['error', { patterns: [{ group: [...mobileForbidden, ...otherMobileApps(app)], message: 'A mobile app imports only @dripfunnel/mobile-shared: no SPA, API or other mobile app (docs/mobile-app/README.md §2).' }] }],
    },
  })),
  {
    files: ['apps/ui/mobile-app/shared/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [{ group: [...mobileForbidden, ...otherMobileApps()], message: 'mobile-shared never imports from the apps (docs/mobile-app/README.md §2).' }] }],
    },
  },
  {
    files: ['apps/sandbox/**/*.ts'],
    languageOptions: { globals: { ...globals.node } },
  },
  {
    // The frame's boot module runs in the store's preview origin, never in Node (storefront AI-STUDIO §3 step 6).
    files: ['apps/sandbox/src/runtime/boot.tsx'],
    languageOptions: { globals: { ...globals.browser } },
  },
  {
    files: ['packages/storefront-core/**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.browser } },
    rules: {
      'no-restricted-imports': ['error', { patterns: [{ group: ['@dripfunnel/*', '!@dripfunnel/storefront-core', '**/apps/**', '**/shared/**'], message: 'storefront-core is published and imports nothing else from this repo.' }] }],
    },
  },
)
