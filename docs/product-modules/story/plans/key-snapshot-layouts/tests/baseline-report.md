# KL baseline: today's spec on the KL briefs

> **Status:** `Done` (2026-12-11). Step KL0.4 of the [master plan](../master-plan.md).
> This is the "before" that each KL phase compares with.

## What was run

- **Model:** OpenAI `gpt-6-luna`, through `run-briefs.ts` against the worktree's story app (port 3011).
- **Briefs:** [kl2](./kl2-briefs.md), [kl3](./kl3-briefs.md), [kl4](./kl4-briefs.md), [kl5](./kl5-briefs.md) (58 briefs, 19 notes) and the 12 [KS6 briefs](../../../test-plans/storyboard-briefs.md), drafts only.
- **Judging:** one Sonnet judge per set, from the spec text, with the KS6 checklist. Marks are strict, and strictness differs a little between judges.
- **Measured:** a local script compiled every valid draft and checked each key snapshot for top-level elements that overlap (more than 5% of the smaller one) or are cut by the frame (more than 5% outside). It replaces the planned look at two runs per set in `/lab`. No run was reviewed by eye.
- Run files stay local (`apps/story/test-runs/` is git-ignored).

## Totals

| Set | Drafts valid | Valid on first try | Seconds | Tokens | Overlaps | Cut off | Revisions run |
|---|---|---|---|---|---|---|---|
| kl2 | 18 of 18 | 16 | 185 | 119,631 | 2 | 1 | 5 of 6 |
| kl3 | 8 of 10 | 6 | 179 | 103,498 | 2 | 0 | 2 of 3 |
| kl4 | 11 of 12 | 9 | 134 | 95,354 | 1 | 1 | 4 of 4 |
| kl5 | 18 of 18 | 17 | 183 | 115,533 | 1 | 0 | 4 of 6 |
| **KL total** | **55 of 58** | **48** | **681** | **434,016** | **6** | **2** | **15 of 19** |
| KS6 | 12 of 12 | 10 | 107 | 81,654 | 0 | 1 | — |

The 15 revisions took 84 seconds and 100,106 tokens. Cost is unknown: `gpt-6-luna` has no price in `apps/story/src/lib/server/models/catalog.ts`.

**Valid is not the same as right.** Nearly every draft compiles, but most miss the thing the brief is about, because the spec has no word for it.

## Drafts

Only the checks that are partial (p) or fail (f) are listed. KS = key snapshots, Look = look, size and reveal.

### kl2: title, columns, widths, rows, cells, leftovers

| Brief | Misses | Finding |
|---|---|---|
| 01 no title | KS p, Content p, Look p, Placement p | The first icon becomes a hero intro; the other two sit beside it, so the row is off-centre |
| 02 title stays | KS p, Placement p | Right in the end, but the heading opens centred |
| 03 title dropped | Scenes p, KS p, Look p, Placement p | Works only because a new scene moves the view away |
| 04 three shifts | KS p, Content p | Boxes give three columns; the second "Handover" had to be renamed |
| 05 four grades | KS p, Pattern f, Content p, Look p, Placement f | Squeezed into two columns, terms glued into labels; overlap |
| 06 now, next, later | KS p | Boxes fit |
| 07 narrow left | Pattern f, Content p, Look p, Placement f | One column under a heading; overlap |
| 08 third, two thirds | KS p, Content p, Placement f | Right order, no widths |
| 09 wide middle | KS p, Pattern p, Look f, Placement f | No bands; "Raw steel" is mostly outside the frame |
| 10 two rows | KS p, Content p | Passes through the default 3 + 3 grid |
| 11 uneven rows | KS p, Pattern p, Placement p | Two key snapshots stand in for two rows |
| 12 thin top band | Pattern p, Look p, Placement f | No band across the top |
| 13 quadrants | KS p, Content p, Placement p | Right order by default; quadrant names only spoken |
| 14 top right | KS p | Alerts is top right only because it is second in the list |
| 15 nine, centre | KS p, Pattern p, Placement p | A ring with lines instead of a 3 × 3 block |
| 16 leftovers gone | KS p, Pattern p, Content p, Say p, Placement p | Old items are gone; an invented heading sits in the middle of scene 2 |
| 17 logo in corner | Pattern p, Look p, Placement f | The logo leaves |
| 18 replace mid-scene | KS p, Pattern p, Content p, Say p, Placement p | Old items are gone; invented opening |

