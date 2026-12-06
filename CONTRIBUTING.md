# Contributing to DripFunnel

Thanks for helping build the open source alternative to Shopify. Bug reports, docs, fixes and
features are all welcome, from people and from the AI agents they work with.

This page is for contributors outside the DripFunnel team. The team's own process is in
[docs/code/WORKFLOW.md](docs/code/WORKFLOW.md); the parts that apply to you are below.

## Ways to help

- **Report a bug** with the [bug form](https://github.com/dripfunnel/platform/issues/new?template=bug_report.yml).
  Steps to reproduce from a fresh local setup help most.
- **Suggest a feature** with the [feature form](https://github.com/dripfunnel/platform/issues/new?template=feature_request.yml).
- **Fix something**: issues labelled
  [`good first issue`](https://github.com/dripfunnel/platform/labels/good%20first%20issue) and
  [`help wanted`](https://github.com/dripfunnel/platform/labels/help%20wanted) are ready to pick up.
- **Improve the docs**: if a step in [docs/setup/local.md](docs/setup/local.md) didn't work for
  you, a pull request that fixes it is one of the most useful things you can send.

Security problems go to **contact@dripfunnel.com**, never a public issue ([SECURITY.md](SECURITY.md)).

## Before you write code

**Every pull request belongs to an issue.** Comment on the issue to say you're taking it, or
open one first. For anything bigger than a small fix, wait for a maintainer to agree on the scope
in the issue: `docs/` is the specification, so a change that the docs don't describe yet starts
as a conversation, not a pull request.

Then read only what your change touches:

1. [docs/README.md](docs/README.md), the map of the specification.
2. [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/USERS-AND-DOMAINS.md](docs/USERS-AND-DOMAINS.md).
   They win wherever another document disagrees.
3. The row of the "Read first" table in [AGENTS.md](AGENTS.md) for the area you're changing.
4. For any screen, its prototype in [`designs/`](designs/design.md). The prototype decides
   behaviour, `docs/` decides scope and rules.

## Set up

You need Node 22+, pnpm (`corepack enable`) and PostgreSQL 18. No Docker, no cloud account and no
secrets: every outside service has a local stand-in.

```bash
# Fork dripfunnel/platform on GitHub first
git clone https://github.com/<you>/platform.git dripfunnel && cd dripfunnel
git remote add upstream https://github.com/dripfunnel/platform.git
git switch dev                                  # pull requests go into dev

createuser -s dripfunnel_dev && createdb -O dripfunnel_dev dripfunnel
psql -d dripfunnel -c "alter user dripfunnel_dev with password 'dripfunnel_dev'"
cp apps/api/.env.example apps/api/.env.local    # set your own CREDENTIALS_KEK: openssl rand -base64 32

pnpm setup:local                                # install, check, migrate, seed
pnpm dev                                        # the API Worker and the three web apps
```

Sample users, signing in, merchant portals on `*.localhost`, the AI studio, the mobile apps and
troubleshooting are all in [docs/setup/local.md](docs/setup/local.md). Leave
[dev.md](docs/setup/dev.md) and [prod.md](docs/setup/prod.md) alone: they set up DripFunnel's
own environments.

## Make the change

- **Branch from `dev`**, with any name you like (e.g. `123-cart-total`).
- **Keep it to the issue.** One issue, one pull request. Something else you notice goes in a new
  issue, not this diff.
- **Follow [AGENTS.md](AGENTS.md)**. The rules reviewers check most:
  - Tenant data only through `apps/api/src/db/scoped` with a `TenantContext`; never trust a
    store, seller or partner id sent by the client.
  - Authorise on the server; hiding a button is not access control.
  - Money is integer minor units with a currency. Timestamps are UTC.
  - No hard-coded user-facing text: messages per locale, formatting through `Intl`.
  - TypeScript strict: no `any`, no `@ts-ignore`, zod at every trust boundary.
  - Comments say *why* in one or two lines, citing a doc rather than restating it.
- **Write tests with the code.** API tests run against your local Postgres, never mocks of our
  own data layer.
- **Update the docs in the same pull request** when your change makes one wrong
  ([docs/README.md §6](docs/README.md)).
- **A GraphQL change** regenerates the schema files: `pnpm --filter ./apps/api schema`.
- **A change to `packages/storefront-core`** adds a changeset: `pnpm changeset`
  ([docs/code/ARCHITECTURE.md §5](docs/code/ARCHITECTURE.md) says which bump).

### Working with an AI agent

The repo is written for agents as much as people. Claude Code reads [CLAUDE.md](CLAUDE.md), and
other agents read [AGENTS.md](AGENTS.md). Point your agent at the issue and let it follow them.
Two things are for the DripFunnel team only, and your agent should skip them: the `create-card`
skill and [docs/code/GITHUB-MCP.md](docs/code/GITHUB-MCP.md) (both need the team's project board).
You're responsible for what your agent writes, as you would be for your own code.

## Check it

```bash
pnpm turbo run build typecheck lint test
```

All four must pass before you open the pull request. Turborepo runs only what your change touches.

## Open the pull request

- **Into `dev`**, never `main`.
- **Title: `#<issue> what the change does`**, e.g. `#123 Fix the cart total when an offer expires`.
  The title becomes the commit on `dev` when it's squashed, so it's the one name CI checks. Your
  branch name and commit messages are up to you.
- **Fill in the template**: what and why, `Closes #<issue>`, the docs you followed, the commands
  you ran and their results, screenshots for UI changes, and any risks.

What happens next:

1. **A maintainer approves the first CI run** if this is your first contribution here: GitHub
   holds a newcomer's workflows until someone has read the diff.
2. **CI runs the gates** (build, typecheck, lint, test against Postgres 18), then the title check,
   and the changeset check for storefront-core changes. The team's Claude review is skipped for
   pull requests from forks, because it needs a secret forks don't get.
3. **A maintainer reviews**, and the pull request is squash-merged into `dev` once it's approved and green.

## Licence of contributions

DripFunnel is [MIT licensed](LICENSE). By opening a pull request you agree that your contribution
is licensed under the same MIT licence, and that it's yours to give. There's no CLA to sign.

## Code of Conduct

Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md). Report problems to
contact@dripfunnel.com.
