# P4 — Trial and close

Master plan: [master-plan.md](./master-plan.md) · Status: in review

## Context

Shows with a real model that updates answer with changes only, and closes the plan. The paid runs may cost at most USD 1.50 in all (user, 2026-12-22). P4.1 comes first because the trial compares costs; it touches only the model adapters, so it may be built before P1.

## Design

`ModelUsage.inputTokens` counts **all** input, cached or not; `cachedInputTokens` is the part of it read from the cache. OpenAI and Google report it so; the Claude adapter leaves cache reads out of `inputTokens` today and must add them.

`ModelPrice` gains `cachedInput?: number`, dollars per million. `costOf` = (input − cached) × input price + cached × (cached price, or the input price when none is known) + output × output price.

Prices, read 2026-12-22:

| Model | Input | Cached input | Output | Source |
|---|---|---|---|---|
| `gpt-6.2-sol` | 2 | 0.10 | 10 | developers.openai.com/api/docs/pricing |
| `gpt-6.1-terra` | 1 | 0.05 | 5 | same |
| `gpt-6-luna` | 0.10 | 0.01 | 0.50 | same |
| `claude-opus-5-5` | 4 | 0.20 | 20 | platform.claude.com/docs/en/about-claude/pricing |
| `claude-sonnet-5-5` | 2 | 0.10 | 10 | same |
| `claude-haiku-5-5` | 0.10 | 0.01 | 0.50 | same |

Left out, and said in a comment: the surcharge for writing to the cache (1.25 times the input price), and the higher prices of very long prompts. Costs stored with old versions are not recomputed.

## Steps

### [x] P4.1 Cached input at its price

- Files: `apps/story/src/lib/server/models/catalog.ts`, `types.ts`, `index.ts` (`costOf`), `anthropic.ts`; `apps/story/src/lib/server/judge.ts` when its Claude count has the same gap
- Tests: next to the existing tests of the models: cost with and without cached input, a model without a cached price, a model without a price, each adapter's counts
- Acceptance: the usage of the stored run `weekly-warehouse-status` (15,515 input, 11,848 cached, 3,514 output, `gpt-6.2-sol`) costs USD 0.0437 instead of 0.0662
- Parallel: yes, with P1 planning

### [x] P4.2 Trial

- Files: none in the repository; a throwaway runner in the scratch folder, results in the git-ignored `apps/story/test-runs/`
- Runs, through `POST /api/storyboard-agent` on the worktree's server, port 3011: `mode: update`, `basedOn: v1` for the five stored storyboards with notes on v1 (`hiring-steps`, `monthly-planning-board`, `project-status-erp`, `roadmap-update`, `weekly-warehouse-status`); then on the new version of `hiring-steps`, the note "Add an orange border to the active step", written on one card, for its scene (AC-SR-003-4)
- Budget: the runner adds up the cost and stops before a run that could pass USD 1.50
- Compared with the stored runs, costs of both computed with P4.1: output tokens per answer, seconds, answers, notes applied, fixed frames kept. The stored `hiring-steps` updates have no token counts, only cost and characters: say so
- Lost changes: for each run with more than one answer, look at `attempts[].answerChars` (or the answers themselves when kept) for a sharp drop between answers, and check that no change of an earlier answer was lost. No code check notices this
- Acceptance: *The trial passes* in the master plan
- Parallel: the runs may overlap, as they are on different storyboards; seconds are then read per answer

### [x] P4.3 Report and close

- Files: `docs/product-modules/story/test-plans/storyboard-updates-trial.md`, ADR-013, `storyboard-studio.md`, `storyboard-review.md`, `roadmap.md`, `AGENTS.md` (Feature map), statuses
- Parallel: no

## Risks and edge cases

One run each: differences in answers needed are luck as much as wording. The report says so.

## Deviations from the master plan

- P4.2: two runs of a note on one card instead of one. The new version of `hiring-steps` already had an orange border (an older note asked for it), so AC-SR-003-4 was run on v1, and a second run asked the new version for a green border instead (an update of an update).
- P4.2: the raw answers were kept by a temporary, uncommitted log line on the server.

## Review
