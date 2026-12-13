# Personal Working Log

A small web app, in Spanish, for logging the hours I work for my clients with a short description of what I did (including Jira ticket references). It sends those hours to each client's reviewer by email so they can **approve them in the platform**. My rate is set in USD. The amount is charged in MXN using Banxico's exchange rate for the day, plus 16% IVA.

## Status

**Requirements phase. There is no code yet.**

The implementation plan has not been written yet. Once the requirements are settled, it will go in `docs/plan.md` and Claude Code will carry it out.

## Documentation

| Doc | What it holds |
|---|---|
| [docs/requirements.md](docs/requirements.md) | What the app must do: users, features, flows, rules |
| [docs/decisions.md](docs/decisions.md) | Decisions made so far, with date and reason |
| [docs/ideas.md](docs/ideas.md) | Suggested extra features, each to accept, postpone or drop |
| [docs/open-questions.md](docs/open-questions.md) | Questions that still need an answer before planning |

## How we work on these docs

- When a question gets answered, move it from `open-questions.md` into `decisions.md` and update `requirements.md` if needed.
- When an idea gets accepted, change its status in `ideas.md` and add it to `requirements.md`.
- `requirements.md` is the source of truth for the plan. Anything that isn't there won't be built.
