# KL3 — Transitions as atoms (`via`)

Master plan: [master-plan.md](./master-plan.md) · Status: in progress (KL3.1 to KL3.6 and KL3.5b done; fix round 1 under way)

## Context

KL2 gave the spec whole pictures. How the camera gets from one picture to the next is still hidden in two old patterns, `zoom-into` and `rail-detail`. KL3 replaces them with one field, `via`, that combines with every layout. The goal: a model easily turns plain words ("zoom into X", "go back to the overview", "now let's move on") and review notes into the right transition.

Read first: [vocabulary](./vocabulary.md) §4, §7, §8, §10 · [P2](./P2-spec-v2.md) and its Review · [kl2-report](./tests/kl2-report.md) (open points) · [kl3-briefs](./tests/kl3-briefs.md) · `packages/story-core/AGENTS.md` · `verbs/zoom.ts`, `travel.ts`, `builder.ts`, `place.ts`, `place-plan.ts`, `place-shapes.ts`, `spec-cast.ts`, `spec-elements.ts`, `spec-fit.ts`, `spec-check.ts`, `from-spec.ts`.

User decisions: old pattern names are dropped, with no alias; the checker names the replacement · unlisted elements leave · the title has one level.

Rules: story-core stays framework-free and deterministic. Files under 800 lines, functions under 50. No mutation, no `any`. Public API only through `src/index.ts`. Scripts that do not use a new field compile to the same JSON as before.

Facts the design rests on:

- `place` works in the current camera window, sizes everything relative to it, and never moves the camera. So after a zoom a picture looks the same as it would in the full frame.
- `place` treats an element outside the window as new. `travel.keep` widens the window instead of taking elements along.
- `zoom` without detail leaves a target of 400 px at about 37% of the view. `zoom.return` belongs to the same step, so nothing can stand between the zoom and the return.
- After a `place`, stills no longer hold the elements that left. `returnTo` reuses a still, but does not restore `rooms`, `gone` or the shapes that `place` changed.
- Camera and boxes are interpolated the same way, so a box that is mapped from window to window stands still on the frame during the whole move.

## Design

### What each `via` does

One rule for the model, whatever the `via`: **listed and on screen → it stays, no say line; not listed → it leaves; listed and not on screen → it is new, with a say line.**

| | in place (default) | zoom into X | move on | back |
|---|---|---|---|---|
| Camera | does not move; after a zoom or move on it stays there | the others fade first (0.6 s), then it closes on X until X fills half the view, at most 4× | to empty space on the right, same size | to the picture before the last zoom or move on |
| Listed, on screen | moves to its new place | the same; except for X it keeps its place on the frame while the camera moves | the same | compared with the picture we come back to |
| Not listed | leaves | fades before the camera moves | stays behind, out of view | leaves |
| Nothing listed | an error, as today | X alone: `center`, `items: X` | an error | the earlier picture itself |
| `others: keep` / `dim` | as today | refused, except for pinned elements | refused, except for pinned elements | allowed: compared with the earlier picture |
| Say lines | one per new item; one when together or nothing is new | the same count, or one extra first line, spoken during the move | as zoom | no content: exactly 1. With content: as zoom |

**After a zoom.** X is the item named in `via`. Where X goes follows from the picture; there are no variants to name:

- X in `title`, `main` or `items` → there (title over details, sidebar, ring).
- No content → X alone in the middle (`size: hero` unless given).
- Content without a `title`, and X nowhere in it → X becomes the title. So "details inside X" and "X as the title" are one picture.
- Content with another title, X not listed → X leaves once the camera has arrived.

X as a title in its zoom picture shows as its text, at the size of a new title. X is an element or a sub-item on screen, also inside an already zoomed view (nested). When X is a box, its sub-items may be listed as items: they leave the box and stay on screen.

**Back.** Every zoom and move on remembers the picture before it. `back` returns to the latest one and forgets it, so a nested zoom takes two. It works across scenes. A `back` that lists exactly what the earlier picture shows compiles as one without content. With other content the camera returns silently to a copy of the earlier picture, and the changes then animate there.

**Pinned.** An element that is the only item of a `grid` with `at` (a logo in a corner) is pinned until it leaves or is listed elsewhere. While something is pinned, `others: keep` keeps only the pinned elements, and it is allowed with zoom and move on. Without a pinned element it keeps everything, as today.

