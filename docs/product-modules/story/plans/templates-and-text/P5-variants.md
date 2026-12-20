# P5 — Template variants (per-frame look)

Master plan: [master-plan.md](./master-plan.md) · Status: in review

## Context

An element cannot change its look in one picture. In the hiring-steps storyboard (`sb-round-1-hiring-steps-24d229`, v3) the model drew the "active step" border as separate elements laid over the cards: a template `step-border` (a `drawing` of one `rect` with `stroke: "{{stroke}}"`), its copies `brief-border` (`tone:warning`, frame 1.2) and `active-border` (`tone:accent`, frames 1.3 to 1.6), each placed in `rail.free` at the box of the card it marks. The overlay is a second element the model must keep in step with the card, it is listed in `keeps`, and it shows up as a building block of its own (`template:step-border`). This phase lets a template or an element name **variants** (looks), lets a picture pick one per element, and makes the engine store the picked look in the snapshot state and move between looks.

Decided (user, 2026-12-20; [ADR-011](../../../../technical-architecture/adr-011-templates-variants-text-fit.md) decision 4; master plan *Per-frame look: template variants*; [element-library.md](../../element-library.md) *Variants*). Do not reopen:

- A variant changes `look` and `tone` only: border (colour, width), fill (tone, strength), corners, shadow, and the element's tone. Never texts, size, place, or the weight of letters.
- A variant is written once, on a template or an element: `"variants": { "active": { "look": { … }, "tone"?: … } }`.
- A frame (snapshot) picks it: `"variants": { "<element or copy id>": "active" }`. Elements not named keep their own look.
- The engine stores the look in the snapshot state (`ElementState.look`) and moves between looks: colours mixed, widths and strengths interpolated.
- Not in this phase (roadmap): built-in transitions between copies (a travelling border), copies as menu items in slide mode.

Rules to follow: root `AGENTS.md` (coding standards, 800-line maximum, testing, *Before you finish*), `packages/story-core/AGENTS.md` (pure engine, playback a pure function of time, everything public through `src/index.ts`), `apps/story` component rules in root `AGENTS.md` (one component per file).

What earlier phases left:

- P3 (a95800f): `Element.template` (`TemplateLink`) on every copy and part; `templateCopyId`; `expandTemplates` merges the `look` an element writes beside `use` over the template's. The templates themselves are not stored in the project.
- P4 (f071a215): building blocks (`key-frames/blocks.ts`), a block's still drawn alone (`keyVisualProject(…, { alone: true })`, `apps/story/src/components/create/key-visual-still.ts`), `insideOf` (in `blocks.ts`, exported from the index), the fixture `KEY_FRAMES_BLOCKS_FIXTURE`.

What the code does today (read before the steps):

