# Open questions

Each open question has a suggested default. **The default will be used in the plan unless the owner says otherwise.**

## Still open

| # | Question | Suggested default |
|---|---|---|
| Q14 | **When is the exchange rate fixed?** On the day the report is sent, or on the day it's approved? | When sent, so the reviewer approves an exact amount (D13) |
| Q15 | Should the reviewer see the **USD amounts too**, or only MXN? | Show both: USD rate and subtotal, then the conversion, IVA and total in MXN |
| Q4 | **After the reviewer requests changes**, do you edit and resend the same report as a new revision with a new link? | Yes, as described in requirements §4.10 |
| Q5 | **Can the reviewer change their mind** after approving? | No. You can reopen the report yourself if needed |
| Q6 | **Should approval links expire?** | No expiry, but they turn read-only after a decision, and you can cancel a report to disable its link |
| Q9 | Do some clients have **several projects** you need to tell apart (different Jira projects, or even different rates)? | No project level in v1. Jira keys already show which project the work belongs to |
| Q10 | **Postgres provider**: Supabase or Neon? | Neon (we only need the database, since login and email are handled elsewhere) |
| Q11 | Should the app show **when the reviewer opened** the link? | Yes, record when the approval link was first opened. No tracking of email opens |
| Q18 | **Reminder timing:** after how many days, and how many reminders? | One automatic reminder after 3 days |
| Q19 | **Sign-in length:** 90 days per device, renewed with use, OK? | Yes |
| Q20 | **Hours per ticket:** if one entry mentions two tickets (for example "ABC-1 and ABC-2", 1 h), how should its time count in the per-ticket summary? | Split evenly (30 min each), so the summary always adds up to the total |

## Answered

| # | Question | Answer | Date |
|---|---|---|---|
| Q1 | Do you own a domain for sending email? | No. Send from Gmail (D5) | 2026-12-13 |
| Q2 | How do you want to log in? | Magic link, with each device remembered (D7) | 2026-12-13 |
| Q3 | How do you enter time? | 15-minute chunks, or start and end time rounded to the nearest 15 min (D8) | 2026-12-13 |
| Q7 | Language of the app and emails? | Mainly Spanish, Mexican format (D9) | 2026-12-13 |
| Q8 | Which currencies? | Rate in USD, charged in MXN at the day's exchange rate, plus 16% IVA (D10) | 2026-12-13 |
| Q12 | Which ideas go into v1? | I1, I5, I9, I12 (D11) | 2026-12-13 |
| Q13 | Which exchange rate exactly: Banxico FIX, or the DOF rate the SAT uses? | The latest Banxico FIX on the send day. No need to be strict, since payment happens in Mexico (D12) | 2026-12-13 |
| Q16 | Do clients withhold taxes (retenciones)? | Not handled in the app. I take care of withholdings myself (D14) | 2026-12-13 |
| Q17 | Personal Gmail or a separate one? | Personal Gmail (D15) | 2026-12-13 |
