<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="designs/assets/dripfunnel-logo-inverse.svg">
    <img src="designs/assets/dripfunnel-logo.svg" alt="DripFunnel" width="360">
  </picture>
</p>

<h1 align="center">DripFunnel: the open source alternative to Shopify</h1>

<p align="center">
  <strong>Headless, multi-tenant e-commerce on Cloudflare, with an AI storefront designer, multi-vendor stores and white-label reselling.</strong><br>
  Read every line, run it on your own Cloudflare account, keep your data in your own Postgres.
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-green"></a>
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white">
  <img alt="Runs on Cloudflare Workers" src="https://img.shields.io/badge/runs%20on-Cloudflare%20Workers-f38020?logo=cloudflare&logoColor=white">
  <img alt="PostgreSQL 18" src="https://img.shields.io/badge/PostgreSQL-18-336791?logo=postgresql&logoColor=white">
  <a href="CONTRIBUTING.md"><img alt="PRs welcome" src="https://img.shields.io/badge/PRs-welcome-brightgreen"></a>
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#features">Features</a> ·
  <a href="docs/README.md">Docs</a> ·
  <a href="CONTRIBUTING.md">Contributing</a> ·
  <a href="#licence">Licence</a> ·
  <a href="https://dripfunnel.com">Website</a>
</p>

---

DripFunnel is an open source e-commerce platform: a commerce engine, a merchant admin, a
storefront per store, and mobile apps for shoppers and delivery riders. You can run it yourself
or offer it to others under your own brand. One store or many, all on one deployment.

It's built for the people a closed SaaS doesn't serve well: **agencies and resellers** who want to
put their own brand on it, **marketplaces** whose vendors must see only their own products and orders,
and **developers** who want to read, change and extend the code instead of waiting for an app
store to do it.

> ⭐ **If this is useful to you, star the repo.** It helps other people find it.

## Why DripFunnel instead of Shopify?

| | DripFunnel | Shopify |
|---|---|---|
| Source code you can read, change and fork | ✅ All of it, MIT licensed | ❌ Closed |
| Run it on your own infrastructure | ✅ Your Cloudflare account and Postgres | ❌ Shopify's servers only |
| Your data in a database you control | ✅ Plain Postgres you can query | ❌ Through Shopify's APIs |
| Resell it under your own brand (white label) | ✅ Built in: partners, plans, billing, custom domains | ❌ Not offered |
| Vendors who see only their own products and orders | ✅ Built in, with three vendor roles | ⚠️ Through third-party apps |
| Storefront code | ✅ React and Next.js themes, written by an AI designer inside fixed guardrails | Liquid themes |
| Move over from Shopify | ✅ Import Shopify's product and inventory CSVs | n/a |

## Features

**Storefront and AI design**
- An **AI storefront studio**: describe the look you want and the AI writes the store's theme
  code, previews it live and publishes it. It works inside fixed walls: it can change how the store
  looks, never prices, checkout or legal notices.
- **30+ starting themes** by category (fashion, beauty, electronics, food and drink, furniture, books, pets and more).
- Static, fast storefronts served from Cloudflare's edge, on a free address or the merchant's own domain.
- SEO settings, sitemaps, IndexNow, redirects, a blog, and Core Web Vitals tracking.

**Catalogue and selling**
- Products, versions (variants), collections with rule-based filters, size charts, rich product stories, video.
- **Product customisation**: questions before add-to-cart (text, photo or file uploads, choices) with optional extra prices.
- Inventory across warehouses, imports from CSV, Excel or **Shopify**, exports as background jobs.
- Several markets, currencies with exchange rates, translations, taxes.

**Orders, payments and delivery**
- Cart, checkout, guest and signed-in shoppers, orders, fulfilment, returns and refunds, invoices.
- Payments through **Stripe** and **Razorpay**, plus cash on delivery. Gift cards.
- Couriers (Shiprocket labels and tracking) or **your own delivery riders**, with dispatch and live tracking.

**Marketing and customers**
- Offers and discount codes, abandoned-cart and wishlist reminders by email and **WhatsApp**.
- Customer records and addresses, exports, sales reports.
- Sign-in codes by WhatsApp, SMS or email, and optional two-factor authentication.

**Mobile apps** (React Native with Expo)
- A **shop app** per store for its customers: browse, search, cart, checkout, orders, live delivery tracking, push.
- A **delivery app** per store for its riders: going online, offers, background location, push.
- A merchant app per partner (set up; screens in progress).

**Multi-tenant platform**
- **Partners** resell the platform under their own brand, domain, email and look, with their own plans and billing.
- **Merchants** run one or more stores. **Vendors** (suppliers) see only their own products, stock and orders.
- An **admin console** for the platform's staff, with an audit log of every change and consented, read-only support access.
- Row-level security in Postgres, so tenant isolation doesn't rely on application code alone.

**For developers**
- GraphQL APIs (Store, Shop, Platform, Admin, Delivery), generated schema files, API keys, webhooks and apps.
- One TypeScript monorepo: the API, three web apps, three mobile apps, the storefront template and its core library.
- Written to work with **AI coding agents**: [AGENTS.md](AGENTS.md) holds the rules and `docs/` is the specification
  an agent can follow from table to API to screen.