**First key snapshot.** `zoom into` and `back` are errors. `move on` is dropped from a JSON draft and an error in text.

### Fields

```ts
// storyboard-spec.ts
export type SpecVia = { move: 'zoom'; into: string } | { move: 'move-on' } | { move: 'back' };
export interface SpecKeySnapshot { /* … */ via?: SpecVia }   // omitted: in place
```

- Text: `via: zoom into <label>` | `move on` | `back` | `in place` (not written back). The reader also takes `zoom in on`, `zoom to`, quotes around the label, `zoom out` and `back to overview` (= back).
- JSON: two flat nullable fields before `layout`: `via` (`in-place`, `zoom-into`, `move-on`, `back`) and `zoomInto` (a label). `zoomInto` without `via` reads as a zoom. `via: zoom-into` without `zoomInto` is an issue. With no content and `zoom-into` or `back`, `layout` and the layout fields are ignored.
- `layouts/via.ts` (new): `SPEC_VIAS: readonly SpecViaEntry[]`, with `interface SpecViaEntry { name: 'in place' | 'zoom into' | 'move on' | 'back'; picture: string; briefWords: string[]; example?: string }`, and `viaName(via?: SpecVia): string` (the text form).
- `layouts/via-picture.ts` (new): `shownSnapshot(snapshot: SpecKeySnapshot): SpecKeySnapshot`, the snapshot with X filled in by the rules above (title, or alone). Cast, checker, compiler and comparison read this one; the stored spec keeps what the author wrote.

### Engine (`verbs/`)

```ts
// `carry`: elements that keep their place on the frame. `line` becomes optional: omitted = silent.
interface ZoomStep { /* … */ line?: string; carry?: string[]; fill?: number }   // fill: X takes this share of the view
interface TravelStep { /* … */ line?: string; carry?: string[] }
interface BackStep { line?: string; copy?: true; seconds?: number; title?: string }
interface PlaceStep { /* … */ stay?: string[] }            // stay put although the others leave
interface PlacePicture { /* … */ titleSize?: 'new' }       // the title does not keep its present size
interface StoryDraft { /* … */ views: readonly View[] }
interface View { snapshotId: string; rooms: StoryDraft['rooms']; gone: StoryDraft['gone']; held: StoryDraft['held']; contents: Readonly<Record<string, ElementContent>> }
```

- `fill`: window width = `max(X.width / fill, (X.height / fill) × 16/9, from.width / 4)`, centred on X. Never wider than the present window (then only the centre moves, or nothing). The compiler passes `ZOOM_FILL = 0.5`.
- `carry` (new `verbs/carry.ts`: `carried(draft, ids, from: Camera, to: Camera): Record<string, ElementState>`): maps the box of each element, of its ancestors and descendants that stand loose on the canvas, hidden or not, with `to.x + (box.x − from.x) × k`, `k = to.width / from.width`. This also takes along the hidden card of an element that shows only as its icon (the KL1 nit). Children that a group lays out follow by themselves.
- `zoom` and `travel` push a `View` (the still before any fade). `travel` with `carry` does not widen the camera.
- A `zoom` or `travel` without `line` is silent and holds 0 s. The schema for the script-writing model keeps `line` required and gets none of the new fields.
- `back` (new `verbs/back.ts`, `back(draft, step)`): pops the last view; an error without one. Without `copy`: `returnTo` the same snapshot (needs `line`). With `copy`: a new interim still with the same states and camera. Both restore `rooms`, `gone`, `held` (plus lines added since) and the contents of groups and cards. An element that is in only one of the two stills gets a hidden state in the other, at its own box, so it fades instead of popping. 1.4 s.
- `zoom.return` stays as it is for old scripts.
- `place` accepts an element next to its own descendant when the form of the first one shows no children (`label`, `icon`).

### Spec to steps (`from-spec.ts`)

| Picture | Steps |
|---|---|
| in place | `place` |
| zoom into X | `zoom {into, fill, fadeFirst, carry, line?, interim}`, then `place` |
| move on | `travel {to: right, carry, line?, interim}`, then `place` |
| back, no content | `back {line}` |
| back, content | `back {copy, line?, interim}`, then `place` |

