# KL4 report: numbers, captions, status, steps with arrows, highlight

Model `gpt-6-luna`, 2026-12-12. The 12 briefs of [kl4-briefs.md](./kl4-briefs.md) with 4 notes, 2 KL3 briefs and 5 KS6 briefs as regression. Compared with [baseline-report.md](./baseline-report.md). A judge (Sonnet) looked at every key picture and the stills between them; the lead checked doubtful marks against the stored boxes.

33 calls, the whole budget (23 planned, 10 after fixes):

| Set | Calls | When |
|---|---|---|
| `kl4-after` | 12 drafts, 4 notes | first round |
| `kl4-kl3`, `kl4-ks6` | 2 and 5 drafts | first round |
| `kl4-rerun` | kl4-11 | first round, after an empty reply |
| `kl4-final` | 5 drafts (03, 05, 07, 10, 12), 2 notes (05, 12) | drafts after fix 2, notes after fix 3 |
| `kl4-final2` | 2 drafts (03, 10) | after fix 3 |

Nothing was run with the model after fix 4.

## First round

| | Baseline | KL4 |
|---|---|---|
| Valid | 11 of 12 | 11 of 12 (kl4-11: empty reply after 70 s; valid on its rerun) |
| First try | 9 | 9 |
| KL3 and KS6 briefs | – | 7 of 7 valid, all on the first try |

Marks for the 11 judged briefs (kl4-11 was not judged; the lead read its rerun and found it right):

| Check | Pass | Partly | Fail |
|---|---|---|---|
| Scenes | 11 | 0 | 0 |
| Key snapshots | 10 | 1 | 0 |
| Layout | 9 | 2 | 0 |
| Content | 11 | 0 | 0 |
| Say lines | 9 | 1 | 1 |
| Look, size, reveal | 6 | 5 | 0 |
| Placement | 8 | 3 | 0 |
| The feature the brief asks for | 11 | 0 | 0 |

Layout and Placement of kl4-03 are corrected from the judge's "partly": the number does stand in the left half (x 96 to 940 of 1920).

**Target.** The judge counted 9 of 11 drafts as matching. The target of 10 of 12 is only met when the rerun of kl4-11 counts. No overlap, cut-off or line off the frame in any set.

## Notes

| Note | First round | After the fixes |
|---|---|---|
| kl4-03 number bigger, in the middle | right, 3 attempts | not rerun |
| kl4-05 Applications blocked, list in the middle | right, but the line still said "in progress" | right, the line says "blocked" |
| kl4-07 numbers, top to bottom | right | not rerun |
| kl4-12 habits faint behind the sentence | partly, not reported | partly, and `notApplied` says that nothing goes behind the sentence |

3 of 4 right, as targeted.

## kl4-10, highlight each team in turn: not reliable

| Run | Result |
|---|---|
| `kl4-after` | complete, 2 attempts; the line between highlights was only "Fundraising" |
| `kl4-final` | refused 3 times: results as captions on boxes |
| `kl4-final2` | valid, but only Fundraising is highlighted; the other three teams and their results are missing |

The last one is a fault of the model, not of the code (the clean-up never removes a key snapshot), and the checker can't see it. The fix for captions on boxes is proven only on the stored spec, because the last run used no boxes.

## What was fixed

| Finding | Fixed in |
|---|---|
| A line invented for a picture with nothing new; small steps across; boxes hard to see; `bigger` on the only item; numbered cards not aligned; empty replies | KL4.fix1 |
| Review: a highlight changes the approved picture before it; a status refused in a row of four; approvals that miss a changed mark; marks lost with a change of look | KL4.fix2 |
| Captions on boxes; several lines for one item; messages that name the wrong picture; an added step in another look | KL4.fix3 |
| Steps shown again as a list refused | KL4.fix4 |

## Open points

| Point | Seen in | Goes to |
|---|---|---|
| Items named in the brief but left out | kl4-10 | KL5 guide (one key snapshot for each item named), KL6 (run several times) |
| Four steps across fill a small part of the frame | kl4-07, c03, c08 | KL6 |
| Small cards and captions in rows and grids | kl4-04, 06, c10 | KL6 |
| The same sentence on every say line | kl3-03 | KL6 |
| Silences of 2.5 to 2.6 s | kl3-08 | KL6 |
| Rare cases from the reviews | – | [P4](./P4-tier1.md), "Open, for KL6" |
