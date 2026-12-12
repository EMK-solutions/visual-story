# KL5 — Timeline, tree, compare, inputs and outputs, cycle, sub-bullets

Master plan: [master-plan.md](./master-plan.md) · Status: in progress · Built on: [P4-tier1.md](./P4-tier1.md), KL4.1 to KL4.4 (foundation)

## Context

KL4 gives the spec its missing words, and its foundation has a place for every new layout: an entry file, a geometry file and a stub that says `arrives in KL5`. KL5 fills those in: five layouts that show how things relate, and bullets with smaller points under them.

Read first: [P4](./P4-tier1.md), Design and Review · [vocabulary](./vocabulary.md) §6 · [kl5-briefs](./tests/kl5-briefs.md) and `apps/story/scripts/briefs/kl5.json` · `packages/story-core/AGENTS.md` · `verbs/geometry/types.ts`, `verbs/place-tracks.ts`, `verbs/place-ring.ts`, `layouts/catalogue.ts`, and `verbs/geometry/sequence.ts` with `layouts/entries/sequence.ts` as the pattern to follow.

Rules: as in P4. No existing spec or script changes its JSON. **No foundation step in this phase**: the shared types, fields and dispatch points are there since KL4.

## Design

### What each layout does

All of them read `title`, `others`, `look`, `size`, `bigger`, `reveal` and `say`, sit in the body area, and report `"place": …` issues through `assertReadable` as the old layouts do. New items take one say line each.

| Layout | Picture | Reads | Items | Lines |
|---|---|---|---|---|
| `timeline` | stops side by side on one line; caption above, label below | `items`, `widths` | 2 to 7 | the line itself, always |
| `tree` | `main` at the top in the middle, the items in one row below | `main`, `mainLook`, `items`, `lines` | 2 to 6 | plain elbows, default yes |
| `compare` | two headed columns with a divider, left first | `columns` (exactly 2), `headers`, `widths` | 1 or more a side | none |
| `sides` | inputs left, `main` in the middle, outputs right | `main`, `mainLook`, `columns` (exactly 2), `lines` | 1 to 5 a side | arrows in and out, default yes |
| `cycle` | items on a circle, clockwise from the top | `items`, `lines` | 3 to 8 | an arrow to the next, the last one back to the first; default yes |

Numbers in design pixels, times `unit`:

- **Timeline.** A stop is a card of the variant `stop`, without a surface: caption (type 34) in the upper part, a dot in the exact middle, the label (type 33, up to two lines) in the lower part. Natural size 360 × 340, the dot 36, or 84 with the item's icon in it. The dots of all stops are on one height, also with `bigger`: a stop grows around its dot. The line is drawn from dot to dot (`PlaceLink` with `arrow: 'none'` between the dot parts), so it grows with each stop. `widths` gives larger and smaller stops ("Now biggest, Later smallest"): a wider share has a larger scale, as in a row.
- **Tree.** `main` in the upper 35%, at 1.3 times the scale of the items, the items in equal tracks below, at least 90 between them for the lines. Lines `arrow: 'none'`, `route: 'elbow'`, from the bottom of `main` to the top of each item.
- **Compare.** `columns` with `headers` through `placeHeaded`, gap 96; the divider is a `shape: line`, 4 wide, as high as headers and items, in the middle of the gap, `tone: neutral`. Default widths equal. Without `headers`: an issue, `compare needs two headers, like headers: Before, After`.
- **Sides.** Tracks 30%, 40%, 30%, so `main` stands in the middle of the frame whatever the two counts are; `main` at 1.3 times the scale of the larger side. Each side is a stack centred in its height. Order of the beats: inputs, `main`, outputs. `main` has a line of its own here; with one line fewer it comes together with the first output (`joinsNext`).
- **Cycle.** Places from `directions(count, TOP)`, so 4 items stand top, right, bottom, left. As wide and as high as the area allows. At least 60 of every arrow is visible. No `main`: something in the middle is a `ring`. `numbers` is not read.

### Sub-bullets

```
- layout: column
- items: Late deliveries [Old vans, Night shifts], Wrong items [Labels]
- look: text
```

With `look: text` in `column`, `columns` or `sidebar`, an item with sub-items is a list without a surface: the label (type 33), below it its points, 24 px type, indented by 36, with a bullet. Without `look: text` sub-items stay what they are today: a box with its content. Lines: one per item, or one per item and point, or one per point, as for boxes (`revealBeats`).