### kl3: zoom, move on, back

| Brief | Misses | Finding |
|---|---|---|
| 01 details inside | Scenes p, Pattern p, Placement f | `rail-detail` puts Triage at the left, not at the top |
| 02 as the title | Scenes p, Pattern p, Placement p | No zoom; Monitoring fully covers "IT services" |
| 03 alone | Pattern p, Content p, Placement f | Invented hub; `size: hero` silently does nothing |
| 04 to the sidebar | Placement p | Right picture, no widths |
| 05 new chapter | KS p, Pattern p, Content p, Placement p | No captions per warehouse |
| 06 goal stays | Pattern p, Content p, Placement p | Goal at the top centre, not the corner; overlap |
| 07 slide to a topic | Scenes p, KS p, Pattern p, Placement f | Heading at the top, not large on the left |
| 08 back, lines | **not valid** | Can't show "Painting" again |
| 09 back, pillars | Pattern p, Content f, Look p, Placement f | Returning pillars are new, renamed elements |
| 10 back, whole | **not valid** | After the zoom, the other parts are gone |

### kl4: numbers, captions, arrows, highlight

| Brief | Misses | Finding |
|---|---|---|
| 01 count up | Content p, Say p, Look f | A plain text; the small line is dropped |
| 02 KPI row | Pattern p, Look f, Placement f | Number and name in one label, at one size |
| 03 number, label | Pattern p, Look f, Placement f | Number and label at the same size |
| 04 roles | Content p, Look f | Roles glued in with hyphens ("Head-of-People") |
| 05 status | Pattern p, Content p, Look p, Placement f | States glued into labels; heading cut off |
| 06 price line | KS p, Pattern p, Look p | Boxes stand in for captions |
| 07 arrows | Pattern f, Placement f | No arrows, and nothing says so |
| 08 numbered steps | Content p, Look f, Placement f | Numbers typed into labels; overlap |
| 09 pipeline | Pattern f, Look p, Placement p | No arrows |
| 10 highlight each | **not valid** | Teams are gone after the first zoom |
| 11 dim the others | KS f, Look f | No dimming; one grid with a tone on Pro |
| 12 one sentence | Scenes p, KS p | Works today; invented opening |

### kl5: timeline, tree, compare, sides, sub-bullets, cycle

| Brief | Misses | Finding |
|---|---|---|
| 01 quarters | KS p, Pattern p, Content p, Placement f | A row with glued labels, no line |
| 02 history | Pattern p, Content p, Look f, Placement f | 2024 can't be bigger |
| 03 now, next, later | KS p, Pattern p, Look f, Placement p | Boxes stand in for columns |
| 04 org chart | Pattern f, Content p, Placement f | A ring, roles glued in |
| 05 divisions | Scenes f, KS p, Pattern f, Content f, Look p, Placement f | A ring; a spoken remark became a scene |
| 06 modules | Pattern p, Placement f | A ring; the zoom in scene 2 works |
| 07 before, after | KS p, Placement p | Boxes fit; no divider |
| 08 old, new | KS p, Placement f | Boxes fit; no widths |
| 09 pros, cons | KS p | Boxes fit |
| 10 pricing engine | Scenes f, KS f, Pattern f, Content p, Look p, Placement f | One picture split into four |
| 11 warehouse | Pattern f, Look p, Placement f | One ring of six |
| 12 support bot | Pattern f, Content p, Say p, Placement p | A ring |
| 13 findings | KS p, Pattern p, Placement f | One box per finding |
| 14 agenda | Pattern p, Say p, Look p, Placement f | Sub-points flattened; overlap; one-word lines |
| 15 risks | Scenes p, KS p, Pattern p, Look p, Placement f | Split into three scenes |
| 16 feedback loop | KS p, Pattern f, Content p, Placement f | A row, no circle (see "Brief corrected") |
| 17 plan-do-check-act | KS p, Pattern f, Placement f | A 2 × 2 grid, no arrows |
| 18 flywheel | Pattern f, Placement f | Donors is the hub, not a step |