`carry` = listed or pinned elements on screen, without X. `line` = the extra first line when there is one; `place` gets the rest. Still exactly one key snapshot per spec key snapshot (`keySnapshotGroups` counts beats, so a reused still counts).

**Cast.** `Walk` gets `views: readonly { screen: Screen; picture: number }[]`, pushed and popped as in the engine. For `back`, the screen before the picture is the popped one, and "new", forms and arrivals are compared with it. Stays in that screen live on, so an element of the overview is the same element after `back`. `Stay` gets `spans: { from; to }[]`, the times it really shows; `shownIn` in `spec-fit.ts` reads them. `shapeChanges` compares with the shapes of the popped picture after `back`, not with the picture just before. A spot of X in its own zoom picture (title or alone) never decides the shape of its card: the overview does.

### Checker messages

| Case | Message |
|---|---|
| X is not on screen | `via: "Sales" is not on screen; zoom into one of: Triage, Beds` |
| nothing to go back to | `via: back needs an earlier "zoom into" or "move on"` |
| first key snapshot | `via: the story starts here; leave "via" out` |
| `others` with zoom or move on | `others: keep does not work with a camera move; list what should come along` |
| `pattern: zoom-into` | `the pattern zoom-into is gone; write "via: zoom into <X>" and a layout` |
| `pattern: rail-detail` | `the pattern rail-detail is gone; write "via: zoom into <X>", "layout: sidebar" and "main: <X>"` |

The repeat and staircase rules skip pictures with a `via`.

### Review notes

- `via` is one of the compared facts, so changing it counts as a change of that picture.
- A `back` without content shows its overview. A note that changes the overview changes it too: its approval is dropped, so it is reviewed again, and the revision is not refused.
- A note on a `back` picture ("make the hub bigger here") gives that `back` content. The overview stays as it is.
- A note that needs another overview while that one is approved goes to `notApplied`, as today.
- Request text: "zoom in / go back / new space" → `via`; `via` stays when a note is not about it; an item moved to another column takes its sub-items and its say line along.

### Motion check

`motion-lint.ts` (new, exported): `motionIssues(project: Project): MotionIssue[]`, with `interface MotionIssue { kind: 'crossing' | 'empty'; fromSnapshotId; toSnapshotId; seconds; elements: string[]; overlap?: number }`.

- For each move on the timeline it reads `stateAt` at 5 inner moments (1/6 … 5/6).
- `crossing`: two elements with opacity above 0.3, inside the view, overlapping by more than 25% of the smaller one, that do not overlap in the still before or after. Not counted: strokes, backdrops, parent and child. Only the worst moment per pair.
- `empty`: no element with opacity above 0.1 in the view. The middle of a `move on` with nothing carried is allowed.
- It reports and never fails: not part of `pictureIssues`, the checker or the retry loop.

### Guide

Today 21,768 of 22,000 characters. The two patterns take about 1,650 in the catalogue and 400 in the text. The `via` table, the rule above and one new full example need about 2,700. New limit: **23,000**; aim for 22,500. If it does not fit, shorten the layout examples, not the `via` text.

## Steps

### [x] KL3.1 Engine: zoom fill, carry, back, stay

- Model: opus.
- Files: `verbs/carry.ts`, `verbs/back.ts` (new); `zoom.ts`, `travel.ts`, `builder.ts` (`views`, start value `[]`), `place.ts`, `place-plan.ts`, `place-types.ts`, `script.ts` (schemas, `BackStep` in `VerbStep`, `actedOn`: `carry`), `index.ts`, as under Engine.
- Tests, `__tests__/verbs-back.test.ts` and `verbs-carry.test.ts`:
  - fill 0.5: X is half the view wide; a tall X fills half the height; a box wider than half the window does not widen it; the 4× limit;
  - a carried title and a carried box with children keep their frame position at 0, 0.25, 0.5 and 1 of the move (`stateAt` and `frameAt`), for zoom and travel;
  - card shown only as its icon, carried, then `back`: its card fades in at its overview place and never crosses the frame;
  - zoom → `place` → `back`: same snapshot id, two beats, camera as before; every element of either still has a state in both;
  - nested zoom and two `back`; `back` after `travel`; `back` without a view is an error; `back` in a later scene;
  - `back {copy}` + `place` with one more item: the overview snapshot stays untouched apart from hidden states; rooms and shapes are those of the overview; a line drawn in between does not show;
  - `place {stay}`; `titleSize: 'new'`; a box as its label with two of its children as items; silent zoom and travel;
  - all committed scripts compile to the same JSON as before.
