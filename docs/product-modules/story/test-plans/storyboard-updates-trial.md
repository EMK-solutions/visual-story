# Trial: storyboard updates that send only what changed

Status: `Done` (SU P4, 2026-12-22). Plan: [P4](../plans/storyboard-updates/P4-trial.md), decision: [ADR-013](../../../technical-architecture/adr-013-updates-answer-with-changes.md).

## Result

**Passed.** Seven updates on a real model, all kept, with no fault left in any and no fixed frame changed (the fixed-frame check is part of the fault checks). The repeats wrote **38% fewer output tokens per answer** (goal: 30%). No second wording round was needed. Total USD 0.4533 of the 1.50 allowed.

AC-SR-003-4 of the [review page](../storyboard-review.md) is met.

## Setup

GPT-6.2 Sol (`gpt-6.2-sol`), the real route, on copies of the stored storyboards; 2026-12-22. Raw results are git-ignored. Old costs are recomputed with the price of cached input, so old and new compare.

## Repeats of the stored updates

The stored v1 of each storyboard, updated again with the same notes.

| Storyboard | Answers, old → new | Output tokens per answer | Seconds per answer | Seconds, total | Cost, USD |
|---|---|---|---|---|---|
| `monthly-planning-board` | 1 → 1 | 9,759 → 5,631 | 110 → 66 | 110 → 66 | 0.117 → 0.079 |
| `project-status-erp` | 2 → 1 | 3,635 → 1,858 | 42 → 33 | 84 → 33 | 0.089 → 0.028 |
| `roadmap-update` | 1 → 1 | 5,349 → 4,571 | 62 → 64 | 62 → 64 | 0.063 → 0.058 |
| `weekly-warehouse-status` | 1 → 2 | 3,514 → 1,940 | 40 → 26 | 40 → 52 | 0.044 → 0.055 |
| `hiring-steps` | 2 and 3 → 3 | not stored → 3,363 | 78 and 65 → 40 | 157 and 195 → 120 | 0.223 and 0.325 → 0.158 |

`hiring-steps` has two stored updates, without token counts: their costs are at the old full price and cannot be recomputed. By characters, its whole answers were 17,867 (v2) and 15,924 (v3); the answers now are 7,422, 10,298 and 10,298.

The four storyboards with stored tokens, together:

| | Old | New |
|---|---|---|
| Output tokens, 5 answers | 25,891 (5,178 per answer) | 15,939 (3,188 per answer): 38% fewer |
| Cost | USD 0.313 | USD 0.220: 30% less |
| Time | 296 s | 214 s: 28% less |

All notes were applied in the planning board, roadmap, warehouse and hiring. In `project-status-erp` one note was not applied, with a reason (an approved frame shows the element), as in the stored run.

**Corrected updates** (warehouse 2 answers, hiring 3): each answer was kept and compared entry by entry. No change of an earlier answer was lost; the second hiring answer added two entries. The reasons to answer again were ordinary layout faults (empty bottom of a frame, words with low contrast, text too small), none about the changes-only format.

## Notes on one card

Two runs instead of the one planned: the new `hiring-steps` version already had an orange border, as an older note asked for it.

| Run | Note | Outcome |
|---|---|---|
| AC-SR-003-4: `hiring-steps` v1, frame 1.4 approved | "Add an orange border to the active step", written on one card (1.2, *Role brief*) for its scene | 2 answers, 48.5 s, USD 0.0565. The active step got the border in 1.2, 1.3, 1.5 and 1.6; the approved 1.4 is unchanged; reported *partly applied* with the reason "unlock p4". The lead looked at it in the browser |
| An update of an update: the new version, its four earlier notes going along | "Make the border of the active step green instead of orange", on one card (1.3) for the scene | 1 answer, 681 output tokens, 10 s, USD 0.019. Green in 1.2 to 1.6; 1.1 and 2.1 the same; everything the earlier notes had asked for stayed; *Compare* says 5 of 7 changed; *Restore* of the version before works. So a newer note wins over an earlier one |

## What did not improve

- `roadmap-update`: the note is on an element in many frames, so most entries change.
- `weekly-warehouse-status`: cost and time went up, because it needed a second answer.

## Limits

- One run each: the number of answers needed is luck as much as wording.
- Two of the storyboards are small.
- The guide has grown since the stored runs (about 15,650 cached input tokens, was about 11,850), which hides part of the saving in cost.
