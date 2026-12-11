# KS6 round 1: storyboard briefs on OpenAI `gpt-6-luna`

> **Status:** `Done` (round 1; fixes 1–5 done, 6–13 `ToDo`). Test plan: [storyboard-briefs.md](./storyboard-briefs.md). Part of [KS6](../key-snapshot-storyboard-plan.md). Date: 2026-12-11.

## What was run

- **Briefs and model:** 12 plain-language briefs (`apps/story/scripts/briefs/cases.json`), drafted by `gpt-6-luna` through `/api/spec-agent`.
- **Revisions:** each case got 2 revisions or more through `/api/revise-agent`, using the case's scripted notes and one free note. A Sonnet 5.5 agent judged each draft and revision against the test plan.
- **Visual checks:** I looked at the storyboards for c02, c03 and c05 in the lab, and an overlap probe measured every key snapshot.
- **Where the data is:** runs, notes and per-case findings are in `apps/story/test-runs/set-ks6-openai-r1/` (git-ignored, local). Each run opens in the lab's Test runs panel.
- **Totals:** 43 model steps: 12 drafts and 31 revisions. 444 s in all, 259k input tokens and 61k output tokens. The cost is unknown because `gpt-6-luna` has no price in `apps/story/src/lib/server/models/catalog.ts`.
- **Also reviewed:** your manual runs on `qwen3.5:9b` (`set-20261211-143555`, runs `lg6` and `97v`).

## Results

| Case | Run | First draft | Revisions | Main problem |
|------|-----|-------------|-----------|--------------|
| c01 media library | `…200916-c01` | ok in 1 attempt. Content right; the look can't be expressed | R1 changed the pattern (to `grid-catalogue`) for a look note; R2 restored it | no big icon with the label below and no fill; the title is not kept larger |
| c02 departments, org chart | `…200927-c02` | ok in 2 attempts, wrong structure. Leftover icons overlap the org chart | R1 no-op (2 attempts); R2 ok | no quadrants, no org chart, leftovers stay on screen |
| c03 onboarding steps | `…200952-c03` | ok in 1 attempt. Good apart from the arrows | R1 set `lines: yes`, which has no effect on a grid; R2 ok | no arrows between steps |
| c04 before / after | `…200957-c04` | ok in 1 attempt. Good; invented an intro | R1 no-op (already done); R2 **failed**: "skip the intro" | the mandatory intro |
| c05 quarterly KPIs | `…201006-c05` | ok in 3 attempts. The numbers are buried in labels | R1 and R2 **failed** (newlines in labels); R3 used `look: text`, `size: hero`, which renders tiny | no stat look; text at hero size renders small |
| c06 pricing tiers | `…201019-c06` | ok in 1 attempt. Good | the "Most popular" notes **crashed** 6 times (engine bug); unrelated notes ok | a box with 4 or more items crashes |
| c07 web architecture | `…201027-c07` | ok in 1 attempt. Cleanest case | R1 and R2 applied and contained | the mandatory intro |
| c08 roadmap | `…201043-c08` | ok in 1 attempt. Quarters glued into the labels | R1 half-applied (`lines` has no effect); R2 no-op after 3 attempts (33 s) | no timeline, no captions |
| c09 problem, solution | `…201053-c09` | ok in 1 attempt. Invented "Channel sync" | R1 only reworded a label; R2 removed the invented snapshot | no big number with a caption |
| c10 meet the team | `…201101-c10` | ok in 1 attempt. Good; the labels read "Anna CEO" | R1 no-op after 3 attempts (29 s); R2 ok | no second line (the role) |
| c11 platform ecosystem | `…201108-c11` | ok in 1 attempt. Good | R1 rewrote every say line instead of the line flow; R2 ok | no line direction; the say rewrite was not contained |
| c12 sales funnel | `…201114-c12` | ok in 2 attempts. Good order and highlight | R1 shrank everything instead of narrowing it; R2 spelled out "Ten Thousand" | no funnel; commas are banned |

**First drafts.** All 12 compiled: 9 on the first attempt. Content was kept in 10 of 12 cases. Two drafts invented an element: c09 added "Channel sync", and c04 and c07 opened with an intro that only exists because the guide requires one.

`gpt-6-luna` is clearly better than `qwen3.5:9b`. On the same brief (c01), the 9B model cut the four capabilities down to two and merged their say lines into one; `gpt-6-luna` kept all four, with one line each.