- Docs: `motion-verbs.md` (rows `back`, `zoom`, `travel`, `place`); `packages/story-core/AGENTS.md` (`verbs/`).
- Acceptance: `pnpm check` is green. `fixtures/verb-demos.ts` gets a `camera-moves` demo: overview, zoom with the title carried, details, back, travel with the title carried. Seen by hand in the lab: nothing jumps or pops.
- Commit: `feat(story): zoom fill, carried elements and the back verb (KL3.1)`. Parallel: no.

### [x] KL3.2 The words: `via` in the spec text

- Model: sonnet.
- Files: `storyboard-spec.ts` (`SpecVia`, `via`), `spec-fields.ts` (a `via` entry first in `SPEC_FIELDS`; out of `LATER`), `layouts/via.ts`, `layouts/via-picture.ts` (new), `index.ts`, `verbs/spec-check.ts` (a temporary rule: `via` is not compiled yet; KL3.3 removes it). The JSON schema and the guide do not change yet.
- Tests, `spec-text.test.ts` and new `spec-via.test.ts`: every text form and its round trip; `in place` is not written; labels with commas and quotes; an unknown value lists the four; `shownSnapshot` for the four cases after a zoom, for X as main, for X in another letter case, and unchanged for the other `via` values.
- Acceptance: `pnpm check` is green; no committed spec compiles differently.
- Commit: `feat(story): via in the storyboard spec text (KL3.2)`. Parallel: no.

### [x] KL3.3 Cast, checker and compiler for `via`

- Model: opus.
- Files: `spec-cast.ts` (views, spans, pins, X by `shownSnapshot`, X as title → `text`), `spec-elements.ts`, `spec-fit.ts`, `from-spec.ts` (steps as in the table; issues of the camera step map to the same key snapshot; `specMessage` strips `travel` and `back` too), `spec-check.ts` (messages, say-line counts). `spec-cast.ts` is near 420 lines: put views and pins in `verbs/spec-views.ts` (new). The two old patterns still work.
- Tests, `from-spec-via.test.ts` and `spec-cast-via.test.ts`:
  - each case after a zoom: steps, positions, number of key snapshots; n and n+1 lines accepted, n−1 and n+2 refused, for n = 0, 3 and for `together`;
  - zoom into a sub-item; into a box with its sub-items as items; into X in a zoomed view;
  - an unlisted overview element that comes back inside the zoomed view is new, and `back` still shows the overview's own one;
  - move on: new only; goal → title carried; nothing listed is refused;
  - back: plain; listing the same items; one more item; one `widths` change (no new item, 1 line); after a nested zoom; across scenes; a box that had another shape in the zoomed picture has the overview's again;
  - pinned logo: `others: keep` in place, with zoom and with move on; pinned until listed elsewhere; `others: keep` without a pin, as before;
  - every checker message; `pictureIssues` is empty for all of these.
- Acceptance: `pnpm check` is green. All 10 expected specs of kl3-briefs.md, written by hand as fixtures in `__tests__/brief-specs.ts`, compile without issues (captions of 05 and 08 left out: KL4).
- Commit: `feat(story): compile zoom into, move on and back (KL3.3)`. Parallel: no.

### [x] KL3.4 The switch: patterns out, JSON, revision and guide

- Model: opus.
- Delete: `layouts/zoom-patterns.ts`, `SPEC_PATTERNS`, `SpecPattern`, the entries `zoom-into` and `rail-detail`, and the code only they need (`isZoom`, `entersByZoom`, the zoom part of `showsWhole`, `zoomItemIssues`, the rail issues, `patternIssues`, `zoomIssues`, the rail-detail case in `linesBefore`). `pattern` stays only as text the reader keeps for the checker's message.
- JSON: `via` and `zoomInto` in `spec-draft.ts` (schema, `toSnapshot`, `draftSnapshot`, `compactSnapshot`); `pattern` values out of the enum; `MAX_SNAPSHOTS_PER_SCENE` 6 → 8 (three zooms with three returns need 8). `apps/story/src/lib/server/models/schema.ts` if it names `pattern`.
- Migrate `fixtures/specs.ts` and the two `.spec.md` files. Say lines stay as they are:

  | Spec | New key snapshot |
  |---|---|
  | media library | `via: zoom into Face detection`, `layout: sidebar`, `main: Face detection`, same items, `look: text` (4 lines: 3 items + 1 for the move) |
  | platform | `via: zoom into Payments`, `layout: row`, its items, `reveal: together` |
  | app boxes | `via: zoom into Backend`, nothing else |

