# KL5 report: timeline, tree, compare, sides, cycle, points

Date: 2026-12-12 · OpenAI `gpt-6-luna` · briefs: [kl5-briefs.md](./kl5-briefs.md) · phase: [P5-tier2.md](../P5-tier2.md)

## Result

| Set | What | Valid | First try | Layout as briefed |
|---|---|---|---|---|
| `kl5-r2` | 18 KL5 briefs | 18 of 18 | 15 | 18 (12 judged in detail) |
| `kl5-r2-ks6` | 12 KS6 briefs (regression) | 12 of 12 | 11 | not judged; the roadmap now takes `timeline`, before/after takes `compare` |
| `kl5-r2n` | 3 notes again, after fix1 | 2 of 3 | 2 | the third is handled in code since fix2, not run again |

No overlap, cut-off or off-frame line in the 30 drafts. One motion fault and one silence, both in c02 (known, KL6).

About 9,100 tokens in and 1,000 to 1,300 out per draft that passes at once, 4 to 18 seconds. The runner records no price.

## Invalid first round

`kl5-after`, `kl5-ks6` and `kl5-older` (33 calls) **don't count**. The dev server still had KL4 code and an older guide in memory (guide `fcb65eaf` instead of `84d15718`), so the model never saw the new layouts. `run-briefs` now compares a fingerprint of guide, reply schema and engine with the server's before it calls a model. It doesn't cover prompts and hints (KL6).

The stored KL4 runs carry the guide versions `81ed3193` (`kl4-after`, `kl4-rerun`) and `5f0890f0` (`kl4-final`, `kl4-final2`). Whether `kl4-final2` ran on the engine of its day wasn't checked.

## Judged drafts (12)

01, 02, 04, 05, 07, 08, 09, 10, 12, 13, 16, 18. The layout was right in all, no name or number was missing. Partly right: content 3, key snapshots 2, say lines 2, look 6, placement 1, layout 1 (kl5-07 opens with a column before the compare), right feature 1. The six others were checked only for validity and layout.

| Case | Finding | Outcome |
|---|---|---|
| 01 | Quarter below and milestone above the line, the brief asks for the opposite | draft tidy (fix1) |
| 02, 10 | An attempt lost on `columns` in a timeline, on a single icon | draft tidy (fix1) |
| 05 | Attempt lost on a second, identical tree for a closing remark | KL6 |
| 04 | The person at the top has no spoken line | KL6 |
| 18 | "Donors" stays a word beside cards | draft hint (fix2), look rule unchanged |
| 08, 09 | Captions repeat the label; lower part of the frame empty | KL6 |

## Notes (6)

| Case | Note | First run | After the fixes |
|---|---|---|---|
| 01 | Quarters above the line, milestones below, Q4 biggest | partly, "not possible" was wrong | done |
| 04 | Add Nina, introduce Dana first | done | |
| 08 | Both sides equal in width | done | |
| 12 | No arrows, plain lines are fine | lines gone, not said | partly, with the reason |
| 13 | Causes to the right of each finding | three "Causes" boxes, sentences replaced by labels | refused with a reason, but the picture changed, so the run failed; the code now puts the old picture back on the last attempt (tested on the stored reply, no new model run) |
| 17 | Number the steps of a cycle | refused with a reason, correct | |

The notes of 01 and 04 differ from the brief file: the new drafts already did what the planned ones ask for.

## Not verified

- The new layouts in motion in the player, by eye.
- Other fonts than Segoe UI: in Verdana some timeline texts run to three lines.
- The fixes of fix2 with the model (hint for a lone word, refused key snapshot).
