# Open questions

These need answers before the implementation plan is written. Each one has a suggested default in case there's no strong preference.

| # | Question | Suggested default |
|---|---|---|
| Q1 | **Do you own a domain** for sending email (for example `hours@yourname.com`)? Resend's test sender can only deliver to your own address, so emailing a reviewer requires verifying a domain you own (by adding DNS records). | Use a domain you already own, or buy a cheap one. A subdomain such as `mail.yourdomain.com` works too |
| Q2 | **How do you want to log in?** | A magic link sent to your email (no password). Alternatively, sign in with Google |
| Q3 | **How do you enter time?** As decimal hours (`1.5`), as hours and minutes (`1h 30m`), or as start and end times? Minimum step? | Decimal hours in 0.25 h steps, also accepting `1h30m` |
| Q4 | **After the reviewer requests changes**, do you edit and resend the same report as a new revision with a new link? | Yes, as described in requirements §4.7 |
| Q5 | **Can the reviewer change their mind** after approving? | No. You can reopen the report yourself if needed |
| Q6 | **Should approval links expire?** | No expiry, but they turn read-only after a decision, and you can cancel a report to disable its link |
| Q7 | **Language** of the app and the emails: English, Spanish or both? Could it differ per client? | English app. Email language set per client (English or Spanish) |
| Q8 | **Which currencies** do you need? | One currency per client, chosen from a short list (USD, MXN, EUR…) |
| Q9 | Do some clients have **several projects** you need to tell apart (different Jira projects, or even different rates)? | No project level in v1. Jira keys already show which project the work belongs to |
| Q10 | **Postgres provider**: Supabase or Neon? | Neon if we only need a database. Supabase if we also use its login and email features |
| Q11 | Should the app show **when the reviewer opened** the email or the link? | Track when the link was first opened. No email open tracking |
| Q12 | Which **ideas** from [ideas.md](ideas.md) go into v1? | I1, I5, I9, I12 |
