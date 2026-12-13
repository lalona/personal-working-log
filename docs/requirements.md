# Requirements

> Status: **draft** (last updated 2026-12-13)
> Items marked **(assumption)** are my best guess and still need confirming. They also appear in [open-questions.md](open-questions.md).

## 1. Goal

I want to log the hours I work for each client and write down what I did. Then I want to send a batch of those hours to the client's reviewer by email, including the rate and the total amount, and have the reviewer approve or reject the batch online.

## 2. Glossary

| Term | Meaning |
|---|---|
| **Owner** | Me, the person logging hours. The only user who logs in. |
| **Client** | A company or person I work for. Each client has its own reviewer, hourly rate and currency. |
| **Reviewer** | The person at the client who receives the email and approves or rejects the hours. They do not have an account. |
| **Time entry** | One record of work: date, hours, description and client. |
| **Report** | A batch of time entries for one client, sent to the reviewer for approval. Approval is all or nothing for the whole report. |
| **Jira key** | A ticket reference such as `ABC-123` written inside a description. |

## 3. Users

- **Owner (me)**: logs in and manages clients, time entries and reports.
- **Reviewer (one per client)**: opens a secret link from the email and approves or rejects the report. No account and no password.
- Nobody else can sign up. This is a single-owner app.

## 4. Features

### 4.1 Clients

The owner can create, edit and archive clients. Each client has:

- Name
- Reviewer name and reviewer email
- Hourly rate
- Currency (for example USD)
- Jira base URL, optional (for example `https://acme.atlassian.net`), used to turn Jira keys into links
- Active / archived

Archived clients are hidden from the entry form but keep their history.

### 4.2 Time entries

- Create, edit and delete a time entry with:
  - Client
  - Date (defaults to today)
  - Hours, in decimal hours with a 0.25 h (15 min) minimum step **(assumption)**
  - Description: free text, several lines allowed
- **Jira keys** in the description (pattern `PROJECTKEY-NUMBER`, for example `ABC-123`) are detected automatically:
  - They show as clickable links to `{client Jira base URL}/browse/ABC-123` in the app, the email and the approval page.
  - The list of tickets mentioned is shown next to each entry.
  - If the client has no Jira base URL, the key shows as plain text.
- List entries with filters for client, date range and status.
- Each entry has a status that comes from its report:
  - **Unsent**: not part of any sent report
  - **Pending**: part of a report waiting for the reviewer
  - **Approved**: part of an approved report
  - **Changes requested**: part of a rejected report and editable again
- Entries in a **Pending** or **Approved** report cannot be edited or deleted.

### 4.3 Reports (batches)

- The owner creates a report for **one client** by selecting unsent entries for that client. A quick option selects all unsent entries in a date range, which can then be adjusted.
- A time entry can belong to only one active report.
- Before sending, the owner sees a **preview** of exactly what the reviewer will receive.
- Sending a report:
  - Saves a **snapshot of the hourly rate and currency** on the report, so changing the client's rate later never changes past reports.
  - Calculates and stores the total hours and total amount (total amount = total hours × rate).
  - Creates a secret, unguessable approval link.
  - Emails the reviewer (see 4.4).
  - Locks the entries.
- The owner can **resend the email** for a pending report, using the same link, in case the reviewer lost it.
- The owner can **cancel** a pending report. The link stops working and the entries go back to Unsent.
- Report list with status, client, period, total hours, total amount, date sent and date of decision.

### 4.4 Email to the reviewer

- **To:** the client's reviewer email. **Reply-To:** the owner's email, so replies come to me.
- **Subject:** `Hours for review: {Client} · {period} · {total hours} h`
- **Body:**
  - Short greeting with the reviewer's name
  - Period covered (first entry date to last entry date)
  - Table: date, hours, description (Jira keys linked)
  - Hourly rate, total hours and **total amount**
  - A clear **"Review and approve"** button linking to the approval page
- Must read well on phones and in common email clients (Gmail, Outlook).

### 4.5 Approval page (reviewer, no login)

- Opened from the secret link in the email.
- Shows the same details as the email.
- Two actions for the **whole report**:
  - **Approve**
  - **Request changes**: a comment explaining what's wrong is **required**
- After a decision, the page shows the decision, its date and time and any comment, and becomes read-only.
- The reviewer cannot change the decision afterwards **(assumption)**.
- If the link is invalid or cancelled, the page shows a friendly "this link is no longer valid" message.

### 4.6 Notifications to the owner

- I get an email when a reviewer approves or requests changes, including their comment.
- The in-app report status updates at the same time.

### 4.7 After "changes requested"

**(assumption)**

- The report's entries become editable again.
- I fix them, add or remove entries if needed, and **resend**. This creates a new revision of the report with a new link. The old link shows "this report was updated, please use the latest email".
- The report history keeps every revision and every reviewer comment.

### 4.8 Settings

- My name and email, used as Reply-To and for notifications
- Default currency for new clients
- Time zone (default `America/Denver`)

## 5. Report lifecycle

```mermaid
stateDiagram-v2
    [*] --> Draft: owner selects entries
    Draft --> Sent: owner sends email
    Draft --> [*]: owner discards
    Sent --> Approved: reviewer approves
    Sent --> ChangesRequested: reviewer requests changes (comment required)
    Sent --> Cancelled: owner cancels
    ChangesRequested --> Sent: owner edits and resends (new revision)
    Approved --> [*]
    Cancelled --> [*]
```

## 6. Main flow

```mermaid
sequenceDiagram
    actor Me as Owner
    participant App
    participant Mail as Email service
    actor Rev as Reviewer
    Me->>App: Log time entries (with Jira keys)
    Me->>App: Create report for a client and preview it
    Me->>App: Send report
    App->>Mail: Email with details, totals and approval link
    Mail->>Rev: Email
    Rev->>App: Open link and approve or request changes
    App->>Mail: Notify owner of the decision
    Mail->>Me: Email with decision and comment
```

## 7. Non-functional requirements

- **Stack:** Next.js (TypeScript) and PostgreSQL, hosted on Vercel. Email through Resend. See [decisions.md](decisions.md).
- **Money must be exact.** No floating-point rounding errors. Amounts are rounded to 2 decimals and shown with the currency.
- **Security:**
  - All owner pages require login.
  - Approval links use long random tokens and can't be guessed or listed.
  - Public approval actions accept one decision per report revision.
- **Mobile friendly:** logging hours from a phone should be quick.
- **Dates:** time entries store a calendar date with no time of day. "Today" is worked out in the owner's time zone.
- **Email sending needs a verified domain** with the email provider (see open questions).

## 8. Out of scope for v1

- Other users signing up
- Approving or rejecting individual entries (decided: whole report only)
- One email per entry, or automatic scheduled sending (decided: manual batches)
- Invoicing, payments and taxes
- Ideas in [ideas.md](ideas.md) that haven't been accepted yet
