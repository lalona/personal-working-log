# Requirements

> Status: **draft** (last updated 2026-12-13)
> Items marked **(assumption)** are my best guess and still need confirming. They also appear in [open-questions.md](open-questions.md).

## 1. Goal

I want to log the hours I work for each client and write down what I did, including Jira tickets. Then I want to send a batch of those hours to the client's reviewer by email. The email shows my rate in USD and the amount to charge in MXN, converted with the day's exchange rate, plus 16% IVA. The reviewer approves or rejects the batch online.

## 2. Glossary

| Term | Meaning |
|---|---|
| **Owner** | Me, the person logging hours. The only user who logs in. |
| **Client** | A company or person I work for. Each client has its own reviewer and hourly rate. |
| **Reviewer** | The person at the client who receives the email and approves or rejects the hours. They do not have an account. |
| **Time entry** | One chunk of work: date, duration, description and client. |
| **Report** | A batch of time entries for one client, sent to the reviewer for approval. Approval is all or nothing for the whole report. |
| **Jira key** | A ticket reference such as `ABC-123` written inside a description. |
| **FIX** | The official USD→MXN exchange rate published by Banco de México (Banxico) every banking day. |
| **IVA** | Mexican value-added tax, 16% by default, added on top of the MXN amount. |

## 3. Users

- **Owner (me)**: logs in and manages clients, time entries and reports.
- **Reviewer (one per client)**: opens a secret link from the email and approves or requests changes. No account and no password.
- Nobody else can sign up. Only the owner's email address can log in.

## 4. Features

### 4.1 Login and remembered devices

- **Magic link login:** I enter my email and receive a one-time link. Clicking it signs me in, with no password.
- **Each device stays signed in.** After I log in on a phone or a laptop, that device stays signed in for **90 days**, and the 90 days restart every time I use it **(assumption)**. I only need a new link if I sign out, clear the browser data, or don't use that device for 90 days.
- **Signed-in devices:** Settings lists every device that's signed in, showing browser, device type and last used date. I can sign out any one of them, or all the others at once.
- Login links expire after 15 minutes and work only once.

### 4.2 Clients

The owner can create, edit and archive clients. Each client has:

- Name
- Reviewer name and reviewer email
- **Hourly rate in USD**
- **IVA %**, 16 by default and editable per client
- **Email language**: Spanish by default, English optional
- Jira base URL, optional (for example `https://acme.atlassian.net`), used to turn Jira keys into links
- Active / archived

Archived clients are hidden from the entry form but keep their history.

### 4.3 Time entries

- A time entry has:
  - Client
  - Date (defaults to today)
  - **Duration**, always a multiple of 15 minutes
  - Start and end times, optional
  - Description: free text, several lines allowed
- **Two ways to enter time:**
  1. **By chunks:** quick buttons such as **+15 min**, **+30 min** and **+1 h**, or a duration picker in 15-minute steps. This is the main way.
  2. **By start and end time:** the duration is calculated and **rounded to the nearest 15 minutes**. For example, 1 h 07 min becomes 1 h and 1 h 08 min becomes 1 h 15 min. The form shows the exact time next to the rounded result before saving. An entry is never less than 15 minutes **(assumption)**.
- Durations are displayed as `1 h 15 min`. Totals also show decimal hours, for example `12.25 h`.
- **Jira keys** in the description (pattern `PROJECTKEY-NUMBER`, for example `ABC-123`) are detected automatically:
  - They show as clickable links to `{client Jira base URL}/browse/ABC-123` in the app, the email and the approval page.
  - The list of tickets mentioned is shown next to each entry.
  - If the client has no Jira base URL, the key shows as plain text.
- **Fast entry helpers** (idea I9):
  - "Duplicate" on any entry, and "duplicate yesterday's entries"
  - Suggestions from my recent descriptions and Jira keys while typing
  - A visible "new entry" button on every screen, plus a keyboard shortcut on desktop
