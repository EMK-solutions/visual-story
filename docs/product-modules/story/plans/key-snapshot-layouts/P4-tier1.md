# KL4 — Numbers, captions, steps with arrows, highlight

Master plan: [master-plan.md](./master-plan.md) · Status: done · Next: [P5-tier2.md](./P5-tier2.md), which builds on the foundation steps below (KL4.1 to KL4.4)

## Context

After KL3 a spec can say where things stand and how the camera moves. What it can't say yet: a big number with its label, a smaller second line, a status, steps with arrows, headings over columns, and "highlight this one". KL4 adds those words. KL5 adds five more layouts and sub-bullets.

Both phases add many small features to the same files (`spec-fields`, `spec-cast`, `spec-check`, `place-layouts`, `script`). So one foundation, alone and first, puts every shared type, field, schema entry and dispatch point in place. Each feature then lives in files of its own, and up to three implementers work at once.

Read first: [vocabulary](./vocabulary.md) §3 to §6, §10 · [P3](./P3-via.md) and its Review · [kl3-report](./tests/kl3-report.md) · [kl4-briefs](./tests/kl4-briefs.md) and `apps/story/scripts/briefs/kl4.json` · `packages/story-core/AGENTS.md`.

Rules: story-core stays framework-free and deterministic. Files under 800 lines, functions under 50. No mutation, no `any`. Public API only through `src/index.ts`. **Scripts and specs that use no new word compile to the same JSON as before.**

Facts the design rests on:

- `SPEC_LAYOUTS`, the JSON schema, the guide and `guide.test.ts` are tied: every schema property, layout and look must be named in the guide. So a word can't enter the model-facing schema before the guide explains it.
- `LATER` in `spec-fields.ts` answers `"…" arrives in KL4`. `spec-text.test.ts` asserts those messages.
- `addLinks` always draws an arrow at the end, and a line draws itself as soon as both ends show. Today only `main` → item lines exist. `TRACK_GAP` (40) is too narrow for an arrow.
- `others: dim` works in the engine (`DIM_OPACITY`, `stayingStates`); a line is as dim as its dimmer end. The spec can't ask for it.
- A card lays out only the parts it finds in its element list. A part that is in `held` and `gone` takes no room, so a part can wait without changing earlier pictures. `inside` brings children into a group the same way, but refuses cards.
- `stat` and `chip` have a fixed type size in the player, so a box can't scale them.
- The first still has no move into it, so an opening number can't count up through an entrance or the `count` verb. `typing` runs while the line is spoken: that is the pattern to copy.
- The guide has 13 characters left under its limit of 23,000: file 14,891, layout catalogue 6,792, `via` table 593, and the rest.

## Design

### The new words

```
- items: Maria (user) — Head of People, Databases (database, blocked, warning), "Basic, yearly" — "5 dollars, paid once"
- headers: Now, Next, Later
- direction: down · numbers: yes · look: stat · others: dim
```

```ts
// storyboard-spec.ts
export type SpecStatus = 'done' | 'in-progress' | 'todo' | 'blocked';
export type SpecDirection = 'across' | 'down';
export interface SpecItem { label: string; icon?: string; tone?: ToneRole; status?: SpecStatus; caption?: string; subItems?: SpecItem[] }
export type SpecLook = /* today's */ | 'stat';
export type SpecOthers = 'leave' | 'keep' | 'dim';
export interface SpecKeySnapshot { /* … */ headers?: SpecItem[]; numbers?: boolean; direction?: SpecDirection }
// PlaceLayout, and with it SpecLayout: + 'sequence' | 'timeline' | 'tree' | 'compare' | 'sides' | 'cycle'
```

Order in the text: `Label (icon, tone, status) — caption [sub-items]`. A caption is quoted when it holds `,` `|` `·` `[` `]` `(` `)` or `—`. A `—` inside an unquoted label was already an error, so nothing old changes meaning. In the parentheses `in progress` reads as `in-progress`. Title items, `main` and sub-items read the same syntax; `headers` take labels only.

### What each feature does

| Feature | What the audience sees |
|---|---|
| **Caption** | a smaller second line under the label, in every look with a label but `box` and `container`. It scales with its item. |
| **Status** | a chip with an icon and a word: Done, In progress, To do, Blocked. With a `warning` or `negative` tone the chip shows a flag in that tone. |
| **Numbers** | a round badge with the place in the list, left of the item (over an `icon-top`: at its top left). Read by `sequence` and `column`. |
| **Stat** | the label is a number, large; the caption is its label, below. The number counts up from 0 while its line is spoken. |
| **Sequence** | two or more steps in a row (`across`) or a column (`down`), an arrow between neighbours, none after the last. The arrow comes with the later step. |
| **Headers** | one heading per column of `columns`, or per row of a `grid` with `rows`. Each comes with the first new item of its column or row and has no say line. |
| **Highlight** | `others: dim`. Everything listed is on screen already: the picture stays as it is, what is not listed goes dim, and `bigger` works. Something listed is new: the rest stays put, dim, and the new items take the free room beside it. |

### Identity

- **Once shown, a caption, a status and a number stay with the element**, as an icon and a tone do. Listing the item again without them keeps them. A different one while the element is on screen is an issue that names both.
- **A caption that a kept item gets later** ("sum up each in one word under its icon") appears in that picture. Earlier pictures keep their boxes. Each such caption is a new thing: one say line per caption, or one line for all.
- A badge that a kept item gets later comes in quietly, without a line.
- A header is matched by its label like any element: `Now` as a title can become the header `Now`. It is drawn as text.
- `stat` mixes with no other look while on screen.

### Foundation: the dispatch points

After it, a feature is one entry file, one geometry file or one feature file. The stubs exist from KL4.1 to KL4.4 on and say `… arrives in KL4` or `KL5`; **a track switches its feature on in its own file**.

**Geometry** (`verbs/geometry/`). `place-layouts.ts` is split, so that geometry files import only the helpers and no cycle arises.

