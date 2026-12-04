---
'@dripfunnel/storefront-core': patch
---

A store whose theme started before core 3.0.0 now gets four codemods on its cart view when it upgrades (#1914): `page.setQuantity(line.versionId, …)` and `page.remove(line.versionId)` pass `line.lineId`, and each row is keyed by `line.lineId ?? line.versionId`. Since #1903 a cart can hold two lines of one product with other answers, and a cart view that named only the version couldn't change or remove either of them. They sit in the 3.0.0 entry of `coreUpgradeNotes`, where line ids arrived, so a store below 3.0.0 gets them at its next upgrade. A theme that rewrote its cart view passes `line.lineId` itself, as the notes say.

For the 4.0.0 release card: copy the same four codemods (the `#1914` group in the 3.0.0 entry) into the 4.0.0 entry, so a store already on 3.x with the old cart view gets them too. They change nothing on a second run, so a store that passed 3.0.0 after this release isn't changed twice.