- List entries with filters for client, date range and status.
- Each entry has a status that comes from its report:
  - **Sin enviar** (unsent): not part of any sent report
  - **Pendiente** (pending): part of a report waiting for the reviewer
  - **Aprobada** (approved): part of an approved report
  - **Cambios solicitados** (changes requested): part of a rejected report and editable again
- Entries in a Pending or Approved report cannot be edited or deleted.

### 4.4 Reports (batches)

- The owner creates a report for **one client** by selecting unsent entries for that client. A quick option selects all unsent entries in a date range, which can then be adjusted.
- A time entry can belong to only one active report.
- Before sending, the owner sees a **preview** of exactly what the reviewer will receive, including the exchange rate that will be used.
- **When a report is sent**, the app:
  1. Saves a **snapshot** of the client's USD rate and IVA %, so changing them later never changes past reports.
  2. Gets the **FIX exchange rate** from Banxico. It uses the latest FIX available on the send date. On weekends and holidays that's the last banking day's rate. It doesn't need to match the DOF rate the SAT uses (D12). The value and its date are saved with the report.
  3. Calculates and saves the amounts (see 4.5).
  4. Creates a secret, unguessable approval link.
  5. Emails the reviewer (see 4.6).
  6. Locks the entries.
- **If Banxico can't be reached**, the preview says so and lets me type the exchange rate by hand. The report records that the rate was entered manually.
- The owner can **resend the email** for a pending report, using the same link.
- The owner can **cancel** a pending report. The link stops working and the entries go back to unsent.
- The report list shows status, client, period, total hours, total MXN, date sent and date of decision.

### 4.5 Amount calculation

Every step is rounded to 2 decimals, in this order:

| Step | Formula | Example |
|---|---|---|
| Total hours | sum of entry minutes ÷ 60 | 12.25 h |
| Subtotal USD | total hours × hourly rate USD | 12.25 × 40.00 = **USD 490.00** |
| Exchange rate | FIX on the send date | 18.4930 (FIX of Friday 11/12/2026, for a report sent on Sunday) |
| Subtotal MXN | subtotal USD × FIX | 490.00 × 18.4930 = **$9,061.57 MXN** |
| IVA | subtotal MXN × IVA % | 9,061.57 × 16% = **$1,449.85 MXN** |
| **Total MXN** | subtotal MXN + IVA | **$10,511.42 MXN** |

(The figures in the example are made up.)

- The exchange rate keeps the 4 decimals that Banxico publishes.
- Money must be exact. No floating-point rounding errors are allowed.

### 4.6 Email to the reviewer

- Sent **from my personal Gmail account** (see the non-functional requirements). Replies come straight to my inbox.
- Written in the client's email language, Spanish by default, with Mexican formatting: `$10,511.42 MXN`, `13/12/2026`.
- **Subject (Spanish):** `Horas para revisión: {Cliente} · {periodo} · {total} h`
- **Body:**
  - Short greeting with the reviewer's name
  - Period covered (first entry date to last entry date)
  - Table: date, duration, description (Jira keys linked)
  - **Hours per Jira ticket** (idea I1), for example `ABC-123: 6 h · ABC-140: 2 h 30 min · Sin ticket: 1 h`
  - The amount breakdown from 4.5: hours, USD rate, subtotal USD, exchange rate with its date, subtotal MXN, IVA, **total MXN**
  - A clear **"Revisar y aprobar"** button linking to the approval page
- Must read well on phones and in common email clients (Gmail, Outlook).

### 4.7 Approval page (reviewer, no login)

- Opened from the secret link in the email, in the client's email language.
- Shows the same details as the email.
- Two actions for the **whole report**:
  - **Aprobar** (approve): the reviewer **types their full name** to confirm (idea I12). The name, the date and time, and the device are saved with the approval.
  - **Solicitar cambios** (request changes): a comment explaining what's wrong is **required**, plus the reviewer's name.
- After a decision, the page shows the decision, who made it, when, and any comment. It becomes read-only.
- The reviewer cannot change the decision afterwards **(assumption)**.
- If the link is invalid or cancelled, the page shows a friendly "este enlace ya no es válido" message.

### 4.8 Reminders (idea I5)