### Identity

Nothing new: labels decide. An element keeps its content, so a card in a `row` can't become a stop of a `timeline` while it is on screen; the message names the two pictures, as for other looks. In the other four layouts the items are ordinary cards, texts or icons, so `center` → `cycle` or `row` → `tree` just moves them.

### Tracks

| Order | Steps | Branch | Needs | Model |
|---|---|---|---|---|
| during KL4 | **D** tree, cycle, sides: KL5.1 to 5.3 | `feat/story-ks-layouts-p5-d`, from `-p4` after KL4.4 | the foundation only | Sonnet, Sonnet, Opus |
| after KL4 is in `dev` | **E** timeline, compare: KL5.4, 5.5 | `-p5-e` | captions and headers of KL4 | Opus, Sonnet |
| the same time | **F** sub-bullets: KL5.6 | `-p5-f` | — | Opus |
| then, alone | KL5.7 guide, catalogue, exports | `feat/story-ks-layouts-p5` | all | Sonnet |
| then, alone | KL5.8 briefs and report | `-p5` | all | Haiku runs, Opus judges |

| | Changes | Creates or fills in |
|---|---|---|
| D | `place-ring.ts` | `geometry/tree.ts`, `cycle.ts`, `sides.ts`; `layouts/entries/tree.ts`, `cycle.ts`, `sides.ts`; tests `place-tree`, `place-cycle`, `place-sides`, `spec-relations` |
| E | — | `geometry/timeline.ts`, `compare.ts`; `layouts/entries/timeline.ts`, `compare.ts`; `stop-card.ts`, `spec-stop.ts`, `spec-divider.ts`; tests `spec-timeline`, `spec-compare-layout` |
| F | `spec-check.ts` (`subItemIssues`), `place-forms.ts`, `apps/story/src/components/Stage.tsx` (list without paper) | `spec-list.ts`, `bare-list.ts`, `features/sub-bullets.ts`; test `spec-sub-bullets` |

Every other file is closed, as in P4 (Tracks), with the same rule: stop and report. Worktrees, reports for the guide and joins work as in P4. Join order: D, E, F. After each join `pnpm check` and `measure --recompile` of `kl2-final`, `kl3-final`, `kl4-after` and `kl4-ks6`: no key snapshot may change.

**Starting D during KL4.** D needs no word that KL4 builds: its brief captions ("Dana Kim — Head of Operations") are checked after the join. It takes the place of the first KL4 track that is done, so never more than three implementers run. It stays on its own branch and goes into the KL5 pull request, so **KL4's review does not grow**. The risks: a KL4 fix round changes the geometry helpers D uses, and KL4 is squashed, so D must be moved with `git rebase --onto dev <commit of KL4.4> feat/story-ks-layouts-p5-d`. Both cost minutes, as D has nearly only new files. If KL4 needs more than one change to a foundation file after KL4.4, hold D.

E and F could start after KL4.13, while the KL4 briefs run. Not recommended: the fix rounds of KL3 changed exactly the card and text code they build on.

Time: the table in [P4](./P4-tier1.md), "Time (estimate)".

## Steps

### [x] KL5.1 Tree — track D, Sonnet

- Files: `verbs/geometry/tree.ts` (`TREE: LayoutGeometry`), `layouts/entries/tree.ts` (`arrivesIn` goes; `needsMain`, `mainWord: 'the element at the top'`, defaults `lines: true`, `mainLook: icon-label`; example "An org chart: Dana on top, three people below").
- `place`: `placeTracks` for the row in the lower part, `main` by itself above, both from the same `groupScale` rules. `cells`: the cells of the row.
- `lines: no` removes the lines. More than 6 items: `assertReadable` with the advice `a grid, or fewer items`. One item: `a tree needs at least two items below main; use column for one`.
- Tests `place-tree.test.ts`: 2, 3, 4, 6 items; `main` centred over the row; every line starts at the bottom of `main` and ends at the top of its item, and crosses no box; `bigger` on `main` and on an item. `spec-relations.test.ts`: kl5-05 (name at the top, clearly larger), kl5-06 (tree, then `zoom into Billing`); ring → tree with the same elements: the arrows go and plain elbows come, nothing is new; `center` with Dana, then the tree.
- Docs: guide text, catalogue example and vocabulary lines in the report, not in files. The same for every track step.
- Acceptance: `pnpm --filter @visual-flow/story-core test`.
- Parallel: yes, with the KL4 tracks, E and F; inside the track in order

