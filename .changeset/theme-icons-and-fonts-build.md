---
"@dripfunnel/storefront-core": patch
---

A theme can use what the validator already allows without the build refusing it (#1869). A `lucide-react` icon held in a variable, as `const steps = [{ icon: Truck }]` and then `<Icon />`, is a component, not a tag: the validator now reads lucide's types, so it no longer refuses it as `(a tag held in a variable)`. Fonts listed in `theme.css`'s `--google-fonts` build: the build image's bundler leaves core's Google Fonts `@import` for the browser instead of refusing it. Themes need no change.
