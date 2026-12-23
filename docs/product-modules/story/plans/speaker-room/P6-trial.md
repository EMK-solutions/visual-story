# P6 — Trial and close

Master plan: [master-plan.md](./master-plan.md) · Status: todo

## Context

The guides for speaker layouts (P4, P5) are untested with a real model. This phase tries them on two scripts, fixes what the trial shows, and closes the plan. The product owner allowed **up to USD 3 for all paid runs of this phase together**, repeats included. Margins for the buttons of vertical apps are decided after the trial.

Read first: [`storyboard-studio.md`](../../storyboard-studio.md) (*Test round*), the *Trial* parts of [`P4-generation.md`](./P4-generation.md), [`P5-over.md`](./P5-over.md).

## Rules for paid runs

- Only `scripts/storyboard-round.ts` with `scripts/briefs/speaker-room-trial.json`. No judge, no paid buttons in the studio.
- Before every `--run`: a new `--dry-run --spent <total of the last summary>`, and read the line "Spent before this round". Stop when the total reaches USD 2.70.
- A run that fails or is refused counts with its reserve. Look for the cause before running it again.

## Steps

### [ ] P6.1 Trial and report
- Files: `docs/product-modules/story/test-plans/speaker-room-trial.md` (create)
- What: dry run, then the eight storyboards and two animated drafts. For each: faults left, rounds, cost, time, stills looked at by eye (balance, readability, use of the room, what lies near the speaker, the change of layout)
- Acceptance: at least 7 of 8 storyboards finish without faults in the usual three rounds; nothing lies under the speaker in any key frame; the cost table adds up to the ledger

### [ ] P6.2 Fixes from the trial
- What: guide texts and checks, each with a test; repeat only the stories a fix is about, within the cap
- Acceptance: the report says what changed and what the repeat showed. Goldens of plain 16:9 stories unchanged

### [ ] P6.3 Close
- What: statuses and acceptance criteria in `speaker-room.md`, the story README, `roadmap.md`, the feature map in the root `AGENTS.md`, ADR-015 accepted; the preview storyboards removed; bring in `origin/dev`, `pnpm check`; the pull request, green CI, squash-merge, branch deleted

## Risks and edge cases

- The model ignores the empty corner: mirror the example by code for the other corner first, before longer texts.
- Stacked looks crowded: make 60% the default (master plan, Risks).

## Deviations from the master plan

None.

## Review
