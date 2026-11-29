---
'@dripfunnel/storefront-core': minor
---

What every starting theme draws is core's, so a new theme gets it without copying (#1769). New in `./theme`: `OptionPicker` (a product's options as buttons; a value out of stock with the other choices made stays focusable and announced "{value}, out of stock" but can't be chosen, with an "Out of stock" note), `FaqList` and `faqGroups` (an FAQ's text from content as disclosures), `TextBlocks` (headings, lists and paragraphs from content text, for policies), `useCollectionProducts` (a collection card's first products) and `useMenuGroups` (the menu's items that have children). `SearchField` goes to the Search page by itself when given no `onSearch`. Each is unstyled and takes the theme's classes; no theme has to change.
