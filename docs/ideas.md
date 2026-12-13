# Ideas

Extra features suggested on top of the core requirements. None are in scope until accepted.

Status: **Proposed** (not decided yet) · **Accepted** (moves into requirements.md) · **Later** (after v1) · **Dropped**

| # | Idea | What it gives | Effort | Status |
|---|---|---|---|---|
| I1 | **Hours per Jira ticket** in the email and approval page | A short summary such as "ABC-123: 6 h, ABC-140: 2.5 h" under the table, so the reviewer sees where the time went at a glance | Small | Proposed |
| I2 | **Fetch Jira ticket titles** automatically | Shows "ABC-123 · Fix login timeout" in place of a bare key. Needs a Jira API token per client, and the client has to allow it | Medium | Proposed |
| I3 | **Start/stop timer** next to manual entry | Start a timer when you begin, stop it when done, and it fills in the hours (rounded to 15 min) | Small–Medium | Proposed |
| I4 | **PDF of the approved report** | An invoice-like PDF attached to the "approved" email for both of you. Good as proof and to attach to an invoice | Medium | Proposed |
| I5 | **Reminder to the reviewer** | If a report is still pending after N days (for example 3), send a polite reminder automatically, or with one click | Small | Proposed |
| I6 | **Reminder to myself** | For example, every Friday afternoon an email saying "You have 12.5 unsent hours for Acme" | Small | Proposed |
| I7 | **Dashboard** | Hours this week and month per client, unsent amount, pending reports, approved amount waiting to be invoiced | Medium | Proposed |
| I8 | **CC recipients per client** | Copy the client's accounting team or a second manager on the email (only the reviewer approves) | Small | Proposed |
| I9 | **Fast entry helpers** | "Duplicate yesterday", suggestions from your recent descriptions and Jira keys, a keyboard shortcut for a new entry | Small | Proposed |
| I10 | **Payment tracking** | Extra statuses after approval, Invoiced and Paid, so you know what you're still owed | Small–Medium | Proposed |
| I11 | **CSV export** | Download entries or reports for accounting or taxes | Small | Proposed |
| I12 | **Reviewer types their name when approving** | A lightweight "signature" saved with the approval, plus the time. Useful if the link gets forwarded | Small | Proposed |

## My recommendation for v1

Include **I1, I5, I9 and I12**: each is small and makes the core flow noticeably better. Consider **I3** if you often forget to track time. Leave the rest for later.