- **One path for free and areas pictures.** Spec v3 answers, storyboards (`assembleKeyFrames` → `assembleFreeStory`), mixed-mode scenes (`assembleFreeScene`) and the frame-areas hand answers all go through `expandFreeScene` (`free/helpers.ts`). Its `expandSnapshot` builds every picture of one written snapshot (the whole picture and the step pictures of a `reveal`) and passes each through `fade` (dim, lit) as the last step. The areas code (`areas/picture.ts`, `resolve.ts`, `free-fields.ts`) produces boxes before that; it needs no change. So "the free and areas paths" of the master plan are one place: `expandSnapshot`.
- **Unknown fields are faults.** `free/fields.ts`: `SNAPSHOT_FIELDS`, `ELEMENT_FIELDS` (top-level elements only), `unknownFieldFaults`. The final `parseProject` strips keys a schema does not know (`elementSchema` and the snapshot schema are non-strict `z.object`s).
- **Templates** (`free/templates.ts` `instance`): a copy is `{ ...copy, ...rest, ...look, id, template }`; `look` is merged field by field from the template's and the element's.
- **Panels** (`free/panel.ts` `addElement`): a panel's own keys (`...own`) and a child's keys (`...plain`) are kept, so a `variants` key on a panel or a child record survives panel expansion. Preset children are made by code and carry none.
- **Timeline** (`timeline.ts`): a hold samples `resolveWorldStates` (which spreads each state, so extra fields survive) through `sampleElement` (`frame-sample.ts`, spreads again). A move builds world states with `blendNested` → `interpolateElementState` (`interpolate.ts`), which returns a new object with only the fields it knows: any other field of a state is dropped mid-move. `typed` and `counting` (`frame-sample.ts`) add per-frame fields after sampling; `blendSnapshots` (the studio's `pose`) does the same for a move drawn at a given progress, reversed when only the opposite transition is stored.
- **Renderer** (`apps/story/src/components/Stage.tsx`): `color = elementColor(project, element, index)` (`theme.ts`), then the article style: kind papers (`group`: `3px solid boxColors(color).edge`, background `boxColors(color).background`, radius 36; a raised `plate`: gradient paper, radius 28; `outline` surface: `4px solid color`; shapes: `shapeLook`), and last `...paperLook(project, element.look, color)` (`paper-look.ts`), which sets only the fields the look sets (corners, shadow, `border` with `boxSizing: border-box`, fill as `color-mix(in srgb, <tint> <strength>%, transparent)`). It is skipped for bare kinds other than `group` and `plate` (text, icon, copy, drawing, map parts, legend), for lanes and chips. `color` also goes to `SlotFace` (`accent`), shapes and chips.
- **Compare** (`key-frames/compare.ts`): `sameState` compares every field of two states (`stableJson` for non-numbers), so a new `look` field already makes a `state` difference ("has another place or size", which would be wrong words); `ownRecord` compares an element's record (not its states).

### Hiring steps written with variants

The v3 answer of `sb-round-1-hiring-steps-24d229`, rewritten (the hand check of P5.4 uses exactly this):

- `templates.milestone` gains:

```json
"variants": {
  "first": { "look": { "border": { "width": 8, "tone": "warning" } } },
  "active": { "look": { "border": { "width": 8, "tone": "accent" } } }
}
```

- The template `step-border` and the elements `brief-border`, `active-border` are removed; so are their entries in `rail.free` of p2 to p6, and `"active-border"` in the `keeps` of p4 to p6.
- Each frame names the step it marks: p2 `"variants": { "brief": "first" }`, p3 `{ "recruit": "active" }`, p4 `{ "call": "active" }`, p5 `{ "team": "active" }`, p6 `{ "offer": "active" }`. p1 and p7 name none.

The milestone copies are `group`s (`paper: "dark"`), so the variant's border replaces the group's own 3 px edge; the corners stay the group's 36. Between p3 and p4 the accent edge fades out on `recruit` while it grows on `call` (a cross-fade; the travelling border is roadmap). Building blocks: `template:step-border` is gone, eight tiles remain; the `milestone` tile is drawn in its own look.

## Design

### Types (`packages/story-core/src/types.ts`, P5.1)

After `ElementLook`:

```ts
/** What a variant may change of an element's look (TT P5, ADR-011 decision 4): the edge, fill, corners and shadow of its paper. */
export type VariantLook = Pick<ElementLook, 'border' | 'fill' | 'corners' | 'shadow'>;

/**
 * A look of an element besides its own, which a picture may pick (TT P5): written once on a template or an element of a
 * free answer as `"variants": { "<name>": { "look"?, "tone"? } }`, and picked by a snapshot's `"variants": { "<id>": "<name>" }`.
 * Read while the answer is assembled; not stored in the project: the picked look is (`ElementState.look`).
 */
export interface ElementVariant {
  look?: VariantLook;
  tone?: ToneRole;
}

/**
 * An element's look in one still whose picture picks a variant for it (TT P5): the variant's name and what it changes, each
 * field the variant's. Fields it leaves out are the element's own (`Element.look`, `Element.tone`).
 */
export interface StateLook extends VariantLook {
  variant: string;
  tone?: ToneRole;
}

/**
 * Part-way through a move between two looks (TT P5): the look at share 0 (null: the element's own) and how far the
 * element's move is, 0 to 1, eased and in its timing window. The frame's `look` is the look at share 1 (omitted: its own).
 */
export interface LookMove {
  from: StateLook | null;
  share: number;
}
```

On `ElementState`, after `closeUp`:

```ts
/** The look a still's picture picks for it (`StateLook`, TT P5). Omitted: its own look. Never part of a move's interpolation: `stateAt` gives both ends (`ElementFrameState.lookMove`). */
look?: StateLook;
```

On `ElementFrameState`, after `counted`:

```ts
/** Part-way through a move between two different looks (`LookMove`); omitted when the look does not change. */
lookMove?: LookMove;
```

`Element` does **not** gain `variants`: the variants live in the answer and are read during assembly (Design, *The free path*). Stored projects carry the picked looks only.

### Looks (`packages/story-core/src/look.ts`, new, P5.1)

```ts
/** The fields of a look a variant may change, in this order. */
export const VARIANT_LOOK_FIELDS = ['border', 'fill', 'corners', 'shadow'] as const;
/** A variant's name: a letter, then letters, digits, `-` or `_`; at most 40. */
export const VARIANT_NAME = /^[A-Za-z][\w-]{0,39}$/;

/** The look a still stores for a picked variant: its name, its tone when it has one, and each field of its look it sets. */
export function stateLookOf(name: string, variant: ElementVariant): StateLook;

/** Whether two still looks are the same (both missing counts as the same), field by field, key order ignored. */
export function sameLook(a: StateLook | null | undefined, b: StateLook | null | undefined): boolean;
```

`sameLook` compares `variant`, `tone`, `corners`, `shadow`, `border?.width`, `border?.tone`, `fill?.tone`, `fill?.strength` (numbers exactly). Imports types only.

### Schema (`packages/story-core/src/validate.ts`, P5.1)

Above `elementState`, the parts of a look as named constants (the `look` of `elementSchema` then uses them; its accepted values do not change):

```ts
const lookBorder = z.object({ width: z.number().min(0).max(40), tone: tone.optional() }).strict();
const lookFill = z.object({ tone: tone.optional(), strength: z.number().min(0).max(1).optional() }).strict();
const lookCorners = z.number().min(0).max(400);
const lookShadow = z.enum(['none', 'soft', 'strong']);
/** What a variant may change (`VariantLook`). */
export const variantLookSchema = z.object({ border: lookBorder.optional(), fill: lookFill.optional(), corners: lookCorners.optional(), shadow: lookShadow.optional() }).strict();
/** One variant (`ElementVariant`). */
export const elementVariantSchema = z.object({ look: variantLookSchema.optional(), tone: tone.optional() }).strict();
const stateLook = variantLookSchema.extend({ variant: z.string().regex(VARIANT_NAME), tone: tone.optional() }).strict();
```

`elementState` gains `look: stateLook.optional()`. `elementSchema` and the script agent's schema (`agentScriptJsonSchema`) do not change.

### The free path (`packages/story-core/src/free/variants.ts`, new, P5.1)

```ts
type Json = Readonly<Record<string, unknown>>;
/** The variants of one element, by name. */
export type Variants = Readonly<Record<string, ElementVariant>>;

/** The faults of the `variants` a free scene writes, before its templates are expanded: on its elements and their children (deep) and on its templates and their children (deep). In a template, a value that holds a slot (`{{…}}`) is not judged here. */
export function variantDefinitionFaults(scene: Json): string[];

/** The variants of the expanded element records (`expandTemplates`' elements, deep through `content.children`), by element id, and the faults of variants that a slot's value made wrong. */
export function readVariants(records: readonly Json[]): { variants: ReadonlyMap<string, Variants>; faults: string[] };

/** What a snapshot's `variants` picks: a look for each element it reaches (`looks`), the ids it names (`named`), and its faults. `where`: `Snapshot "<id>"`. */
export function pickedLooks(picks: unknown, context: { variants: ReadonlyMap<string, Variants>; elements: readonly Element[]; where: string }): { looks: ReadonlyMap<string, StateLook>; named: string[]; faults: string[] };

/** A fault for each named id without a state in the picture's states. */
export function unshownPicks(named: readonly string[], states: Readonly<Record<string, ElementState>>, where: string): string[];

/** The states with the picked looks: a state whose id has a look, or is a version of a text that has one (`isVersionOf`), gets `look`; the others are unchanged. The same object when `looks` is empty. Never changes its input. */
export function withLooks(states: Record<string, ElementState>, looks: ReadonlyMap<string, StateLook>): Record<string, ElementState>;
```

**`variantDefinitionFaults`**, for each `variants` key on an element record (an object with a string `id` and a `content` or `use`; scene `elements` and every `content.children`, deep) and on each template and every record inside it (`at` as in `free/fields.ts`: `Element "<id>"`, `Template "<name>"` for a template's root, `Template "<name>", element "<id>"` inside one). One fault per problem, in this order:

1. Not an object, or an empty one: `<at>: "variants" must be an object of named looks, as { "active": { "look": { "border": { "width": 8, "tone": "accent" } } } }.` (nothing else is judged for it).
2. A name that does not match `VARIANT_NAME`: `<at>: variant name "<name>" must start with a letter and hold only letters, digits, - and _ (at most 40).`
3. A value that is not an object: `<at>: variant "<name>" must be an object with "look" and "tone".`
4. Keys other than `look` and `tone` (all of them in one fault, in written order): `<at>: variant "<name>": "content", "box" cannot change in a variant; a variant changes "look" and "tone" only.`
5. `tone` that is not a tone role (and, in a template, not a string holding `{{`): `<at>: variant "<name>": tone "<value>" is not a tone; the tones are primary, accent, neutral, surface, ink, positive, warning, negative.`
6. `look` not an object: `<at>: variant "<name>": "look" must be an object.`
7. Look keys other than `VARIANT_LOOK_FIELDS` (one fault, written order): `<at>: variant "<name>": look "weight", "surface" cannot change in a variant; it changes "border", "fill", "corners" and "shadow".`
8. A look field whose value its schema refuses (`variantLookSchema.shape.<field>`; in a template, skipped when the value's JSON holds `{{`): `<at>: variant "<name>": look "<field>" is not valid (<the first zod issue's message>).`
9. On a record whose `content.kind` is `connector` or `path`: `<at>: a line has no variants; its look and tone are the same in every picture.` (instead of 2 to 8).

**`readVariants`**: walks the records (deep through `content.children`); for each with a string `id` and an object `variants`, each entry that `elementVariantSchema.safeParse` accepts is kept; one that does not gives `Element "<id>": variant "<name>" is not valid after its slots are filled (<first issue's message>).` (after `variantDefinitionFaults` passed, only a slot's value can cause it). A name that does not match `VARIANT_NAME` is skipped silently (already a fault before).

**`pickedLooks`**, in this order:

1. `picks === undefined`: nothing.
2. Not an object: `<where>: "variants" must be an object of element ids and variant names, as { "call": "active" }.`
3. For each entry `[id, name]` in written order:
   1. `name` not a string: `<where>: variants: "<id>" must name a variant, as "active".`
   2. `id` not the id of an element of `elements`: `<where>: variants names "<id>", which is no element; did you mean "<meant>"?` (`closestField(id, ids)` from `free/fields.ts`; without a guess the sentence ends after "no element.").
   3. The reached elements: `id` itself and every element inside it (`insideOf(elements, id)`, in `elements` order) whose variants have `name`. None: `<where>: variants: "<id>" has no variant "<name>"; its variants are <a, b>.` (the sorted names of the variants of `id` and of the elements inside it), or `…; it has no variants: write "variants" on it or on its template.` when there are none.
4. Each reached element gets `stateLookOf(name, variants[name])`. When two entries reach one element (a copy named, and one of its parts named too), the entry that names the nearer element wins: the element itself, else the nearest ancestor (fewest `parentId` steps).
5. `named`: the ids of the entries that passed 3.1 and 3.2.

**`unshownPicks`**: `<where>: variants names "<id>", which this picture does not show.` for each named id with no state in `states` (a state at opacity 0 counts as shown: its look waits there).

**Wiring in `free/helpers.ts`:**

- `expandFreeScene`: `const fields = [...unknownFieldFaults(scene), ...variantDefinitionFaults(scene)];` (they stop the expansion, as today).
- `Expanded` gains `variants: ReadonlyMap<string, Variants>`. `expandedElements` calls `readVariants(templated.elements)` after the template faults check; its faults return early like the template faults; the map is carried on every return (empty on the early ones).
- `expandSnapshot`:
  - `const picks = pickedLooks(snapshot.variants, { variants: expanded.variants, elements, where });` and `picks.faults` join `faults` before the first early return (with `dim.faults`, `lit.faults`).
  - `variants: _variants` joins the destructure that makes `own`, so the stored snapshot has no `variants` key.
  - `fade` becomes `(each) => ({ ...each, states: withLooks(fadeWith(each.states as …).states, picks.looks) })`: every picture of the snapshot (the whole one, each step picture of a reveal) carries the looks.
  - After `whole` is made: `faults.push(...unshownPicks(picks.named, whole, where))` (only when `area === null || area.faults.length === 0`, as the fade faults).
- Text versions (`withVersions`) need nothing more: `withLooks` gives a version its text's look.

**`free/fields.ts`**: `'variants'` joins `SNAPSHOT_FIELDS` (after `'types'`) and `ELEMENT_FIELDS` (after `'with'`).

**`free/templates.ts` `instance`**: the copy's variants are the template's and the element's, merged by name (the element's wins whole for a name both have):

```ts
const variants = isRecord(copy.variants) || isRecord(rest.variants) ? { variants: { ...(isRecord(copy.variants) ? copy.variants : {}), ...(isRecord(rest.variants) ? rest.variants : {}) } } : {};
return expandOne({ ...copy, ...rest, ...look, ...variants, id, template: { id: name } }, templates, faults, depth + 1);
```

The file comment gains: "`variants` are merged by name like `look`."

**`nesting.ts`**: `insideOf` moves here from `key-frames/blocks.ts` unchanged (its doc: "The elements inside `rootId` (their `parentId` chain reaches it), any depth; a cycle stops after `elements.length` steps."); `blocks.ts` imports it and re-exports it (`export { insideOf } from '../nesting';`), so the index line does not change.

### Timeline (P5.2)

`frame-sample.ts`:

```ts
/**
 * The look of a frame in a move (TT P5): the look of the element at the move's `to` end (or its `from` end when `to` has
 * no state of it), and, when both ends have a state and their looks differ (`sameLook`) and `share` < 1, `lookMove` with
 * the `from` end's look (null: its own) and `share`. A frame whose element has no look at the chosen end has neither field.
 */
export function looked(frame: ElementFrameState, from: ElementState | undefined, to: ElementState | undefined, share: number): ElementFrameState;
```

It first removes any `look` and `lookMove` of `frame` (a world state built mid-move carries none, but the function must not rely on it), then adds them as above. `share` is clamped to 0..1.

`timeline.ts`:

- `boxesAt`, move branch: each element's frame is `looked(<today's frame>, from.states[element.id], to.states[element.id], easeProgress(segment.ease, windowed(located.progress, segment.timing?.[element.id]).progress))`.
- `blendSnapshots`: each element's frame (when it has a world state) is `looked(sampleElement(…), from.states[element.id], to.states[element.id], easeProgress(move.ease, windowed(progressed, move.timing?.[element.id]).progress))`, with `from`, `to` and `progressed` as the function has them (the stored direction), so a reversed pose mixes the right way round.
- A hold needs nothing: `resolveWorldStates` and `sampleElement` spread the state, `look` included, and no `lookMove`.
- `interpolate.ts` and `nesting.ts` `blendNested` do not change.

### Compare (P5.2)

`key-frames/compare.ts`:

- `FrameDifference` gains, after `state`:

```ts
/** Its look in this still: the variant it shows (`ElementState.look`, TT P5); null is its own look. The same name on both sides: that variant looks different. */
| { kind: 'look'; elementId: string; before: string | null; after: string | null }
```

- `sameState` skips the field `look`.
- `lookText(project, look, options)` (private) = `stableJson({ look: look ?? null, palette })`, `palette` = with `options.palette`, the theme colours (`project.theme?.palette[tone] ?? null`) of the tones the look names (`tone`, `border.tone`, `fill.tone`), else `{}`.
- `elementDifferences`: after the state check, when `lookText` of the two sides differs, `{ kind: 'look', elementId, before: was.look?.variant ?? null, after: is.look?.variant ?? null }`. Order per element: shown, hidden, state, look, element. Update the order in `frameDifferences`' doc.
- `differencePart`, case `look`: before ≠ after: `"<id>" shows <after words> instead of <before words>` with words `the variant "<name>"` or `its own look`; else `"<id>" has another look in the variant "<after>"` (or `"<id>" has another look` when both are null).
- `ownRecord` does not change (the project stores no variants).

`apps/story/src/components/create/storyboard-compare.ts` `differenceText`, case `look`: before ≠ after and `after` null: `<name> is back to its own look`; before ≠ after: `<name> shows its "<after>" look`; same: `<name>'s "<after>" look changed` (both null: `<name> has another look`). `<name>` is `nameOf(elementId)` as in the other cases.