- Revision: `spec-compare.ts` (`facts` gets `via`; `back` without content = the facts of its overview), `revise-spec.ts` (Review notes above; `unchangedKeySnapshots` leaves out a `back` whose overview changed).
- Guide and catalogue: a `via` table from `SPEC_VIAS` in `catalogue-text.ts`; `storyboard-spec-guide.md`: the one rule, say lines, pinned logo, the revision rows, the second full example rewritten with zoom and back; `guide.test.ts` limit 23,000. State two things explicitly: an extra first line is only for a zoom, move on or back; one item larger than its neighbours in a row = a larger share in `widths`.
- Tests: the files that use the patterns (`from-spec`, `layout-catalogue`, `revise-spec`, `spec-cast`, `spec-check`, `spec-draft`, `spec-review-fixes`, `spec-text`, `storyboard-spec`, `generate-spec`). New cases: draft with `via` both ways, `zoomInto` alone, first snapshot with `move-on` dropped; revision: overview changed and `back` approved; note on `back` adds content; `via` changed without a note is refused; an item moved to another column with its sub-items and line.
- Docs: `vocabulary.md` §4, §7, §8, §10 (as built); ADR-003: one line that both patterns are gone; both `AGENTS.md` files.
- Acceptance: `pnpm check` is green; `grep -rn "zoom-into\|rail-detail" packages apps` finds only the checker's messages and their tests, the JSON value `zoom-into`, and `preset-shrink-rail-detail`. Lab: the three migrated specs play; the guide shows `via`.
- Commit: `feat(story)!: via replaces the zoom patterns in specs and guide (KL3.4)`. Parallel: no.

### [x] KL3.5 Open points of KL2: sizes and draft clean-up

- Model: sonnet. Each point is one small fix:

| kl2 point | Fix |
|---|---|
| Line for the move; heading lost when a box changes column; kept logo | done in KL3.3 and KL3.4 |
| Small text in uneven `rows`; icons and texts modest with `size: large` | `place-size.ts`: with a `size` given, loose texts, `icon-top` cards and icons get a `most` like cards: label up to 56 px (`normal`) and 72 px (`large`, `hero`), icon up to 360 px. Each row of uneven `rows` takes its own scale up to that limit. Without `size` nothing changes |
| Two lines for one `center` item; several lines with `together` | `spec-tidy.ts`, drafts only: join the lines into one, unless the extra line belongs to a camera move |
| `together` without a line | `withDefaultLines`: one line that names the new items: "Assembly, Painting and Packaging." |
| Strip across the top becomes a small card on the left | `spec-tidy.ts`, drafts only: drop `gridColumns` when `rows` have different lengths |

- Files: `verbs/place-size.ts`, `place-layouts.ts` if the limit is read there, `spec-tidy.ts`. Not `from-spec.ts`.
- Tests: `place-layouts.test.ts` (boss over three roles; icons in a row, normal and large; no `size` = same boxes as before), `spec-review-round2.test.ts` (each clean-up, and the case it must leave alone: equal rows keep `gridColumns`, n+1 lines after a zoom are not joined).
- Docs: `vocabulary.md` §5 constants.
- Acceptance: `pnpm check` is green; the stored kl2-12, kl2-18, c02 and c07 drafts, compiled from their spec text, show the fix.
- Commit: `fix(story): sizes of texts and icons, tidier drafts (KL3.5)`. Parallel: yes, with KL3.6.

### [x] KL3.6 See the motion: check, `measure`, contact sheet

