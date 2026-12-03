// A font file, as wrangler.jsonc's `Data` rule (and vitest.fonts.ts in tests) hands it over: `import()` gives it as `default`.
declare module '*.ttf' {
  const data: ArrayBuffer
  export = data
}
