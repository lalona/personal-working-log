# Personal Working Log

A small web app, in Spanish, for logging the hours I work for my clients with a short description of what I did (including Jira ticket references). It sends those hours to each client's reviewer by email so they can **approve them in the platform**. My rate is set in USD. The amount is charged in MXN using Banxico's exchange rate for the day, plus 16% IVA.

## Status

Phases 0–13 of `docs/plan.md` are done (setup, domain logic, database, login, settings and clients, logging, filtering and fast entry of hours, email, exchange rate, reports, approval page, changes requested and new revisions, automatic reminders, end-to-end tests and polish, production deployment). Production: https://personal-working-log.vercel.app. See the plan for what's next.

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

## Deploy

Production runs on **Vercel** (project `personal-working-log`, https://personal-working-log.vercel.app, the app and the daily cron job) with a **Neon** Postgres database (project `my-personal-log`, branch `production`). Once the GitHub repo is connected to the Vercel project, Vercel deploys `main` on every merge. To deploy by hand from this folder: `vercel deploy --prod` (the Vercel CLI, signed in). `.vercelignore` keeps the local `.env*` files out of the upload: unlike Git, the CLI doesn't read `.gitignore`.

### Environment variables in Vercel

Set these in the Vercel project under **Settings → Environment Variables**, for **Production** only, so nothing but production touches the real database or sends real email. Vercel deploys only `main`: `git.deploymentEnabled` in `vercel.json` turns off deployments of other branches, which CI tests instead. Mark the secrets as **Secret**. With the CLI: `vercel env add NAME production --sensitive` reads the value from stdin.

| Variable | Production value |
|---|---|
| `DATABASE_URL` | Neon's **pooled** connection string (host contains `-pooler`), with `?sslmode=require` |
| `APP_URL` | The production address, e.g. `https://<project>.vercel.app` (no trailing slash). Links in emails use it |
| `BETTER_AUTH_SECRET` | A new random string of at least 32 characters, different from the local one |
| `OWNER_EMAIL` | The owner's email (the only account that can log in) |
| `MAIL_TRANSPORT` | `smtp` |
| `GMAIL_USER`, `GMAIL_APP_PASSWORD` | The Gmail account that sends the emails, and its app password |
| `FX_PROVIDER` | `banxico` |
| `BANXICO_TOKEN` | The Banxico SIE token |
| `CRON_SECRET` | A random string of at least 16 characters |

A variable only reaches deployments made after it's saved: after changing one, redeploy (**Deployments → ⋯ → Redeploy**).

### Database: migrations and the owner user

`.env` always points at the local Docker database. Production commands read the Neon connection string from a separate, git-ignored file, `.env.production.local`:

```bash
# .env.production.local: Neon's direct connection string (host without -pooler)
DATABASE_URL=postgresql://...neon.tech/neondb?sslmode=require
```

```bash
pnpm prod migrate        # apply new migrations to production
pnpm prod owner:create   # create the owner user (once per database; safe to repeat)
```

Each command shows the production host, then asks you to type `yes`. Run `pnpm prod migrate` **before** merging a PR that adds a migration (`src/db/migrations`), so the new code never runs against an old schema. For that to be safe, write migrations that only add (new tables, new columns with defaults), so the version still running keeps working.

### After a deploy

- **Cron job:** Vercel → project → **Settings → Cron Jobs** lists `/api/cron/reminders` at `0 15 * * *`. **Run** starts it by hand. Its log shows `{"sent":…,"failed":…}`. From this laptop: `vercel crons ls` lists it, and `.env.production.local` keeps the production `CRON_SECRET` as `PRODUCTION_CRON_SECRET`, to call the route directly.
- **Login:** open `APP_URL`, enter `OWNER_EMAIL`, and use the link that arrives.

### Rotating secrets

- **Gmail app password:** at https://myaccount.google.com/apppasswords, create a new app password, put it in Vercel as `GMAIL_APP_PASSWORD` and redeploy. Check that email still works (log in, or **Reenviar correo** on a pending report), then delete the old app password in Google. Update your local `.env` too if you use `MAIL_TRANSPORT=smtp` there. Changing the Google account password revokes every app password, so do this afterwards as well.
- **Banxico token:** request a new token at https://www.banxico.org.mx/SieAPIRest/service/v1/token, put it in Vercel as `BANXICO_TOKEN` and redeploy. Check it locally with `pnpm fx:check` (set the new token in `.env` first). The old token keeps working until Banxico disables it.
- **`CRON_SECRET` or `BETTER_AUTH_SECRET`:** replace the value in Vercel and redeploy. A new `BETTER_AUTH_SECRET` signs every device out, so you log in again everywhere.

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
