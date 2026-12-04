---
'@dripfunnel/storefront-core': major
---

The customisation modal and the product page's block head a product's questions "Customisation" (`customise.heading`, `[part~=heading]`) when they are more than one plain list of options and a message (#1903): text, photo and file questions, required ones, pick limits and conditions show under that heading, each with its own label. A pick-one question is a dropdown under its label (`select`), "-- Please select --" first and each choice's extra in its text, so the Clear button goes; `customise.clear` and `customise.clearNamed` are replaced by `customise.select`, and a store that worded them in its own catalogue can drop them. A photo or file question shows a dashed square with + to pick one and each added file as its own square with ✕ (`add-file`, `file`, `remove`, `progress`). The modal's confirm button no longer shows white on white in a theme that sets no `--df-sealed-accent`: it is filled with the text colour. On the product page, `AddToCart` and `BuyNow` call `onDone` only when the add worked: the block already says why on its questions, so a theme no longer adds its own "couldn't add" line. A text or photo question's price sits beside its name ("Custom name +₹10.00") rather than in the character count or under the photo; `customise.countWithExtra` goes. `<LineAnswers>` draws each answer as plain blocks under its question rather than a `<dl>`, so a cart line's answer lines up with its question in every theme (the list keeps the theme's class and is a group named "Your choices"). The cart now takes other choices for a product already in it as a line of its own, so `customise.refused.ONE_LINE_PER_VERSION` goes. A product with just the options and the message looks as in 3.5.0.

Major, because a store's look changes (docs/code/ARCHITECTURE.md §5): the release card adds these upgrade notes to
`coreUpgradeNotes` (storefront ARCHITECTURE §7.1), with no codemods.

- No bundled theme has to change: they place `<LineAnswers>` with a class and style none of its inner elements, and word
  none of the removed keys.
- A store's own theme that styles `dl`, `dt` or `dd` inside `[data-df-line-answers]` should style its `div` rows
  instead (each row is a `div` holding the question's `div`, then the answer's).
- A store whose content words `customise.clear`, `customise.clearNamed`, `customise.countWithExtra` or
  `customise.refused.ONE_LINE_PER_VERSION` can drop them; `customise.select` is the dropdown's first entry.
- On the product page, `AddToCart` and `BuyNow` no longer call `onDone(false)` when the block refused the add, so a
  theme's own "couldn't add" line under the button stops showing for it.
- The cart takes other choices for a version it holds as a line of their own, so a theme keys cart lines by `lineId`
  (every bundled theme does).