**Revisions.** Of the 31 revisions:
- **About 11 did what the note asked** (rename, tone, shorter line, remove a key snapshot, size).
- **7 changed something nearby instead, silently:** c01 R1, c03 R1, c08 R1, c09 R1, c11 R1, c12 R1 and c05 R3.
- **4 changed nothing** (c02 R1, c04 R1, c08 R2, c10 R1). Only c04 R1 was a correct "already done".
- **9 failed:** 6 because of an engine crash (c06), and 3 at the checker (c04 R2, c05 R1, c05 R2).

Approved key snapshots were never changed.

The 9B model showed the same pattern in your manual runs: 5 of its 9 revisions came back unchanged and still reported "revised".

**Main conclusion.** Most failures are not about model quality. The spec has no way to express what people ask for, and nothing tells them so. The model can't refuse, so it changes the nearest field it has, or returns the spec unchanged.

## Bugs found (engine and loop)

1. **A box with 4 or more items crashes.** A `boxes-side-by-side` box with 4 or more items switches to the grid layout (`withBoxLayouts`, `BOX_COLUMN_MAX`), and the room layout then produces `NaN` boxes. Story validation throws a plain `Error`. `compiled()` in `from-spec.ts` only catches `ScriptError`, so the route answers 502 "The call to gpt-6-luna failed."
   - **Reproduced without a model:** a spec with Pro holding 4 items throws; with 3 items it compiles.
   - **Impact:** every c06 note that added a fourth item to Pro. A first draft with four features in one plan would fail the same way.
2. **Elements from earlier pictures stay on screen and overlap.** In c02, the icons from scene 1 stay while 2.1 and 2.2 are laid out. The probe measured overlaps of 58% and 71% in 2.2. The spec compiled "ok", because the generate → check loop has no overlap check.
3. **Fields a pattern ignores are accepted.** `lines: yes` on `grid-catalogue` compiles and does nothing (c03, c08). A revision that sets it looks applied.
4. **Text at `size: hero` renders small and uneven.** In c05, "24% Revenue up" is smaller than "3% Churn" because longer text is shrunk to fit. "Make the numbers big" made them the smallest text in the frame.
5. **Failed attempts are not logged.** The issue lists of retried attempts are not stored in the run, so a retry (c12 draft, c05) can't be diagnosed afterwards.

## How the model is told to choose the frame layout

**The model chooses a layout only by picking a pattern.** Each pattern has one fixed arrangement:
- `intro`: one element in the centre;
- `title-and-columns`: the title at the top, then 1 or 2 columns;
- `grid-catalogue`: a grid, row or column (`arrange`);
- `hub-and-spoke`: a ring;
- `rail-detail`: the icon on a left rail, details on the right;
- boxes: a row.

The only other controls are one `size` for the whole key snapshot, `look` for all its items, `reveal` and `lines`.

**What it can't control:**
- positions or regions (top-left, a header row, quadrants);
- a different size for the title and the items, or "keep sizes fixed";
- whether earlier elements leave or stay;
- arrows or lines between peers;
- captions or second lines;
- pacing.

**New items are placed in the free space around what is already on screen.** So the layout depends on what is left over. In c02, the "grid" of three icons wrapped around the hero-size Marketing icon instead of forming a 2×2.

**The guide never says what can't be placed.** When a brief gives positions, the model silently drops them, or bends the closest pattern to fit (c02: four intros on qwen, an intro plus a grid on OpenAI).

## Big icon without fill, label below

**Why you couldn't get it.** The spec's `look` field offers `icon` (a filled colour circle, no label), `icon-label` (a card), `text` and `icon-label-left` (marked unsupported). None of them is an icon with the label below and no background.

The compiler already has that element: `emblem`, a card with `variant: 'icon-top'` and `surface: 'none'` (`from-spec.ts`). Only `regroup-circle` uses it, for its hub. A plain icon with no circle doesn't exist as a look either.

**Fix (small).** Expose `look: icon-top` (the emblem) and `look: icon-bare` (no circle) in the spec, the catalogue text and the JSON schema.

## Recommended adjustments, ranked

