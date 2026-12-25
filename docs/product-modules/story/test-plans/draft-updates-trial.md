# Trial: updates of animated drafts

Status: `Done` (DN3.6, 2026-12-25). Plan: [P3](../plans/draft-notes/P3-update.md), decision: [ADR-022](../../../technical-architecture/adr-022-notes-on-animated-drafts.md).

## Result

**Passed.** Two updates on a real model, both kept without a fault. All six notes were carried out, both motion notes among them, and no fixed frame or fixed move changed. Total USD 0.1075 of the 5.00 allowed.

## Setup

GPT-6.2 Sol (`gpt-6.2-sol`), the real route, on copies of two stored drafts, 2026-12-25. Three notes each, one of them on motion only, and one approved frame each. Raw results are git-ignored (`apps/story/test-runs/draft-updates/`).

| Draft | Answers | Output tokens | Seconds | Cost, USD | The whole draft had cost |
|---|---|---|---|---|---|
| `sb-round-1-weekly-warehouse-status` v2 | 1 | 1,424 | 17.5 | 0.053 | 0.231, 157 s |
| `speaker-room-trial-hiring-change` v2 | 2 | 907 | 13.0 | 0.055 | 0.089, 68 s |

## Notes

| Frame | Note | Outcome |
|---|---|---|
| Warehouse 1.2 | Make the 97% figure clearly bigger than the number of orders | Done: the 97% card is larger, the orders card smaller |
| Warehouse 1.3 | Write "Back on track" instead of "Caught up" | Done, nothing else in the drawing looks changed |
| Warehouse 3.1 | Motion only: slower, the second shift only when the first stands still | Done: 1.8 to 2.5 s. The second shift starts at 75% of the move, the first is in place at 68%. The picture is the same |
| Hiring 2.3 | Change the line under the track | Done |
| Hiring 2.4 | Motion only: the dot takes twice as long, the line comes in when it has arrived | Done: 0.9 to 1.8 s, the line starts at 82%, when the dot arrives. The picture is the same |
| Hiring 3.1 | Make the number of weeks bigger, leave out the track | Done. The number is only about 11% wider, as it nearly filled the width before |

Checked in three ways: the new answers compared entry by entry with the old ones, the changed moves sampled over time, and the frames of the first, second, fourth and sixth note looked at on the *Review* page. For the hiring draft the *Update* tab was opened too: it names the frames that changed and those that stayed, rightly.

## What the check did

The first hiring answer also changed the move into 2.5, a frame without a note. It was refused, the fault quoted the move as it was, and the second answer left it alone. The wording of the request was not changed.

## Limits

- One run each, on two short stories of six and seven frames.
- Notes on frames only. Not tried on a real model: a note on a scene or the whole story, a frame added or removed, a frame with a reveal, and an update of an update.
- The runs were started by a script on the route, not by the button of the page.