A frame whose picked variant changes is therefore a changed frame (`compareKeyFrames`), and an update that changes the look of a fixed frame is faulted with these words.

### Renderer (`apps/story/src/components/paper-look.ts`, P5.3)

```ts
/** The element as a still draws it (TT P5): its tone and its look with the still's look laid over them; the same element for null or undefined. Fields the still's look leaves out (and `surface`, `weight`, `lineWidth`) stay the element's. */
export function inLook(element: Element, look: StateLook | null | undefined): Element;

/** A colour part-way from one to another, `share` 0 is `from`: two `#rrggbb` colours mixed in sRGB (`mixColors`), anything else as CSS `color-mix(in srgb, <from> <(1 - share) × 100, rounded>%, <to>)`. */
export function mixCss(from: string, to: string, share: number): string;

/** The colour of an element at one instant: `elementColor` in the frame's look, mixed (`mixCss`) with its colour in the look being left during a move. */
export function colorAt(project: Project, element: Element, frame: Pick<ElementFrameState, 'look' | 'lookMove'>, index: number): string;

/** What an element's kind draws on its paper without a look: what a move blends from or to at an end whose look sets no edge, corners or fill. */
export interface KindPaper {
  /** Its own edge (a group's, an outline's); null for none. */
  edge: { width: number; color: string } | null;
  /** Its corner radius; null when it is no number (a circle's `50%`). */
  corners: number | null;
  /** Its paper as one CSS colour; null when it is not one colour (the raised paper's gradient). */
  background: string | null;
}