## Revisions

| Outcome | Count | Notes |
|---|---|---|
| Correctly left unchanged, with a reason | 8 | kl2-03, kl2-05, kl2-11, kl2-17, kl3-04, kl4-12, kl5-01, kl5-12 (already so) |
| Partly done | 6 | kl3-07, kl4-03, kl4-05, kl4-07, kl5-04, kl5-17 |
| Done by a trick | 1 | kl2-14: items reordered, but the say lines were not, so a line no longer matches its item |
| Not run | 4 | kl2-09, kl5-08, kl5-13 (no such picture in the draft), kl3-10 (draft not valid) |

`notApplied` works for plain "no field" cases. It fails when the model can fake the change: "1 Plan" for a number badge, "blocked" typed into a label, a bigger size for the whole picture.

## Did the expected gap show?

It did for most briefs. It did **not** for kl2-03, 04, 06, 10 and 14, kl4-12 and kl5-09. For these, today's result is already acceptable or lucky, so the phase must keep it, not only fix the others.

Two results are worth keeping in v2: titled boxes already work for comparisons and uneven columns, and a sentence alone on new canvas works as a closing takeaway.

## Findings that new layouts alone don't fix

| # | Finding | Evidence | Fix in |
|---|---|---|---|
| 1 | The "open with an intro" rule makes the model invent an opening. It is the most common miss | about half of the KL drafts, 7 KS6 cases | KL2 (v2 opening rule) |
| 2 | Labels must be unique, so the same word can't appear twice and returning items get new names | kl2-04, kl3-09 | KL2; returning items in KL3 |
| 3 | `size` on `zoom-into` without items is accepted and ignored | kl3-03 | KL2 checker, KL3 |
| 4 | The guide doesn't say which element `size` changes | kl3-07 and kl4-03 revisions | KL2 guide |
| 5 | The guide doesn't say what is still on screen after a zoom, and the checker message names internal verbs ("explain", "regroup") | kl3-10, kl4-10 | KL2 messages, KL3 guide |
| 6 | The model fakes missing features inside labels (numbers, states, hyphenated roles) | kl4-04, 05, 07, 08; kl5-17 | KL2 guide; real fields in KL4 |
| 7 | The model changes something and also reports the note as not applied | kl5-04 revision | KL2 revision rules |
| 8 | Reordering items in a revision leaves the say lines behind | kl2-14 revision | KL2 revision rules |
| 9 | Commas are banned in labels, so "10,000" becomes "Ten Thousand" | kl3-06, c12 | KL2 parser |
| 10 | One picture is split into several scenes or key snapshots | kl5-05, 10, 15; c04 | KL2 guide, KL5 layouts |
| 11 | Elements overlap or are cut off in valid drafts, and nothing checks it | 9 of 67 drafts | KL1 (`place`, overlap lint) |
| 12 | Issues of retried attempts aren't stored, so retries can't be explained | all sets | KL2 (small tooling fix) |

## KS6 regression: numbers to hold

Against round 1: 2 better (c01, c09), 1 worse (c04, which now builds its boxes in 5 key snapshots), 9 the same. The c02 overlap didn't occur in this draft.

Valid 12 of 12, on the first try 10 of 12, overlaps 0, cut off 1 (c12).

| Check | Pass | Partial | Fail |
|---|---|---|---|
| Scenes | 12 | 0 | 0 |
| Key snapshots | 4 | 6 | 2 |
| Pattern | 9 | 2 | 1 |
| Content | 8 | 4 | 0 |
| Say lines | 11 | 1 | 0 |
| Look, size, reveal | 8 | 3 | 1 |
| Placement | 5 | 2 | 5 |

One run per brief: a difference of one case in a later phase can be chance. Rerun the case before calling it a regression.

## Brief corrected

`kl5-16` said "the five" but names four steps. It now says "the four". The baseline ran with the old text, so its extra fifth item is the brief's fault, not the model's.
