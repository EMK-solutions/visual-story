# KL3 report: zoom into, move on, back

Model `gpt-6-luna`, 2026-12-12. The 10 briefs of [kl3-briefs.md](./kl3-briefs.md) with 3 notes, the 12 KS6 briefs as regression, and the 6 KL2 notes again. Compared with [baseline-report.md](./baseline-report.md) and [kl2-report.md](./kl2-report.md). Every key picture and the stills between them were looked at (`/lab/storyboard?set=<set>&steps=1`).

Runs: `kl3-after` (first, 10 drafts and 9 notes), `kl3-final` and `kl3-ks6` (after fix round 1, 22 drafts and 3 notes). 44 briefs and notes in all; KL2 took about 100.

## KL3 briefs (passes of 10)

| Check | Baseline | First run | Final run |
|---|---|---|---|
| Valid | 8 | 10 | 10 |
| First try | 6 | 8 | 10 |
| Scenes | 7 | 10 | 10 |
| Key snapshots | 6 | 9 | 9 |
| Layout | 2 | 8 | 9 |
| Content | 4 | 8 | 7 |
| Say lines | 9 | 8 | 7 |
| Look, size, reveal | 8 | 4 | 6 |
| Placement | 0 | 8 | 9 |
| Transition | not judged | 10 | 10 |

The baseline's Look marks come from the spec text, the later ones from the pictures.

## Notes

| Note | First run | Final run |
|---|---|---|
| Left strip about a fifth | right | right |
| Online shop in the middle of the left side, much bigger | partly, the whole picture was scaled | right (the draft already had it; said so) |
| Platform bigger, modules smaller | wrong and not reported | right, with `bigger` |
| The 6 KL2 notes (on the `kl2-final` drafts) | 6 right, incl. Summer under Spring with its heading | not rerun |

## KS6 regression (passes of 12)

| Check | Baseline | End of KL2 | End of KL3 |
|---|---|---|---|
| First try | 10 | 10 | 11 |
| Key snapshots | 4 | 11 | 10 |
| Layout | 9 | 10 | 10 |
| Content | 8 | 10 | 12 |
| Say lines | 11 | 12 | 12 |
| Look, size, reveal | 8 | 9 | 8 |
| Placement | 5 | 7 | 7 |

Against the end of KL2: 3 better, 8 the same, 1 worse (c03: the model gave the steps no icons). No overlaps or cut-offs in any set.

## Motion (`measure`)

| Set | Crossings | Empty views | Silences over 2.5 s |
|---|---|---|---|
| `kl2-final` and `kl2-ks6-final`, before KL3.5b | 2 | 16 | 3 |
| the same, after | 0 | 0 | 0 |
| `kl3-final` | 0 | 3 (short, on the way to fresh canvas or in a silent `back`) | 2 (4.3 s around a silent `back`, kl3-08) |
| `kl3-ks6` | 0 | 0 | 0 |

## Open points

| Point | Seen in | Goes to |
|---|---|---|
| Long pause around a silent `back`; `bigger` on the only item costs a retry; icon at the side not big enough; rows of card labels still small | kl3-08, c01, kl3-02 to 04 | KL3.fix5 (pause and retry fixed; the side icon fills its 20% column; small rows open, KL6) |
| The same sentence on every say line | kl3-03 | KL4 (checker) |
| A recap that keeps the names with a word under each | kl3-08 | KL4 caption |
| Something only spoken that should be shown ("Excel and PDF") | kl3-10 | KL6 guide tuning |
| One item with an icon, its peers without; steps without icons | kl3-04, c03 | KL4 (checker hint), KL6 |
| An almost empty picture for a goal that moves to the corner | kl3-06 | KL6 |
| Numbers, arrows, captions, timeline, funnel | c03, c05, c08, c12 | KL4, KL5, roadmap |