### [x] KL5.2 Cycle — track D, Sonnet

- Files: `verbs/place-ring.ts` (exports `directions`, `axis`, `TOP` and `largestFit`; no other change), `verbs/geometry/cycle.ts` (`CYCLE`), `layouts/entries/cycle.ts` (defaults `lines: true`; example "Plan, do, check, act as a loop").
- The largest scale at which no two boxes are closer than needed for a 60 px arrow, and all are inside the area. `bigger` enlarges one and keeps the angles.
- The arrow from the last to the first comes in the beat of the last item.
- `check`: fewer than 3 items: `a cycle needs at least three items; use sequence for two`. `main` given: the message of `unreadFields` with `for something in the middle use ring`.
- Tests `place-cycle.test.ts`: 3, 4, 5 and 8 items; 4 items at exactly top, right, bottom, left; no arrow crosses a box; every arrow at least 60 visible. `spec-relations.test.ts`: kl5-16, kl5-17, kl5-18 (the opening item stays and moves into the ring: two new items, two lines); a cycle of 3 that gets a fourth item: the closing arrow moves; `numbers: yes` is refused.
- Parallel: as KL5.1

### [x] KL5.3 Inputs, system, outputs — track D, Opus

- Files: `verbs/geometry/sides.ts` (`SIDES`, with `joinsNext: (body) => [body.main]`), `layouts/entries/sides.ts` (`mainWord: 'the element in the middle'`, default `lines: true`; example "Three inputs, the engine, two outputs").
- The engine body is `{ layout: 'sides', main, columns: [inputs, outputs] }`. `bodyIds` gives `main` between the two, as `bodyLists` does since KL4.1; check that the cast, the beats and the links agree on this order.
- Links: input → `main`, `main` → output, arrow `end`.
- `check`: not exactly two columns: `sides needs columns: inputs | outputs`; an empty side says the same.
- Tests `place-sides.test.ts`: 3 | 2, 1 | 5, 3 | 3; `main` in the middle of the frame in each; arrows cross no box; two arrows that end at `main` don't share their start. `spec-relations.test.ts`: kl5-10 with 6 lines and with 5; the order of the beats; kl5-11 (`main` the largest); kl5-12 with `lines: no`; `main` on screen before (from `center`) has no line: 5 lines; one more output in the next picture: one new item, one line.
- Parallel: as KL5.1

### [x] KL5.4 Timeline — track E, Opus

- Files: `verbs/stop-card.ts` (`stopLayout(card, children, width?): CompositeLayout`), `verbs/spec-stop.ts` (`STOP: SpecialContent`; a stop is asked for by the layout, whatever the look), `verbs/geometry/timeline.ts`, `layouts/entries/timeline.ts` (`isTiled: true`; example with four quarters).
- Elements of a stop: the card, its label (`titleId`), caption (`captionId`), and the dot (`dotId`): a `shape: circle`, or an `icon` in a circle when the item has one; the tone of the item, else `accent`. `fit`: the width of its cell, the label on two lines when one does not fit. A label over two lines at the smallest type is an issue: `"…" is too long for a stop of 5; at most 28 letters`.
- A caption that a kept stop gets later follows KL4.5: it has its place above the dot from the start, so nothing moves.
- A stop without a caption: allowed, the place above it stays empty. `status`, `numbers`: an issue. `direction: down`: an issue, `a timeline runs across; use sequence with direction: down`.
- Tests `spec-timeline.test.ts`: kl5-01 (4 quarters), kl5-02 (opening text, 5 years, `bigger: 2024`), kl5-03 (`widths: 45%, 33%, 22%`); all dots on one height in each; the line ends at the last dot that shows; a mix of one-line and two-line labels; 7 stops; icons in the dots; a stop added in the middle; a `row` card that becomes a stop: the message; zoom into one stop and `back`.
- Acceptance also: the dot and the line look right in the player at 1920 px (check by hand in `/lab/storyboard`, done by the lead after the join).
- Parallel: yes, with F; inside the track in order

### [x] KL5.5 Compare — track E, Sonnet

