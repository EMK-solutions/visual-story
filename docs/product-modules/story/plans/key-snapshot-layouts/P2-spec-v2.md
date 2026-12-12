# KL2 — Spec v2: title region and universal layouts

Master plan: [master-plan.md](./master-plan.md) · Status: todo

## Context

KL1 built the `place` verb: it takes a whole picture and derives the motion. KL2 gives the model and the author the words for it: the spec text and JSON describe pictures (title region, layout, items), and code compiles them to `place`. The goal: a model easily turns plain-language descriptions and frame notes into the right typical layout.

Read first: [vocabulary](./vocabulary.md) (the contract) · [ADR-003](../../../../technical-architecture/adr-003-key-snapshot-picture.md) · [P1](./P1-place-verb.md), its Forms table and **Review** (what changed after the first version) · [baseline report](./tests/baseline-report.md) · `packages/story-core/AGENTS.md` · [motion verbs](../../motion-verbs.md), `place`. Code in `packages/story-core/src/`: `storyboard-spec.ts`, `patterns/catalogue.ts`, `verbs/` (`from-spec`, `generate-spec`, `revise-spec`, `place*`, `cards`, `children`, `script`).

User decisions: unlisted elements leave · the title has one level · old `pattern:` names are dropped, with no alias; the checker names the replacement · `zoom-into` and `rail-detail` work until KL3 · committed specs are rewritten.

What `place` expects from the compiler:

- A story may open with `place`. Forms persist until `as` changes them. `inside` lists only new children.
- One line per new body item and per new child, right after its box. None for a title item or `main`. At least one line.
- Element content is fixed for the whole story, so the compiler looks ahead before it creates an element.
- `place` refuses what does not fit, overlaps or is cut off. Its messages use JSON names and sometimes ids.

Rules: story-core stays framework-free and deterministic. Files under 800 lines, functions under 50. No mutation, no `any`. Public API only through `src/index.ts`.

## Design

### Files (`packages/story-core/src/`)

| File | Holds |
|---|---|
| `storyboard-spec.ts` (change) | types, `parseStoryboardSpec`, `formatStoryboardSpec`, helpers |
| `spec-items.ts` (new) | item syntax: quotes, brackets, commas |
| `spec-fields.ts` (new) | `SPEC_FIELDS`: one entry per field, how to read and write it |
| `spec-draft.ts` (new) | the JSON draft: zod schema, JSON Schema, draft ↔ spec |
| `layouts/catalogue.ts` (new) | `SPEC_LAYOUTS`, the registry |
| `layouts/catalogue-text.ts` (new) | the guide's generated text |
| `layouts/zoom-patterns.ts` (new) | the steps of `zoom-into` and `rail-detail` (moved; KL3 deletes the file) |
| `verbs/spec-cast.ts` (new) | identity, what is on screen, look-ahead, element content, forms |
| `verbs/spec-check.ts` (new) | field checks, one function per rule |
| `verbs/from-spec.ts` (rewritten) | pictures → `place` steps, engine messages in spec words |
| `patterns/` | deleted |

### Types (`storyboard-spec.ts`)

```ts
export type SpecLayout = PlaceLayout;                      // center row column columns grid sidebar ring
export type SpecPattern = 'zoom-into' | 'rail-detail';     // until KL3
export interface SpecItem { label: string; icon?: string; tone?: ToneRole; subItems?: SpecItem[] }
export interface SpecCell { label: string; cell: GridCell }
export type SpecLook = /* today's, minus 'icon-label-left' */ | 'box' | 'container';
export interface SpecKeySnapshot {
  name?: string;
  layout?: SpecLayout;        // omitted: layoutOf() picks it
  pattern?: SpecPattern;      // instead of `layout`
  title?: SpecItem[];         // omitted: none
  titleLayout?: TitleLayout;
  main?: SpecItem;
  mainLook?: SpecLook;
  items: SpecItem[];
  columns?: SpecItem[][];
  rows?: SpecItem[][];
  gridColumns?: number;
  widths?: number[];
  heights?: number[];
  at?: SpecCell[];
  others?: 'leave' | 'keep';  // 'dim' in KL4
  look?: SpecLook; size?: SpecSize; reveal?: SpecReveal; lines?: boolean;
  say: string[];
}
export function layoutOf(snapshot: SpecKeySnapshot): SpecLayout | undefined
export function bodyItems(snapshot: SpecKeySnapshot): SpecItem[]   // columns, rows or items, in reveal order, without main
```

`SpecItem` is its own type now, no longer an alias of `OutlineItem` (outlines do not change). Sub-items go one level deep.

`layoutOf`: `columns` given → columns; `rows`, `grid` or `at` given → grid; `main` given → undefined (the checker asks for sidebar or ring); else by item count: 1 → center, 2–4 → row, 5+ → grid. `SpecArrange`, `SPEC_ARRANGES`, `snapshotItems` and `specBeatCounts` go (no app uses them).

### Text: parser and formatter

- `SPEC_FIELDS: readonly SpecField[]` with `interface SpecField { text: string; key: keyof SpecKeySnapshot; ownLine: boolean; read(value: string): { value: unknown } | { issue: string }; write(value: unknown): string }`. The table replaces the `switch` in `parseField`. The parser finds a field by its text key or its JSON key, in any case. Table order = order in the formatted text: pattern, layout, title, title-layout, main, main-look, items, columns, rows, grid, widths, heights, at, others, look, size, reveal, lines. The last five share one line, joined by ` · `; the others have their own line. `name` and `say` are read by the parser itself.
- **Item syntax:** `Label (icon, tone) [Sub (icon), Sub]`. Split on commas and `|` outside quotes, `( )` and `[ ]`. A comma inside a number (`\d,\d{3}` not followed by a digit) does not split: `10,000 visitors` is one label. A label that holds `( ) [ ] | , — ·` or starts with `#` is written in double quotes: `"Faster, cheaper" (zap)`. The formatter adds quotes only when needed. A `"` inside a label is not supported. This removes the "no syntax characters" rule for the model.
- ` · ` splits fields only outside quotes. A `say:` field takes the rest of its line as it is (today a ` · ` in a say line breaks the round trip).
- `title: none` reads as no title; the formatter leaves the line out. `widths: 20%, 80%` (the `%` is optional). `grid: 3 columns` or `grid: 3`. `at: Alerts top-right, "Faster, cheaper" left`: the cell is the last word; `top right` with a space is accepted.
- An old pattern name is an issue from the checker, not the parser, so it names the key snapshot.
- Round trip: `parse(format(s))` equals `s` for every valid spec.

### JSON draft (`spec-draft.ts`)

Property order is the order the model writes in, so layout comes before content. One object per key snapshot; every property required, `null` (or `[]`) for none:

```
name, layout, title[], titleLayout, main, mainLook, items[], columns[][], rows[][], gridColumns,
widths[], heights[], at[{label, cell}], others, look, size, reveal, lines, say[]
```

