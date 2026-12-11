---
'@shopevy/storefront-core': minor
---

Core is published as `@shopevy/storefront-core`, since the GitHub organisation is now `shopevy` and its registry no longer takes `@dripfunnel/storefront-core` (#1996). A theme importing `@dripfunnel/storefront-core/theme` still validates and builds as the same module, and the 4.1.0 codemod renames those imports at a store's next upgrade, which also pins core under the new name in `package.json`. The build image is now `ghcr.io/shopevy/storefront-build`.
