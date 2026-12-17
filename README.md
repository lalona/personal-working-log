# Personal Working Log

A small web app, in Spanish, for logging the hours I work for my clients with a short description of what I did (including Jira ticket references). It sends those hours to each client's reviewer by email so they can **approve them in the platform**. My rate is set in USD. The amount is charged in MXN using Banxico's exchange rate for the day, plus 16% IVA.

## Status

Phases 0–12 of `docs/plan.md` are done (setup, domain logic, database, login, settings and clients, logging, filtering and fast entry of hours, email, exchange rate, reports, approval page, changes requested and new revisions, automatic reminders, end-to-end tests and polish). See the plan for what's next.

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

To log in, enter `OWNER_EMAIL` at `/login`. Where the login link goes depends on `MAIL_TRANSPORT`: Mailpit at http://localhost:8025 (`mailpit`), your inbox through Gmail (`smtp`), or the `pnpm dev` terminal (`console`). Against a database without the seed (production), create the owner once with `pnpm owner:create`.

Emails: every template with sample data is at http://localhost:3000/dev/emails while `pnpm dev` runs. `pnpm email:test` sends them all to `OWNER_EMAIL` through the configured transport, to check them in a real inbox.

Exchange rate: `FX_PROVIDER=fake` returns a fixed 18.4930. `pnpm fx:check` fetches the latest FIX rate from Banxico with `BANXICO_TOKEN` (it ignores `FX_PROVIDER`), to compare with Banxico's page.

Automatic reminders: Vercel Cron calls `GET /api/cron/reminders` once a day (`vercel.json`), sending `Authorization: Bearer $CRON_SECRET`, so set `CRON_SECRET` in Vercel too. To run the job by hand: `curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/reminders`. It answers with how many reminders were sent or failed.

Checks: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`.

E2E: `pnpm exec playwright install chromium` once, then `pnpm test:e2e` with `docker compose up -d` running. It builds the app and runs it with `pnpm start`, as CI does. The app under test always sends its email to Mailpit, whatever `MAIL_TRANSPORT` says, and the tests read the login link, the report email and the owner's notification there. A server already on port 3000 is reused as is, so stop your own `pnpm dev` first. CI runs the same suite on every pull request.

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