```ts
// verbs/place-tracks.ts — moved out of place-layouts.ts: the tracks, scales and readability checks
export interface GeometryContext { specs: Readonly<Record<string, ItemSpec>>; unit: number; textLimit: number; factor: number }
export interface TrackRules { gap: { across: number; down: number }; isStacked?: boolean }   // default gap: TRACK_GAP both ways
export interface LayoutWords { in: string; advice: string }
export function placeTracks(body: PlaceBody, plan: TrackPlan, area: Box, context: GeometryContext, rules?: TrackRules): Record<string, ElementState>;
export function trackCells(body: PlaceBody, plan: TrackPlan, area: Size, unit: number, rules?: TrackRules): Record<string, Size>;
export function assertReadable(words: LayoutWords, count: number, scales: Readonly<Record<string, number>>, specs: Readonly<Record<string, ItemSpec>>): void;

// verbs/geometry/types.ts
export interface PlaceLink { from: string; to: string; arrow: 'end' | 'none'; route?: 'elbow' }
export interface PlacedBody { boxes: Record<string, ElementState>; links: PlaceLink[] }
export interface LayoutGeometry {
  arrivesIn?: 'KL4' | 'KL5';
  reads: readonly (keyof PlaceBody)[];
  needsMain: boolean;
  words: LayoutWords;
  /** Its items fill cells of their own (`TILE_LAYOUTS`). */
  isTiled: boolean;
  /** Throws when the items do not fit the layout. */
  assert?(body: PlaceBody): void;
  place(body: PlaceBody, area: Box, context: GeometryContext): PlacedBody;
  /** The room of every item, for the shape of its card. */
  cells(body: PlaceBody, area: Size, unit: number): Record<string, Size>;
  /** Items that may come in the beat of the next one, when there is one line fewer. */
  joinsNext?(body: PlaceBody): string[];
}
// verbs/geometry/index.ts
export const LAYOUT_GEOMETRY: Readonly<Partial<Record<PlaceLayout, LayoutGeometry>>>;   // the six new layouts
```

`placeBody`, `assertBody` and `cellSizes` in `place-layouts.ts` look in `LAYOUT_GEOMETRY` first and then follow today's path. `bigger` (the `LEADS` loop) wraps both. A body with `headers` goes to `verbs/place-headed.ts`.

**Engine fields** (`place-types.ts`, and `script.ts` zod):

```ts
interface PlaceBody { /* … */ headers?: string[]; direction?: 'across' | 'down'; divider?: string }
interface PlacePicture { /* … */ dimmed?: string[]; quiet?: string[] }
interface PlaceStep { /* … */ counting?: boolean }
```

- `dimmed`: listed elements drawn at `DIM_OPACITY`, with their parts. An element not in it, and listed, is at full opacity again.
- `inside` also takes a card, with its held `captionId` or `numberId` part. `quiet`: the ids of `inside` that need no line; they come in with the settle still, or the first beat without one.
- `headers` and `divider` are **silent**: listed elements without a line. A header enters with the first new item of its column or row, the divider with the first beat; when nothing there is new they enter in the settle still.

**Content** (`types.ts`, `validate.ts`): card `captionId?`, `numberId?`, `flagWidth?`; text `style: 'caption'`; card variant `stop` with `dotId?`, and list `surface?: 'none'` (both for KL5); `stat` and `chip` `sizedBy?: 'box'` (the type follows the height of the box, and the kind is not `FIXED_TYPE`); `ElementState.counting?: boolean` and `ElementFrameState.counted?: number` (0 to 1), the twins of `typing` and `letters`.

**Spec side:**

```ts
// layouts/catalogue.ts: SpecLayoutEntry gains
arrivesIn?: 'KL4' | 'KL5';
isList?: boolean;            // items stand as lines of a list (cast: isList)
isTiled?: boolean;           // items fill cells (fit: isTileSpot)
mainWord?: string;           // "the element at the top"
tracks?(snapshot: SpecKeySnapshot): { columns?: Tracks; rows?: Tracks };
check?(picture: CastPicture): string[];
// the new layouts: layouts/entries/<name>.ts, one const each, listed in SPEC_LAYOUTS

// verbs/features/types.ts — a word that several layouts read
export interface SpecFeature {
  name: string;                                   // as a message says it: `headers`, `look: stat`
  arrivesIn?: 'KL4' | 'KL5';
  isUsed(snapshot: SpecKeySnapshot): boolean;
  issues?(picture: CastPicture, before: CastPicture | undefined): string[];
  tidy?(snapshot: SpecKeySnapshot): SpecKeySnapshot;             // JSON drafts only
  facts?(picture: CastPicture): Record<string, unknown>;         // what a revision compares
}
// verbs/features/index.ts: FEATURES = [caption, status, numbers, stat, headers, highlight, subBullets]

// verbs/spec-special.ts — an element that is neither text, icon, box nor plain card
export interface SpecialContent {
  kind: 'stat' | 'stop' | 'list';
  handles(uses: readonly LookUse[]): boolean;                    // false for every use while not built
  conflicts(uses: readonly LookUse[]): boolean;
  fit(role: FitRole): Fitted;
  elements(drawn: DrawnElement): ScriptElement[];
  drawnAs(form: PlaceForm): string;
}
// verbs/spec-stat.ts, spec-stop.ts, spec-list.ts: one const each, in SPECIAL_CONTENT
```

`mainOf(snapshot)` (`storyboard-spec.ts`) is `snapshot.main`, but undefined for `sides`, whose `bodyLists` are inputs, `[main]`, outputs. `layouts/released.ts` holds what a model may see: `RELEASED_LAYOUTS`, `RELEASED_LOOKS`, `RELEASED_OTHERS`, `RELEASED_FIELDS`. The JSON schemas, `layoutCatalogueText()` and `guide.test.ts` use it, so the guide stays as it is until the closing step. The text parser and the JSON reader take everything; the checker answers `"tree" arrives in KL5`.

### Tracks

