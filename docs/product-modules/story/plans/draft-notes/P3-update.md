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
- **DN3.6** **Trial with a real model** (ask first, with a budget): two stored drafts, three notes each, one of them on motion only. Recorded: notes carried out, fixed frames kept, cost, seconds. Report: [draft-updates-trial.md](../../test-plans/draft-updates-trial.md): passed, six of six notes carried out, USD 0.11.

## As built

- `planUpdate`, `readUpdate` and `newUpdateVersionOf` (`storyboard-update.ts`) serve both kinds: `plan.run.mode` is `animated` for a draft, which picks the guide, the check (`checkDraftValue`), the merge and a comparison with moves. The sides stay in `draft-side.ts`.
- The answer schema of a draft's update is an entry of its own, `draft-update`, so that of a storyboard is unchanged.
- **Faults the draft had before are not sent back.** One of the six stored drafts breaks a rule that is newer than it is (labels under the smallest size). Every update of it would have been sent back three times for frames it may not change.
- A silence or a crossing counts as the same fault when only its time moved (`newFaults`). A silence before a frame with a note of its own, or before one that came back the same, is not sent back: a slower move is what a note can ask for.
- **Headers keep standing still.** The engine anchors a header to the view by the camera moves of the whole story, so a camera change in one frame could let the header drift in moves no note reached. `withKeptAnchors` (`moves.ts`) keeps the anchor an element had where a camera move is unchanged, and anchors are part of the comparison of moves.
- A move resent with its defaults written out is the same move. One sent without an id takes the place of nothing.
- A draft whose stored project is gone cannot be updated: its colours are read from there.
- The checks of a version's type in *Apply new look*, runs of scenes and `keyFramesVersion` ask `versionKind` now, since an updated draft has the mode `update`. What they allow is unchanged until P4.
- The *Update* tab, the marks and *Hold to see before* work from the comparison of two drafts. Of a fixed frame, a changed move is not marked. *Hold to see before* shows the still, so a change of motion alone is seen by playing.
- No time or cost is shown for an update of either kind, so the row *Estimate* needed no change.

Browser check (DN3.5) on a copy of a stored draft: a note on motion, the request read, an answer that also changed another frame's move refused, a good one kept as an animated version with *Changed: frame 2.2*. The answers were invented.

## Done when

AC-DN-4 to 6 hold in tests and in the trial.
