---
'@shopevy/storefront-core': patch
---

`useLoadOnScroll` no longer stops loading when a page it added pushed the list's end off the screen and the shopper scrolled back to it within the same frame: the observer reports only changes, so it now observes again and loads once the end is near. A blog or order list could stop at its second page (24 of 30 posts in the theme tests).