- If a report is still pending **3 days** after it was sent, the reviewer automatically gets one polite reminder with the same link **(assumption)**.
- I can also send a reminder by hand at any time (this is the "resend" action in 4.4).
- The report history shows every email sent and when.

### 4.9 Notifications to the owner

- I get an email when a reviewer approves or requests changes, with their name and comment.
- The in-app report status updates at the same time.

### 4.10 After "changes requested"

**(assumption)**

- The report's entries become editable again.
- I fix them, add or remove entries if needed, and **resend**. This creates a new revision of the report, with a new link and a **new exchange rate for that day**. The old link shows "este reporte fue actualizado, usa el correo más reciente".
- The report history keeps every revision and every reviewer comment.

### 4.11 Settings

- My name, and the Gmail address used for sending and for notifications
- Default IVA % for new clients (16)
- Days before the automatic reminder (3)
- Time zone (default `America/Denver`)
- Signed-in devices (see 4.1)

## 5. Report lifecycle

```mermaid
stateDiagram-v2
    [*] --> Draft: owner selects entries
    Draft --> Sent: owner sends (rate snapshot + FIX)
    Draft --> [*]: owner discards
    Sent --> Sent: reminder (automatic after 3 days, or by hand)
    Sent --> Approved: reviewer approves (types name)
    Sent --> ChangesRequested: reviewer requests changes (comment required)
    Sent --> Cancelled: owner cancels
    ChangesRequested --> Sent: owner edits and resends (new revision, new FIX)
    Approved --> [*]
    Cancelled --> [*]
```

## 6. Main flow

```mermaid
sequenceDiagram
    actor Me as Owner
    participant App
    participant Bx as Banxico API
    participant Gm as Gmail
    actor Rev as Reviewer
    Me->>App: Log time entries (15-min chunks or start/end, with Jira keys)
    Me->>App: Create report for a client and preview it
    App->>Bx: Get the FIX exchange rate
    Bx-->>App: e.g. 18.4930
    Me->>App: Send report
    App->>Gm: Email with details, USD→MXN, IVA, total, approval link
    Gm->>Rev: Email
    Rev->>App: Open link, type name, approve or request changes
    App->>Gm: Notify owner of the decision
    Gm->>Me: Email with decision and comment
```

## 7. Non-functional requirements

- **Stack:** Next.js (TypeScript) and PostgreSQL, hosted on Vercel. See [decisions.md](decisions.md).
- **Email:** sent through **Gmail SMTP** from my **personal** Gmail address, using a Gmail **app password**. This requires 2-Step Verification on the Google account. The app password is stored as a secret environment variable, never in the code. The email-sending code sits behind one small interface, so we can switch to a provider such as Resend later (for example if I buy a domain) without touching the rest of the app.
- **Exchange rate:** taken from the **Banxico SIE API**, series `SF43718` (FIX). It needs a free query token from Banxico, also stored as a secret environment variable.
- **Scheduled job:** a daily job, using Vercel Cron, sends the pending reminders.
- **Language and format:** the app's interface is in **Spanish**, with Mexican formatting (`es-MX`). All texts live in translation files so that English emails (or an English interface later) are easy to add.
- **Money must be exact.** No floating-point rounding errors. See 4.5 for the order of rounding.
- **Security:**
  - All owner pages require login, and only the owner's email can log in.
  - Approval links use long random tokens and can't be guessed or listed.
  - Public approval actions accept one decision per report revision.
- **Mobile friendly:** logging a 15-minute chunk from a phone should take seconds.
- **Dates:** time entries store a calendar date with no time of day. "Today" is worked out in the owner's time zone.

## 8. Out of scope for v1

- Official invoices (CFDI). The report is a statement of hours for approval, not a tax invoice
- Tax withholdings (retenciones). I handle them myself, outside the app (D14)
- Other users signing up
- Approving or rejecting individual entries (decided: whole report only)
- One email per entry, or automatic scheduled sending of reports (decided: manual batches)
- Payment tracking
- Ideas in [ideas.md](ideas.md) marked **Later**
