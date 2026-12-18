# Implementation plan

> Status: **ready to start** (written 2026-12-13)
> Source of truth: [requirements.md](requirements.md) and [decisions.md](decisions.md). If this plan and the requirements disagree, **the requirements win**. Stop and ask the owner.

## How to use this plan (for Claude Code)

1. Read `docs/requirements.md` and `docs/decisions.md` before starting any phase.
2. Do the phases **in order**. Each phase gets its own branch (`phase-N-short-name`) and a pull request into `main`.
3. Tick the checkboxes in this file as tasks are completed, in the same PR.
4. A phase is **done** only when:
   - `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build` pass, and CI is green
   - Every acceptance criterion of the phase has been checked
   - New decisions, if any, have been added to `docs/decisions.md`
5. Don't build anything that isn't in the requirements. Ideas marked **Later** in `ideas.md` are out of scope.
6. If something is ambiguous, ask the owner. Don't guess on money, dates or approval rules.

### Defaults adopted from open questions

These come from [open-questions.md](open-questions.md). The owner can still change them.

| Topic | Default used in this plan |
|---|---|
| When the exchange rate is fixed | When the report is sent (D13) |
| What the reviewer sees | Both USD (rate, subtotal) and MXN (conversion, IVA, total) |
| After "changes requested" | Edit and resend as a new revision with a new link and a new exchange rate |
| Reviewer changing their mind | Not allowed. The decision is final |
| Link expiry | None. The link turns read-only after a decision, and cancelling the report disables it |
| Projects inside a client | None in v1 |
| Database | Neon (Postgres) |
| Link opened tracking | Record the first time the approval link is opened (not counting the owner) |
| Reminders | One automatic reminder after 3 days |
| Sign-in length | 90 days per device, renewed with use |
| Hours per ticket when an entry mentions several tickets | The entry's time is split evenly between its tickets, in whole minutes (D17) |

---

## Before you start: owner setup

Only the owner can do these. Each one is needed by the phase in brackets.

- [x] **Google account:** turn on 2-Step Verification, then create an **app password** named `personal-working-log`. Keep the 16 characters for `GMAIL_APP_PASSWORD`. *(Phase 6)*
- [x] **Banxico token:** request a free query token at <https://www.banxico.org.mx/SieAPIRest/service/v1/token>, for `BANXICO_TOKEN`. *(Phase 7)*
- [x] **Neon:** free account and project created ("Just Postgres", no extra Neon features). Project `twilight-dust-72806791`, organization `org-royal-sunset-25395637`. *(Phase 13)*
- [x] **Vercel:** free (Hobby) account created, user `sebastianxiro-1220`. *(Phase 13)*
- [x] **Docker Desktop** installed on the owner's Windows laptop (WSL 2). *(Phase 0)*

The owner keeps the secrets (Gmail app password, Banxico token). Claude Code asks for them when a phase needs them and writes them only to the local `.env`, which is never committed.

### Agent setup prompts from Neon and Vercel

Run these **in Claude Code on the owner's laptop**, not in a cloud session, because both need a browser sign-in by the owner.