/**
 * What the look changes on an element's paper at one instant (TT P5). In a still: `paperLook` of `inLook(element, frame.look)`.
 * During a move between two looks: edge widths, fill strengths and corners in between, colours mixed, a shadow switched half-way.
 * Only the fields a look at either end sets; `{}` when neither sets any.
 */
export function paperLookAt(project: Project, element: Element, frame: Pick<ElementFrameState, 'look' | 'lookMove'>, index: number, kind: KindPaper): CSSProperties;
```

`paperLook` keeps its signature and results. **Blend rules** of `paperLookAt` with `frame.lookMove` (`A = inLook(element, lookMove.from)`, `B = inLook(element, frame.look)`, `s = lookMove.share`, each end's colour `elementColor(project, end, index)`, a field's tint its tone's `toneColor` or else that end's colour):

| Field | Neither end sets it | Both ends set it | One end sets it |
|---|---|---|---|
| `corners` | nothing | `borderRadius` = a + (b − a) × s | the other end is `kind.corners`: a number, then as "both"; null, then the setting end's `borderRadius` on its half (s < 0.5 when A sets it, s ≥ 0.5 when B does) and nothing on the other half (the kind's radius shows) |
| `shadow` | nothing | `boxShadow` of A's for s < 0.5, B's from 0.5 | the setting end's `boxShadow` on its half, nothing on the other half |
| `border` | nothing | width a + (b − a) × s, colour `mixCss(tintA, tintB, s)`; `border: <w>px solid <c>` (`none` at width 0), `boxSizing: 'border-box'` | the other end is `kind.edge`, or, when null, width 0 in the setting end's colour; then as "both" |
| `fill` | nothing | colour `mixCss(tintA, tintB, s)`, strength from A's to B's (omitted strength: 1); `background` as `paperLook` writes it | `kind.background` not null: the other end is that colour at strength 1, then as "both"; null: the setting end's `background` on its half, nothing on the other |

**`Stage.tsx`** (the element's article):

- `const color = colorAt(project, element, box, index);` replaces `elementColor(…)` (`box` is the frame state; for a `map-region` it is the flat box, which carries the same look).
- Two consts made from today's inline expressions and used by the style: `radius` (`shape ? shape.radius : bare ? 0 : chip ? 999 : group ? 36 : onList ? 20 : 28`) and `edge` (`group ? { width: 3, color: boxColors(color).edge } : !bare && !shape && !lane && !chip && !onList && element.look?.surface === 'outline' ? { width: 4, color } : null`); the style writes `border: edge ? \`${edge.width}px solid ${edge.color}\` : undefined` and `borderRadius: radius`, so the output of today's elements does not change.
- `const kindPaper: KindPaper = { edge, corners: typeof radius === 'number' ? radius : null, background: shape ? shape.background : group ? boxColors(color).background : onList ? '#eef2f7' : solidPaper(element.look?.surface) }`, with `solidPaper(surface)` = `paperOf(surface)` when it starts with `#`, else null.
- `paperLook(project, element.look, color)` becomes `paperLookAt(project, element, box, index, kindPaper)` under the same condition.
- The words of a text and a marker also read the still's look (review round 1): a text's ink is `labelColorAt` (`label-color.ts`: `labelColor` of `inLook(element, frame.look)`, mixed with the ink of the look being left during a move, or switched half-way when one end has none), and a marker is drawn in `color` when the look at either end gives it a tone. `surface`, `weight` and the kind rules keep using `element`. A drawing ignores a variant's tone (its parts pick their colours). A bare kind's paper (`KindPaper.background`) is `transparent`.