- `layout` is **not** nullable. Its enum: the 7 layouts, then `zoom-into` and `rail-detail`. The model makes one choice from one list; `toSpec` turns the last two into `pattern`, `toDraft` back.
- `title` and `items` are arrays (`[]` for none). `columns`, `rows`, `widths`, `heights`, `at` are nullable arrays. Body items are `{ label, icon, tone, subItems }` with `subItems` a nullable array of `{ label, icon, tone }`; `title` and `main` items have no `subItems`.
- Limits: label 80 characters (a sentence in `center` or the title), title 4, items 9, sub-items 6, columns and rows 4, say lines 18, scenes 3, key snapshots per scene 6.
- `normaliseDraft` fixes only mechanical slips: trims; adds `lucide:`; drops empty columns and rows; drops `items` when they repeat exactly the labels of the `columns` or `rows` the layout reads, and the other way round; turns `widths` that sum to 1 (0.2, 0.8) into percentages. Anything else goes to the checker.
- Messages for a wrong shape name the key snapshot: `1.2 widths: …`, not `scenes.0.snapshots.1.widths`.

```ts
export const specDraftSchema: z.ZodType<SpecDraft>
export function specDraftJsonSchema(): Record<string, unknown>
export function revisionDraftJsonSchema(): Record<string, unknown>
export function toSpec(draft: SpecDraft): StoryboardSpec
export function toDraft(spec: StoryboardSpec): SpecDraft             // was specToDraft
export function compactSnapshot(snapshot: SpecKeySnapshot): string   // one-line JSON without nulls and empty arrays, for the guide
```

### Layout registry (`layouts/catalogue.ts`)

```ts
export type SpecFieldKey = Exclude<keyof SpecKeySnapshot, 'name' | 'layout' | 'pattern'>;
export interface SpecLayoutEntry {
  name: SpecLayout | SpecPattern;
  picture: string;                    // what the audience sees, one sentence
  briefWords: readonly string[];      // vocabulary §6
  insteadUse?: string;                // when a neighbour layout is better
  reads: readonly SpecFieldKey[];
  needsMain: boolean;
  items: { min: number; max?: number };
  defaults: { size?: SpecSize; reveal?: SpecReveal; lines?: boolean; mainLook?: SpecLook };
  examples: ReadonlyArray<{ brief: string; spec: string }>;   // the user's words → key snapshots in spec text
}
export const SPEC_LAYOUTS: readonly SpecLayoutEntry[]
export function layoutEntry(snapshot: SpecKeySnapshot): SpecLayoutEntry | undefined
```

Every layout reads `title`, `titleLayout`, `others`, `look`, `size`, `reveal`, `say`. On top of that:

| Entry | Reads | Notes |
|---|---|---|
| center | `items` | exactly 1; size `hero` |
| row | `items`, `widths` | |
| column | `items`, `heights` | |
| columns | `columns` (or `items` as one column), `widths` | |
| grid | `items`, `rows`, `gridColumns`, `widths`, `heights`, `at` | |
| sidebar | `main`, `mainLook`, `items`, `widths`, `lines` | `lines` default no |
| ring | `main`, `mainLook`, `items`, `lines` | 2+ items; `lines` default yes |
| `zoom-into` | only `main`, `items`, `size` (with items), `reveal`, `say` | no title, no others; 1 say line |
| `rail-detail` | only `main`, `items`, `lines`, `size`, `reveal`, `say` | 1 say line + one per item |

Both zoom patterns name `sidebar` under `insteadUse` for a brief that does not ask for a zoom.

`layoutCatalogueText()` gives, in this order: a table `layout | words in the brief`; then per layout a heading, `picture`, "Reads: …" in JSON names with defaults, `insteadUse`, and each example as `"<brief>" → <compactSnapshot(spec)>`. The examples are JSON because that is what the model answers in.

Examples to include (each must compile): row: "three big icons side by side, no heading" · column with a title: "a heading that stays, four points under it" · columns with `widths`: "a third for the old setup, the rest for the new" · **columns with one box per column**: "three columns, Now, Next and Later, each with its items" (`columns: Now [Food drive, Weekend cleanup] | Next [Coat collection] | Later [Summer fair]`) · grid with `rows`: "two big topics above a row of four" · grid with `at`: "alerts in the top-right corner" · grid with one item, then a key snapshot with `others: keep`: "the logo shrinks into the bottom-right corner and stays there" · sidebar: "a narrow strip on the left with the inbox icon" · ring: "the platform in the middle, five integrations around it" · center: "end on one sentence, alone and big".

### Cast: identity and look-ahead (`verbs/spec-cast.ts`)

```ts
export interface CastMention { id: string; item: SpecItem; isNew: boolean; form?: PlaceForm }
export interface CastBodyItem extends CastMention { newChildren: string[] }
export interface CastPicture { label: string; snapshot: SpecKeySnapshot; title: CastMention[]; main?: CastMention; items: CastBodyItem[]; units: string[] }
export interface Cast { elements: ScriptElement[]; pictures: CastPicture[][]; labelOf: ReadonlyMap<string, string>; issues: string[] }
export function castSpec(spec: StoryboardSpec): Cast
```

`units` are the ids that take a say line, in order. The module walks the key snapshots once and keeps `Screen = ReadonlyMap<id, form>`. After a picture the screen is what it lists, plus the old screen with `others: keep`. After `zoom-into`: main and items. After `rail-detail`: main as its icon, and items. Nothing else clears or moves the view before KL3, so this equals what `place` sees. KL3 adds a stack of screens for `via: back`.

**Identity.** Labels compare without case. For each mention, in reading order (title, main, body, sub-items), take the first that applies and is not taken yet in this picture:

1. an element with this label on screen, at top level (for a sub-item: a child of the same box);
2. a child with this label on screen inside a box (a top-level mention takes it out of the box);
3. an element with this label that is off screen and can show in the look asked for;
4. a new element.

So a returning label is the same element, "Handover" under two columns is two elements, and a label that left can come back in a look its first element could not show. Ids: today's `uniqueId` (`handover`, `handover-2`).

The same label twice is allowed only in different columns, rows or boxes. Otherwise it is an issue: twice in one list, or in two of title, `main` and body. Also issues: an item listed together with its own box; an element that stands by itself on screen and is now listed inside a box.

**Icon and tone** belong to the element. The first one given counts everywhere. A different one while the element stays on screen is an issue: `1.3: "Pro" had no tone accent in 1.2; an icon and a tone hold for the whole story, so give it the same one everywhere`. A missing icon or tone on a later mention is fine.

**Default look** of a new element: with an icon, `icon-label`. Without one: text in `center`, in the title and as `main`; else a card without an icon, not a made-up circle. A kept element without `look` keeps its form. A kept title item that shows only its icon shows its label again (KS6 c02: "move the Marketing icon to the top with its name next to it"). New `main` of a sidebar: its icon alone, bare when nothing else decides; without an icon, its text. New `main` of a ring: `icon-top`. A kept `main` of a ring keeps its form.

**Content**, from all looks the element is asked for while it stays on screen (`contentFor(looks): { content, formOf } | { conflict }`):