| Order | Steps | Branch | Model |
|---|---|---|---|
| 1, alone | KL4.1 words and types | `feat/story-ks-layouts-p4` | Opus |
| 2 | KL4.2 then KL4.3 (engine) **at the same time as** KL4.4 (spec) | `-p4` and `-p4-spec` | Opus, Opus |
| 3, at once | **A** card parts: KL4.5, 4.6, 4.7 | `-p4-a` | Opus, Sonnet, Sonnet |
| | **B** lines and headings: KL4.8, 4.9 | `-p4-b` | Sonnet, Opus |
| | **C** number, highlight, hints: KL4.10, 4.11, 4.12 | `-p4-c` | Sonnet, Opus, Sonnet |
| 3, when a place is free | KL5 track **D** ([P5](./P5-tier2.md)) | `feat/story-ks-layouts-p5-d` | see there |
| 4, alone | KL4.13 guide, catalogue, vocabulary, exports | `-p4` | Sonnet |
| 5, alone | KL4.14 briefs and report | `-p4` | Haiku for the runs, Opus to judge |

Caption, status and numbers are one track because all three change `cardLayout`, `cardNeed` and the card widths. `stat` needs none of that: it has its own element kind.

**Who owns which file in order 3.** A file not listed is closed for all tracks.

| | Changes | Creates or fills in |
|---|---|---|
| A | `children.ts`, `cards.ts`, `spec-content.ts`, `spec-elements.ts`, `spec-fit.ts`, `spec-cast.ts`, `place-size.ts`, `place-shapes.ts`, `from-spec.ts` | `features/caption.ts`, `features/status.ts`, `features/numbers.ts`, `apps/story/src/components/ChipFace.tsx`; tests `spec-caption`, `spec-status`, `spec-numbers` |
| B | `place-tracks.ts`, `place-layouts.ts`, `spec-check.ts`, `layouts/catalogue.ts` (the entries of `column`, `columns` and `grid` only) | `geometry/sequence.ts`, `layouts/entries/sequence.ts`, `place-headed.ts`, `features/headers.ts`; tests `spec-sequence`, `place-sequence`, `spec-headers` |
| C | `place.ts`, `timeline.ts`, `generate-spec.ts` | `spec-stat.ts`, `stat-size.ts`, `stat-value.ts`, `counting.ts`, `features/stat.ts`, `features/highlight.ts`, `spotlight.ts`, `spec-hints.ts`, `apps/story/src/components/StatFace.tsx`; tests `spec-stat`, `counting`, `spec-highlight`, `spec-hints` |

**Closed until KL4.13, for every track:** `index.ts`, `storyboard-spec.ts`, `spec-fields.ts`, `spec-items.ts`, `spec-draft.ts`, `types.ts`, `validate.ts`, `script.ts`, `place-types.ts`, `place-plan.ts`, `place-ring.ts`, `layouts/released.ts`, `catalogue-text.ts`, `features/index.ts`, `geometry/index.ts`, `spec-special.ts`, `spec-tidy.ts`, `spec-compare.ts`, `revise-spec.ts`, `Stage.tsx`, `SlotFace.tsx`, all docs, the guide and `guide.test.ts`. A track that needs a change there stops and reports it; the lead makes it on `-p4` and the tracks rebase. Tests import from the files themselves, not from `index.ts`.

**Worktrees.** `git worktree add ../VisualStory-ks-layouts-p4a -b feat/story-ks-layouts-p4-a feat/story-ks-layouts-p4`, then `pnpm install`. The same for `-p4b`, `-p4c` and `-p4spec`. No `.env.local` in them, no dev server and no paid call there. Commits as in the Execution block.

**Each track reports for KL4.13:** its guide text (at most 350 characters a feature), its catalogue example, the lines of `vocabulary.md` it makes untrue, and what it wants exported.

**Joins**, one at a time: after KL4.3 `-p4-spec`; then A, B, C. Rebase the track on `-p4`, run `pnpm check` in its worktree, then `git merge --ff-only`. After each join, in the plan worktree:

1. `pnpm check`.
2. `run-briefs measure all --set <set> --recompile` for `kl2-final`, `kl2-ks6-final`, `kl3-final` and `kl3-ks6`. It is offline. **No key snapshot may change.** These runs are not in git, so only the plan worktree has them.
3. `pnpm --filter @visual-flow/story-core compile-script <file>` for the committed scripts in `apps/story/scripts`: all compile.

A joins first because B's and C's tests don't need it, while KL4.7 is only complete with B: the one test of numbers in a sequence runs in KL4.13.

### Time (estimate)

Based on KL3: about 12 minutes of building per step, and 100 minutes to test, review and fix.

| | One after another | With tracks |
|---|---|---|
| KL4 foundation (4 steps) | 50 min | 40 min |
| KL4 features (8 steps) | 100 min | 40 min |
| KL4 joins and closing step | 12 min | 27 min |
| KL4 briefs, review, fixes | 100 min | 100 min |
| KL5 features (6 steps) | 75 min | 25 min (D is done during KL4) |
| KL5 joins and closing step | 10 min | 22 min |
| KL5 briefs, review, fixes | 90 min | 90 min |
| **Both phases** | **about 435 min** | **about 345 min, 20% less** |

## Steps

### [x] KL4.1 Words and types — Opus, alone