- Model: sonnet.
- Files: `packages/story-core/src/motion-lint.ts` (new), `index.ts`; `apps/story/scripts/run-briefs.ts`; `apps/story/src/components/lab/StoryboardSheet.tsx`, `test-runs.ts`, `app/lab/storyboard/page.tsx`.
- `measure`: per key snapshot also the `via` and a line `motion: crossing Triage × Beds 41% at 12.4 s`; the last line counts them. New flag `--recompile`: compile the stored spec text with today's code (no model call), print only the key snapshots whose boxes changed, and list the specs that no longer compile. `parseArgs` gets flags without a value.
- Contact sheet: `&steps=1` adds, under each key still, a row of small stills: its interim stills in order, then the worst crossing moment, with the labels in the caption. Without `steps` it looks as today. Interim stills with nothing new to see (same boxes and camera as the still before) are left out.
- Tests: `motion-lint.test.ts` (two cards that swap places: one crossing; a carried title during a zoom: none; cards that overlap in a still: none; child and box: none; a fade between two pictures: no `empty`; blank view in the middle: `empty`); `test-runs.test.ts` (rows with and without steps).
- Docs: `motion-verbs.md` (Code table), `storyboard-briefs.md` (how to read `measure` and the sheet).
- Acceptance: `pnpm check` is green; `measure all --set kl2-final --recompile` runs offline; the sheet of a spec with a zoom shows fade, zoom and settle.
- Commit: `feat(story): motion check, steps on the contact sheet (KL3.6)`. Parallel: yes, with KL3.5.

### [x] KL3.5b No empty screen between pictures
- Added after the first run of the motion check (KL3.6): a picture that replaces everything cross-fades, box pictures settle faster, boxes that swap sides fade. `place` option `pace: 'steady'`; old scripts keep their timing. Commit 3cde9d1.

### [x] KL3.fix1 Review fixes