- Files: `verbs/geometry/compare.ts` (`COMPARE`), `layouts/entries/compare.ts` (`isList: true`; `check`; example "Before and after"), `verbs/spec-divider.ts` (`dividerElements`: one `shape: line` element, id `compare-divider`, when a picture has this layout).
- The divider comes with the first beat, stays from one `compare` to the next, and leaves with the picture. It is never dimmed and no highlight can list it. `pictureIssues` must not count it as an overlap (`BACKDROPS`, if it does, through its gap).
- Left column first: the order of `columns`.
- `widths`: two values; the divider stands in the gap, wherever that is.
- Tests `spec-compare-layout.test.ts`: kl5-07 (3 | 3, six lines, and `together` with one), kl5-08 (40/60, then 50/50 as its note asks), kl5-09 (then a closing line alone: the divider leaves); 4 | 2; headers missing; three columns: `compare has two columns; use columns with headers for three`; icons only on one side; highlight of one item.
- Parallel: as KL5.4

### [x] KL5.6 Sub-bullets — track F, Opus

- Files: `verbs/bare-list.ts` (`bareListLayout(children, titleId, elements): CompositeLayout`: label 64 high, points 46 high, gap 8, indent 36, no padding), `verbs/spec-list.ts` (`LIST: SpecialContent`), `verbs/features/sub-bullets.ts`, `verbs/spec-check.ts` (`subItemIssues` allows `look: text` in a layout with `isList`), `verbs/place-forms.ts` (a list shows as `container`, its children through `inside`), `Stage.tsx`.
- The points of one column share one type size, also when items have different counts. The smallest scale follows from 20 px type: 0.84. Too many: the advice is `columns, or fewer points`.
- A point with a caption, status or sub-items of its own: an issue. An icon before the label of the item: drawn at its left, label and points aligned.
- The item listed later without its points keeps them, as a box does; `look: text` for an item that was a box on screen: the message for other looks.
- Tests `spec-sub-bullets.test.ts`: kl5-13 (5 causes under 3 findings, with 3 lines, with 8, and with one per point), kl5-14 (a kept heading, points 2, 2, 1, `widths: 45%, 55%`), kl5-15; the left edges of labels agree and those of points too; a point that comes in the next picture; sub-items without `look: text` still give the same JSON as before.
- Parallel: yes, with E

### [x] KL5.6b Fixes after a look at the pictures — Opus

- `compare` with `bigger`: both columns keep their width, so the divider stays where it is and every item keeps its half of the gap free. The cards get smaller where the larger one needs the room (`TrackPlan.isFixed`).
- `compare`: the items start right under the headers. All cards share one scale and one height, also with `widths` (`TrackRules.isOneScale`, `evenIn`), so the rows of both sides line up.
- `main` of `tree` and `sides` without an icon is a card beside cards; `mainLook`, or a `look` without a surface (`text`, icons alone, `stat`), keeps it words.
- `tree` with five or six items that all have an icon, and no look written: `icon-top`. `step-cards.ts` needed no change of code for it.
- Files outside `geometry/` and `entries/`: `place-lead.ts`, `place-tracks.ts`, `spec-cast.ts`, `spec-fit.ts`, `step-cards.ts` (comment). Tests in `spec-compare-layout` and `spec-relations`.

### [x] KL5.7 Guide, catalogue, vocabulary, exports — Sonnet, alone, after all joins

- Files: as KL4.13. `layouts/released.ts` goes: everything is released. `arrivesIn` goes from the types, with its test. A demo spec with all five layouts.
- The table "words in the brief → layout" gets five rows. No word may belong to two layouts: "now, next, later" is today with `columns` and stays there; "before and after", "vs" go to `compare`. The sentence on `ring` says: no middle element → `cycle`, inputs and outputs → `sides`.
- "What a spec cannot do yet" keeps: caption and label of a timeline can't swap sides; numbers in a cycle; a second level in a tree.
- Cut the weaker of two examples of `columns` (compare shows headed columns). New limit in `guide.test.ts`: **26,500** (26,900 since KL5.fix1).
- `revise-spec.ts`: "as an org chart" → `layout: tree`; "equal width" → `widths: 50%, 50%`; "swap above and below the line" → not possible.
- Tests: every catalogue example and the demo spec compile; a caption on `main` of a tree and on its items (kl5-04: the case that needs tracks A and D).
- Acceptance: `pnpm check`; by hand in `/lab/storyboard`: each of the five layouts once, played to the end.
- As built: the demo spec is `apps/story/scripts/town-library.spec.md`. Two examples of `grid` (the strip on top, the corner that stays) are cut too, for the size. One more draft hint: a brief that asks to highlight each in turn, and a draft that highlights one item only.
- Parallel: no

