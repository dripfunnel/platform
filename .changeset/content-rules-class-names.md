---
"@dripfunnel/storefront-core": patch
---

The validator's claim rules (`content/price`, `content/scarcity`, `content/rating`) no longer read what isn't wording (#1884): a string the class rules judge (a `className`, a `clsx()` argument, anything `inClassPosition` recognises), `<ThemeImage src>` naming one of the theme's own images, and the group references `$1` to `$9`, `$&` and the like in the replacement of `.replace()` / `.replaceAll()`. So `top-0 left-0`, `basis-1/2 sm:basis-1/5`, `src="poster-bestseller.webp"` and `'+91 $1 $2'` pass, while "Only 2 left", "4.8 stars", "₹999", a literal `'$499'` replacement and an image's name written anywhere but its `src` are still refused. A nested element's attribute is judged once, as its own. Themes need no change.
