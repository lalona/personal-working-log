# CLAUDE.md

Personal Working Log: a single-owner web app, in Spanish, for logging work hours per client (with Jira keys) and emailing batches ("reports") to each client's reviewer, who approves them through a secret link. The rate is in USD. The charge is in MXN at Banxico's FIX rate, plus IVA.

## Read first

1. `docs/requirements.md`: what to build (source of truth)
2. `docs/decisions.md`: decisions already made. Don't reopen them without asking the owner
3. `docs/plan.md`: the phases to follow, in order

## How to work

- Follow `docs/plan.md` phase by phase. Use one branch per phase (`phase-N-short-name`) and a PR into `main`.
- Tick the plan's checkboxes as tasks are done, in the same PR.
- Before calling a phase done, run `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build`. All of them must pass.
- Don't add features that aren't in `docs/requirements.md`. Ideas marked "Later" in `docs/ideas.md` are out of scope.
- If something is unclear, **ask the owner**. Record any new decision in `docs/decisions.md`, and update `docs/requirements.md` if it changes behaviour.

## Code rules

- **Code, identifiers and the database are in English. All UI text is in Spanish** and lives in `src/messages/es.json`. Email texts also exist in `en.json`. Never hard-code UI strings.
- **Money:** always use `src/domain/money.ts` (decimal.js, ROUND_HALF_UP). Never use JS `number` arithmetic for money. The database uses `numeric`.
- **Durations** are integer minutes, always a multiple of 15, minimum 15. Rounding lives in `src/domain/duration.ts`.
- **Dates:** `work_date` is a calendar date with no time of day. Work out "today" in the owner's time zone (from settings).
- **Jira keys** are rendered through `toSegments()` in `src/domain/jira.ts`. Never build HTML strings from user text.
- **Business rules** (locking, report status changes, decisions) live in `src/server/*` and run inside DB transactions. The UI only hides buttons. The server enforces the rules.
- Keep `src/domain/` pure (no I/O), with unit tests for every function.
- Secrets live only in `.env` / Vercel. Never commit them. Keep `.env.example` up to date.

## Commands (available after Phase 0)

```bash
docker compose up -d     # Postgres + Mailpit (http://localhost:8025)
pnpm dev                 # app on http://localhost:3000
pnpm db:migrate          # apply migrations
pnpm db:seed             # dev data
pnpm lint && pnpm typecheck && pnpm test && pnpm build
pnpm test:e2e            # Playwright
```
