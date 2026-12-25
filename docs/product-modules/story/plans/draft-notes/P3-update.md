# P3: *Update* on a draft

## Design

| Part | Change |
|---|---|
| `lib/server/storyboard-update.ts` | Drop the refusal. `planUpdate` and `readUpdate` choose by `versionKind` of the base; the draft side goes into a file of its own, as this one is near 360 lines |
| Prompt | `loadV3Guide` and `v3ScriptRequest`, then the base answer as the model's turn, then the draft's update request. Voice seconds as today |
| Answer schema (`storyboard-run.ts`) | The update schema gets `transitions` and `remove.transitions` for a draft |
| Kept version | Mode `update`, `input.format: 'v3'`, `run.mode: 'animated'`, with the `update` record; approvals of fixed frames carried as today |
| Estimate (`storyboard-estimate.ts`) | Measured on the trial; until then "Time and cost not measured yet" |
| Page | *Update* enabled for drafts; the *Update* tab, *Hold to see before* and marked changes work from the draft comparison |

A further update starts from the merged answer, as for storyboards.

## Steps

- **DN3.1** `planUpdate` for a draft, with tests: no notes, every frame approved, too large, an answer that cannot be read.
- **DN3.2** `checkUpdateAnswer` and the version record for a draft.
- **DN3.3** Route and streaming tests with invented answers (`app/api/storyboard-agent/__tests__/update.test.ts`).
- **DN3.4** Page: button, tab, comparison, run lines.
- **DN3.5** Browser check with invented answers.
- **DN3.6** **Trial with a real model** (ask first, with a budget): two stored drafts, three notes each, one of them on motion only. Recorded: notes carried out, fixed frames kept, cost, seconds. Report in `test-plans/draft-updates-trial.md`.

## Done when

AC-DN-4 to 6 hold in tests and in the trial.
