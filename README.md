# Personal Working Log

A small web app, in Spanish, for logging the hours I work for my clients with a short description of what I did (including Jira ticket references). It sends those hours to each client's reviewer by email so they can **approve them in the platform**. My rate is set in USD. The amount is charged in MXN using Banxico's exchange rate for the day, plus 16% IVA.

## Status

**The plan is ready. Implementation hasn't started.**

To start building, open this repo in Claude Code and ask it to start Phase 0 of `docs/plan.md`. First complete the owner setup checklist at the top of the plan.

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
