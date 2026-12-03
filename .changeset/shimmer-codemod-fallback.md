---
'@dripfunnel/storefront-core': minor
---

A `replace` codemod takes an optional `unless`: a file that already holds that text is left alone (#1890). The 2.0.0 codemods use it to add `--animate-shimmer` and its keyframes to a `theme.css` whose last token the merchant changed, so the skeleton classes they add pass the validator.