- Files: `storyboard-spec.ts` (types above, `mainOf`, `bodyLists` for `sides`), `spec-fields.ts` (names; fields `headers`, `direction`, `numbers`; delete `LATER` and `laterField`), `spec-items.ts` (`parseSpecItem` and `formatSpecItem` with status and caption), `spec-draft.ts` (zod: `caption` and `status` on every item, `headers`, `numbers`, `direction`; `toSpec`, `toDraft`, `normaliseDraft`, `compactSnapshot`), `layouts/released.ts` (today's lists), `types.ts`, `validate.ts`, `verbs/place-types.ts`, `verbs/script.ts` (zod for the new `place` fields, card, stat and chip content, and `counting`), `layouts/catalogue-text.ts` (released entries only), `index.ts` (types only), `apps/story/src/lib/server/__tests__/guide.test.ts` (reads the released lists).
- `layouts/catalogue.ts` and `layouts/entries/{sequence,timeline,tree,compare,sides,cycle}.ts`: entry stubs with `arrivesIn`, `picture`, `briefWords` from vocabulary §6, `reads`, `needsMain`, `items`, `defaults`, `examples: []`. In `SPEC_LAYOUTS`. The reads: sequence `items, widths, heights, direction, numbers, lines`; timeline `items, widths`; tree `main, mainLook, items, lines`; compare `columns, headers, widths`; sides `main, mainLook, columns, lines`; cycle `items, lines`; all with `SHARED_FIELDS`. The default `lines: true` for sequence, tree, sides and cycle.
- `verbs/spec-check.ts`: only `"<layout>" arrives in KL4`, as the single issue of that key snapshot. `verbs/features/types.ts` and the seven feature files as stubs with `arrivesIn` and `isUsed`; `verbs/features/index.ts`. The checker says `"headers" arrives in KL4` from them.
- `verbs/reveal-beats.ts`: `Arrival` gains `canJoinNext?: true`; `revealBeats` gets one more way, tried last: each such arrival shares the beat of the one after it.
- Tests: `spec-text.test.ts`. Round trip of every new word, alone and together; a caption with a comma, a bracket and a dash in quotes; `(in progress)`; a label without a caption that has a hyphen; a status on a sub-item and a title item; an unknown status word gives today's message for an unknown icon. The "arrives in" test loops over the entries and features that have `arrivesIn`, and names none, so no track has to edit it. `spec-draft.test.ts`: reply → spec → draft is the same for every new field; the model-facing schema names none of them.
- Docs: none.
- Acceptance: `pnpm check`. `layoutCatalogueText()` and both JSON schemas are byte for byte as before. The three measures listed under Joins show no change.
- Parallel: no

### [x] KL4.2 Engine: geometry registry and lines — Opus, after KL4.1

- Files: `verbs/place-tracks.ts` (split out), `verbs/place-layouts.ts` (rules, asserts, dispatch), `verbs/geometry/types.ts`, `index.ts` and six stubs whose `place` throws `"place": the layout "tree" arrives in KL5`, `verbs/place-headed.ts` (stub: `placeHeaded(body, area, context)` and `headedCells(body, area, unit)`), `verbs/place-plan.ts` and `place.ts` (links as `PlaceLink`), `verbs/builder.ts` (`addLinks(draft, from, to, style?: Pick<PlaceLink, 'arrow' | 'route'>)`; `linkId(from, to, style?)` adds a suffix only for a style other than the default, so today's ids stay), `place-ring.ts` and `place-lead.ts` (imports).
- `unwantedLinks` compares the full id, style included.
- Tests: `place-registry.test.ts`. Every `PlaceLayout` has either rules or a geometry; each stub throws its message; `cellSizes` of the seven old layouts equals fixed numbers taken before the split (row of 3, grid of 5, columns 2 | 1, with `bigger`). Links: a plain line and an arrow between the same two elements are two lines, and one leaves as the other comes.
- Acceptance: `pnpm check`; no file over 500 lines; the compiled JSON of every script in `apps/story/scripts` is the same before and after.
- Parallel: with KL4.4

### [x] KL4.3 Engine: pictures with dim, waiting and silent elements — Opus, after KL4.2

- Files: `verbs/place-plan.ts`, `place.ts`, `place-forms.ts` (`insideChildren` takes a card), `place-shapes.ts` (`laterChildren` also for a whole card, without `room`), `place-size.ts` (`sizedBy: 'box'` is not fixed type), `children.ts` (`naturalSize` of such a stat from `stat-size.ts`, stub: today's size; the card variant `stop` from `stop-card.ts` and a list with `surface: 'none'` from `bare-list.ts`, stubs that throw `arrives in KL5`), `apps/story/src/components/`: split `StatFace.tsx` and `ChipFace.tsx` out of `SlotFace.tsx`; `Stage.tsx` passes `counted` (not with `wholeText`), draws text style `caption` at 80% ink, and draws a list with `surface: 'none'` without paper.
- `PicturePlan` gains `silent: string[]` and `leads: Readonly<Record<string, readonly string[]>>` (body item → the silent elements that enter with it). The arrivals get `canJoinNext` from the geometry's `joinsNext`.
- A part named in an `inside` of a later step waits from the start, as a child of a group does today.
- Tests: `place-silent.test.ts`. `dimmed`: full → dim → full, the box is the same, the parts follow, a line with a dim end is dim, `stay` is unaffected; an unlisted id in it is an error. Card in `inside`: before it, the box equals that of the same card without the part; the part waits for its beat; two kept cards take two lines, or one with `together`; `quiet` takes none; with `via: back` the part stays. `leads`: a header comes in the same still as its first item, and in the settle still when no item is new. `canJoinNext`: lines for all, and one fewer.
- Acceptance: as KL4.2. A script with `headers` fails with `arrives in KL4`.
- Parallel: with KL4.4

### [x] KL4.4 Spec: cast, checks, fit and compile hooks — Opus, after KL4.1

- Files: `verbs/spec-special.ts`, `spec-stat.ts`, `spec-stop.ts`, `spec-list.ts` (stubs), `spec-content.ts` (asks `SPECIAL_CONTENT` first; `ElementShape` gains `stat`, `stop`, `list`), `spec-elements.ts`, `spec-fit.ts` (special elements fit themselves; `isTiled` from the entry), `spec-cast.ts`, `spec-check.ts` (`tracks`, `check`, `mainWord` and the features' `issues`), `spec-tidy.ts` (features' `tidy`), `spec-compare.ts` (features' `facts`, and caption, status and number of every mention), `spec-views.ts`, `from-spec.ts`, `spotlight.ts` (stub: `spotlightOf(snapshot, before): SpecKeySnapshot | undefined`, always undefined), `spec-divider.ts` (stub: `dividerElements(cast): ScriptElement[]`, empty), `generate-spec.ts` (line breaks and quotes in a caption and a header).
- Cast: region `header`; `CastPicture.headers: CastMention[]` and `.dimmed: string[]`; `CastMention.caption?`, `.status?`, `.number?`, `.isCaptionNew?`. `Stay.item` keeps the first caption and status. `readPicture` uses `mainOf`, and asks `spotlightOf` before it reads the picture.
- `bodyOf` writes `headers`, `direction`, `divider` for `compare`, and `connect` for every layout that reads `lines`. `placeStep` writes `dimmed`, `others: dim`, and `counting` for `look: stat`.
- `main` of `sides` gets `canJoinNext` in the cast's arrivals, so the say lines are counted as the engine does.
- `askedLook`: an item with sub-items and `look: text` in a layout with `isList` asks for `list`; until KL5.6 `subItemIssues` refuses it as today.
- Tests: `spec-hooks.test.ts`, with `FEATURES` and a fake entry passed in: an entry's `check` and `tracks` reach the issues; a feature's `tidy` runs in a draft and not in a revision; its `facts` make a revision count as changed. `layout: sides` lists inputs, main, outputs as items. `others: dim` with `zoom into` gives the message of `keep`.
- Acceptance: `pnpm check`; every spec in `fixtures/specs.ts`, `brief-specs.ts` and `apps/story/scripts` gives the same script JSON as before.
- Parallel: with KL4.2 and KL4.3 (no shared file: KL4.4 owns `spec-*`, `from-spec.ts`, `generate-spec.ts`, `spotlight.ts`; KL4.2 and 4.3 own `place*`, `geometry/`, `builder.ts`, `children.ts`, `stop-card.ts`, `bare-list.ts`, `stat-size.ts`, `apps/story`)

### [x] KL4.5 Caption — track A, Opus

- A caption part: text, style `caption`, 50 px high (type 26 px at scale 1, smallest scale 0.77), directly under the label, the two centred as one block.

| Look | With a caption |
|---|---|
| `icon-label` | card 140 high, also without an icon; 200 with a label of two lines |
| `icon-top`, `-circle`, `-outline` | the caption centred at y 240; card 318 high, 64 more with a label of two lines |
| `text` | a card without surface and icon, text centred, or left in a list; 140 high. It counts as `isOpen`, so it grows as a loose text does |
| `icon`, `icon-bare` | the caption is not drawn; no issue |
| `box`, `container`, sub-item, title item | an issue: `"Sales" can't have a caption in a box; use look icon-label, icon-top or text` |

- Width of a card: the larger need of label and caption. A caption over 40 letters is an issue: `the caption of "Sales" has 52 letters, at most 40; shorten it or say it`.
- A caption a kept item gets: `from-spec.ts` names the part in `inside`, and `shapes` gives the card its new height from that picture on. Lines: one per caption among the other new things, or exactly one, which compiles to `reveal: together`.
- Another caption while on screen: `"Assembly" had the caption "busy" in 1.2, not "slow"; a caption holds for the whole story`.
- Tests `spec-caption.test.ts`: each row of the table; kl4-04 (4 roles in a row), kl4-06 (3 prices, look text); the long caption; kl3-08: names alone, three zooms with `back`, then the same names with one word each: the first picture has the same boxes as without the recap, with 3 lines and with 1; a card in peers with and without a caption has the same height; type never under 20 px.
- Acceptance: `pnpm --filter @visual-flow/story-core test`.
- Parallel: yes, with tracks B, C and D; inside the track in order

### [x] KL4.6 Status — track A, Sonnet

- The card's `flagId` is a `chip` with `sizedBy: 'box'`: 52 high, type half the box height, `flagWidth` = text + icon + 20 each side. Icon and tone come from `STATUS_LOOK` in `cards.ts`, the words from a table in `features/status.ts`: Done, In progress, To do, Blocked. The status changes neither the icon nor the tone of the item itself. With the item tone `warning` or `negative` the chip has `lucide:flag` in that tone.
- Place: the right end of a one-row card; centred under label and caption of an `icon-top` card, 64 px more height. `text` becomes a card as with a caption. `icon` looks don't show it. In a box: the message of the caption, with `status`.
- Peers in a list: all chips start at the same x (the widest decides).
- Another status while on screen: the message of the caption, with `status`.
- Tests `spec-status.test.ts`: kl4-05 (four states, `Databases (database, blocked, warning)`); the four widths; status and caption together; status on one of four peers; the old inline card flag (`card-look.test.ts`) unchanged.
- Parallel: as KL4.5

### [x] KL4.7 Number badges — track A, Sonnet

- `numberId`: a `chip` with the number alone, round, 56 px, `sizedBy: 'box'`, left of the icon; a one-row card gets 72 px wider. `icon-top`: at the top left of the icon. `text`: a card, as with a caption. `icon` looks don't show it. `box` and `container`: an issue, `numbers need look icon-label or icon-top, not box`.
- The number is the place in the list, over all columns. Shown in pictures with `numbers: yes`; a kept item that gets one later: `inside` with `quiet`. Once there it stays, as a caption does.
- The place changes while on screen: `"Pay" was number 2 in 1.1 and would be 3 here; leave numbers out in one of the two`.
- `numbers` in a layout that does not read it: the message of `unreadFields`.
- Tests `spec-numbers.test.ts`: a column of 5 with one line each; with captions; a box is an issue; numbers that come later are quiet and take no line; the place that changes. The case `sequence` with numbers is KL4.13.
- Parallel: as KL4.5

### [x] KL4.8 Sequence — track B, Sonnet

- `geometry/sequence.ts`: `across`: one row, tracks from `widths` or equal, gap 110 across. `down`: one stack of equal width, gap 72. Scales, `size` and `bigger` through `placeTracks`. Links: each item to the next, arrow `end`, straight; none with `connect: false`. At least 2 items; more than 6 across is the readable limit of `assertReadable`, with the advice `direction: down or a grid`.
- `widths` with `down`: exactly two values. The list takes the first share, left-aligned in it; the second stays empty.
- `layouts/entries/sequence.ts`: `arrivesIn` goes; `isTiled: true`; default look `icon-label`; `check`: fewer than 2 items; `heights` with `across`; `widths` with `down` that are not two; example "Four steps with arrows, and a column of five numbered steps".
- Tests: `place-sequence.test.ts`: 2, 4 and 6 across; 5 down; the free room between two boxes is at least 80 px across and 50 px down in the frame; no line crosses a box; the same at a zoomed camera. `spec-sequence.test.ts`: kl4-07, kl4-08 (without numbers), kl4-09 (`look: box`); an arrow appears in the still of the later step; a step added in the middle in the next picture: the old arrow goes, two come; `lines: no`; sequence → row with the same items: the arrows leave.
- Parallel: yes, with tracks A, C and D; inside the track in order

### [x] KL4.9 Headers, and an empty side — track B, Opus

- `place-headed.ts`. Columns: a band at the top of the body, 84 × unit high plus a gap of 24; each header centred over its column. Grid with `rows`: a strip of 20% on the left; each header left-aligned, centred on its row. All headers share one scale: at most 48 px type, never smaller than 20 px, and smaller than the title. The items get the rest of the area, and `cells` too.
- `features/headers.ts`: as many headers as columns or rows; `headers` in a grid needs `rows`; a header with an icon, caption or sub-items drops them in a draft and is an issue in text. A message when a header is also an item: `repeatIssues`.
- `column` reads `widths` with two values, as `sequence` with `down`: "the list on the left, the rest empty". With one item it is the way to put a number in the left half (kl4-03).
- Tests `spec-headers.test.ts`: three headed columns with 2, 3, 1 items one by one: headers have no line and come with the first item; a fourth item later: the headers stay; two rows with headers; a header that was a title before moves and is not new; the headers with `others: dim` stay bright; counts that don't match; a long header wraps no line but shrinks. Widths: 35/65 in a column of 4; one item, 50/50.
- Parallel: as KL4.8

### [x] KL4.10 Stat — track C, Sonnet

- `stat-value.ts`: `parseStat(label): { value: number; prefix?: string; suffix?: string; decimals?: number } | undefined` and `formatStat`. It reads the first number: `12,400` · `1.2M` · `$5` · `14 min` · `2.1%` · `+8%` · `-3` · `3 of 5`. What `formatStat` would write in another way than the label (`12 400`, `2024`, which the player would write as `2,024`) sets `text: label` on the parsed value: the number is shown as written and does not count.
- `spec-stat.ts` and `stat-size.ts`: natural height 200, with a caption 270; number 112 px, caption 34 px; width from the letters of the wider one. All peers share one scale. `hero` may reach 300 px type. The icon is not drawn.
- `features/stat.ts`: no number in the label: `look: stat shows a number; "Fast" has none`. A row of stats is a KPI row: no layout of its own.
- `counting.ts`, `place.ts`, `timeline.ts`: as `typing`, for every stat a beat shows first. From 0 to the value over the first 60% of the line, ease `settle`, rounded to its decimals. During the move into the still it shows 0. A still that shows again keeps the value.
- `StatFace.tsx`: type from the box height with `sizedBy: 'box'`; today's look without it. Tabular figures, and the width of the final number from the start, so nothing jumps.
- Tests: `spec-stat.test.ts`: all forms above; kl4-01 (an opening number, hero), kl4-02 (title and 4 stats), kl4-03; stat next to a card in one picture is an issue only through the one `look` per picture. `counting.test.ts`: value at the start, at 30%, at 60%, at the end, in the first still of the story, after `back`; `wholeText` shows the end value.
- Parallel: yes, with tracks A, B and D; inside the track in order

### [x] KL4.11 Highlight with `others: dim` — track C, Opus

- `spotlight.ts`: `spotlightOf(snapshot, before)`. With `others: dim`, no `via` or `back`, and every item, `main` and title item on screen: the earlier picture again, with `bigger`, `say` and `name` of this one, `dimmed` = its body items and `main` that are not listed, and one line. Title and headers are never dimmed. Nothing moves, except to make room for `bigger`.
- In such a picture `layout`, `widths`, `heights`, `size`, `look`, `grid`, `at` do nothing. A draft drops them (`tidy`); in text: `others: dim keeps every element in its place, so "layout" does nothing; leave it out`.
- With something new: the engine's `others: dim`. No room beside it: today's message for `keep`, with `leave` as the advice.
- `zoom into` and `move on` with `dim`: the message of `keep`.
- Tests `spec-highlight.test.ts`: kl4-11 (one of three bright, the same boxes); kl4-10 (2×2, each bigger in turn, then all again at full opacity); highlight after highlight; a ring and its lines; a box with sub-items goes dim with them; `back` with `dim`; a new closing sentence beside dimmed items (kl4-12); `bigger` alone lists one item; a title listed and nothing else.
- Parallel: as KL4.10

### [x] KL4.12 Hints for a draft — track C, Sonnet

- `spec-hints.ts`: `draftHints(spec: StoryboardSpec): string[]`. `generate-spec.ts` adds them to the issues of the **first** attempt of a new draft only, like `pulledInIssues` in `revise-spec.ts`. The same answer again stands; a stored spec always compiles.
- The same sentence, whatever its case and spaces, on two or more say lines of one key snapshot: `1.2: say lines 1 to 3 are the same sentence; write what is said about each item`.
- Three or more body items, one with an icon and the others without, or the reverse; not with the looks `text`, `box`, `stat`: `1.1: only "Growth" has an icon; give every item one, or none`.
- Tests `spec-hints.test.ts`: both hints and their reverse; two items give none; two equal lines in two key snapshots give none; a model that repeats its draft gets it accepted on attempt 2; a revision gets no hint.
- Parallel: as KL4.10

### [x] KL4.12b After a look at the pictures — Opus

What it changes of the steps above:

- **Numbers** (KL4.8): natural type 150 px with a caption of 56, box 268, 350 with a caption, 414 with room for one of two lines; twice that is the 300 px of a hero. Numbers side by side share the width of the widest (`SpecialContent.shared`); when a caption on one line would keep them all small, all get room for two.
- **Captions**: two lines (`captionLines`) when one line would keep the cards of a picture smaller than they aim for and two make all at least 10% larger. Holds for `icon-top`, one-row cards and loose texts.
- **Chips**: In progress is `primary`, Blocked `negative`; a warning or negative tone of the item still wins. The card `status` of other scripts keeps `STATUS_LOOK`. Under an `icon-top` label the chip is 44 high.
- **Numbers on items**: the badge of an `icon-top` card stands at the top left of its icon. A loose text without a caption in its picture stands level with its badge.
- **Dim**: opacity 0.4; with a fill 0.55 (`dimOpacity`).
- **Highlight**: `bigger` of the picture it repeats stays, one written in an earlier highlight does not, and its own wins. A caption names its element when nothing on screen has that label; two with one caption are refused.

### [x] KL4.fix1 Findings of the first test round — Opus

- **Silent pictures**: a key snapshot without `via` that lists only what is on screen, and is no highlight, gets no line of its own (`bringsNothing`); it passes in about a second. A highlight without a line still says its label.
- **`sequence`**: items that all have icons and no `look` are `icon-top` across, `icon-label` down (`itemLook` of the registry), unless a step is on screen already. Across, steps fill their cells also at `size: normal`.
- **Numbers without icons**: labels of one-row cards start at one line beside the badges, not in the middle.
- **Boxes** of every story: fill 22% of the colour, edge the colour lightened and at 80% (`boxColors`).
- **Drafts**: an icon or tone that the pictures state differently is the first one stated, everywhere (`withOneMark`). Revisions still hear of it.
- **Revisions**: `bigger` on the only element is the next `size` (`withLargerAlone`); at `hero` the checker answers.
- **OpenAI**: an empty reply is asked for once more; the error says when the tokens ran out.

### [x] KL4.fix2 Findings of the review — Opus

- **Captions**: one line or two is decided per picture (`isCaptionOneLine` of a card's shape), so a highlight with `bigger` leaves the picture before it as it was. A revision compares size, lines and place of every drawn word (`drawn-words.ts`, 2%), not only of the title: what differs is reviewed again.
- **Status in narrow cards**: a one-row card whose chip could not be read at the right end has it under the label (`isFlagUnder`). Four and five cards in a `row` fit with any status, and four in a `sequence` across. Cards that had room keep it at the right. `look: text` keeps the chip at its end.
- **Approvals**: the caption, status and number of what only stays count as part of a picture.
- **Marks and looks**: a card with a status or number can't become `text` while it stays, as with a caption. A mark given only where the icon alone shows has no part in the other pictures.
- **Messages**: no more `"quiet" is not in "inside"`; two equal numbers are told to take a word; a status on a `stat` is refused; `bigger` on an only element at `hero` is told it has the largest size. A revision's highlight may name any `layout`: it is dropped.
- Tests: `spec-review-kl4.test.ts`.

### [x] KL4.fix3 Findings of the live rerun — Opus

- **Marks on boxes** (kl4-10): in a draft, a box without sub-items that is given a caption, status or number in any key snapshot is a card: the key snapshots that ask for the box lose their `look` (`withMarkedCards`, `features/box-source.ts`). Where the checker still says it, it says it once per element, with the key snapshot that sets the box.
- **Highlights**: what is wrong with the picture a highlight repeats is told there only. No room for `bigger` names the picture to change; a changed status or caption names where it was given.
- **Say lines** (kl4-03): several lines for one new item are joined in every layout.
- **Added steps**: an item with an icon that joins items with the icon on top gets their look, also after a highlight and in a `row`. Boxes beside them do not count.
- **OpenAI**: an empty reply that ran out of tokens is not asked for again.
- Tests: `spec-later-marks.test.ts`, `adapters.test.ts`.

Open, for KL6:
- A step without an icon that joins steps with the icon on top is a white card beside them
- Done (KL6.fix2): `look: icon-label` on a later picture of such a sequence is refused once per element, under the label of the later picture
- The chip of a status under a label with `look: text`
- Labels on one line in one picture and on two in another
- Boxes, then a new item without a look: a white card beside them
- Done (KL6.1): kl4-10 (highlight each team in turn) left out three of the four teams in one of three live runs: run it several times
- Done (KL6.fix1): steps that pass through two sequences before a list get no advice about the look; a draft with 12 lists that don't fit takes about 6 s to check
- An identical second tree for a closing remark (kl5-05)
- Done (KL6.3, a guide line): a person at the top of a tree without a spoken line (kl5-04)
- An element that comes from `center` as text beside cards (kl5-18): a draft hint since KL5.fix2, the look rules stay
- Captions that repeat the label (kl5-08)
- A `compare` with few items leaves the lower part empty (kl5-09)
- Swapping the two sides of a `compare` when both hold the same labels (kl5-07)
- A default icon row of 4 to 6 (rarely a tree) that stays unlisted (`others: keep` or `dim`) beside one of its items in `center`, as `main` or as the title: too little room, accepted before KL6 (143 of 15,721 generated pairs). `look: icon-label` in the row helps; the message does not say so
- Rare refusals since KL6: such a row with captions or statuses, then a cycle of 5 or 6 or `bigger` in a ring or cycle (9 of 15,721); 5 status cards, then `sides`; `hero` with a title and `bigger`, then one more item beside the kept ones; a cycle of 7 with `bigger`
- Words jump 90 to 120 px in one frame where a label changes between one and two lines during a move
- A `compare` with `size: small` and icons on some cards only: the rows drift
- Zoom into a stop, then `ring`, then a highlight: the ring grows 10%
- A timeline swap whose new name is forgotten in a later picture
- The fingerprint of the server does not cover prompts and hints
- The advice for a zoom into what left is wrong two zooms deep
- One caption or status makes a whole list of words small
- A sequence, zoom into a step, then a `column` of the same steps without `via: back` mixes looks
- Done (KL6.3): cards without icons in a `cycle` have their labels on the left; row, tree, sides and compare centre them
- Done (KL6.3): a label with room for two lines that the browser sets on one stands a little lower than those beside it (`icon-top`, "Connect data")

### [x] KL4.fix4 Steps shown again as a list — Opus

Replaced in KL6.fix1: the icons go beside the labels there, so the message and the tidy below are gone.

- **Message**: steps across have the icon on top by default and keep it in a later `column`, `sequence` down or `sidebar`, where they may not fit. The "do not fit" message then ends with "or use look icon-label in 1.1". It is tried first: no advice where the look is written, or where it would not fit either (`step-cards.ts`).
- **Draft tidy**: the same change is made in a new draft (`withStepCards`), never in a revision.
- **New items in a list** (not in `columns`, where they stand beside it) no longer take the icon on top from one element that stays. From two or more they still do, so the list has one look; where that does not fit, the message and the tidy above apply.
- Tests: `step-cards.test.ts`.

### [x] KL4.13 Guide, catalogue, vocabulary, exports — Sonnet, alone, after all joins

- Files: `docs/product-modules/story/storyboard-spec-guide.md`, `layouts/catalogue.ts`, `catalogue-text.ts`, `layouts/released.ts` (the KL4 words), `index.ts`, `revise-spec.ts`, `guide.test.ts`, `vocabulary.md`, `packages/story-core/AGENTS.md`, `AGENTS.md` (feature map), `story/README.md`, `apps/story/scripts/` (one demo spec with every KL4 feature).
- **The catalogue stays in the guide text.** The model must see all layouts to choose one; a second call would cost more than the 1,700 tokens.
- Cuts, about 2,500 characters: "What a spec cannot do yet" down to what is still true (−250); the second full example only as long as it needs to show `via` (−900); one of the three `grid` examples, and `pillars` in the `row` example (−700); `Reads` and `Defaults` on one line per layout, shared fields named once (−650).
- Additions: captions, status and numbers in "Labels, icons and tones"; `stat` in "Looks"; `headers`, `direction` and the empty side in "Sizes and places"; `dim` in "What stays"; `sequence` in the table and the catalogue. New limit in `guide.test.ts`: **24,500**.
- `revise-spec.ts`: its list of what can't be done loses "a second line of text" and "arrows". Notes that say how: "bigger number" → `size: hero`; "mark X as blocked" → status.
- Tests: `spec-sequence.test.ts` gains numbers in a sequence, both directions (the one case that needs tracks A and B); the demo spec compiles; every catalogue example compiles.
- Acceptance: `pnpm check`. The page `/lab/storyboard` shows the demo spec. By hand: 5 numbered steps down, a KPI row counting up, a highlighted price.
- Parallel: no

### [x] KL4.14 Briefs and report — Haiku runs, Opus judges

- The only paid step of the phase. Model as in the Execution block. Story app on port 3011 from the plan worktree.

| Run | Calls |
|---|---|
| 12 drafts of `kl4.json`, set `kl4-after` | 12 |
| 4 notes: kl4-03, 05, 07, 12 | 4 |
| kl3-03 and kl3-08 again | 2 |
| KS6 cases c03, c05, c08, c09, c10, set `kl4-ks6` | 5 |
| **Total** | **23**, at most 10 more after fixes |

- `tests/kl4-report.md`, as kl3-report: matches, faults by type, notes, against `kl4-baseline`. Target: at least 10 of 12 drafts and 3 of 4 notes match; no overlap; no cut text. Blocking findings as in the master plan.
- Parallel: no

## Risks and edge cases

- **The split of `place-layouts.ts` changes a box.** Fixed numbers taken before it, and the recompile of the stored runs, catch that. KL3 may still change these files: start KL4.1 only after KL3 is in `dev`.
- **A caption makes pictures fail that fitted before**, as its smallest scale is 0.77. Five captioned items in a column reach 0.87 and fit; seven don't, and the message advises columns.
- **Two stats with the same number** (`37` and `37`) are one element by label. `repeatIssues` says so; the guide puts the unit in the label.
- **A number that changes from picture to picture** (22, then 14) fades from one to the other: two labels, two elements. Counting on from the old value is not in KL4.
- **The status of an item that changes over the story** (to do, then done) is refused with a message. If a brief of KL4.14 asks for it, it is a fix round item.
- **Highlight and revision.** A spotlight copies the earlier picture, so a note on that one changes both. `spec-compare` compares the expanded pictures; an approved highlight then shows as changed, which is right.
- **A track needs a closed file.** Expected once or twice; it costs one small commit on `-p4` and a rebase. More than three times means the foundation is wrong: go on one after another.
- **Three `pnpm check` at once** are slow on one machine. Tracks run the story-core tests while they work, and `pnpm check` once at the end.

## Deviations from the master plan

1. One foundation for both phases (KL4.1 to KL4.4), and other step numbers: KL4.1 to 4.5 of the master plan are KL4.5 to KL4.14 here.
2. A number counts up while its line is spoken, not with the `count` verb: that verb counts from one still to the next, and an opening number has none before it.
3. `others: dim` on elements that are all on screen repeats the earlier picture with the rest dimmed. The `focus` verb is not used: it moves the element.
4. With new items the dimmed rest stays **beside** them, not behind: text over text can't be read. The note of kl4-12 ("faintly visible behind") is met only in part.
5. A caption, a status and a number hold for an element for the whole story, like icon and tone. A caption may come later, not change.
6. The status is a chip with a word. The flag for a risk is that chip with a flag icon, not a second mark.
7. `headers` also for the rows of a grid (asked for in 4.4b), and `widths` with two values on `column` and a `down` sequence: the second share stays empty. Vocabulary §4 gets both.
8. No caption, status or number on a `box` or `container`: they are groups with a title, not cards. The default look is a card and can have all three.
9. The hints of the KL3 report are asked once and only of a new draft. They never block.
10. The guide limit goes from 23,000 to 24,500, after cuts of about 2,500.
11. Briefs run once for the phase, after the joins. The takeaway text alone in `center` already works since KL2; it is only tested here (kl4-12).
12. Opus for caption, headers and highlight: they touch identity rules or shared geometry.

## Review

Test round: [kl4-report](./tests/kl4-report.md).

| Round | Range | Blocking findings | Fixed in |
|---|---|---|---|
| 1 | b9ecc58..8096f6c | A highlight with `bigger` changes the approved picture before it; a status refused in a row of four; approvals miss a changed caption, status or number; marks lost or early when the look changes | KL4.fix2 (c9c06ff, 074b7cc) |
| 2 | 8096f6c..074b7cc | A step added to a `sequence` gets another look | KL4.fix3 (b454fec) |
| 3 | 074b7cc..b454fec | Steps shown again as a list are refused. Two fix rounds were used up; the user approved a third, short one | KL4.fix4 (e04fae9) |
| 4 | b454fec..e04fae9 | A new item in `columns` beside one icon on top is a white card | the commit after e04fae9, with a test |