## Architecture

```mermaid
flowchart LR
  subgraph Clients
    S[Storefronts<br/>Next.js, static]
    M[Merchant portal]
    P[Partner console]
    A[Admin console]
    Apps[Shop and delivery apps]
  end
  S -- Shop API --> W
  Apps -- Shop / Delivery API --> W
  M -- Store API --> W
  P -- Platform API --> W
  A -- Admin API --> W
  W[API Worker<br/>Cloudflare Workers] --> DB[(Postgres<br/>via Hyperdrive)]
  W --> R2[(R2 files)]
  W --> Q[Queues, Workflows, Cron]
  W --> C[AI studio<br/>Cloudflare Containers]
```

| | |
|---|---|
| **API** | One Cloudflare Worker, GraphQL (Pothos and Yoga), zod at every boundary |
| **Web apps** | Static SPAs on Cloudflare Pages: Vite, React, TanStack Router |
| **Storefronts** | Next.js static builds on R2, served by an edge Worker, on `@dripfunnel/storefront-core` |
| **Data** | PostgreSQL 18 with row-level security, through Cloudflare Hyperdrive; files on R2 |
| **Background work** | Cloudflare Queues, Workflows and Cron Triggers, with a transactional outbox |
| **Mobile** | React Native with Expo |
| **Tooling** | pnpm workspaces, Turborepo, Vitest, ESLint, Changesets |

The full picture is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Quick start

You need **Node 22+**, **pnpm** (`corepack enable`) and **PostgreSQL 18**. No Docker, no
cloud account and no secrets: email, SMS, couriers, DNS and GitHub all have local stand-ins.

```bash
git clone https://github.com/dripfunnel/platform.git dripfunnel && cd dripfunnel
createuser -s dripfunnel_dev && createdb -O dripfunnel_dev dripfunnel
psql -d dripfunnel -c "alter user dripfunnel_dev with password 'dripfunnel_dev'"
cp apps/api/.env.example apps/api/.env.local   # then set CREDENTIALS_KEK: openssl rand -base64 32
pnpm setup:local                               # install, check, migrate and load sample data
pnpm dev                                       # the API and the three web apps
```

The full guide (sample users, merchant portals on `*.localhost`, the AI studio, the mobile
apps and troubleshooting) is [docs/setup/local.md](docs/setup/local.md).

## Repository layout

| Folder | What |
|---|---|
| [`apps/api`](apps/api) | The one Worker: engine, Store, Shop, Platform, Admin and Delivery APIs, webhooks, jobs |
| [`apps/ui/store`](apps/ui/store) | Merchant and vendor portal |
| [`apps/ui/platform`](apps/ui/platform) | Partner console |
| [`apps/ui/admin`](apps/ui/admin) | Admin console for the platform's staff |
| [`apps/ui/shared`](apps/ui/shared) | Code more than one web app uses |
| [`apps/ui/mobile-app`](apps/ui/mobile-app) | The shop, delivery and merchant apps |
| [`apps/sandbox`](apps/sandbox) | The container the AI studio and storefront builds run in |
| [`packages/storefront-core`](packages/storefront-core) | The locked commerce core every storefront runs on |
| [`templates/storefront`](templates/storefront) | The storefront template and its themes |
| [`store-proxy`](store-proxy) | The edge Worker in front of storefronts and partner domains |
| [`docs`](docs/README.md) | The specification, laid out like the code |
| [`designs`](designs/design.md) | Clickable prototypes of every screen, and the style guide |

## Status

DripFunnel is under active development and has not reached 1.0. The merchant portal,
partner and admin consoles, storefronts, AI studio, and the shop and delivery apps work end to
end. APIs and the database schema can still change between releases.

## Contributing

Contributions are welcome: bug reports, docs, fixes and features. Start with
[CONTRIBUTING.md](CONTRIBUTING.md). Issues labelled
[`good first issue`](https://github.com/dripfunnel/platform/labels/good%20first%20issue) are a
good place to begin. Please follow the [Code of Conduct](CODE_OF_CONDUCT.md), and report
security problems privately as [SECURITY.md](SECURITY.md) describes.

## Licence

DripFunnel is [MIT licensed](LICENSE), all of it: the engine, the APIs, the web and mobile apps,
the storefront template and `storefront-core`. Use it for anything, commercial use included: run
your own store, host it for clients, resell it under your brand, or build it into your own product.
Keep the copyright notice and the licence text with your copies.

### FAQ

**Is DripFunnel really open source?** Yes. MIT is an
[OSI-approved](https://opensource.org/license/mit) open source licence, with no
non-commercial clause, no "open core" and no paid edition hiding features.

**Can I contribute?** Yes, see [CONTRIBUTING.md](CONTRIBUTING.md). There's no CLA to sign:
your contribution comes in under the same MIT licence it goes out under.

**Do I need DripFunnel's servers?** No. Everything runs on your own Cloudflare account and
your own Postgres.

---

<sub>Shopify is a trademark of Shopify Inc. DripFunnel is not affiliated with or endorsed by
Shopify. The DripFunnel name and logo are not covered by the MIT licence.
Copyright 2026 Softobotics.</sub>
