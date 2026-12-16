# Decisions log

Newest first. **Decided** means agreed by the owner. **Proposed** means suggested and waiting for confirmation.

| # | Date | Decision | Status | Why |
|---|---|---|---|---|
| D21 | 2026-12-16 | **Fetching the exchange rate:** the rate is kept with Banxico's 4 decimals. A missing value (`N/E`), a timeout, an HTTP error or an unreadable answer all raise `FxUnavailableError`, and the UI offers manual entry. Only successful answers are cached (1 hour), so a retry calls Banxico again. The fake provider returns 18.4930 dated today in Mexico City | Decided | Follows D12. Not caching failures means a short Banxico outage doesn't block sending for an hour |
| D20 | 2026-12-16 | **Email building blocks:** templates use the `react-email` 6 package (the separate `@react-email/*` component packages are deprecated). Plain-text versions are written by hand, not converted from the HTML. Templates are previewed at `/dev/emails` (development only) instead of with the React Email CLI | Decided | The hand-written text stays readable (tables don't convert well). An in-app preview uses the app's own translations and paths |
| D19 | 2026-12-16 | **New entry from anywhere:** the "Nueva entrada" button lives in the top bar (desktop) and as a floating **+** (phones) on every owner page, replacing the button inside `/horas`. From another page it opens `/horas` with the form. The `n` shortcut is ignored while typing or while a dialog or menu is open | Decided | Requirement 4.3 asks for a visible button on every screen. One button per screen size avoids duplicates |
| D18 | 2026-12-16 | **Phase 5 ships as three PRs:** 5a (log, edit and delete entries), 5b (filters and totals), 5c (fast entry helpers, I9). Durations show minutes after hours with two digits (`1 h 08 min`), as in the requirements | Decided | Smaller PRs are easier to review. Each part is usable on its own |
| D17 | 2026-12-16 | **Hours per ticket:** an entry that mentions several tickets splits its time evenly between them, in **whole minutes**. Leftover minutes go one each to the first tickets (15 min over 2 tickets → 8 + 7) | Decided | The per-ticket summary always adds up exactly to the total, with no fractional minutes (answers Q20) |
| D16 | 2026-12-13 | Libraries for the build: **Better Auth** (magic link + device sessions), **Drizzle ORM**, **Neon**, **Nodemailer**, **React Email**, **next-intl**, **decimal.js**, **shadcn/ui**. Details are in [plan.md](plan.md#tech-stack) | Proposed | Each one covers a requirement directly. Better Auth's team now maintains Auth.js and recommends Better Auth for new projects |
| D15 | 2026-12-13 | Emails go out from my **personal** Gmail | Decided | Reviewers recognize me, and their replies land in my inbox |
| D14 | 2026-12-13 | **Tax withholdings (retenciones) are not part of the app.** I handle them myself | Decided | Keeps the app simple. The report shows subtotal, IVA and total only |
| D13 | 2026-12-13 | The exchange rate is fixed on the **day the report is sent** and saved with it. A resend after "changes requested" uses the new day's rate | Proposed | The reviewer approves an exact amount, so it can't change afterwards |
| D12 | 2026-12-13 | The exchange rate is the **latest Banxico FIX** available on the send day (SIE API, series `SF43718`), with manual entry if the API is down. It doesn't need to match the DOF rate the SAT uses | Decided | It's Mexico's official USD→MXN rate and it's free. Payment happens in Mexico, so strict SAT rules don't apply here |
| D11 | 2026-12-13 | Ideas **I1** (hours per ticket), **I5** (reviewer reminder), **I9** (fast entry) and **I12** (reviewer types name) are in v1. The rest are later | Decided | Small features that make the core flow better |
| D10 | 2026-12-13 | **Rate set in USD, charged in MXN** using the day's exchange rate, plus **16% IVA** | Decided | That's how I bill my clients |
| D9 | 2026-12-13 | App and emails mainly in **Spanish**, with **Mexican format** (`es-MX`). Email language can be set per client | Decided | Owner and reviewers mainly use Spanish |
| D8 | 2026-12-13 | Time is entered in **15-minute chunks**, or by **start and end time rounded to the nearest 15 minutes** | Decided | It matches how I track my work |
| D7 | 2026-12-13 | Owner logs in with a **magic link** by email. **Each device stays signed in** and can be signed out from Settings | Decided | No password to remember, and no need to log in every time |
| D6 | 2026-12-13 | The hourly rate and IVA % are saved on the report when it is sent | Proposed | Changing a client's rate later must never change reports that were already sent or approved |
| D5 | 2026-12-13 | Email is sent through **my Gmail account** (SMTP with an app password). ~~Resend with a domain~~ | Decided (replaces the earlier Resend proposal) | I don't have a domain. Gmail is free and needs no domain. Outlook and Hotmail no longer allow app passwords, so Gmail is the only simple option. The sending code stays swappable in case I buy a domain later |
| D4 | 2026-12-13 | Stack: Next.js (TypeScript) + PostgreSQL, hosted on Vercel | Decided | One language for front end and back end, simple hosting, free tiers are enough for one user |
| D3 | 2026-12-13 | Several clients, each with its own reviewer, hourly rate and Jira URL. A single owner, with no sign-ups | Decided | I work for more than one client, but the app is only for me |
| D2 | 2026-12-13 | The reviewer approves or requests changes for the **whole report** from a secret link in the email, with no account | Decided | Simplest for the reviewer. Per-entry approval isn't needed |
| D1 | 2026-12-13 | Hours are sent in **batches (reports) that I choose**. No email per entry, and no automatic schedule | Decided | One clear email per period is easier for the reviewer, and I control when it goes out |

## Still open

See [open-questions.md](open-questions.md).