- A zoom leaves the overview as it was (sub-items drawn in another way are new elements, the size of a list's text does not count the zoom into it); both count in `spec-compare`. `others: keep` keeps items a zoom took out of their box. Pinned elements come along on every camera move until `others: leave`. A box at the side of its own items shows as its label.
- `back` without items names the fields it would ignore. A second zoom keeps clear of a pinned logo. `motionIssues` sees items of one box that stand by themselves. `run-briefs` stores the key boxes of a run, so `measure --recompile` also sees changes of the engine.

### [x] KL3.fix2 One element bigger

- New field `bigger` (JSON `bigger`): one item, `main` or title item is drawn about 1.5 times its peers, in every layout and look (`verbs/place-lead.ts`). `place` reads it in the body and in the title. A changed `bigger` animates as one move and goes back to the ordinary size.
- The checker names the elements of the picture for an unknown label, the box for a sub-item, and `size` when nothing else is there. Guide: "make X bigger" is `bigger`, "everything bigger" is `size`, and a note about one element never changes the whole picture.

### [x] KL3.fix3 First pictures and fewer retries

- A `row` of 3 to 5 items without `size` fills the room like `large`; `size: normal` written out keeps the old size. `layoutEntry` gives the defaults for the number of items.
- A `back` that shows the earlier picture as it was needs no say line: it rests there for 1.5 s in silence (`verbs/back.ts`). A changed picture still needs one.
- A small element in a corner that a draft lists there again after `move on` or `zoom into` stays in its corner instead of becoming a tile. Catalogue examples: a pinned goal with a row, and a `back` with one item `bigger`. Guide: icons without words only when the brief asks for them or the labels were on screen before.

### [x] KL3.fix4 Review fixes, round 2

- A zoom into a box may list the box's own sub-items without a logo or with one: they do not count as being in the way.
- `withKeptCorners` asks the cast whether the corner still stands there. An item with sub-items, one named in `bigger`, and a grid with `widths` or `heights` stay as written.
- A ring of three leaves room for a larger `main`: the hub moves up or down into the area (1.2 times, its items shrink).
- After `bigger` a title goes back to its ordinary size (`StoryDraft.ordinary`). `titleFrom` and "the size of the title" in `spec-compare.ts`: an approved picture whose title only takes another size from an earlier one is reviewed again, not refused.
- A label that left and comes back is the same element only when kind and text size are the same. In a list a text has the size of its peers (`asList`), whatever later key snapshots make of it.
- A zoomed box that shows as its title again keeps the sub-items that `others: keep` keeps.

### [x] KL3.fix5 Pauses and sizes from the test round

- A silent `back` in the middle of a story: the move takes 1 s, the picture rests 0.4 s (0.1 s when the next picture needs time of its own before its first word), and the next camera move is shorter (`SILENT_RETURN` in `from-spec.ts`, `rest` on the `back` verb). From word to word that is about 2.5 s, at most 3.
- `bigger` on the only element of a key snapshot is dropped from a draft; a revision still hears about it.
- A sidebar `main` that is an icon alone fills its column, up to 440 px (it was 350).
- Left open: cards in a row of 4 or 5 stay small. Their column's width is the limit, as the icon stands beside the label. An icon over the label gives labels about 1.5 times as large, but then the default look depends on the number of items and on what is on screen, which needs a decision; two of the three drafts asked for `look: icon-label` by name.

### [x] KL3.fix6 Review fixes, round 3

- `bigger` on the only item below a title no longer shrinks the title. `bigger` on a title is forgotten also after a picture that only keeps the title.
- A label that comes back in another look keeps its icon and tone.
- A zoom whose element has no clear place beside what comes along uses the plain window instead of opening the view too far.
- `unchangedKeySnapshots` compares how high the title is drawn (2% counts as the same) instead of guessing it from the fields: an approval is lost only when the title really changes. `titleFrom` and its fact from KL3.fix4 are gone.
- A card or a box that shows as its label is as large as the texts beside it (`asText`, `asList`).

### [x] KL3.7 Test round, docs, report

- Model: haiku for the runs; two sonnet visual judges; opus for fixes in engine, compiler or guide; sonnet for docs and report.
- Run on `openai` / `gpt-6-luna`, story app from this worktree on port 3011, as in KL2.11. Stop only the server that was started.

  | Order | What | Set | Model calls |
  |---|---|---|---|
  | 1 | `measure --recompile` of `kl2-final` and `kl2-ks6-final`; a judge looks only at pictures that changed. c01 uses the old pattern and is skipped | — | 0 |
  | 2 | 10 kl3 briefs | `kl3-after` | 10 |
  | 3 | Notes kl3-04, 07, 10, with approvals | `kl3-after` | 3 |
  | 4 | Notes kl2-03, 05, 09, 11, 14, 17 on a copy of the `kl2-final` folder, so the drafts are not made again | `kl3-kl2-notes` | 6 |
  | 5 | 12 KS6 briefs | `kl3-ks6` | 12 |

- **Spend less:** KL2 ran all 30 drafts three times. Here: step 1 before any call; steps 2–4 first, and the KS6 set only after the kl3 fixes; after a fix, rerun only the failed cases plus 3 that passed; a full kl3 rerun only when the guide, the schema or the catalogue text changed. At most 2 fix rounds, about 45 calls in all (retries not counted).
- **Judges:** one per set, with the KL2.11 checklist. They look at every key still and every interim still (`&steps=1`), then at each `motion:` line. Extra checks: right `via`; X clearly the subject after a zoom; `back` shows the same overview; nothing crosses or pops.
- Targets:

  | Measure | Baseline kl3 | Target |
  |---|---|---|
  | Valid / first try | 8 / 6 of 10 | 10 / ≥ 8 |
  | Overlaps, cut-offs | 2 | 0 |
  | Right `via` | — | ≥ 9 |
  | Key snapshots / Layout / Placement | 6 / 1 / 0 | ≥ 8 / ≥ 8 / ≥ 7 |
  | Notes kl3 | 04 left unchanged with a reason, 07 partly, 10 not run | 04 applied; 07 and 10 applied or honestly `notApplied`; none claimed falsely |
  | Notes kl2 (6) | see kl2-report | ≥ 5 right, 05 among them |
  | KS6 (12) | KL2 final: valid 12, first try 10 | valid 12, first try ≥ 9, no check more than one pass below KL2 final |

- Docs: `tests/kl3-report.md` (tables as in kl2-report, calls and tokens, open points with their phase); `storyboard-briefs.md`, `key-snapshot-storyboard-plan.md`, `authoring-experience.md`, `use-cases/README.md` (DRILL and NAV rows), `roadmap.md`, root `AGENTS.md` Feature map.
- Acceptance: targets met, or each miss listed with its reason and phase; `pnpm check` is green.
- Commit: `test(story): KL3 test round on OpenAI (KL3.7)`; fixes as `fix(story): … (KL3.fix<n>)`. Parallel: no.

## Risks and edge cases

- **Engine and cast must agree** on what is on screen after zoom and back. They keep the same stack in two places; the KL3.3 tests compare both after every picture.
- **The overview snapshot is reused.** Later steps may add hidden states to it, never change a visible box. A test guards this.
- **Fixed content.** An element in both the overview and a zoomed picture has one shape. A new use in the zoom could change an approved overview. X is exempt (see Cast); for other elements the revision check catches it, as in KL2.
- **Silence.** Fade, camera, settle and entrance take about 5 s before the first new item. With the extra first line the model can speak there. Pacing is KL7; judges note it.
- **X as a title loses its icon.** It is readable and predictable. If the judges miss the icon, use `named` for X with an icon.
- **Very deep zooms** (4× twice and more) make tiny coordinates; rounding in stills stays below 0.1% of the view. One test with three nested zooms.
- **Left behind by `move on`:** elements stay on the canvas, one empty gap away. No zoom widens the view, so they cannot come into view again except by `back`.
- **A hub "bigger" or a heading size in the sidebar** (notes 07, 10) had no field; since KL3.fix2 it is `bigger`.
- Captions (kl3-05, 08) are KL4, so those two briefs can lose a Content point.

## Deviations from the master plan

All accepted on 2026-12-12 (user: "continue with auto-accepted mode of your recommendations"), with one addition by the lead: **at most about 2.5 s of silence** between the start of a zoom, `move on` or `back` and the first spoken word. Overlap the fade, the camera move and the settle, or let the first line start during the move; don't wait for KL7.

Each is decided; the lead may overrule it before KL3.1 starts.

1. **`back` is a new engine verb, not `zoom.return`.** The return must come after pictures that stand in between, and must restore rooms and shapes.
2. **`move on` uses a new `carry`, not `travel.keep`.** `keep` widens the camera, so everything gets smaller and the old picture stays in view. Zoom uses `carry` too, for a title that stays.
3. **`back` may have content.** The vocabulary allows only `say`. Briefs kl3-08 and kl3-09 ask for an overview with a change.
4. **"Details inside X" and "X as the title" are one picture.** In both, X stands at the top with details below. Two variants would be a choice the model cannot make from a brief.
5. **Say lines: n or n+1.** The vocabulary had exactly one more for a zoom and a move on. Models write both, and both can be spoken well.
6. **`others: keep` with a pinned element keeps only that one.** This makes the logo case work without a new field. Keeping everything during a camera move is refused.
7. **Steps are cut differently:** engine, words, compile, switch, open points, motion check, test round. KL3.1–3.4 of the master plan are all covered. The motion check is new (the lead asked for it).
8. **Implementer: Opus for KL3.1, KL3.3 and KL3.4**, not Sonnet. These three carry the identity and camera logic, where KL1 and KL2 had their blocking findings.
9. **Guide limit 23,000 characters** (22,000), and up to **8 key snapshots per scene** (6).
10. **One item larger than its neighbours stays `widths`.** No new size-per-item field. Overruled after the live round (KL3.fix2): `bigger` names one element.

## Review

<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

- **Round 1** (04c5166..3cde9d1): 5 blocking (B1 to B5), fixed in 22f8273. From the live round: `bigger` (fa326f8), larger first rows, silent plain `back`, pinned corners (465921f).
- **Round 2** (cd739f7..465921f): 6 blocking (F1 to F6) and a rest of B2, fixed in a6e6aff; pauses and sizes in c870260.
- **Round 3** (fabbb5b..c870260): 5 blocking (H1 to H5). User: one short third round, then a check of only those. Fixed in 3df05c6, limited check clean.

Open, for KL6:
- `bigger` on the only item below a title: the next title can still change by up to 1.37x; the approval is reported as lost
- `bigger` can end up smaller than a filled box beside it
- Two silent stretches over 3 s: a plain `back` before an in-place picture (3.3 s), two in a row (3.7 s)
- Cards in a row of 4 to 5 stay small (icon beside the label); cards in uneven `widths` get uneven labels
- `columns`, `look: text`, `size: hero` with a former card can be refused ("overlap by 6%")
- Key snapshots with the same name lose an approval on every revision
- A plain `via: zoom into X` follows the size of the picture it zooms from, with the approval kept
- Guide: a sub-item listed after a zoom in another look needs its own say line
- Motion only: a pinned logo or sub-item crosses the zoomed element; short empty view on some moves