| # | Adjustment | Type | Effort | Fixes |
|---|------------|------|--------|-------|
| 1 | Fix the NaN layout of a box with 4+ items; catch every compile error in `compiled()` and return it as an issue, never a 502 | engine | S | c06; any plan or list with 4+ items |
| 2 | **"Can't do" channel in revisions:** add `unsupported: [{ note, reason }]` to the revision JSON. The lab shows "Not applied: …" next to the note, and an unchanged spec reads "no change: …" instead of "revised" | revision loop | S–M | c02, c08, c10 no-ops; c01, c03, c09, c11, c12 silent substitutes; your manual runs |
| 3 | Revision rules in the guide: keep pattern, main and items unless the note names them; never swap the pattern for a look or size note; change say lines only when the note is about speech | guide | S | c01 R1, c11 R1, c12 R1 |
| 4 | Expose the `icon-top` (emblem) and `icon-bare` looks | vocabulary | S | your big icon / label below / no fill case; c01, c02, c10 |
| 5 | Checker: reject fields a pattern doesn't use (`lines` on `grid-catalogue`) and labels with line breaks | checker | S | c03, c05, c08 |
| 6 | Overlap check in the generate → check loop (the probe in this round, as `lint.ts`); clear leftovers when a pattern lays out a new arrangement | engine + checker | M | c02 |
| 7 | Item `caption` (a second, smaller line) and a `stat` look (a big value with a small caption) | vocabulary | M | c05, c09, c10, c08 (quarter above), c06 (badge) |
| 8 | Title size: `title-and-columns` keeps the title at its size, larger than the items (`titleSize`, or per-element size) | vocabulary | S–M | c01, your manual brief |
| 9 | Relax the intro rule: open with `grid-catalogue` or `text-boxes` when the brief starts with content; a closing line may be its own key snapshot | guide + checker | S | c02, c04, c07, c05, c11 |
| 10 | New patterns: `process` (a row with arrows), `timeline` (a line with captions), `org-chart` (a tree), `quadrants` (2×2 in order), `funnel` | catalogue + engine | M each | c02, c03, c08, c12 |
| 11 | Allow thousands separators in labels (`10,000`) | parser + guide | S | c12, c05 |
| 12 | Log each attempt's issues in the run; add a price for `gpt-6-luna` | tooling | S | diagnosis, cost |
| 13 | Pacing ("slower") | vocabulary | — | later; rare in the briefs |

**Suggested order.** 1 to 5 together as one small fix round (bugs, the revision loop, and the looks you asked for). Then 6 to 9. Then the new patterns (10), one at a time, each with its brief from this set as acceptance.

## After fixes 1–5 (set `set-ks6-openai-r1b`)

Items 1 to 5 of the table above are done:
- the 4+ item box crash is fixed, and a layout error is now reported as an issue instead of a 502;
- revisions return `notApplied`, and the lab lists each one under the status line ("Not applied, 1.2: …");
- an unchanged spec with no reason is sent back to the model;
- the guide has "What a spec cannot express" and "Revising from notes";
- looks `icon-top` and `icon-bare` are added;
- the checker refuses fields a pattern ignores, and line breaks in labels and say lines.

Seven cases were redrafted and given the notes that failed in round 1:

| Note | Round 1 | After the fixes |
|------|---------|-----------------|
| c01 "big icons, label below, no card" | pattern swapped, look lost | drafted directly with `look: icon-top` |
| c01 "label below the rail icon", "title larger" | silent | 1 attempt; both listed in notApplied with the reason |
| c03 "arrows between steps" | `lines: yes`, no effect | 1 attempt; "the spec has no field for arrows" |
| c05 "numbers bigger than the words" | 2 failures (line breaks) | 1 attempt; listed as not possible |
| c06 "Most popular badge" | crash (502), 6 times | 1 attempt; "no field for a badge" |
| c08 "quarter above, one line" | half-applied, then a no-op | 1 attempt; listed with the reason |
| c10 "role as a second line" | no-op after 3 attempts, 29 s | 1 attempt, 2.4 s; listed |

Notes the spec can express still go through in 1 attempt: a star icon on Pro, `size: normal` on c01, a row instead of a grid on c10. The c02 draft used `icon-bare` for the four departments, unprompted.

**Still open:** items 6 to 13. Leftovers overlap the next picture (c02), and there is no caption, stat or title size, no quadrants, and no process, timeline, org chart or funnel patterns. Items 6–10 continue in the [KL plan](../plans/key-snapshot-layouts/master-plan.md).

## Next round

- Rerun these 12 cases after the fixes to compare.
- Add more cases (more than 10): mixed content, a long brief, three scenes, a brief that names exact positions, and non-English text.
- Compare models: Anthropic and Google once their keys are set.
