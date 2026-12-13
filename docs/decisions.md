# Decisions log

Newest first. **Decided** means agreed by the owner. **Proposed** means suggested and waiting for confirmation.

| # | Date | Decision | Status | Why |
|---|---|---|---|---|
| D6 | 2026-12-13 | The hourly rate and currency are saved on the report when it is sent | Proposed | Changing a client's rate later must never change reports that were already sent or approved |
| D5 | 2026-12-13 | Email is sent through Resend from a domain I own | Proposed | Works well with Next.js and Vercel. Resend's test sender only delivers to the account owner's own address, so a verified domain is required to email reviewers |
| D4 | 2026-12-13 | Stack: Next.js (TypeScript) + PostgreSQL, hosted on Vercel | Decided | One language for front end and back end, simple hosting, free tiers are enough for one user |
| D3 | 2026-12-13 | Several clients, each with its own reviewer, hourly rate, currency and Jira URL. A single owner, with no sign-ups | Decided | I work for more than one client, but the app is only for me |
| D2 | 2026-12-13 | The reviewer approves or requests changes for the **whole report** from a secret link in the email, with no account | Decided | Simplest for the reviewer. Per-entry approval isn't needed |
| D1 | 2026-12-13 | Hours are sent in **batches (reports) that I choose**. No email per entry, and no automatic schedule | Decided | One clear email per period is easier for the reviewer, and I control when it goes out |

## Still open

The Postgres provider (Supabase or Neon), the login method, the time-entry format and the other open points are in [open-questions.md](open-questions.md).