| Looks asked for | Element | Form per look |
|---|---|---|
| any `box`, `container` or sub-items; maybe `text`, `icon-label` | group with a title text; children in a grid when more than 3 | text → `title` · box, icon-label → `box` · container, sub-items → `container` |
| only `text` | text; `style: 'title'` when every use is in a stack (column, columns, sidebar items) | `whole` |
| only `icon`, or only `icon-bare`, never with its label | icon, circle or plain | `whole` |
| one card look, maybe with `icon`, `icon-bare`, `text` | that card; its own backdrop, except icon-label + `icon-bare` → plain | card look → `whole` · icon looks → `icon` · text → `title` |
| `icon` or `icon-bare`, with `text` or a title use that needs the label | card `icon-left`, `surface: 'none'`, that backdrop | icon → `icon` · text → `title` · title use → `whole` |

Refused in plain words, when it happens while the element stays on screen:

- two different card looks: `1.2: "Search" is icon-label in 1.1 and can't become icon-top while it stays on screen; use one look for both`;
- an icon-top look, `icon` or `icon-bare` on an element that becomes a box;
- icon → text in neighbouring pictures ("show it as icon-label in between");
- both `icon` and `icon-bare` with no card look.

Items of the two zoom patterns only take whole looks, because their verbs have no `as`.

**Card width.** One-row and icon-top cards cut long labels at about 15 letters today. `InlineCardContent` gets `width` (KL2.1). The cast sets it to the widest need among the cards of one kind that enter in the same picture: `168 + text` (no icon: `56 + text`), between 440 and 690; icon-top `48 + text`, between 320 and 530. `text` is the label's estimated width: about 20 px per letter, weighted by letter (an `m` takes three times an `i`), so labels rich in `m` and `w` fit too. A card without a surface (an icon with its label) is as wide as its own label, so it stands centred. Over 25 letters (icon-top: 23): `1.2: "Automatically recognise faces" is too long for a card; use at most 25 letters, or look text`.

### Size (`place`, engine)

With few items the cards look small today, because nothing grows over natural size. Only the engine knows the room, so the rule lives there. `PlaceBody.size?: PlaceSize` (`'small' | 'normal' | 'large' | 'hero'`), read by every layout, not together with `scale`. Without both, everything stays as it is now.

`fit` is the largest scale that fits (as today, shared by peers). `target = clamp(share × fit, min, max)`; `scale = min(fit, target)`. The fixed-type rule (`largestScale`) still lifts the target in a zoomed view.

| Size | share | min | max |
|---|---|---|---|
| small | 0.5 | 0.7 | 0.9 |
| normal (spec default) | 0.85 | 1 | 1.5 |
| large | 0.95 | 1 | 1.75 |
| hero (default of `center`) | 0.85 | 1 | 2 |

`main`: with `size` set, a sidebar `main` follows the `large` row whatever the size. A ring takes the size table for its items; its hub follows them (KL2.5b). `mainScale` still wins. The title does not read `size`. Where `fit` is under 1 it decides, as today.

**Corner.** A `grid` with `at` that holds exactly one item puts it against the edges its cell names (top-left: the top and left edge of the body area; `top`: the top edge, centred). With more items they stay centred in their cells.

**Uneven rows** (KL2.5). `rows` of different lengths, without `widths` or `gridColumns`, do not share columns: each row shares out the whole width and has its own scale. So "two big topics above a row of four" is centred, with the two larger.

### Compiler (`verbs/from-spec.ts`)

