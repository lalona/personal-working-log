# Personal Working Log

A small web app, in Spanish, for logging the hours I work for my clients with a short description of what I did (including Jira ticket references). It sends those hours to each client's reviewer by email so they can **approve them in the platform**. My rate is set in USD. The amount is charged in MXN using Banxico's exchange rate for the day, plus 16% IVA.

## Status

Phases 0–5 of `docs/plan.md` are done (setup, domain logic, database, login, settings and clients, logging, filtering and fast entry of hours). See the plan for what's next.

## Run locally

Requires Node 24+, pnpm and Docker Desktop.

```bash
cp .env.example .env     # then fill in BETTER_AUTH_SECRET, OWNER_EMAIL and CRON_SECRET
pnpm install
docker compose up -d     # Postgres + Mailpit (http://localhost:8025)
pnpm db:migrate
pnpm db:seed             # dev data, plus the owner user for OWNER_EMAIL
pnpm dev                 # http://localhost:3000
```

To log in, enter `OWNER_EMAIL` at `/login`. Until email sending arrives (Phase 6), the login link is printed in the `pnpm dev` terminal. Against a database without the seed (production), create the owner once with `pnpm owner:create`.

Checks: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`. E2E: `pnpm exec playwright install chromium` once, then `pnpm test:e2e`.

## Documentation

| Doc | What it holds |
|---|---|
| [docs/requirements.md](docs/requirements.md) | What the app must do: users, features, flows, rules |
| [docs/decisions.md](docs/decisions.md) | Decisions made so far, with date and reason |
| [docs/plan.md](docs/plan.md) | Implementation plan: stack, data model, phases with acceptance criteria |
| [docs/ideas.md](docs/ideas.md) | Suggested extra features, each accepted, for later or dropped |
| [docs/open-questions.md](docs/open-questions.md) | Remaining questions, each with the default the plan uses |
| [CLAUDE.md](CLAUDE.md) | Working rules for Claude Code |

## How we work on these docs

- When a question gets answered, move it from `open-questions.md` into `decisions.md` and update `requirements.md` if needed.
- When an idea gets accepted, change its status in `ideas.md` and add it to `requirements.md` and `plan.md`.
- `requirements.md` is the source of truth. Anything that isn't there won't be built.