**Building blocks** (`create/key-visual-still.ts`): with `alone`, the element and the elements inside it keep their states **without `look`**: a block's still shows its own look (the design), not a frame's variant. Without `alone` nothing changes (a key visual's crop shows the frame as it is).

### Fixture (`packages/story-core/src/fixtures/key-frames-variants.ts`, new, P5.1)

`export const KEY_FRAMES_VARIANTS_FIXTURE: KeyFramesFixture`, doc "A storyboard answer whose frames mark one of three copies with a variant (TT P5): a step template with the variants `active` (an accent edge and a strong shadow; its number turns accent) and `done` (a quiet fill). Plain data, as a model would answer; assembles without faults." Write it as `fixtures/key-frames-blocks.ts` does (its helpers `segmentsOf`, `beat`, `slot`, `HEADER_RAIL` may be copied). Segments: "Every order goes through three steps.", "First it is packed.", "Then a truck takes it to the door." Scenes: `[{ title: 'Three steps', description: 'The steps of an order, the one being spoken marked.', first: 1, last: 3 }]`. The answer:

```json
{
  "title": "Three steps",
  "templates": {
    "step": { "tone": "primary",
      "variants": {
        "active": { "look": { "border": { "width": 8, "tone": "accent" }, "shadow": "strong" } },
        "done": { "look": { "fill": { "tone": "neutral", "strength": 0.35 } } } },
      "content": { "kind": "panel", "type": "card", "width": 320, "height": 210, "paper": "dark", "children": [
        { "id": "number", "variants": { "active": { "tone": "accent" } }, "content": { "kind": "text", "text": "{{number}}", "style": "caption", "align": "center" }, "box": { "x": 20, "y": 20, "width": 280, "height": 60 } },
        { "id": "label", "content": { "kind": "text", "text": "{{label}}", "style": "title", "align": "center" }, "box": { "x": 20, "y": 90, "width": 280, "height": 90 } } ] } }
  },
  "elements": [
    { "id": "heading", "content": { "kind": "text", "text": "Three steps of an order", "style": "title", "align": "center" } },
    { "id": "packed", "use": "step", "with": { "number": "01", "label": "Packed" } },
    { "id": "shipped", "use": "step", "with": { "number": "02", "label": "Shipped" } },
    { "id": "delivered", "use": "step", "with": { "number": "03", "label": "Delivered" } },
    { "id": "parcel", "tone": "accent", "content": { "kind": "icon", "icon": "lucide:package", "shape": "circle" } },
    { "id": "truck", "tone": "accent", "content": { "kind": "icon", "icon": "lucide:truck", "shape": "circle" } }
  ],
  "snapshots": [
    { "id": "k1", "title": "Three steps", "areas": { "template": "header-main" },
      "contents": { "header": { "ids": ["heading"] }, "main": { "free": { "packed": { "x": 0, "y": 0.1, "width": 0.3, "height": 0.8 }, "shipped": { "x": 0.35, "y": 0.1, "width": 0.3, "height": 0.8 }, "delivered": { "x": 0.7, "y": 0.1, "width": 0.3, "height": 0.8 } } } } },
    { "id": "k2", "title": "Packed", "areas": { "template": ["header", "main", "rail"], "rows": ["auto", "1fr", "30%"] },
      "contents": { "header": { "ids": ["heading"] }, "main": { "arrange": "center", "ids": ["parcel"], "size": 0.6 },
        "rail": { "free": { "packed": { "x": 0, "y": 0.1, "width": 0.3, "height": 0.8 }, "shipped": { "x": 0.35, "y": 0.1, "width": 0.3, "height": 0.8 }, "delivered": { "x": 0.7, "y": 0.1, "width": 0.3, "height": 0.8 } } } },
      "variants": { "packed": "active" },
      "hint": { "moves": ["move", "build"], "text": "The steps slide down, the first is marked and a parcel appears above them.", "keeps": ["heading", "packed", "shipped", "delivered"] } },
    { "id": "k3", "title": "Shipped", "areas": { "template": ["header", "main", "rail"], "rows": ["auto", "1fr", "30%"] },
      "contents": { "header": { "ids": ["heading"] }, "main": { "arrange": "center", "ids": ["truck"], "size": 0.6 },
        "rail": { "free": { "packed": { "x": 0, "y": 0.1, "width": 0.3, "height": 0.8 }, "shipped": { "x": 0.35, "y": 0.1, "width": 0.3, "height": 0.8 }, "delivered": { "x": 0.7, "y": 0.1, "width": 0.3, "height": 0.8 } } } },
      "variants": { "packed": "done", "shipped": "active" },
      "hint": { "moves": ["replace"], "text": "A truck takes the place of the parcel and the mark moves to the second step.", "keeps": ["heading", "packed", "shipped", "delivered"] } }
  ],
  "scenes": [{ "id": "steps", "title": "Three steps", "beats": [
    { "id": "b1", "snapshotId": "k1", "speechSegmentId": "s1" },
    { "id": "b2", "snapshotId": "k2", "speechSegmentId": "s2" },
    { "id": "b3", "snapshotId": "k3", "speechSegmentId": "s3" } ] }]
}
```

Its looks (assembled with `assembleKeyFrames`): k1 none; k2 `packed` `{ variant: 'active', border: { width: 8, tone: 'accent' }, shadow: 'strong' }` and `packed--number` `{ variant: 'active', tone: 'accent' }`; k3 `packed` `{ variant: 'done', fill: { tone: 'neutral', strength: 0.35 } }` (its number has no `done`: no look), `shipped` and `shipped--number` as `packed`'s in k2; labels, `delivered`, the icons and the heading never.

### Guide text (P5.4, write it exactly)

In `apps/story/mixed/v3/core.md`:

1. After `#### Labels of copies` (its last fence), before `### Looks`, the subsection:

````markdown
#### Variants: one look per picture

An element can look different in some pictures: the step being spoken has a bold edge, a finished step a quiet fill. Write each such look once, as a variant on the template (or on the element), and let each picture pick it:

```json
{ "templates": { "step": { "tone": "primary",
    "variants": {
      "active": { "look": { "border": { "width": 8, "tone": "accent" }, "shadow": "strong" } },
      "done": { "look": { "fill": { "tone": "neutral", "strength": 0.35 } } } },
    "content": { "kind": "panel", "type": "card", "width": 320, "height": 210, "paper": "dark", "children": [
      { "id": "number", "variants": { "active": { "tone": "accent" } }, "content": { "kind": "text", "text": "{{number}}", "style": "caption", "align": "center" }, "box": { "x": 20, "y": 20, "width": 280, "height": 60 } },
      { "id": "name", "content": { "kind": "text", "text": "{{name}}", "style": "title", "align": "center", "lines": 2, "fit": "same" }, "box": { "x": 20, "y": 90, "width": 280, "height": 100 } } ] } } },
  "elements": [
    { "id": "brief", "use": "step", "with": { "number": "01", "name": "Role brief" } },
    { "id": "call", "use": "step", "with": { "number": "02", "name": "Manager call" } } ],
  "snapshots": [
    { "id": "p3", "title": "The call", "kind": "key", "areas": { "template": "main" },
      "contents": { "main": { "arrange": "row", "ids": ["brief", "call"] } },
      "variants": { "brief": "done", "call": "active" } } ] }
```

- A variant changes only `look` (`border`, `fill`, `corners`, `shadow`) and `tone`: never words, size, place or the weight of letters. Lines have none.
- `"variants"` on a picture: `{ "<element id>": "<variant>" }`. Naming a copy gives the variant to the copy and to each of its parts that has one of that name (`number` above). An element a picture does not name has its own look: name it in every picture that shows the variant.
- The move between two pictures changes the look smoothly: colours blend, edges and fills grow or fade.
- Mark one of several copies (the step being spoken, the chosen option, a finished task) with a variant, not with an element laid over it: an overlay does not move with its card.
- A picture that names an element it does not show, or a variant the element does not have, is a fault.
````

2. `### Looks`, second bullet: append ` A look that changes from picture to picture is a variant: [Variants](#variants-one-look-per-picture).`
3. `## Snapshots`, last bullet (`states` holds …): add a bullet after it: `` - `variants`: the look this picture picks for some elements, `{ "<element id>": "<variant>" }`: [Variants](#variants-one-look-per-picture). ``

In `apps/story/mixed/v3/key-frames.md`, `## Snapshots`: after the `states` bullet, `` - `variants`: the look this frame picks for some elements, `{ "<element id>": "<variant>" }` ([Variants](#variants-one-look-per-picture)). A change of look needs no word of its own in the hint. ``

`#### Variants: one look per picture` must be the only heading of that name in `core.md`. `mixed/l0/` is not edited.

## Steps

### [x] P5.1 Types, schema and the free path

- Files:
  - `packages/story-core/src/types.ts` (change): `VariantLook`, `ElementVariant`, `StateLook`, `LookMove`; `ElementState.look`; `ElementFrameState.lookMove` (Design, *Types*). `lookMove` is typed now and set in P5.2.
  - `packages/story-core/src/look.ts` (create): `VARIANT_LOOK_FIELDS`, `VARIANT_NAME`, `stateLookOf`, `sameLook` (Design, *Looks*).
  - `packages/story-core/src/validate.ts` (change): the look parts, `variantLookSchema`, `elementVariantSchema`, `stateLook`; `elementState.look` (Design, *Schema*).
  - `packages/story-core/src/nesting.ts` (change): `insideOf` moved here. `packages/story-core/src/key-frames/blocks.ts` (change): imports and re-exports it.
  - `packages/story-core/src/free/variants.ts` (create): `variantDefinitionFaults`, `readVariants`, `pickedLooks`, `unshownPicks`, `withLooks` (Design, *The free path*). File comment: what variants are, where they are read, that the project stores only the picked looks.
  - `packages/story-core/src/free/templates.ts` (change): variants merged by name in `instance`; file comment.
  - `packages/story-core/src/free/fields.ts` (change): `'variants'` in `SNAPSHOT_FIELDS` and `ELEMENT_FIELDS`.
  - `packages/story-core/src/free/helpers.ts` (change): the wiring (Design); the `expandSnapshot` doc gains "the looks its `variants` picks (TT P5) on every picture".
  - `packages/story-core/src/fixtures/key-frames-variants.ts` (create): `KEY_FRAMES_VARIANTS_FIXTURE`.
  - `packages/story-core/src/index.ts` (change): types `ElementVariant`, `VariantLook`, `StateLook`, `LookMove` in the `./types` type block; `export { VARIANT_LOOK_FIELDS, VARIANT_NAME, sameLook, stateLookOf } from './look';`; `export { KEY_FRAMES_VARIANTS_FIXTURE } from './fixtures/key-frames-variants';` beside the blocks fixture.
- Tests:
  - `packages/story-core/src/__tests__/variants.test.ts` (create):
    - `stateLookOf`: the name, the tone when set, each look field set and no other key; a variant without look and tone gives `{ variant }`.
    - `sameLook`: undefined and null alike; key order ignored; a different `variant`, `tone`, `border.width`, `border.tone`, `fill.tone`, `fill.strength`, `corners` or `shadow` each makes it false.
    - `variantDefinitionFaults`, one case per rule 1 to 9 with the exact text; at a top-level element, a child of an element, a template root and a template child; `"tone": "{{tone}}"` and `"border": { "width": "{{edge}}" }` in a template give no fault; a scene with no `variants` gives `[]`.
    - `readVariants`: a copy's variants (template and element merged by name, the element's `active` replacing the template's whole); a part's (`login--number`); a slot that fills `tone` with `"gold"` gives the fault of the Design.
    - `expandTemplates`: a copy without own variants has the template's; with `variants: { done: … }` beside `use` it has both names; with `active` beside `use`, the element's `active`.
    - `assembleKeyFrames` of `KEY_FRAMES_VARIANTS_FIXTURE` (deep copy): `faults` `[]`; the looks of the Design in k1, k2, k3, and no `look` on any other state; no stored snapshot has a `variants` key.
    - `pickedLooks` faults through `assembleFreeStory` (one-picture answers made from the fixture's template): `variants` not an object; a value not a string; an unknown id with and without a guess (`pakced` → `packed`); a variant no element has (`"packed": "big"` → `…; its variants are active, done.`); an element with no variants (`"heading": "active"` → `…; it has no variants: …`); a named element the picture does not show; each with the exact text.
    - A part named beside its copy (`"packed": "active", "packed--number": "done"` with a `done` on `number` added to the template): the number takes `done`.
    - A picture with `"reveal": "one by one"`: every step picture carries the looks.
    - No leak: an element kept in a header (`heading` with a variant, named in k1 only) has no `look` in k2; an element pinned in k1 (`pin`) and named there has no `look` in the next picture.
    - A text whose words change (`texts`) and that is named: its version (`<id>--text-2`) carries the look in the picture that shows it.
    - Stored: `loadProject(JSON.parse(JSON.stringify(project)))` keeps every `look`; `validateProject` refuses a state `look` with an unknown field, without `variant`, with `variant: "1st"`, with `border.width` 50, each with a path that starts with `story.snapshots.`.
    - `JSON.stringify(agentScriptJsonSchema())` contains neither `"variants"` nor `"variant"`.
  - `packages/story-core/src/__tests__/key-frames-blocks.test.ts`: passes unedited (`insideOf` moved).
  - All existing story-core tests pass unedited; `apps/story` `frame-areas.test.ts`, `box-demos.test.ts`, `estimate-golden.test.ts`, `v3-guide.test.ts`, `mixed-guide.test.ts` pass unedited (no stored file changes: nothing uses variants yet).
- Docs: none in this step (P5.4).
- Acceptance: `pnpm check` green; `git status` shows no change under `apps/story/frame-areas/`, `apps/story/src/components/box-demos/`, `__snapshots__/`. Commit `feat(story): variants of an element, picked per picture (TT P5.1)`.
- Parallel: no

### [x] P5.2 Timeline and compare read the looks

- Files:
  - `packages/story-core/src/frame-sample.ts` (change): `looked` (Design, *Timeline*).
  - `packages/story-core/src/timeline.ts` (change): `boxesAt` move branch and `blendSnapshots` call `looked`; import `easeProgress`.
  - `packages/story-core/src/key-frames/compare.ts` (change): the `look` difference, `sameState` skips `look`, `lookText`, `differencePart` (Design, *Compare*).
  - `apps/story/src/components/create/storyboard-compare.ts` (change): `differenceText` case `look`.
- Tests:
  - `packages/story-core/src/__tests__/timeline-looks.test.ts` (create), a small inline project (as `timeline.test.ts`): a `group` element `card` (and an attached child `card-name`), snapshots `a`, `b`, `c`, transitions `a→b`, `b→c` (settle, 1 s) and holds of 1 s:
    - A hold of a still whose `card` state has `look`: the frame has that `look` and no `lookMove`; a hold without: neither field.
    - `a` (no look) → `b` (`active`): mid-move the frame has `look` = b's and `lookMove` `{ from: null, share: easeProgress('settle', 0.5) }`; at the move's first instant `share` 0.
    - `b` → `c` (no look): the frame has no `look` and `lookMove.from` = b's look.
    - Two different variants at the ends; a `timing` window `{ start: 0.5, end: 1 }` on `card`: at progress 0.25 `share` 0, at 0.75 `easeProgress('settle', 0.5)`.
    - The same look at both ends: `look` set, no `lookMove`.
    - An element that enters (no state in `from`) with a look in `to`: `look` = to's, no `lookMove`; one that leaves (no state in `to`): `look` = from's, no `lookMove`.
    - The attached child with a look of its own: kept in the hold and in the move (world states).
    - `blendSnapshots(project, 'a', 'b', 0.5)` has the look fields of the `stateAt` frame half-way through `a→b`.
    - A reversed pose: a project whose `a` picks `done` and `b` picks `active`, with only the transition `b→a` stored: `blendSnapshots(project, 'a', 'b', 0.25)` has `look` = a's (`done`), `lookMove.from` = b's (`active`) and `share` = `easeProgress('settle', 0.75)`, so the mix is mostly a's, a quarter of the way from `a`.
    - `stateAt` of a project without any `look` gives frames with neither field (spot check on `KEY_FRAMES_BLOCKS_FIXTURE` assembled).
  - `packages/story-core/src/__tests__/key-frames-compare.test.ts` (change), `describe('looks (TT P5.2)')`, on `KEY_FRAMES_VARIANTS_FIXTURE` assembled twice (deep copies; the second edited by hand):
    - k3 with `packed`'s look removed: one difference `{ kind: 'look', elementId: 'packed', before: 'done', after: null }`, no `state` difference.
    - k2 `packed` look border width 6: `{ kind: 'look', …, before: 'active', after: 'active' }`.
    - The accent colour changed in the theme of the second: a look difference on `packed` in k2 with `{ palette: true }`, none without.
    - `fixedFrameFaults` with k3 fixed and its `shipped` look removed: the fault text holds `"shipped" shows its own look instead of the variant "active"`.
    - Unchanged projects: `compareKeyFrames` gives `same` for every frame.
  - `apps/story/src/components/create/__tests__/storyboard-compare.test.ts` (change): `differenceText` for the three `look` wordings.
- Docs: none in this step.
- Acceptance: `pnpm check` green; every existing timeline, nesting and compare test passes unedited. Commit `feat(story): the timeline moves between looks (TT P5.2)`.
- Parallel: no

### [x] P5.3 Renderer: the still's look over the element's

- Files:
  - `apps/story/src/components/paper-look.ts` (change): `inLook`, `mixCss`, `colorAt`, `KindPaper`, `paperLookAt` (Design, *Renderer*); `paperLook` unchanged.
  - `apps/story/src/components/Stage.tsx` (change): `colorAt`, `radius`, `edge`, `kindPaper`, `solidPaper`, `paperLookAt` (Design).
  - `apps/story/src/components/create/key-visual-still.ts` (change): `alone` drops `look` from the kept states; its docs (`CloseUpOptions.alone`, `keyVisualProject`) say a block is drawn in its own look.
- Tests:
  - `apps/story/src/components/__tests__/paper-look.test.ts` (change):
    - `inLook`: tone and the four fields laid over; `surface`, `weight`, `lineWidth` kept; a field the still's look leaves out stays the element's; null and undefined give the same object.
    - `mixCss`: `#000000` → `#ffffff` at 0.5 is `#808080`; at 0 and 1 the ends; a non-hex end gives `color-mix(in srgb, <from> 50%, <to>)`.
    - `colorAt`: no look → `elementColor`; a still with tone `accent` → the palette's accent; a move from `primary` (own) to `accent` at 0.5 → their mix.
    - `paperLookAt` in a still = `paperLook` of the laid-over look; with neither end setting a field → `{}`.
    - Each row of the blend table: border both ends (width and colour at 0.5); border 8 at one end and `kind.edge` `{ width: 3, … }` → width 5.5 at 0.5; border 8 at one end and `kind.edge` null → width 4 at 0.5 in the setting end's colour; fill both ends; fill at one end with `kind.background` `#f8fafc` → blended; with null → the setting end's `background` on its half only; corners both numbers; corners with `kind.corners` null → switch at 0.5; shadow → switch at 0.5.
  - `apps/story/src/components/__tests__/stage-variants.test.ts` (create), `renderToStaticMarkup` of `Stage` (as `stage-font.test.ts`) on `KEY_FRAMES_VARIANTS_FIXTURE` assembled with `assembleKeyFrames` and no theme (`<accent>` is `DEFAULT_PALETTE.accent`); the times of holds from `holdStart`:
    - The hold of k2: the article `data-element-id="packed"` has `border:8px solid <accent>` and the strong shadow; `shipped` has the group's `3px solid` edge.
    - `pose` k2 → k3 at a progress where `blendSnapshots` gives both `packed` and `shipped` a `lookMove.share` strictly between 0 and 1 (find it from `blendSnapshots`, e.g. 0.6): `packed`'s border width strictly between 3 and 8 (from the accent edge to the group's own), `shipped`'s too (the other way).
    - The hold of k1: no article has an 8 px border (nothing picked).
  - `apps/story/src/components/create/__tests__/key-visual-still.test.ts` (change): with `alone`, the block element's and its parts' states have no `look`; without `alone`, the looks are kept.
  - Existing `stage*.test.ts`, `map-*.test.ts`, `building-blocks.test.ts`, `review-step.test.ts` pass unedited.
- Docs: none in this step.
- Acceptance: `pnpm check` green. Commit `feat(story): the stage draws the look a picture picks (TT P5.3)`. The visual check of this step is the hand check of P5.4 (before the PR).
- Parallel: no

### [x] P5.4 Guide, docs and the hand check

- Files:
  - `apps/story/mixed/v3/core.md` (change): the three edits of Design, *Guide text*.
  - `apps/story/mixed/v3/key-frames.md` (change): the `variants` bullet of Design, *Guide text*.
  - `docs/product-modules/story/element-library.md` (change): `### Variants — \`Done\` (TT P5)`: what a variant may change; written on a template or element (merged by name with the template's); picked per picture, copy name reaching its parts, the nearer name winning; a picture names its variants each time; the look stored in the state (`ElementState.look`, `StateLook`) and the project stores no variants; the move (colours mixed, widths, strengths and corners in between, a shadow switched half-way, a field one end lacks blended from the kind's own paper); the faults; lines have none; a block's still shows its own look; compare counts a look change (`look` difference).
  - `docs/product-modules/story/storyboard-studio.md` (change): in the building-blocks paragraph (*Notes and approvals* or the Review step), one sentence: "A block is drawn in its own look; the variants frames pick (TT P5) show in the frames." In the sketch line `Building blocks: [milestone ×5] [step-border ×2] …` nothing changes (it documents v3 as made).
  - `docs/product-modules/story/roadmap.md` (change): under the two TT rows (built-in transitions, copies as menu items), one row `| Variants: more | A block tile names its variants; variants on lines (connectors, paths); editing a frame's variant by hand in the inspector | \`ToDo\` |`.
  - `AGENTS.md` (change): the *Story element library* row: code `free/variants.ts` (variants of a free answer, the looks a picture picks), `look.ts` (`sameLook`, `stateLookOf`), `components/paper-look.ts` (a look at one instant); tests `variants.test.ts`, `timeline-looks.test.ts`, `stage-variants.test.ts`.
  - `packages/story-core/AGENTS.md` (change): `free/` row: `variants.ts` (`variantDefinitionFaults`, `readVariants`, `pickedLooks`, `withLooks`: the looks a snapshot's `variants` picks, on every picture of it); `nesting.ts` row: `insideOf`; `timeline.ts` row: "a still's `look` and, in a move, `lookMove` (`frame-sample.ts` `looked`)"; `key-frames/` row: compare's `look` difference; fixtures: `fixtures/key-frames-variants.ts`; a new row `look.ts`: "`VARIANT_LOOK_FIELDS`, `VARIANT_NAME`, `stateLookOf`, `sameLook`: the look a still stores for a picked variant (TT P5). Imports types only" with doc `story/element-library.md`.
- Tests:
  - `apps/story/src/lib/server/__tests__/v3-guide.test.ts` (change), new case *teaches variants with an example that assembles*: the fence whose `templates.step.variants` is set, wrapped as `{ title: 'Variants', templates, elements, snapshots, transitions: [], scenes: [{ id: 'one', title: 'One', beats: [{ id: 'b1', snapshotId: 'p3', speechSegmentId: 's1' }] }] }` with segments `[{ id: 's1', text: 'The call comes after the brief.' }]`, `assembleFreeStory(…, 'variants')`: `faults` `[]`; in `p3`, `brief.look.variant` `done`, `call.look.variant` `active`, `call--number.look` `{ variant: 'active', tone: 'accent' }`, no `look` on `brief--number` and the names. The existing cases pass (the snapshot of the fence is checked against `SNAPSHOT_FIELDS`, which holds `variants` since P5.1).
  - `apps/story/src/lib/server/__tests__/mixed-guide.test.ts` and the storyboard guide tests pass (the guide hash changes; no test pins it, or update the pinned value if one does and say so in the commit body).
- Docs: as in Files.
- Acceptance:
  - `pnpm check` green.
  - Hand check (implementer, then the lead before the PR): in `apps/story/storyboards/sb-round-1-hiring-steps-24d229/` (git-ignored) add a version `v4` from `v3` rewritten as in Context, *Hiring steps written with variants*, with a throwaway script outside the repository (run with `pnpm --filter @visual-flow/story exec tsx <path>`): rewrite the answer text, assemble and theme it the way `app/api/storyboard-agent/route.ts` assembles a storyboard answer (read it for the call and the theme), and keep it with `addVersion` (`lib/server/storyboards.ts`, `basedOn: 'v3'`, the v3 version's `input`, `costUsd: null`, `seconds: 0`). Then `pnpm dev:story` and open `/create?id=sb-round-1-hiring-steps-24d229&step=4`: v4 assembles with the same faults as v3 less any about the border elements; frames 1.2 to 1.6 show the orange edge on *Role brief* and then the accent edge on the step being spoken, on the card itself; *Rough play* blends the edge from one card to the next; the building blocks list `milestone` (in its own look), no `step-border`; *Compare* v3 → v4 names the look changes. Commit nothing of the script or the storyboard.
  - Commit `docs(story): variants in the v3 guide and the docs (TT P5.4)`.
- Parallel: yes for the guide and docs (after P5.1; files disjoint from P5.2 and P5.3). The hand check runs after P5.3 is in the branch.

## Risks and edge cases

- **A field one end lacks.** A variant's edge replaces a group's own 3 px edge; without `KindPaper` the move would pop to a 0 px accent edge at its start. The renderer blends from the kind's own edge, corners and plain paper. The raised plate's paper is a gradient, so a fill that only one end has switches at half-way there.
- **Renderers that ignore looks.** The parked Hyperframes export and the deck app's story frames draw the element's own look. Lines (`Strokes`) and drawings' `tone:<role>` colours ignore a variant's tone; lines are faulted, drawings are not (a variant's tone on a drawing colours nothing but what `color` paints).
- **Bare kinds.** `paperLook` is not applied to texts, icons, drawings and map parts, so a variant's `look` does nothing there; only its `tone` does. Not faulted (the base `look` has the same rule); the guide says what `look` changes.
- **Leaks across pictures.** Looks are written on the final states of one written snapshot; area continuity (`withKept`, pins) works on resolved pictures before that. P5.1 tests a kept header and a pin.
- **The look is per picture.** An interim picture that names none shows the own look in the middle of a move between two key pictures that both name the variant. The guide says to name it in every picture; storyboards have no interim pictures.
- **Not stored.** The project keeps the picked looks, not the variants: an edit by hand of a variant (inspector) needs the answer. Roadmap row in P5.4.
- **Compare palette.** With `palette`, the colours of a look's tones count only in the frames that pick it, as the element's own tones count in every frame it is in.
- **Guide hash.** The v3 and storyboard guides change, so their hashes do; old versions keep their recorded guide.
- **Mid-move colours.** `mixCss` mixes hex colours in sRGB, as `mixColors` does for maps; `isLightColor` sees a mixed hex too, so a chip whose tone changes picks its word colour from the mix.

## Deviations from the master plan

1. **Checks move to P5.1.** The master plan puts "checks for unknown variant names" in P5.4; they are part of reading the variants, so P5.1 does them (`variantDefinitionFaults`, `pickedLooks`, `unshownPicks`). P5.4 keeps the guide, the docs and the hand check.
2. **Compare and the block still added.** P5.2 also teaches compare a `look` difference (with words for the model and the author), and P5.3 draws a building block's still in its own look. The master plan's steps do not name them; without them a look change reads as "another place or size" and a block's still shows whatever variant its first frame picks.
3. **Colours are mixed in the renderer.** The engine stores the looks and gives both ends and the share of a move (`ElementFrameState.lookMove`); the colours are resolved and mixed, and the widths and strengths interpolated, in `paper-look.ts`, where tones become colours today (the palette, the legacy colours, the kind's own paper). `stateAt` stays free of the theme.
4. **`Element` gains no `variants`.** ADR-011's consequences list `variants` among the new types; they are typed (`ElementVariant`) and read from the answer during assembly, but not stored on elements: the state's look is what is drawn, as decided ("the engine stores the look in the snapshot state").
5. **A fixture added**: `KEY_FRAMES_VARIANTS_FIXTURE`, used by the engine, compare and stage tests.

## Review

<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

### Round 1

- **Blocking 1**: a variant's `tone` never coloured a text's words: the stage took the ink from `labelColor(element)` (the element's own tone), and markers from `element.tone`. Fixed: `labelColorAt` (`label-color.ts`) reads the still's look and mixes the two ends during a move (switch half-way when one end has no tone); a marker is drawn in its colour when the look at either end gives it a tone. Drawings keep the colours of their parts: `element-library.md` and the v3 guide now say a variant's tone shows on texts, icons and markers, not on drawings. Tests in `stage-variants.test.ts` (k2 hold, k1, two pose samples).
- **Nit 2**: `readVariants` faulted "not valid after its slots are filled" when `variantDefinitionFaults` had already faulted the written variants. Fixed: `expandedElements` skips those faults then.
- **Nit 3**: a copy of a line template (`use` with no `content` before expansion) could carry variants. Fixed: `readVariants` faults an expanded line record with variants (rule 9). Test.
- **Nit 4**: a model-written `states.<id>.look` failed the whole answer with a schema error. Fixed: `withoutWrittenLooks` (`free/variants.ts`) drops it in `expandSnapshot` with a fault that points to `variants`. Test.
- **Nit 5**: a group without paper (`paper: none`) had no `KindPaper.background`, so a variant's fill switched half-way. Fixed: `transparent` for bare kinds. Test.
- **Nit 6**: the list row paper `#eef2f7` is one constant (`LIST_ROW_PAPER`); this phase file's Design line on what reads the still's look is corrected.
- Fix commit: `fix(story): review findings of variants (TT P5.fix)`.

### Round 2 (re-review of the fix commit cdf896e)

- No blocking findings; all round-1 findings verified fixed.
- **Nit**: a marker without a tone of its own jumps from accent to its palette colour when a move into a variant tone starts (`Stage.tsx:369`; rare, no markers in free scenes in the v3 guide). Not fixed; recorded.
- **Nit**: `variantsFaulted` (`free/helpers.ts:80`) hides every `readVariants` fault once any definition fault exists; a line-copy fault can then appear one retry round later. Not fixed; recorded.
- **Nit**: `element-library.md` said a variant tone is "mixed during a move" for words; fixed in the docs to match the Design (switch half-way when one end has no tone; neutral/surface/ink and body texts keep their colour).