`compileStoryboardSpec(spec, options)` keeps its signature. Order: shape issues → `castSpec` → `checkSnapshot` per key snapshot → steps → `compileScript` → one key snapshot per spec key snapshot (today's check). It stops before the steps when there are issues, and returns all of them without duplicates.

Each layout key snapshot is one step, with no `start` in the script:

```ts
{ verb: 'place', picture: { title?, body, as }, others, reveal, lines: snapshot.say, typing?, why }
```

`title`: ids, `layout: titleLayout`. `body`: ids, `widths`, `heights`, `gridColumns`, `at` by id, `connect: lines`, `size` (the token, or the layout's default), `inside` = the new children. `as`: only forms that differ from what shows, and any entry form other than `whole`. `reveal: typing` → `typing: true`, one by one. `zoom-into` and `rail-detail` compile as today; `into` is the id that shows the main element (its icon when it shows as one). `rail-detail` on an element that shows only as its icon is refused: use `sidebar`.

**Engine messages.** `specMessage(issue, cast, origins)` puts the origin `1.2 (columns): ` first, drops `"place": `, and replaces quoted ids by labels. When `compileScript` fails, every other layout key snapshot is also compiled alone (all new, `together`, one line), so all pictures that do not fit come back in one round, not one per attempt.

### Checker (`verbs/spec-check.ts`)

`checkSnapshot(picture: CastPicture, before: CastPicture | undefined): string[]`. Messages use the text field names and the labels, and say what to do.

| Rule | Message (after `1.2 (columns): `) |
|---|---|
| Old pattern | `pattern "title-and-columns" is gone; use title: … with layout: columns`. One line per old name, from vocabulary §10 |
| Say lines | `3 say lines for 4 new items; write one each, in this order: "Face detection", "Search", "Analysis", "Data extraction"`, plus `"AI Media Library" is already on screen and gets no line` when it applies. Together: `reveal together takes 1 say line, not 4`. Nothing new: `nothing is new here, so it takes 1 say line` |
| Field not read | `"widths" does nothing in a ring; leave it out, or use columns, row, grid or sidebar`. A value equal to the default, and `lines: no`, pass |
| Needs | `layout ring needs main: the element in the centre`; `center shows exactly one item, not 3; use row or column`; `main` without a layout: `say where main goes: sidebar (left) or ring (centre)` |
| Both lists | `give columns or items, not both` |
| Widths, heights | one per track, with the tracks named; sum 100 ± 1; at least 10% each |
| `at` | unknown label; unknown cell (lists the 9); two items in one cell; `at` with `rows` or `grid` |
| `title-layout` | needs 2 or more title items |
| `typing` | needs layout center, look text and a new item |
| Sub-items | only with look `container`, `box` or none |
| Look without icon | `"Sales" has look icon-bare but no icon` |
| Staircase | two or more key snapshots in a row that each only add one item to the picture before (same layout, title, look): `1.3 and 1.4 each add one item to 1.2; put all items in one key snapshot, with one say line each`. Boxes are exempt |
| Nothing changes | `this is the same picture as 1.1; remove it, or change what it shows` |

**Opening rule.** The old "open with an intro" check goes. The first key snapshot may use any layout; only the two zoom patterns need something on screen.

### Generate and revise

- `GenerateSpecResult` and `ReviseSpecResult` get `attemptIssues: string[][]`: the issues of each failed attempt, in order.
- `notApplied` entries become `{ where, partly: boolean, reason }`. `partly: true`: the rest of the note was carried out, and the reason names what was not.
- `bothIssues(before, after, notes, notApplied)`: a key snapshot changed, but all its notes are in `notApplied` with `partly: false` → `1.2 changed, but its note is in notApplied. Undo the change, or remove the entry, or set partly to true and name the part that is missing`. Unchanged with `partly: true` is an issue too.
- `staleLineIssues(before, after)`: in a one-by-one key snapshot the new items are the same but in another order, and the say lines did not move → `1.2: the items changed order but the say lines did not; line 1 is spoken when "Alerts" appears`.
- `sansDefaults` uses `layoutEntry(...).defaults` and `layoutOf`, so writing out a default is no change.
- `revisionRequest` loses its pattern sentences. It says: change only the fields the note names; keep names; keep say lines word for word unless their item is added, removed, renamed or moved; the note → field table is in the guide.

### How KL3 to KL5 add to this

A field is one property on `SpecKeySnapshot` or `SpecItem`, one `SPEC_FIELDS` entry (or item syntax), one schema property, one name in the `reads` of its layouts, and its effect in the cast or compiler. A layout is one registry entry and one `PlaceLayout`. The catalogue text, the schema's enum, the "does nothing" check, defaults in revisions and the guide test then follow by themselves.

KL3: `via` replaces the two enum values and `layouts/zoom-patterns.ts`; `back` pops the screen stack. KL4: `caption` and `status` on items, `others: 'dim'`, look `stat`, `sequence`, `numbers`, `direction`, `headers`. KL5: five layouts. Until then the parser answers `"via" arrives in KL3` for the known later fields, layouts and looks (a small `LATER` table in `spec-fields.ts`). Each phase removes its own entries.

## Steps

Every step leaves `pnpm check` green. The old path stays in use until KL2.6, so fixtures, the lab and the API work after every commit. Read the `place*` code as it is after KL1.fix (`4ec9f09`).

### [x] KL2.1 Engine: size tokens, corner cell, card width
- Model: opus
- Files: `verbs/place-types.ts` (`PlaceSize`, `PlaceBody.size`); `verbs/place-layouts.ts` (`SIZE_RULES`, `trackScales`, `placeRing`, `slotChild` alignment, `assertBody`: not both `size` and `scale`); `verbs/script.ts` (schema); `types.ts` and `validate.ts` (`width?: number` on `card`, positive: natural width of a one-row or icon-top card); `verbs/cards.ts` (inline field, passed on; not offered in `agentScriptSchema`); `verbs/children.ts` `cardLayout`: `icon-left` and `title-only` use `content.width` instead of 440, `icon-top` centres its icon and widens its title; `index.ts` (`PlaceSize`).
- Tests: `place-layouts.test.ts`: every row of the size table in a roomy and a tight picture; 2 cards in a row reach 1.5; unequal widths give each track its own size; peers stay equal; 8 items with `large` still fit; `size` with `scale` refused; no `size` gives the same boxes as before; one item at each of the 9 cells touches the area's edges it names; two items with `at` stay centred. `card-look.test.ts`: a card of width 600 keeps a round icon and has a 432-wide title; icon-top of 440 centres its icon; no `width` is unchanged.
- Docs: `motion-verbs.md` (`place`: size, corner), `element-library.md` (card `width`).
- Acceptance: the KL1 regression guard (all scripts and spec fixtures compile to identical JSON).
- Commit: `feat(story): place size tokens, corner cells and card width (KL2.1)`. Parallel: no.

### [x] KL2.2 Spec text: types, items, fields, round trip
- Model: opus
- Files: new `spec-items.ts` (`splitOutside(value, separator)`, `parseSpecItem`, `formatSpecItem`) and `spec-fields.ts`; `storyboard-spec.ts` as designed. In this step `pattern` stays a free string and `arrange` and `icon-label-left` stay, so the old compiler works. `index.ts`: new types, `layoutOf`, `bodyItems`.
- Tests: `__tests__/spec-text.test.ts`: the example blocks of vocabulary §1, §8 and §9 parse to the expected objects (without later fields); round trip of each, and of a spec using every field; quotes; `10,000 visitors`; `1,2` splits; `"Faster, cheaper" (zap)`; a quoted label in `at`; sub-items with icons; uneven `rows`; `title: none`; camelCase and kebab keys; ` · ` inside a say line and inside quotes; issues with line numbers for a bad cell, a bad percentage, an unclosed quote or bracket, an unknown field, a later field (`via`).
- Acceptance: the old fixtures parse to the same objects as before; old tests green, unchanged.
- Commit: `feat(story): spec v2 text, items and fields (KL2.2)`. Parallel: no.

### [x] KL2.3 Layout registry and JSON draft
- Model: opus
- Files: new `layouts/catalogue.ts`, `layouts/catalogue-text.ts`, `spec-draft.ts` as designed. Not wired in yet.
- Tests: `__tests__/layout-catalogue.test.ts`: an entry per layout and pattern; every example parses and names only fields its layout reads; no brief word belongs to two layouts; the text holds every name, brief word and example. `__tests__/spec-draft.test.ts`: `toSpec(toDraft(s))` equals `s` for a spec with every field; `layout` is the second property and has 9 values; every property is required; the zoom patterns map both ways; each slip of `normaliseDraft`; a wrong shape names `1.2 widths`. `apps/story/src/lib/server/models/__tests__/schema.test.ts`: the strict OpenAI conversion accepts both new schemas.
- Acceptance: as the tests.
- Commit: `feat(story): layout registry and spec v2 draft schema (KL2.3)`. Parallel: no.

### [x] KL2.4 Cast: identity and look-ahead
- Model: opus
- Files: new `verbs/spec-cast.ts` (who is who), `verbs/spec-elements.ts` (ids, content, widths), and `verbs/spec-content.ts` for `contentFor` and the card width.
- Tests: `__tests__/spec-cast.test.ts`:
  - identity: a title from the opening is the same id; "Handover" in two columns is two ids, and both stay when the next picture lists both; a label that left and returns reuses its id, or gets a new one when the look does not fit; a child listed at top level; each refusal.
  - units: new items and new children in order; none for title and `main`; a kept box that gains two items gives two; the screen after `others: keep`, `zoom-into` and `rail-detail`.
  - content: each row of the table. Text then container is a group from the start; icon then title (c02) is a bare card; icon-label then ring icons; text only in a column has style `title`, also used in `center` it has none; a label without an icon is a card without one; each refusal message.
  - forms: only changes are listed; a kept item without `look` has none.
  - card widths: shared by the cards that enter together; 26 letters refused.
- Acceptance: the module decides from the spec alone; it imports no layout or geometry code.
- Commit: `feat(story): spec cast, element identity and look-ahead (KL2.4)`. Parallel: no.

### [x] KL2.5 Compiler and checker
- Model: opus
- Files: new `verbs/spec-check.ts`, `verbs/spec-compiler.ts` (becomes `from-spec.ts` in KL2.6), `layouts/zoom-patterns.ts` (the two compile functions, on cast ids).
- Tests:
  - `__tests__/spec-compiler.test.ts`: every catalogue example compiles; each vocabulary §10 mapping compiles and gives the named layout; a story opens with a one-by-one row; c02 (four corners, then Marketing as the title over a row) leaves nothing behind; 12 units in 4 columns of boxes; the logo in the corner, then `others: keep` with a row; `zoom-into` and `rail-detail` after a layout, and a layout after each; `lines` in ring and sidebar; typing; compiled key snapshots = spec key snapshots; `crowdedSnapshots` empty for all.
  - `__tests__/spec-check.test.ts`: each row of the checker table, message included; two pictures that do not fit are both named in one result; no message contains an id, `"place"`, or an engine name (`mainScale`, `inside`, `explain`, `regroup`).
  - A generated sweep: each layout × 1 to 9 items × with and without a title × each look either compiles or gives an issue that starts with `1.1`; it never throws.
- Acceptance: as the tests. By hand: compile the example of vocabulary §1 (without its `via` scene) and open the script in `/lab`; the title, two columns and four cards fill the frame.
- Commit: `feat(story): compile spec v2 to place, with plain messages (KL2.5)`. Parallel: no.

### [x] KL2.5b Rings with a bigger hub that use the frame
- Added after KL2.7, from the look at the rewritten specs: the hub of a ring read smaller than its items, card rings left the height unused, and a card that became the title ended up smaller than the cards below it.
- Files: new `verbs/place-ring.ts` (the ring of `place`; the old verbs keep `fitShape`); `verbs/place-layouts.ts`, `place-plan.ts`, `place-size.ts` (`ItemSpec.icon`, `isRowCard`); `motion-verbs.md`, `vocabulary.md`.
- Rules: the hub is 1.3 times the items' scale, stepping down to 1.15 and 1 only when the items would not be readable; its icon is never smaller than theirs; the radii follow the area; hub gap 64 to 360 px, item gap 32 px; a ring turned by half a step when its items get 10% larger; `size` uses the same table as the other layouts. With a `size`, one-row cards grow no larger than a card in the title, but never under natural size for it.
- Tests: `__tests__/place-ring.test.ts`: 2 to 9 items with and without a title (ratio, gaps, no overlap, icons), spread, turned ring, sizes; `place-layouts.test.ts`: the title card limit.
- Commit: `fix(story): rings with a bigger hub that use the frame (KL2.5b)`.

### [x] KL2.6 The switch: v2 everywhere, old patterns gone
- Model: opus
- Files:
  - delete `patterns/` and the old `verbs/from-spec.ts`; `git mv verbs/spec-compiler.ts verbs/from-spec.ts`; `arrange` and `icon-label-left` go. The parser keeps an unknown `pattern` value as text, so the checker can name its replacement. `index.ts`: drop `PATTERNS`, `findPattern`, `patternCatalogueText`, `Pattern*`, `SPEC_ARRANGES`, `SpecArrange`, `specBeatCounts`, `snapshotItems`; add `SPEC_LAYOUTS`, `layoutCatalogueText`, `layoutEntry` and the new types.
  - `verbs/generate-spec.ts`: schema, normalise and syntax checks from `spec-draft.ts`. Only line breaks and `"` in a label are refused.
  - `verbs/revise-spec.ts`: `toDraft`, `sansDefaults` from the registry, prompt text without patterns.
  - `fixtures/specs.ts` and `apps/story/scripts/{media-library,media-question,app-boxes,app-containers}.spec.md`, by vocabulary §10. `MEDIA_LIBRARY_SPEC` keeps `pattern: rail-detail`; `PLATFORM_SPEC` and `APP_BOXES_SPEC` keep `pattern: zoom-into`. The box stories use `title: <the question>`, `layout: row`, `look: box` for empty boxes, then `container` with sub-items. Each picture lists every box it shows. Adjust the say lines to the new count rule.
  - `apps/story/src/lib/server/guide.ts` and the guide: `{{PATTERNS}}` becomes `{{LAYOUTS}}`; the JSON shape and the final example are replaced by v2 ones (the full rewrite is KL2.9).
- Tests: rewrite `storyboard-spec.test.ts`, `generate-spec.test.ts`, `revise-spec.test.ts` and the lab's `revision.test.ts` to v2, keeping each case's intent (interim counts come from the new compile); every old pattern name gives its replacement message; new `apps/story/src/lib/server/__tests__/specs.test.ts`: each `scripts/*.spec.md` parses, compiles and has no crowded snapshot.
- Acceptance: a search in `packages` and `apps` for the 8 old pattern names finds only the replacement messages and their tests. By hand: the five example specs in `/lab`, a screenshot of each key snapshot: nothing cut, no label with an ellipsis.
- Commit: `feat(story): drop the spec patterns, rewrite specs to v2 (KL2.6)`. Parallel: no.

### [x] KL2.7 Revision rules and attempt issues
- Model: opus
- Files: `verbs/generate-spec.ts` (`attemptIssues`), `verbs/revise-spec.ts` (`partly`, `bothIssues`, `staleLineIssues`, prompt), `spec-draft.ts` (`notAppliedSchema`).
- Tests: `revise-spec.test.ts`: changed and not applied is sent back; `partly` accepted with a change, refused without; two notes on one key snapshot, one applied and one not, pass; reordered items with old lines are sent back, with moved lines pass; `at` changed without a new order passes; "three columns instead of four" keeps the say lines and passes; notes on title, widths, rows, cells and `others` each change one field. `generate-spec.test.ts`: two failed attempts then a good one give 2 entries.
- Acceptance: as the tests.
- Commit: `feat(story): revision rules and issues per attempt (KL2.7)`. Parallel: no.

### [x] KL2.8 Lab and runner: attempt issues, a test set on one page
- Model: sonnet
- Files (in `apps/story/`):
  - `src/app/api/spec-agent/route.ts`, `src/app/api/revise-agent/route.ts`: return `attemptIssues`. `src/components/lab/lab-api.ts`, `test-runs.ts` (`OutlineAttempt.attemptIssues?`, `ScriptAttempt.attemptIssues?`, optional so old runs load), `scripts/run-briefs.ts` (`Step.attemptIssues`, printed per attempt).
  - `src/components/lab/use-spec-revision.ts`: "Partly applied, 1.2: …" or "Not applied, 1.2: …". `SpecPanel.tsx`: the help text says layout instead of pattern. `TestRunsPanel.tsx`: under an active run with retries, a folded "Issues of earlier attempts". No other change to these panels.
  - **Contact sheet:** `src/app/lab/storyboard/page.tsx` also takes `?set=<set>` and optional `&run=<text>` (runs whose id contains it). New `src/components/lab/StoryboardSheet.tsx`: loads the runs of the set; per run a block with run id, brief, and every key snapshot of its scripts as a still (the real `Stage`, at the key snapshot's stop time, whole text), 4 per row, with number and say lines. The draft is one row; each revision adds a row with its notes. Read-only. A script that does not compile shows its issue. Old sets work although their spec texts no longer compile, as runs store their scripts.
  - `scripts/run-briefs.ts`: run ids end in the whole case id (at most 64 characters, `RUN_NAME` in `runs-store.ts`), so the sheet names its cases. New command `measure <all|caseId> --set <set>`: compiles each latest script and prints per case: key snapshots, layouts used, crowded snapshots, off-frame lines. It replaces the local `test-runs/probe.ts`.
- Tests: `revision-status.test.ts` (partly); `src/components/lab/__tests__/test-runs.test.ts`: attempts are logged, an old run without them loads; a pure helper `sheetRows(run)` in `test-runs.ts` (draft and revisions, their scripts and notes).
- Acceptance: `/lab/storyboard?set=kl2-baseline` shows the 18 baseline drafts with a clean browser console; `measure all --set kl2-baseline` reports the overlapping cases the baseline report names.
- Commit: `feat(story): test set contact sheet and issues per attempt in the lab (KL2.8)`. Parallel: yes (with KL2.9).

### [x] KL2.9 Guide rewrite
- Model: opus
- Files: `docs/product-modules/story/storyboard-spec-guide.md`; new `apps/story/src/lib/server/__tests__/guide.test.ts`.
- Content, in this order, in short sentences, each rule with one example:
  1. **What you do.** A key snapshot is the whole picture. What it lists is on screen; what it does not list leaves. Code does boxes, sizes and motion.
  2. **Output.** The JSON shape, one comment per field.
  3. **From the brief to key snapshots.** Read the brief once for pictures: each "then we see…" is one. A build-up is one key snapshot. A remark that is only spoken is a say line, not a picture. Start with what the brief starts with; add no opening, heading or closing it does not ask for. When it asks for an opening: `center`.
  4. **How to pick a layout**, as ordered questions: one thing alone? → center. One thing with others around or beside it? → ring, sidebar. Columns or sides named? → columns (a heading per column = one box with sub-items per column). Rows, tiles, corners or positions? → grid with `rows` or `at`. A short list? → column (up to 6). Peers side by side? → row (up to 5). Else grid. Then `{{LAYOUTS}}`.
  5. **Title.** The forms; it never gets a say line; it stays as long as each key snapshot lists it again; leave it out to drop it.
  6. **Sizes and places.** Words to fields: "a fifth of the width" → `widths`; "thin strip on top" → `heights`; "top-right" → `at`; "big", "small" → `size`, which changes the body items, not the title or `main`. When the brief says nothing, `null`: code fills the space.
  7. **What stays, leaves and comes back.** List an element again, word for word, to keep it; it moves and gets no say line. The logo recipe: one key snapshot puts it in the corner, the next ones use `others: "keep"`. The same label in two columns is fine. After `zoom-into` only the main element and its items are on screen.
  8. **Say lines.** One per new item and per new sub-item, in order; one in all when nothing is new or with `together`.
  9. **Labels, icons, tones.** 1 to 3 words, at most 25 letters on a card; numbers as digits (`10,000`); one icon and tone per element for the whole story. `{{ICONS}}`.
  10. **What can't be expressed yet:** arrows, numbered steps, big numbers with a caption, a second line (role, price), a status, dimming, timelines, org charts with lines down, free positions, speed. Keep the content, use the closest layout, and never fake it in a label ("1 Plan", "Anna CEO", "blocked API").
  11. **Revising from notes.** A table note → field: "drop the title" → `title: []`; "three columns" → `columns`; "narrower" → `widths`; "put X top-left" → `at`; "X in the top row" → `rows`; "keep the logo" → `others`; "bigger" → `size`; "icons only" → `look`; "all at once" → `reveal` and one say line. Change only that field. Moved items take their say lines with them. Each note is either done or in `notApplied`, never both; a half-done note has `partly: true`. Never another change instead, and never in a label.
  12. **Checker messages**, then two full examples: the KS6 c01 brief in v2, and a short one without opening or title (kl2-13).
- Tests: `loadSpecGuide()` leaves no `{{`; every property of the draft schema and every layout name appears in it; the full JSON examples pass `checkSpecDraft`; the guide with its generated parts is under 22,000 characters (today about 17,000).
- Acceptance: the lead reads it once against the goal.
- Commit: `docs(story): spec guide for layouts, titles and revisions (KL2.9)`. Parallel: yes (with KL2.8).

### [x] KL2.10 Docs
- Model: sonnet
- Files: `vocabulary.md` (status of the KL2 rows; quotes in labels; the size table and corner rule in §9; default looks in §3; values under 10% are refused, not clamped; `partly`); `key-snapshot-storyboard-plan.md` KS3 and KS5: patterns replaced, link here; `test-plans/storyboard-briefs.md`: the "Pattern" check becomes "Layout", the expected patterns of c01 to c12 in v2 words; `authoring-experience.md`; `motion-verbs.md` ("KL2 compiles" → present tense); `roadmap.md`; `packages/story-core/AGENTS.md`; root `AGENTS.md` Feature map row (new files and tests).
- Tests: none. Acceptance: every link resolves; no doc outside the KS history and `tests/` tells a reader to write an old pattern.
- Commit: `docs(story): spec v2 in the story docs (KL2.10)`. Parallel: no.

### [x] KL2.11 Test round
- **Run** (haiku), as in KL0.4 of [P0](./P0-vocabulary.md): the story app from this worktree on port 3011, then
  - `pnpm --filter @visual-flow/story run-briefs draft all --cases scripts/briefs/kl2.json --set kl2-after --provider openai --model gpt-6-luna --host http://localhost:3011`
  - the same without `--cases`, with `--set kl2-ks6`
  - the 6 notes of [kl2-briefs](./tests/kl2-briefs.md) with `revise` on `kl2-after`
  - `measure all` on both sets; the result table per set
  - stop only the server it started.
- **Visual check** (sonnet, browser pane): `/lab/storyboard?set=kl2-after`, then `kl2-ks6`. Scroll through, one screenshot per 2 or 3 cases, and look at **every** key snapshot. Per picture: position and columns as the brief says; nothing overlapping, cut off or with an ellipsis; peers equal; the title readable and not smaller than the items' text; the frame neither empty nor crammed; nothing left over. Open `kl2-baseline` once too, so "better" is seen and not guessed. A case gets a Placement pass only from the picture, never from the spec text.
- **Judge** (sonnet, one per set): the KS6 checklist with "Layout" for "Pattern", failure type per miss, findings per case.
- **Report** (lead): `tests/kl2-report.md`: totals next to the baseline, one table per set (baseline → after), revisions, the 12 baseline findings with their state, issues of failed attempts grouped by message, tokens and seconds, the visual findings.
- **Targets.** kl2: valid 18 of 18; first try at least 15 (baseline 16); 0 overlapping or cut off in `measure` and by eye; full passes in at least 13 of 18 for Placement (baseline 4) and for Key snapshots (baseline 3); no invented opening or heading; kl2-03, 04, 06, 10 and 14 stay acceptable. Notes: all 6 run, at least 5 right, none faked, none both done and listed. KS6: valid 12 of 12; no check loses more than one pass; Key snapshots at least 8 (baseline 4), Placement at least 8 (baseline 5).
- **Fix loop**, at most 2 rounds. Take the cause that hits most cases first, and the cheapest lever that fits: guide or catalogue example → checker message → size rule or default → compiler. Tests first for code; guide and compiler fixes by opus, the rest by sonnet. After a round rerun the failed cases and 3 that passed; after the last one rerun both sets in full. One run is chance: rerun a case once before calling it a regression. What stays open goes into the report with the phase that takes it.
- Commit: `test(story): KL2 test round on OpenAI (KL2.11)`; fixes `fix(story): … (KL2.fix<n>)`. Parallel: no.

### [x] KL2.fix1 Fewer needless retries
- From the live round: 30 of 30 drafts valid, but only 17 on the first try (baseline 26).
- Say lines of boxes: three counts are accepted (per item with all it holds, per item and sub-item, per sub-item with the box entering with its first); new `verbs/reveal-beats.ts`, read by `place`, the checker and the revision rules.
- New `verbs/spec-tidy.ts`: a draft without say lines speaks the label of the one new thing; fields that do nothing (`gridColumns`, `lines`, `mainLook`, `titleLayout`, `others`, equal `widths`/`heights`) are dropped from a new draft without a retry. A revision still hears about them, and both hear about `at`, uneven `widths`/`heights` and content the layout does not read.
- `gridColumns` next to `at` passes when it says what the cells say. A title alone needs no layout. The OpenAI schema keeps `minItems`.
- Revisions: a note whose field sits in an approved key snapshot goes to `notApplied` (guide, request, `pulledInIssues`).
- Commit: `fix(story): fewer needless retries (KL2.fix1)`.

### [x] KL2.fix2 Pictures that fill the frame
- New `verbs/spec-fit.ts`: cards and boxes of a spec get the shape of their cells, so their type is as large as the labels allow; labels of several words take two lines when one line would be small. `cellSizes` in `place-layouts.ts` gives the cells.
- Model, additive: text `lines: 2`; card `height`; group `iconId`, `width`, `height`. Old scripts compile to the same JSON.
- `place` with a `size`: `normal` takes 0.92 and `large` all of the room; the title is never smaller than the labels below it (`hero` aside); a hub stands out 1.7 or 1.5 times while the items keep their natural size. A grid centres a last row that is not full.
- Stage: text with a telling tone is coloured; a box title that gets a wider box is scaled evenly, not stretched (it was placed from its first, narrow box); groups are laid out at their real size.
- A box shows its icon beside its title. A new ring hub is `icon-top-circle`.
- Guide and catalogue: a strip on top is the first of two `rows`; a boss and a team are a title and a row, never a ring; one picture is one key snapshot; say lines are never about the screen.
- Tests: `spec-fit.test.ts`, `place-layouts.test.ts`, `place-ring.test.ts`, `spec-cast.test.ts`.
- Commit: `fix(story): pictures that fill the frame (KL2.fix2)`.

### [x] KL2.fix3 Review fixes
- The findings of the independent review, listed with their decisions under [Review](#review).
- New `verbs/spec-compare.ts`: whether a key snapshot shows the same picture before and after a revision. `place` gets `leaving` (children that leave their group), the draft `gone`.
- Tests: `spec-review-fixes.test.ts`, `test-runs.test.ts` in `apps/story`.
- Commit: `fix(story): KL2 review fixes (KL2.fix3)`.

### [x] KL2.fix4 Review round 2
- The findings of the second review, listed with their decisions under [Review](#review).
- `place`: `leaving` moves from the body to `picture`, so a title item can have it; a new `main` may have its own line. `snapshotsAt` in `timeline.ts`; `verbs/letters.ts` (letter widths); `label-color.ts` in `apps/story`.
- Tests: `spec-review-round2.test.ts`, `generate-spec.test.ts`, `timeline.test.ts`, `label-color.test.ts`.
- Commit: `fix(story): KL2 review round 2 (KL2.fix4)`.

### [x] KL2.fix5 Larger text in large cards
- In `row`, `grid` and `columns` a card or box with a fitted shape may grow until its label is 72 px (`LARGEST_LABEL`, `ItemSpec.most`); until now it stopped at 1.5 times its natural size, 50 px. Under a title the fit stops at 57 px, the size of a title. The share of the cell stays 0.92, so a `normal` picture ends at about 66 px.
- One item in the first of several `rows` spans the width of the rows below (`isStrip`, `stripScale`), with type of about 30% of its height.
- On the 30 stored drafts: kl2-10 46 to 66 px, kl2-11 first row 46 to 66, kl2-14 46 to 66, c10 46 to 64, kl2-13 and c04 46 to 51 (titles 52 to 57), kl2-12 strip 32 to 37, kl2-09 middle column 46 to 50. The others change by less than 1.5 px.
- Tests: `spec-fit.test.ts`.
- Commit: `fix(story): larger text in large cards (KL2.fix5)`.

### [x] KL2.fix6 Boxes sized for their own picture
- The findings of review round 3, listed with their status under [Review](#review).
- New `verbs/place-shapes.ts` (shapes per picture, children that come later, children that cross). `place`: `picture.room: 'picture'` and `picture.shapes`, both additive.
- On the 30 stored drafts only c07 1.1 changed visibly: its empty boxes have labels of 66 px instead of 48, as they no longer keep the shape of the filled boxes of 1.2. The box in c04 1.1 is 3 px narrower.
- Tests: `box-pictures.test.ts`, `place-layouts.test.ts`, `from-spec.test.ts`.
- Commit: `fix(story): boxes sized for their own picture (KL2.fix6)`.

## Risks and edge cases

- **The draft has 19 fields per key snapshot** (12 today). Small models may fill fields they don't need. Nulls are cheap, defaults pass the checker, and the messages say "leave it out". If first-try validity drops, the next lever is taking `titleLayout`, `mainLook` and `heights` out of the schema (they stay in the text).
- **The cast and the engine must agree on what is on screen.** They can only differ after a zoom pattern. Then the engine's line count message reaches the model in spec words; the KL2.5 tests look for it.
- **Changing a picture changes the next one's say lines** (an item that was kept becomes new). If the next one is approved, the revision can't pass. The message names the item; the model should list the note in `notApplied`.
- **The corner logo lives in its own key snapshot**, so a note on a later picture ("move it to the top-left", kl2-17) has to change an earlier, perhaps approved one. Expect `notApplied` in that case. A corner region is the clean fix: roadmap, with the footer.
- **A title keeps its size**, so one that comes from a small card stays small, and a hero sentence makes a heavy title. Watch both in the visual check; the lever is `placeTitle`, not the spec.
- **After `zoom-into` the view stays close** for all later pictures until KL3. `place` scales everything with the view, and a kept title grows to stay readable, so it looks normal.
- **Text widths are estimates.** Card labels near 25 letters may still show an ellipsis with wide letters, and box titles have no width rule. The visual check looks for both.

## Deviations from the master plan

All accepted on 2026-12-11 (user: "continue with auto-accepted mode of your recommendations"). `headers` moves up to KL4.

The user wants no questions, so each has the choice made.

1. **Eleven steps instead of six.** The new code is built beside the old (KL2.2 to KL2.5), then one step switches over, so every commit is green. The engine, lab, guide and docs steps get their own commits.
2. **Engine changes in a spec phase (KL2.1):** size tokens in `place`, one item in a corner, card width. A size rule in the compiler would repeat the engine's geometry. All are additive; old scripts compile to the same JSON.
3. **Card width by label is new.** Cards cut labels after about 15 letters, which no lint sees ("Reconcile accounts").
4. **The two zoom patterns are values of `layout` in the JSON, and `pattern:` in the text.** One choice from one list is easier for the model; the text stays as the vocabulary says.
5. **Labels may hold any character except `"`, in quotes in the text** (vocabulary: commas in numbers only). It removes a rule from the guide and a cause of retries.
6. **Percentages under 10 are refused, not clamped** (vocabulary §9). A silent change would look like an applied note.
7. **Headings per column = one box with sub-items per column**, until `headers` in KL4. Cost: one say line per heading and per item.
8. **`notApplied` gets `partly`.** Without it, "done or listed, never both" can't be checked for a note that is half possible.
9. **The old "list items once" check becomes the staircase check.** Listing an element again now means keeping it, so only a chain of one-item additions is refused.
10. **`icon-label-left` is dropped** (it was marked unsupported).
11. **No corner field outside `grid`, no reveal by group, no reason field in the draft.** Each would help one or two briefs and costs every draft. They are for the fix loop or the roadmap.

## Review
<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

### Round 1: code review of `77b5910..0b60131` and the live round (30 drafts on gpt-6-luna)

Fix commits: KL2.fix1 (retries), KL2.fix2 (size and look of the pictures), KL2.fix3 (the findings below).

| Finding | Decision and fix |
|---|---|
| **B1** An element that came back under a zoom pattern lost its label or icon | It becomes a new element when the old one would show only a part up to then (`showsWhole` in `spec-elements.ts`) |
| **B2** A sub-item its box no longer listed stayed, silently | It leaves, like every unlisted item, and the box closes the gap (`leaving` in `place`, additive). A box listed without sub-items keeps its contents; the guide and the vocabulary say so |
| **B3** Writing out the default `mainLook` counted as no change | It counts: the default is for a new main. The catalogue text says so |
| **B4** An approved picture could change through an earlier key snapshot | "Unchanged" means the picture: the casts are compared (`spec-compare.ts`). Writing a look out is allowed; a changed picture goes back with how to keep it. The lab's `carriedReview` uses the same function |
| **B5** A title-only key snapshot could not be revised | `toSpec` drops the layout when there is only a title (since KL2.fix1; now with a test) |
| **B6** `bothIssues` refused correct answers | Say lines that an earlier change forces do not count as a change; a partly applied note may be carried out in another key snapshot |
| **N1** Engine wording when a sub-item is listed next to its box | Checked by the sub-item's parent, so also after it was taken out of the box |
| **N2**, **N3** | In KL2.fix1 and KL2.fix2 |
| **N4** The sheet showed only the last say line | All lines of a key snapshot's stills |
| **N5** `measure` printed `-` for zoom patterns | Prints the pattern |
| **N6** `undefined` for key snapshots without a name | Named by number (`1.2`), and matched by their place |
| **N7** A revision dropped audience and takeaway | Carried over |
| **N8** Revising a spec that does not compile cost up to 3 calls | Refused with its issues before the first call |
| **N9** Contradicting messages for `items` next to an unread `columns` | The items count, and one message names the unread list (`bodyLists`) |
| **N10** Stray blank lines, `place*.ts` listed twice, a misplaced instruction | Cleaned up |
| **N11** Long box titles wrapped and could be cut | Boxes of a spec are as wide as their title needs (KL2.fix2); old scripts keep their width |
| **N12** | Not done: only if one line, and not specified |

Left open after round 1: a title over a `hero` may be smaller than it, on purpose; an approved picture whose title came in larger or smaller from an earlier key snapshot still counts as the same picture.

### Round 2: re-review of `0b60131..3ee40e2` and the live rerun (27 of 30 on the first try, 0 overlaps)

Fix commits: KL2.fix4 (the findings below), KL2.fix5 (larger text in large cards).

| Finding | Decision and fix |
|---|---|
| **R1** A box came back with old contents after it was a title | What it held leaves for good when it shrinks to its title |
| **R2** An approved picture could change through a later key snapshot (a card became a box) | The drawn shape counts (`drawnAs`), so the revision goes back with the reason. A new element for the later box was not chosen: cards that become boxes would no longer move and grow into them, they would be swapped, in every spec and not only in approved ones |
| **R3** `pulledInIssues` refused a correct answer | A hint on the first attempt only; the same answer again stands |
| **R4** A sub-item that was a box later broke the earlier picture | A new element; its box gets a fitted width. A card in a group is never stretched higher than its shape |
| **R5** Labels in capitals were cut | `place` and the specs measure texts by letter (`lineEms`); the other verbs keep their sizes |
| **R6** Peers that entered at different times differed in size | Elements that ever stand together in cells of one size share one shape |
| Nit 1 Fields dropped that a user would miss | `lines` is dropped only when false, `gridColumns` only when it says what the layout shows, typing stays an issue. `lines: true` outside sidebar and ring is sent back with "leave it out and keep the layout", until KL4 draws them |
| Nit 2 A revision that named unnamed key snapshots was refused | A new name is no change, also for scenes |
| Nit 3 Old scripts drew titles in their card's tone | Only a title that has left its card (detached) takes the tone |
| Nits 4, 5 Type size in a box in a column; icons of a row | Rows of one height; cards of a row as high as one with two lines |
| Nit 6 Tails of g, p, y cut | Padding in the title's box |
| Nit 7 `reveal` counted as a change with one new thing | It does not |
| Nit 8 One line too many, about a new `main` | Accepted: `main` enters first, in a beat of its own |
| Live round: small type in large cards, a strip narrower than the rows below | KL2.fix5 |
| N12 | Left alone: KL3 removes `rail-detail` |

### Round 3 (last re-review, 3ee40e2..596e0a8)

R1 to R6 and the nits of round 2 are fixed. Fix commit of this round: KL2.fix6.

| Kind | Finding | Decision and status |
|---|---|---|
| blocking K1 | A box has room for every sub-item it ever gets. Adding one in a later key snapshot makes the box in an earlier, approved picture taller and half empty, and the approval stays. Also without approvals: Before [Slow replies], later Before [High cost] | Fixed (KL2.fix6): a box and its sub-items are shaped per key snapshot, for what shows by its end (`fitBoxPictures`; `room` and `shapes` in `place`, additive). It grows or shrinks on the way to the next one. Sub-items that would pass over each other there (a column that becomes a grid) fade and appear at their new places |
| nit | `size: hero` makes cards smaller than `normal` and `large` in layouts other than `center` | Fixed (KL2.fix6): share 1 outside `center`, so never smaller than `large` |
| nit | An extra say line in a ring or sidebar is always read as the line for `main`, also when it is a closing line | Fixed (KL2.fix6): one guide sentence |
| nit | Removing a later key snapshot can be refused, because an approved earlier picture would change | Documented in `vocabulary.md` (KL2.fix6); the behaviour stays |
| nit | A title can be smaller than a `center` label below it (random specs only) | Open |

### Round 4 (re-review of 986f1f9)

K1 and `hero` are fixed. One regression of that fix:

| Kind | Finding | Outcome |
|---|---|---|
| blocking T1 | With a new title or `main`, sub-items that should fade slid over each other, because entering elements put the children of every box back on the fade still | fixed (KL2.fix7) as the reviewer tried it: only boxes that enter there get their children; tests with a title, and for a sub-item that showed one picture too early |
| nit | An approved row of cards can change its type size and line breaks when a later picture adds cards (one line at 59 px becomes two at 72 px); box labels are caught | KL3.5: cards get a shape per picture too |

### Round 5 (re-review of 5e528bb)

T1 is fixed. The wider test found the same fault elsewhere, also from KL2.fix6:

| Kind | Finding | Outcome |
|---|---|---|
| blocking T2 | A box that stays and goes from 4 to 5 or 6 sub-items (or back) in `center`, `column` or `sidebar`: its sub-items slide over each other on the way; both key snapshots are right | fixed (KL2.fix8) as the reviewer tried it: the crossing check runs for every box that gains or loses sub-items; tests for 4 to 5, 4 to 6, 5 to 4 and 6 to 4 |