### [x] KL5.fix1 Drafts, findings of the live round — Opus

New drafts only, never a revision. Each acts only where the result is certain.

- **Dates as labels** (`verbs/spec-dates.ts`): when every stop of a timeline has a date as its label and something else as its caption, the two change places, and `bigger`, `at`, `via` and the highlights follow. Not when a stop or a milestone is also an element of another picture, or when the milestone is too long for a label.
- **`columns` in a layout with one list** (`timeline`, `cycle`, `row`, `sequence` across) become `items`, with one item per column or all in one column. They go when they only repeat the items or their captions.
- **The only icon among three or more items** goes in the whole story, and costs no second try. Not when the brief speaks of an icon, logo or picture, nor where the element is alone, a heading, shown by its icon, or beside others with one. When the brief asks for one icon ("a rocket icon", kl2-12) it stays and the hint is silent.
- **Equal `widths` in a timeline** stay: the picture is the same.
- Tests: `spec-draft-slips.test.ts`.

Revisions, from six live notes:

- **Swap above and below the line** is possible: label and caption of every stop change places, with the name in `bigger` and in the later key snapshots of the scene. It is not where a stop is also in an approved key snapshot or in a scene without notes, since a label is the name of its element: then the note goes to `notApplied`. A later key snapshot that keeps the old name compiles, with a new element.
- **Plain lines instead of arrows**: `lines` false, and `notApplied` with `partly`.
- **A sentence never becomes a bare label** (`verbs/revised-lines.ts`): told once, never on the last attempt. Points beside their item are not possible.
- Tests: `revised-lines.test.ts`.

### [x] KL5.fix2 Review findings — Opus

- **Texts of a timeline stand at one height** whether the browser needs one line or two. A text with room for two is drawn from the side of the dot (`towardsDot` in `stop-card.ts`, used by `Stage.tsx`), and its box no longer depends on an estimate. A heading after a zoom into a stop is drawn the same way, so it does not hop when the move starts. Measured in Chrome, the drawn text of 115 pictures of 4 to 7 stops: 73 uneven before (up to 19 px), none after (at most 0.4 px).
- **A stop that was the title of its inside is whole again** in any body, with its dot and the caption it has by then. An icon given earlier counts when the steps around it come back, so a sequence shown again has one look.
- **New items match the one step that stays** wherever two lists stand side by side (`compare`, `columns`), not only in `columns`.
- **Advice that was tried**: the key snapshot and the look that keep an approved picture (`verbs/old-look.ts`); `via: zoom into X` for a stop alone in the next picture; `lines: no` where the arrows of `sides` have no room.
- **Draft hint**: an element alone as words, then among cards. Only where `look: icon-label` in both key snapshots compiles and makes all items cards.
- **A refused key snapshot goes back by itself** (`withRefusedKept` in `revise-spec.ts`): when all notes of a key snapshot are in `notApplied`, none `partly`, and the reply changed it all the same, the old fields and say lines return and the reason stays. Not with general feedback, not when the key snapshot is gone, and only when the rest of the revision then passes and leaves its picture as it was. Else the message is sent as before. Only on the last attempt: before that the model is told, as it may have done the work and listed the note by mistake. Of the stored final revisions only kl5-13 of `kl5-r2n` changes: unchanged, with its reason.
- Tests: `spec-review-kl5.test.ts`, `spec-hints.test.ts`, `stage.test.ts`, `refused-notes.test.ts`.

### [x] KL5.fix3 Second review — Opus

