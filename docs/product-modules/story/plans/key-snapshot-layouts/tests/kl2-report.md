# KL2 report: spec v2 on OpenAI

Model `gpt-6-luna`, 2026-12-12. 30 plain-language briefs: the 18 of [kl2-briefs.md](./kl2-briefs.md) and the 12 KS6 briefs as regression. Compared with [baseline-report.md](./baseline-report.md). Every picture was looked at in the contact sheet (`/lab/storyboard?set=<set>`); the baseline was judged mostly from the spec text, so its Placement and Look marks are, if anything, too kind.

Three runs: `kl2-after` / `kl2-ks6` (first), `kl2-after2` / `kl2-ks6-2` (after fix round 1, not judged case by case), `kl2-final` / `kl2-ks6-final` (after fix round 2). The run files are local (git-ignored).

## Totals

| | Baseline | First run | Final run |
|---|---|---|---|
| Valid, KL2 briefs | 18 of 18 | 18 | 18 |
| Valid, KS6 briefs | 12 of 12 | 12 | 12 |
| First try, KL2 briefs | 16 | 11 | 17 |
| First try, KS6 briefs | 10 | 6 | 10 |
| Drafts with overlap or cut-off, KL2 briefs (`measure`) | 3 | 0 | 0 |
| Drafts with overlap or cut-off, KS6 briefs (`measure`) | 1 | 0 | 0 |

### KL2 briefs (passes of 18)

| Check | Baseline | First run | Final run | Target |
|---|---|---|---|---|
| Scenes | 17 | 16 | 16 | |
| Key snapshots | 3 | 16 | 17 | 13 |
| Layout | 9 | 17 | 18 | |
| Content | 9 | 17 | 16 | |
| Say lines | 16 | 16 | 17 | |
| Look, size, reveal | 11 | 10 | 13 | |
| Placement | 4 | 17 | 16 | 13 |

### KS6 briefs (passes of 12)

| Check | Baseline | First run | Final run | Target |
|---|---|---|---|---|
| Scenes | 12 | 12 | 12 | |
| Key snapshots | 4 | 10 | 11 | 8 |
| Layout | 9 | 8 | 10 | |
| Content | 8 | 11 | 10 | |
| Say lines | 11 | 9 | 12 | |
| Look, size, reveal | 8 | 5 | 9 | |
| Placement | 5 | 5 | 7 | 8 (missed by one) |

All 12 are better than the baseline. Four of the five partial placements need what the spec can't say yet (arrows, a line, big numbers, a funnel).

## Revisions (6 notes, final run)

| Note | Result |
|---|---|
| Bring back the heading | right |
| Three columns, Summer under Spring | partly: Summer lost its heading, all say lines were rewritten after a retry |
| Middle band about 40 percent | right |
| Statistics in the top row | right, say lines reordered too |
| Swap Alerts and Users | right |
| Logo to another corner, set in an approved picture | right: refused with the reason (faked in the first run) |

None was faked, and none was both done and listed as not applied.

## What the fix rounds changed

- **Retries**: boxes with items take one line per box, per item, or per box and item; harmless extra fields are dropped; an empty line gets a plain message.
- **Pictures**: cards and boxes take the shape of their cell, labels wrap onto two lines, text is about 36 px or more in nearly all drafts, rows and columns use about 87% of the frame's width, titles are not smaller than the items, rings have a dominant hub.
- **Code review**: see the Review section of [P2-spec-v2.md](../P2-spec-v2.md).

## Open points

| Point | Seen in | Goes to |
|---|---|---|
| `rail-detail` needs an extra line for the move; a retry for c01 in two of three runs | c01 | KL3 (the pattern goes away) |
| A box moved into another column loses its heading; its say lines are rewritten | kl2-05 note | KL3 |
| Text in uneven `rows` stays small (boss above a row of roles) | c02 | KL3 size rule; KL5 tree |
| A `center` picture with two lines for one item; `together` without a line | kl2-18, c07 | KL3 |
| A kept logo leaves for one picture | kl2-17 | KL3 (`others: keep` in the guide) |
| Icon and text pictures without cards stay modest with `size: large` | kl2-01, 16 | KL3 size rule |
| A strip across the top can still come out as a small card on the left | kl2-12 | KL3 |
| Quarter glued to the name ("Q1 Mobile App") | c08 | KL4 `headers`, KL5 timeline |
| Roles dropped from people cards | c10 | KL4 caption |
| Big numbers look like text | c05 | KL4 stat |
| Arrows between steps | c03 | KL4 sequence |
| Wording shortened ("Escalate >2 days"), tones nobody asked for | kl2-07, 16 | KL6 guide tuning |

Cost: unknown, the catalogue has no price for `gpt-6-luna`. About 7,100 tokens in and 400 to 2,400 out for a draft that passes at once, 3 to 14 seconds.
