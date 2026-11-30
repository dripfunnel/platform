---
'@dripfunnel/storefront-core': minor
---

The consent banner and Cookie settings show only once a tracker has started on the page: `createAnalytics` with at least one provider, or `reportVitals`. A store that runs none (every store today) no longer asks shoppers about cookies it never sets, live or in preview. Both stay placed, closed, so themes need no change; once a tracker starts, they ask as before.
