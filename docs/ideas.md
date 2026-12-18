# Ideas

Extra features suggested on top of the core requirements. Only **Accepted** ideas are in scope.

Status: **Accepted** (in requirements.md for v1) · **Later** (after v1) · **Proposed** (not decided yet) · **Dropped**

| # | Idea | What it gives | Effort | Status |
|---|---|---|---|---|
| I1 | **Hours per Jira ticket** in the email and approval page | A short summary such as "ABC-123: 6 h, ABC-140: 2.5 h" under the table, so the reviewer sees where the time went at a glance | Small | **Accepted** |
| I2 | **Fetch Jira ticket titles** automatically | Shows "ABC-123 · Fix login timeout" in place of a bare key. Needs a Jira API token per client, and the client has to allow it | Medium | Later |
| I3 | **Start/stop timer** next to manual entry | Start a timer when you begin, stop it when done, and it fills in start and end times (rounded to 15 min) | Small–Medium | Later |
| I4 | **PDF of the approved report** | An invoice-like PDF attached to the "approved" email for both of you. Useful for your accountant when making the CFDI | Medium | Later |
| I5 | **Reminder to the reviewer** | If a report is still pending after N days, a polite reminder goes out automatically, or with one click | Small | **Accepted** |
| I6 | **Reminder to myself** | For example, every Friday afternoon an email saying "Tienes 12.5 horas sin enviar para Acme" | Small | Later |
| I7 | **Dashboard** | Hours this week and month per client, unsent amount, pending reports, approved amount waiting to be invoiced | Medium | Later |
| I8 | **CC recipients per client** | Copy the client's accounting team or a second manager on the email (only the reviewer approves) | Small | Later |
| I9 | **Fast entry helpers** | "Duplicate yesterday", suggestions from your recent descriptions and Jira keys, a keyboard shortcut for a new entry | Small | **Accepted** |
| I10 | **Payment tracking** | Extra statuses after approval, Invoiced and Paid, so you know what you're still owed | Small–Medium | Later |
| I11 | **CSV export** | Download entries or reports for accounting or taxes | Small | Later |
| I12 | **Reviewer types their name when approving** | A lightweight "signature" saved with the approval, plus the time. Useful if the link gets forwarded | Small | **Accepted** |
| I13 | **Passkey login** (Face ID or fingerprint) | Faster sign-in on a new device than waiting for the email link | Small–Medium | Later |
| I14 | **Use your own domain** | If you buy a domain later, send from an address like `horas@tunombre.com` through Resend. More professional, and better deliverability | Small (code is ready for it) | Later |
| I15 | **Share the app with other people** | Option A: each person runs their own copy of the repo with their own Gmail, Banxico, Neon and Vercel. Works today with no code changes, needs a setup guide in the README. Option B: other people log into this app. Needs invitations, data separated per user, and per-user email sending (ideally with I14 so nobody's Gmail password is stored). Owner decided on 2026-12-18 to build for one user first and decide later | A: Small · B: Large | Later |