- **The only icon of a picture stays** also when the brief names what it shows (a part of the icon's name of 3 letters or more, singular or plural: "a small rocket") or has another word for it (sign, mark, tick, check, photo, drawing, badge). The hint then asks, as before. In doubt it stays.
- **A refused key snapshot goes back** only when every other picture stays as the reply drew it, and never with more than one note on it. Else the message as before.
- **Dates as labels** are swapped under a title too, unless the title has the name of a stop.
- **The middle of `sides`** has no say in the look of new inputs and outputs.
- **The advice for an approved picture** names `main-look` where that is the field that works.
- Tests: `spec-draft-slips.test.ts`, `refused-notes.test.ts`, `spec-review-kl5.test.ts`.

### [x] KL5.8 Briefs and report — Haiku runs, Opus judges

- The only paid step of the phase, after all joins.

| Run | Calls |
|---|---|
| 18 drafts of `kl5.json`, set `kl5-after` | 18 |
| 6 notes: kl5-01, 04, 08, 12, 13, 17 | 6 |
| all 12 KS6 cases, set `kl5-ks6`, the last measure of the plan | 12 |
| **Total** | **36**, at most 12 more after fixes |

- As run: 33 calls on a server with old code (`kl5-after`, `kl5-ks6`, `kl5-older`, don't count), then 39 valid ones: `kl5-r2` 18 drafts and 6 notes, `kl5-r2n` 3 notes again, `kl5-r2-ks6` 12. The user approved 30 calls beyond the 48. [Report](./tests/kl5-report.md).
- `tests/kl5-report.md` against `kl5-baseline` and `kl0-ks6-baseline`. Target: at least 15 of 18 drafts match; of the notes, 04 and 08 applied, and 01, 13, 17 applied or named as not possible, never ignored; KS6 no worse than after KL4. Also look at briefs of earlier sets that now get a KL5 layout by mistake: run `measure` and compare the layouts used.
- Closes the plan: statuses in `master-plan.md`, `story/README.md` and `roadmap.md` are the lead's.
- Parallel: no

## Risks and edge cases

- **The model picks between 13 layouts.** `timeline` or `sequence`, `cycle` or `ring`, `compare` or `columns` are near each other. The table of words decides; the report counts wrong picks on their own, so that the fix is in the guide, not in the engine.
- **Many captions over a narrow timeline.** Seven stops leave 220 px each: long labels don't fit. The message says how many letters do.
- **The divider is the first element that no one wrote.** `labelOf` must name it, so that no message shows its id, and `spec-compare` must not report it.
- **Arrows that meet at one point of `main`** in `sides` with 5 inputs: they spread over the side of `main` only as far as straight lines between box centres do. If it looks crowded, the fix is in `geometry/sides.ts` (more height for `main`), not in `stroke.ts`.
- **Zoom into an item of a tree or cycle** leaves lines that end outside the view. The line lint of `offFrameConnectors` covers it since KL3; one test each in `spec-relations`.
- **D is written before captions and headers exist.** Its tests use labels alone. KL5.7 has the tests that need both.

## Deviations from the master plan

1. No foundation step: it is part of KL4. The steps are regrouped in three tracks and renumbered.
2. Track D starts during KL4, on its own branch.
3. Tree, cycle and sides have their own geometry. The master plan names `explain below`, `explain sides` and `reshape cycle`; those verbs move what is on screen and can't show a whole picture.
4. In `sides` the main element is revealed and spoken in order, between inputs and outputs. In every other layout `main` comes first.
5. Sub-bullets need `look: text`. Sub-items without it stay boxes, so no approved picture changes.
6. Timeline: one direction, and caption above, label below, always. The note of kl5-01 (swap them) swaps label and caption of every stop (KL5.fix1).
7. Different sizes of timeline stops: one with `bigger`, several with `widths`. There is no size per item.
8. `lines` stays yes or no. For "plain lines instead of arrows" (note kl5-12) the spec can only leave the lines out; the reviser should say so.
9. The guide limit goes to 26,500, and to 26,900 with KL5.fix1.
10. Opus for sides, timeline and sub-bullets: they touch the order of beats or the shape of elements.
11. KL5.4 opened three files outside track E: `spec-cast.ts` (a later caption of a stop, its label as a title, the message for a card that becomes a stop), `place-plan.ts` (`unwantedLinks` keeps the line between the dots of stops that stay), `place-later.test.ts` (the case "refuses to lay out a stop" is gone).
12. KL5.6 also changed three files outside track F: `place-later.test.ts` (the stub case of the list), `place-size.ts` (`labelFont` reads the label of a list without a surface) and `features/marks.ts` (wording for a point with a caption or status).

## Review

| Round | Blocking | Outcome |
|---|---|---|
| 1 (c513760..24f083d) | Timeline labels at two heights; a timeline listed again after a zoom into a stop loses its lines; mixed looks in `compare` | fixed in 954335d |
| 1, nits | Wrong advice for an approved picture, last stop alone, dense `sides`, a lone word beside cards | fixed in 954335d; four others on the KL6 list in [P4-tier1.md](./P4-tier1.md) |
| 2 | A requested icon is dropped without a word | fixed in KL5.fix3 |
| 2, nits | A carried-out note undone with a refused one, the date swap under a title, looks in `sides`, the field in the advice | fixed in KL5.fix3; two others on the KL6 list |