- **Vercel** (any time, ideally before Phase 13): *"Set up Vercel for me. Fetch https://vercel.com/get-started.md?user=sebastianxiro-1220 and follow it."* This installs the Vercel CLI, signs in, and connects Vercel's tools to Claude Code. It doesn't create or deploy a project.
- **Neon** (at the start of Phase 13, from the repo root): *"Set up Neon for this app by following https://neon.com/get-started/prompt.md. Link it to my Neon project twilight-dust-72806791 in organization org-royal-sunset-25395637. Use your own agent id."*
  - ⚠️ `neon init` writes the **production** database credentials into `.env`. Local development must keep using the Docker database, so afterwards move the Neon URL out of `DATABASE_URL` in `.env` (into Vercel's environment variables, or a variable used only for running production migrations). Restore the local Docker URL, and confirm with the owner before running anything against production.
  - It may also add a `neon.ts` file and `@neon/*` packages. Keep them only if they don't conflict with `src/env.ts` and the Drizzle setup. Otherwise run it with `--no-config`.

---

## Tech stack

Use the **latest stable version** of each package at the time of implementation, and check its current docs instead of relying on memory.

| Area | Choice | Why / notes |
|---|---|---|
| Framework | **Next.js** (App Router), **TypeScript** in strict mode | D4. Server Components + Server Actions, no separate API layer |
| Package manager | **pnpm** | |
| UI | **Tailwind CSS** + **shadcn/ui**, lucide icons | Fast to build, accessible, good on mobile |
| Validation | **zod** | Every server action validates its input |
| Database | **PostgreSQL**: Docker locally, **Neon** in production | D4, Q10 |
| ORM / migrations | **Drizzle ORM** + drizzle-kit | Typed SQL, simple migrations. Postgres `numeric` columns come back as strings, which suits exact money math |
| Auth | **Better Auth** with the **magic link** plugin and the Drizzle adapter | D7. It has session listing and revoking (with user agent) built in, for the devices page. The Better Auth team now maintains Auth.js and recommends Better Auth for new projects |
| Email sending | **Nodemailer**: Gmail SMTP in production, **Mailpit** locally | D5, D15. Behind a small `Mailer` interface |
| Email templates | **React Email** | One component renders the email and the in-app preview |
| i18n | **next-intl**, without locale routing | UI in `es-MX`. Email texts in `es` and `en` |
| Money math | **decimal.js** (ROUND_HALF_UP) | Never use JS floats for money |
| Dates | **date-fns** + **@date-fns/tz** | "Today" is worked out in the owner's time zone |
| Unit/integration tests | **Vitest** | Integration tests use a real Postgres test database |
| E2E tests | **Playwright** | Main flows only |
| Lint/format | ESLint + Prettier | |
| CI | GitHub Actions | lint, typecheck, test, build |
| Hosting | **Vercel** (Hobby) + **Vercel Cron**, once a day | The Hobby plan allows one run per day, with up to an hour of delay. That's fine for reminders |

### Environment variables

Validated at startup with zod in `src/env.ts`. Documented in `.env.example`. Never committed.

| Variable | Example / purpose |
|---|---|
| `DATABASE_URL` | Postgres connection string (Neon pooled URL in production) |
| `APP_URL` | `http://localhost:3000` / `https://<project>.vercel.app`. Used to build links in emails |
| `BETTER_AUTH_SECRET` | Long random string |
| `OWNER_EMAIL` | The only email allowed to log in |
| `MAIL_TRANSPORT` | `smtp` (Gmail), `mailpit` (local) or `console` (tests) |
| `GMAIL_USER` | Your personal Gmail address (the sender) |
| `GMAIL_APP_PASSWORD` | The 16-character app password |
| `FX_PROVIDER` | `banxico`, or `fake` for local development and E2E |
| `BANXICO_TOKEN` | Banxico SIE query token |
| `CRON_SECRET` | Random string. Vercel sends it as `Authorization: Bearer …` to the cron route |

---

## Architecture

### Folder structure

```
src/
  app/
    login/                      # public: magic link form
    (app)/                      # requires the owner's session
      layout.tsx                # nav: Horas · Reportes · Clientes · Ajustes
      page.tsx                  # redirects to /horas
      horas/                    # time entries
      clientes/                 # clients
      reportes/                 # reports (list, new, detail, preview)
      ajustes/                  # settings + devices
    r/[token]/                  # public approval page (reviewer)
    api/auth/[...all]/route.ts  # Better Auth handler
    api/cron/reminders/route.ts # daily job
  domain/                       # PURE logic, no I/O, fully unit tested
    duration.ts  money.ts  jira.ts  format.ts  entry-status.ts
  db/
    schema.ts  client.ts  seed.ts  migrations/
  server/                       # services used by server actions (DB + rules)
    clients.ts  entries.ts  reports.ts  approvals.ts  reminders.ts  settings.ts
  lib/
    auth.ts  auth-client.ts  tokens.ts
    mailer/  (index.ts interface, smtp.ts, console.ts)
    fx/      (index.ts interface, banxico.ts, fake.ts)
  emails/                       # React Email templates
  messages/  es.json  en.json
  env.ts
tests/  unit/  integration/  e2e/
```

URLs are in Spanish because they're user-facing. Code, file names and database names are in English. **No UI text is hard-coded.** Everything goes through `messages/es.json`.

### Data model

```mermaid
erDiagram
    clients ||--o{ time_entries : has
    clients ||--o{ reports : has
    reports ||--o{ time_entries : "groups (report_id)"
    reports ||--|{ report_revisions : "has versions"
    report_revisions ||--|{ report_revision_items : "snapshot of entries"
    report_revisions ||--o{ email_log : "emails sent"
```

Better Auth adds its own tables (`user`, `session`, `account`, `verification`). Generate them with its CLI for Drizzle.

**settings** (a single row)
- `owner_name`, `default_iva_percent` numeric(5,2) default 16.00, `reminder_after_days` int default 3, `timezone` text default `America/Denver`, `updated_at`

**clients**
- `id` uuid, `name`, `reviewer_name`, `reviewer_email`
- `rate_usd` numeric(10,2) > 0, `iva_percent` numeric(5,2) between 0 and 100
- `email_language` enum `es|en` default `es`
- `jira_base_url` text null (https only, no trailing slash)
- `archived_at` timestamptz null, `created_at`, `updated_at`

**time_entries**
- `id`, `client_id` → clients
- `work_date` **date** (no time of day)
- `minutes` int, with **CHECK minutes >= 15 AND minutes % 15 = 0**
- `start_time` time null, `end_time` time null (only when entered by start/end)
- `description` text not null
- `report_id` → reports, null (null means unsent and not in any report)
- `created_at`, `updated_at`. Indexes on `(client_id, work_date)` and `(report_id)`

**reports**
- `id`, `client_id`, `status` enum `draft|sent|approved|changes_requested|cancelled`
- `current_revision` int default 0 (0 while it's a draft), `created_at`, `updated_at`

**report_revisions**: one row per send. Holds everything the reviewer saw.
- `id`, `report_id`, `revision` int (1, 2, …), unique `(report_id, revision)`
- `token` text **unique**: 32 random bytes, base64url
- Snapshots: `client_name`, `reviewer_name`, `reviewer_email`, `email_language`, `jira_base_url`
- Money: `rate_usd` numeric(10,2), `iva_percent` numeric(5,2), `fx_rate` numeric(10,4), `fx_date` date, `fx_source` enum `banxico|manual`
- Totals: `total_minutes` int, `subtotal_usd` numeric(12,2), `subtotal_mxn` numeric(14,2), `iva_mxn` numeric(14,2), `total_mxn` numeric(14,2)
- `period_start` date, `period_end` date
- `status` enum `sent|approved|changes_requested|cancelled`
- `sent_at`, `email_sent_ok` bool, `first_opened_at` null, `reminders_sent` int default 0, `last_reminder_at` null
- Decision: `decided_at`, `decision_by_name`, `decision_comment`, `decision_ip`, `decision_user_agent`

**report_revision_items**: snapshot of each entry at send time, so old revisions never change
- `id`, `revision_id`, `time_entry_id`, `work_date`, `minutes`, `description`, `position`

**email_log**
- `id`, `kind` enum `magic_link|report|reminder|owner_decision`, `revision_id` null, `to`, `subject`, `status` enum `sent|failed`, `error` text null, `created_at`

### Key rules (enforced in `src/server/*`, inside DB transactions)

- An entry can be edited or deleted only if `report_id` is null, or its report is `draft` or `changes_requested`.
- An entry can be added to a report only if it has the same client and `report_id` is null.
- **Entry status** is derived (`domain/entry-status.ts`): no report or draft report → *Sin enviar*. sent → *Pendiente*. approved → *Aprobada*. changes_requested → *Cambios solicitados*.
- A decision is saved with a conditional update (`… WHERE id = ? AND status = 'sent'`), so a double click or two tabs can never make two decisions.
- An approval link is **valid** only if its revision is the report's `current_revision` and the report isn't cancelled.

---

## Phases

Size: **S** = a few hours, **M** = about a day, **L** = more than a day.

### Phase 0: Project setup (S)

- [x] Scaffold Next.js with TypeScript, App Router, `src/` dir, ESLint and Tailwind, using pnpm
- [x] Turn on TypeScript strict mode, add the `@/` path alias, add Prettier
- [x] Initialize shadcn/ui and add the base components: button, input, textarea, select, dialog/sheet, table, badge, card, form, dropdown-menu, sonner (toasts), tabs (the current shadcn style has no `form` component: forms use `field` + `label`)
- [x] Set up next-intl with `es` as the only UI locale, `messages/es.json`, and `messages/en.json` for email texts
- [x] `src/env.ts`: validate every variable from the table above with zod, and write `.env.example`
- [x] `docker-compose.yml` with **Postgres** and **Mailpit** (SMTP on 1025, web UI on 8025)
- [x] Vitest config (unit + integration), Playwright config
- [x] Scripts: `dev`, `build`, `lint`, `typecheck`, `test`, `test:e2e`, `db:generate`, `db:migrate`, `db:seed`
- [x] GitHub Actions CI: install, lint, typecheck, unit tests, build
- [x] App shell in Spanish: top nav on desktop, bottom nav on mobile (Horas · Reportes · Clientes · Ajustes), empty pages

**Acceptance:** `docker compose up -d && pnpm dev` shows the Spanish shell on desktop and phone sizes. All scripts pass. CI is green.

### Phase 1: Domain logic, pure functions (M)

Everything here is pure TypeScript with no I/O, and has full unit tests.

- [x] `duration.ts`
  - `roundToQuarter(minutes)`: nearest 15 minutes. A remainder of 0–7 rounds down and 8–14 rounds up. **Minimum 15.**
  - `minutesBetween(start, end)`: `"09:00"`, `"10:08"` → 68. Error if end ≤ start
  - `formatDuration(75)` → `"1 h 15 min"`, `45` → `"45 min"`, `120` → `"2 h"`
  - `toDecimalHours(735)` → `"12.25"`
- [x] `money.ts`: `calculateTotals({ totalMinutes, rateUsd, fxRate, ivaPercent })` returns `{ hours, subtotalUsd, subtotalMxn, ivaMxn, totalMxn }` as decimal strings. Every step is rounded to 2 decimals, ROUND_HALF_UP, in the order of requirements §4.5
- [x] `jira.ts`
  - `extractJiraKeys(text)`: regex `\b[A-Z][A-Z0-9_]+-[1-9]\d*\b`. Unique, in order of first appearance
  - `toSegments(text, jiraBaseUrl?)` returns `[{type:'text', value}, {type:'jira', key, url?}]`. Both the UI and emails render these segments, so there's **no raw HTML** and no injection risk
  - `minutesPerTicket(items)`: an entry with N keys gives `minutes / N` to each, in whole minutes (leftover minutes go one each to the first keys, so it always adds up). Entries without keys go under *Sin ticket*. Sorted by minutes, descending
- [x] `format.ts`: `formatMXN("10511.42")` → `"$10,511.42 MXN"`, `formatUSD("490")` → `"USD 490.00"`, `formatDate` (es-MX `13/12/2026`, en `Dec 13, 2026`), `formatFx("18.493")` → `"18.4930"`
- [x] `entry-status.ts`: derive the entry status from the report status
- [x] `lib/tokens.ts`: `generateToken()` (32 bytes from `crypto.randomBytes`, base64url)

**Acceptance:** tests include at least:
- Rounding: 1 h 07 → 60, 1 h 08 → 75, 5 min → 15, 22 → 15, 23 → 30
- The totals example in requirements §4.5: 735 min × USD 40 × 18.4930 × 16% gives 490.00 / 9,061.57 / 1,449.85 / 10,511.42
- Jira: matches `ABC-123` and `A1_B-9`. Doesn't match `abc-123`, `ABC-0` or `ABC123`. Works next to punctuation and inside parentheses
- Splitting by ticket with 1, 2 and 0 keys

### Phase 2: Database (M)

- [x] Drizzle schema for every table in the data model (Better Auth tables generated with its CLI)
- [x] CHECK constraints: minutes, rate > 0, IVA between 0 and 100
- [x] First migration, plus `db:migrate` working on an empty database
- [x] `db/client.ts`: a single Postgres driver that works both locally and with Neon's pooled URL
- [x] `db/seed.ts` (dev only): settings row, 2 clients (one with a Jira URL, one without), about 20 entries over the last 2 weeks
- [x] Integration test helper: separate test database, migrate once, truncate between tests

**Acceptance:** a fresh `db:migrate` + `db:seed` works. Inserting 10 minutes or 20 minutes fails at the database level.

### Phase 3: Login and devices (M)

- [x] Better Auth configuration:
  - Magic link plugin: link valid for **15 minutes**, single use, `disableSignUp: true`
  - Session: `expiresIn` **90 days**, `updateAge` **1 day**, so each device stays signed in and the 90 days restart with use
  - Rate limiting on the magic link endpoint
- [x] Owner bootstrap: the seed (and a `pnpm owner:create` script for production) creates the user for `OWNER_EMAIL`
- [x] `sendMagicLink` sends only if the email equals `OWNER_EMAIL`. For any other email it does nothing but shows the same "check your email" message, so it doesn't reveal who the owner is
- [x] Spanish magic link email (sent through the Mailer, which arrives in Phase 6. Until then, use the console transport)
- [x] `/login`: email field → "Te enviamos un enlace a tu correo"
- [x] Guard: everything under `(app)` requires a session, otherwise redirect to `/login`. Public routes are `/login`, `/r/*`, `/api/auth/*` and `/api/cron/*` (the cron route has its own secret)
- [x] **Ajustes → Dispositivos:** list sessions with a readable device name from the user agent ("Safari en iPhone", "Chrome en macOS"), the last activity date, and a *Este dispositivo* badge. Buttons: **Cerrar sesión** per device and **Cerrar sesión en los demás dispositivos**

**Acceptance:** the owner can log in on two browsers and both stay signed in. Signing one out from the other works. An expired or used link shows a clear Spanish message. A non-owner email never gets a link.

### Phase 4: Settings and clients (S)

- [x] **Ajustes:** owner name, default IVA %, reminder days, time zone. Shows the sending Gmail address and `OWNER_EMAIL` as read-only
- [x] **Clientes:** list with *Activos / Archivados* tabs. Create and edit form with every client field and zod validation: valid email, rate > 0, IVA 0–100, https-only Jira URL with the trailing slash trimmed. New clients get the default IVA %
- [x] Archive / unarchive. Archived clients don't appear in the entry form

**Acceptance:** all validation errors show in Spanish. Editing a client's rate doesn't change anything already sent (verified in Phase 8).

### Phase 5: Time entries (L)

Ships as three PRs (D18). Each part ends with lint, typecheck, test and build passing.

#### Phase 5a: Log, edit and delete entries

- [x] **Entry form** (a sheet on mobile, a dialog on desktop):
  - Client (active clients only; remembers the last one used) and date (defaults to *today* in the owner's time zone)
  - **Mode "Duración"** (default): chips **+15 min**, **+30 min**, **+1 h**, a **−15 min** button, and the current total in big text
  - **Mode "Inicio / fin"**: two time inputs with a live preview, e.g. *Tiempo exacto: 1 h 08 min → se registrará 1 h 15 min*
  - Description textarea. Detected Jira keys show as chips below it while typing
- [x] **List (`/horas`):** the last 30 days, grouped by day with a total per day. Status badges, and Jira keys as links (`target="_blank" rel="noreferrer"`)
- [x] Edit and delete are allowed only per the key rules (checked on the server in a transaction, buttons hidden in the UI). An entry in a report keeps its client

**Acceptance:** logging a 15-minute chunk on a phone takes 3 taps plus the description. Start/end rounding matches Phase 1. Locked entries can't be edited, even by calling the server action directly (integration test).

#### Phase 5b: Filters and totals

- [x] Filters for client (archived clients included), date range and status, kept in the URL (`?client=&from=&to=&status=`). Invalid values fall back to the defaults (last 30 days)
- [x] A total for the filtered range (entries, duration and decimal hours)

#### Phase 5c: Fast entry (I9)

- [x] Suggestions while typing, from recent descriptions and Jira keys (last 30 days, same client)
- [x] **Duplicar** action on any entry (locked ones too), which opens the form prefilled with today's date
- [x] **Duplicar las entradas de ayer**, which copies yesterday's entries to today as unsent (after a confirmation; entries of archived clients are skipped)
- [x] A floating **+** button on mobile and the `n` keyboard shortcut on desktop, on every owner page. Desktop also gets a **Nueva entrada** button in the top bar

### Phase 6: Email infrastructure (M)

- [x] `lib/mailer`: an interface `sendMail({ to, subject, html, text, replyTo })` with three transports:
  - `smtp`: Nodemailer with `service: "gmail"`, `GMAIL_USER` and `GMAIL_APP_PASSWORD`
  - `mailpit`: Nodemailer to `localhost:1025`
  - `console`: logs the email and keeps it in memory, for tests
- [x] Every send writes a row to `email_log`, as sent or failed with the error
- [x] React Email templates, each with an HTML and a plain-text version:
  - `MagicLinkEmail` (es)
  - `ReportEmail` (es/en): subject `Horas para revisión: {Cliente} · {periodo} · {total} h` (an English equivalent for `en`), greeting, period, entries table (date · duration · description with Jira links), **hours per ticket (I1)**, amount breakdown (hours, USD rate, subtotal USD, FIX with its date, subtotal MXN, IVA %, IVA, **total MXN**), a **Revisar y aprobar** button
  - `ReminderEmail` (es/en): short and polite, with the same button and the total
  - `OwnerDecisionEmail` (es): approved or changes requested, reviewer name, comment, link to the report
- [x] Descriptions are escaped and line breaks kept. Jira links are rendered from `toSegments`
- [x] Preview of every template with sample data in development (`/dev/emails`), and `pnpm email:test` to send them all to the owner

**Acceptance:** each template looks right in Mailpit at desktop and phone widths, and in Gmail's web and mobile apps (owner checks by sending to themselves once `smtp` is configured). The plain-text versions are readable.

### Phase 7: Exchange rate (S)

- [x] `lib/fx`: an interface `getLatestUsdMxn(): Promise<{ rate: string; date: string }>`
- [x] `banxico.ts`:
  - `GET https://www.banxico.org.mx/SieAPIRest/service/v1/series/SF43718/datos/oportuno` with the header `Bmx-Token: $BANXICO_TOKEN` and `Accept: application/json`
  - Parse `bmx.series[0].datos[0]`: `fecha` is `dd/MM/yyyy` and `dato` is a string like `"18.4930"`
  - Reject non-numeric values such as `"N/E"`. 5-second timeout. Cache the result for 1 hour
  - Typed errors (`FxUnavailableError`) so the UI can offer manual entry
- [x] `fake.ts`: returns a fixed rate, for development and E2E

**Acceptance:** unit tests with a mocked fetch cover success, `N/E`, timeout and malformed JSON. With a real token, a manual check returns the same value as Banxico's FIX page.

### Phase 8: Reports, from creation to sending (L)

- [x] **`/reportes`:** list with status badge, client, period, hours, total MXN, sent date and decision date. Filter by status and client
- [x] **New report:** pick a client to see its unsent entries (all checked by default), with quick ranges (*esta semana*, *semana pasada*, *este mes*, *mes pasado*, custom). Saving creates a **draft** and links the entries
- [x] **Draft:** add or remove entries, or discard (which unlinks the entries)
- [x] **Preview:** renders the real `ReportEmail` with live totals and the current FIX (*Tipo de cambio FIX del 11/12/2026: 18.4930*). If FX fails, show a required manual rate field (4 decimals)
- [x] **Send** (server action):
  1. In a transaction: check that the entries still belong to this draft and to the client. Create revision N+1 with every snapshot, the FX value and source, totals from `calculateTotals`, items and token. Set the report to `sent` and `current_revision = N+1`
  2. After the commit, send the email and record `email_sent_ok`
  3. If the email fails, the report detail shows **"El correo no se envió"** with a **Reintentar envío** button
- [x] **Report detail:** status, totals breakdown, entries, timeline (sent, opened, reminders, decision), email log. Actions:
  - **Reenviar correo / Enviar recordatorio** (pending only): same link, logged
  - **Cancelar reporte** (pending only, with confirmation): report and revision `cancelled`, entries unlinked
  - **Ver como revisor**: opens `/r/[token]` in owner preview mode (see Phase 9)

**Acceptance:**
- An integration test sends a report and checks the stored totals against the §4.5 example
- Changing the client's rate after sending leaves the report unchanged
- Entries of a sent report are locked
- The email arrives in Mailpit with the breakdown and hours per ticket
- Cancelling frees the entries

### Phase 9: Approval page for the reviewer (M)

- [x] `/r/[token]` in the revision's `email_language`:
  - **Pending:** full details (same content as the email), and two actions:
    - **Aprobar**: requires the reviewer's **full name** (at least 3 characters), then confirm (I12)
    - **Solicitar cambios**: requires the name and a **comment**
  - **Decided:** read-only summary of who decided, when, and any comment
  - **Older revision:** *"Este reporte fue actualizado. Usa el enlace del correo más reciente."*
  - **Cancelled or unknown token:** *"Este enlace ya no es válido."* (the same message for both)
- [x] Record `first_opened_at` on the first visit, **unless** the visitor has the owner's session. In that case show an *owner preview* banner with the actions disabled
- [x] The decision server action uses a conditional update (key rules). It saves the name, comment, IP (`x-forwarded-for`) and user agent, updates the report status, and sends the `OwnerDecisionEmail`
- [x] Privacy and security for `/r/*`: `Referrer-Policy: no-referrer` so the token never leaks through Jira links, `noindex`, no owner navigation shown

**Acceptance:** E2E test covering approve and request changes. A double submit makes a single decision. An old, cancelled or random token shows the right message. Opening the page as the owner doesn't set `first_opened_at`.

### Phase 10: Changes requested and new revisions (M)

- [x] When the report is `changes_requested`, its entries are editable again. The report detail shows the reviewer's comment prominently, with an **Editar y reenviar** button
- [x] Add or remove entries (unsent entries of the same client), and edit entries
- [x] **Reenviar** uses the same send flow, creating revision N+1 with a **new token and a new FIX**. The old link then shows the "actualizado" message
- [x] The timeline shows every revision with its totals, decision and comment

**Acceptance:** E2E test: send, request changes, edit an entry, resend, approve. Revision 1 still shows its original entries and amounts.

### Phase 11: Automatic reminders (S)

- [x] `GET /api/cron/reminders`, protected by `Authorization: Bearer $CRON_SECRET`
- [x] Logic: current revisions with status `sent`, `reminders_sent = 0`, `email_sent_ok = true`, and `sent_at` older than `reminder_after_days`. Send `ReminderEmail`, then set `reminders_sent = 1` and `last_reminder_at`. Safe to run twice
- [x] `vercel.json` cron entry once a day, `0 15 * * *` (around 8:00 a.m. in Denver)

**Acceptance:** an integration test with a mocked clock shows that a report sent 2 days ago gets no reminder, one sent 3 days ago gets one, and running the job again sends no duplicate.

### Phase 12: End-to-end tests and polish (M)

- [x] Playwright golden path using `MAIL_TRANSPORT=console` (or the Mailpit API) and `FX_PROVIDER=fake`: log in with the magic link from the captured email, create a client, log entries by duration and by start/end, create and send a report, approve as the reviewer, and see the owner's notification
- [x] Second E2E path: changes requested, then resend, then approve
- [x] Empty states, loading states, Spanish error messages and toasts everywhere
- [x] Accessibility pass: labels, focus, contrast, keyboard use of the entry form
- [x] Mobile check at 375 px: entries, report detail, approval page

**Acceptance:** both E2E paths pass in CI.

### Phase 13: Production deployment (S)

- [x] Neon: run the Neon agent setup prompt (see "Agent setup prompts" at the top), keep local `.env` on Docker, then run migrations against production after confirming with the owner (document the command in the README)
- [x] Vercel: run the Vercel agent setup prompt if not done yet, then import the repo, set every environment variable for production, and set `APP_URL` to the production URL (the free `*.vercel.app` address is fine)
- [x] Create the owner user in production with `pnpm owner:create`
- [x] Check that the cron job appears in the Vercel dashboard
- [x] **Smoke test with the owner:** log in on phone and laptop, create a real client using a second email you own as the reviewer, log entries, send a report, check that the email arrives from your Gmail with the real Banxico FIX, approve it, and check that your notification arrives
- [x] README: how to run locally, how to deploy, how to rotate the Gmail app password and the Banxico token

**Acceptance:** the smoke test passes in production.

### Phase 14: Requirements check (S)

- [x] Go through every section of `requirements.md` and tick it here, linking the test or manual check that proves it:

| Requirement | Proven by |
|---|---|
| ✅ §4.1 Login and remembered devices | Magic link, owner-only, 15-minute single-use links, rate limit, 90 rolling days, device list and sign-out: [integration/auth.test.ts](../tests/integration/auth.test.ts), [unit/user-agent.test.ts](../tests/unit/user-agent.test.ts), [e2e/login.spec.ts](../tests/e2e/login.spec.ts), [e2e/devices.spec.ts](../tests/e2e/devices.spec.ts). Emailed link through Mailpit: [e2e/golden-path.spec.ts](../tests/e2e/golden-path.spec.ts). Manual: smoke test on phone and laptop in production (Phase 13) |
| ✅ §4.2 Clients | Fields, validation, archive and unarchive: [unit/forms.test.ts](../tests/unit/forms.test.ts), [integration/settings-clients.test.ts](../tests/integration/settings-clients.test.ts), [e2e/clients.spec.ts](../tests/e2e/clients.spec.ts). Archived clients refused for entries: [integration/entries.test.ts](../tests/integration/entries.test.ts). Money kept exact: [integration/schema.test.ts](../tests/integration/schema.test.ts) |
| ✅ §4.3 Time entries (chunks, start/end rounding, Jira, fast entry, locking) | Rounding and display: [unit/duration.test.ts](../tests/unit/duration.test.ts), [unit/format.test.ts](../tests/unit/format.test.ts). Chunks in three taps, start/end with the exact time shown, Jira links and the entry's ticket list: [e2e/hours.spec.ts](../tests/e2e/hours.spec.ts). Jira keys: [unit/jira.test.ts](../tests/unit/jira.test.ts). Fast entry: [e2e/fast-entry.spec.ts](../tests/e2e/fast-entry.spec.ts), [unit/suggestions.test.ts](../tests/unit/suggestions.test.ts), `duplicateDay` in [integration/entries.test.ts](../tests/integration/entries.test.ts). Filters and statuses: [unit/entry-filters.test.ts](../tests/unit/entry-filters.test.ts), [unit/entry-status.test.ts](../tests/unit/entry-status.test.ts), [e2e/hours-filters.spec.ts](../tests/e2e/hours-filters.spec.ts). Locking: [integration/entries.test.ts](../tests/integration/entries.test.ts), [integration/report-send.test.ts](../tests/integration/report-send.test.ts). Calendar dates and "today": [unit/dates.test.ts](../tests/unit/dates.test.ts), [integration/schema.test.ts](../tests/integration/schema.test.ts) |
| ✅ §4.4 Reports (snapshot, FIX, manual FX, resend, cancel) | Drafts, quick ranges, one active report per entry: [unit/reports.test.ts](../tests/unit/reports.test.ts), [integration/reports.test.ts](../tests/integration/reports.test.ts), [e2e/reports.spec.ts](../tests/e2e/reports.spec.ts). Preview, snapshot, FIX, manual rate, locking, sending once: [integration/report-send.test.ts](../tests/integration/report-send.test.ts), [unit/fx.test.ts](../tests/unit/fx.test.ts), [unit/fx-rate.test.ts](../tests/unit/fx-rate.test.ts). Resend, reminder, cancel: [integration/report-followup.test.ts](../tests/integration/report-followup.test.ts), [e2e/reports.spec.ts](../tests/e2e/reports.spec.ts). Manual: the real Banxico FIX in the production smoke test |
| ✅ §4.5 Amount calculation | The §4.5 example, half-up rounding at each step, no floating-point error: [unit/money.test.ts](../tests/unit/money.test.ts). Saved totals: [integration/report-send.test.ts](../tests/integration/report-send.test.ts). 4 decimals kept: [integration/schema.test.ts](../tests/integration/schema.test.ts) |
| ✅ §4.6 Email to reviewer | Subject, breakdown, hours per ticket, link, es/en, escaping: [unit/emails.test.ts](../tests/unit/emails.test.ts), [integration/report-send.test.ts](../tests/integration/report-send.test.ts). Through Mailpit with both versions: [integration/mailer.test.ts](../tests/integration/mailer.test.ts), [e2e/golden-path.spec.ts](../tests/e2e/golden-path.spec.ts). Manual: arrived from the owner's Gmail in the production smoke test; templates at 375 px on `/dev/emails` |
| ✅ §4.7 Approval page | Language, details, approve with typed name (IP and user agent saved), changes with required comment, read-only after, one decision, invalid link message: [unit/decision.test.ts](../tests/unit/decision.test.ts), [integration/review.test.ts](../tests/integration/review.test.ts), [e2e/review.spec.ts](../tests/e2e/review.spec.ts) |
| ✅ §4.8 Reminders | Automatic after the configured days, once, never twice, retried after a failure; protected cron route: [integration/reminders.test.ts](../tests/integration/reminders.test.ts). By hand: [integration/report-followup.test.ts](../tests/integration/report-followup.test.ts). Email history: [unit/timeline.test.ts](../tests/unit/timeline.test.ts). Manual: cron listed in Vercel (Phase 13) |
| ✅ §4.9 Owner notifications | Email to the owner with name and comment: [integration/review.test.ts](../tests/integration/review.test.ts), [unit/emails.test.ts](../tests/unit/emails.test.ts), read from Mailpit in [e2e/golden-path.spec.ts](../tests/e2e/golden-path.spec.ts). Manual: arrived in the production smoke test |
| ✅ §4.10 Changes requested → new revision | Editable again, revision 2 with a new token and rate, revision 1 intact, old link says it was updated: [integration/revisions.test.ts](../tests/integration/revisions.test.ts), [e2e/revisions.spec.ts](../tests/e2e/revisions.spec.ts) |
| ✅ §4.11 Settings | [integration/settings-clients.test.ts](../tests/integration/settings-clients.test.ts), [e2e/clients.spec.ts](../tests/e2e/clients.spec.ts) (settings form), reminder days in [integration/reminders.test.ts](../tests/integration/reminders.test.ts), devices as in §4.1 |
| ✅ §7 Non-functional (exact money, security, mobile, Spanish) | Exact money: [unit/money.test.ts](../tests/unit/money.test.ts). Owner-only pages: [e2e/login.spec.ts](../tests/e2e/login.spec.ts), [integration/auth.test.ts](../tests/integration/auth.test.ts). Random tokens: [unit/tokens.test.ts](../tests/unit/tokens.test.ts). One decision per revision: [integration/review.test.ts](../tests/integration/review.test.ts). Secrets validated without echoing them: [unit/env.test.ts](../tests/unit/env.test.ts). Mobile: [e2e/mobile-375.spec.ts](../tests/e2e/mobile-375.spec.ts), three taps in [e2e/hours.spec.ts](../tests/e2e/hours.spec.ts). Spanish and translations: [unit/emails.test.ts](../tests/unit/emails.test.ts) (key parity), [e2e/shell.spec.ts](../tests/e2e/shell.spec.ts). Accessibility: [e2e/accessibility.spec.ts](../tests/e2e/accessibility.spec.ts). Banxico SF43718: [unit/fx.test.ts](../tests/unit/fx.test.ts) |

One gap was found and fixed: §4.3 asks for the list of tickets next to each entry. The hours list linked the keys inside the description but didn't list them; it now shows them as chips under it.

---

## Risks and how this plan handles them

| Risk | Handling |
|---|---|
| Gmail rejects the login (app password revoked, 2-Step Verification turned off) | The email log shows the error, and the report shows *Reintentar envío*. The README explains how to create a new app password |
| Emails from a personal Gmail land in spam | Plain, personal-looking emails with a text version and no tracking pixels. Ask each reviewer once to mark the first email as "not spam". Long term, I14 (own domain) |
| Banxico API down or token invalid | Manual exchange rate entry, recorded as `manual` |
| Vercel Hobby cron fires late (within the hour) | Not a problem for a 3-day reminder |
| A forwarded approval link | The reviewer must type their name, and the IP and user agent are saved (I12) |
| Floating-point errors in money | All money math goes through `domain/money.ts` with decimal.js, and the database uses `numeric` |
