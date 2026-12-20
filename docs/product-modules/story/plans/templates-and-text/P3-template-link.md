# P3 — Template link and `fit`

Master plan: [master-plan.md](./master-plan.md) · Status: in review

## Context

Copies of one element template forget their template once built (`expandTemplates`, `packages/story-core/src/free/templates.ts`), so each copy's label shrinks on its own: in the hiring-steps storyboard (`sb-round-1-hiring-steps`, v3) "Manager call" is drawn at 95% of its box and "Team session" at 85%, the other three at 100%. This phase keeps the link from a copy to its template and adds `fit` to a text, so the labels of copies share one size.

Decided (user, 2026-12-20; [ADR-011](../../../../technical-architecture/adr-011-templates-variants-text-fit.md) decisions 1 and 2; [text-and-fonts.md](../../text-and-fonts.md) *`fit`*; [element-library.md](../../element-library.md) *Templates and variants*). Do not reopen:

- Each copy made from a template, and each of its children, keeps `template: { id, part? }` after expansion; the link is kept through assembly and in stored projects.
- A text gets `fit: 'shrink' | 'same' | 'none'`. `shrink`: each label on its own (today's rule). `same`: all copies of one template part in a snapshot take the smallest share among them; each share is measured with its own `lines` and `lineHeight`; still the 70% floor and the readable floor (56 as seen), then "…". `none`: full size, cut with "…".
- **Default:** labels of template copies default to `same`; other labels to `shrink`. Stories without templates do not change.
- The guide gets an example step-card template with `lines: 2` and `fit: "same"`, and one line on when to use each fit.
- P4 (building blocks) and P5 (variants) build on `Element.template`.

Rules to follow: root `AGENTS.md` (coding standards, 800-line file maximum, testing, *Before you finish*), `packages/story-core/AGENTS.md` (pure engine, everything public through `src/index.ts`). P2 is merged into dev (245e2b3): `lineHeight`, `readableHeight`, `labelShare` judging the floor on the letters. P2's review noted that `types.ts` is at 797 of 800 lines and must be split in this phase.

What the code does today (read before the steps):

- **Templates** (`free/templates.ts`): `expandTemplates(elements, templates)` replaces each element with `use` by `filled(template)`: slots filled, every id defined inside the template (`definedIds`) prefixed with the copy's id (`login--name`), references (`ID_KEYS`: `id`, `fromId`, `toId`, `parentId`, and `ids` arrays) renamed alike. What the element writes beside `use` wins (`look` merged). `instance` then calls `expandOne` on the result, so a template may use other templates, in its children or as its root, up to `MAX_DEPTH` 4. The template is not stored anywhere after this.
- **Panels** (`free/panel.ts` `addElement`): a panel becomes a `plate` or `group` and its children (written, plus a preset's ready-made ones, ids `<panel id>--<part>`, `presetChildren`) become elements with `parentId`; other keys of the element are copied (`...own`, `...plain`).
- **Validation strips unknown keys**: `elementSchema` (`validate.ts`) is a non-strict `z.object`; `free/assemble.ts` and `free/story.ts` end in `parseProject`, so a `template` key on an element is dropped today. `elementSchema` is also part of the script agent's schema (`verbs/script.ts` `agentScriptSchema`, sent to a model as JSON Schema by `agentScriptJsonSchema`).
- **The shrink** (`areas/overflow.ts`): `labelShare(element, box, measuring, seenScale)` gives one label's share (1, 0.95 … down to `leastShare(readableHeight(…), seenScale)`, at least 0.7). `shrunkLabels(states, elements, ids, measuring, seenScale)` applies it to each placed panel child of one snapshot. Its only caller is `placed` in `free/helpers.ts`, once per picture (step pictures included), with the key frame's seen scale (`floorScales`); compact panels' children come in through `compactChildren` places and pass the same shrink. A text alone in a leaf (`areas/leaf-fit.ts` `loneTextBox`) has its own rule and is not a label.
- **Element fields**: `free/fields.ts` `ELEMENT_FIELDS` has an element-level `fit` (`ElementFit`: `scale` | `reflow`, the renderer's mode). A model that writes `"fit": "same"` on the element instead of its content gets a zod enum error today.
- **The guide**: `apps/story/mixed/v3/core.md` *Building blocks* holds the Text row, `#### Words that do not fit` (under `### Panels`) and `### Templates: one design, many copies`. The storyboard guide is `overlayGuide(core.md, key-frames.md)`; `key-frames.md` does not replace `## Building blocks`, so both guides take it from `core.md`. `v3-guide.test.ts` parses every `json` fence, checks element fields against `ELEMENT_FIELDS`, and requires `"kind": "panel", "type": "…"` in that order.

What changes in stored files (measured on a copy of the engine with `same` grouped by template part, against today's engine):

| Files | Numbers change | What changes |
|---|---|---|
| `apps/story/frame-areas/fa-agenda`, `fa-food-bank-history`, `fa-four-corners`, `fa-genetics`, `fa-keep-goal`, `fa-launch-review`, `fa-now-next-later`, `fa-old-new`, `fa-org-chart`, `fa-planning-board` `.project.json` (10, they use templates) | No: no label of a copy shrinks apart from its group in any picture | Each copy and child gains `template`. `frame-areas.test.ts` compares the compiled project with the stored file, so they are written again (P3.2) |
| `apps/story/src/components/box-demos/boxes-kanban.project.json` (`task` template) | No (no task name shrinks) | `template` on the five tasks and their names; `box-demos.test.ts` compares; written again (P3.2) |
| `apps/story/frame-areas/fa-place-route`, `fa-quarterly-results`, the other box demos, `use-cases/v2`, `gallery/**`, `fixtures/projects/*.json`, `KEY_FRAMES_FIXTURES`, replay specs | — | Nothing: no templates |
| `apps/story/frame-areas/drafts/*.answer.json` (no stored projects) | No (same check, 9 drafts) | Nothing stored |
| `apps/story/src/lib/__tests__/__snapshots__/estimate-golden.txt` | — | Nothing: it digests layout results of stored projects, which hold no element fields and no changed numbers |
| `packages/story-core/src/__tests__/areas-overflow.test.ts`, *a panel label never shrinks below readable (TM P6.fix)* | Yes: three `team` copies, shares 0.9 / 0.875 / 0.875 become 0.875 for all | The test keeps its intent with `fit: "shrink"` on its template, and gains a `same` case (P3.3) |
| Storyboards of the studio (`apps/story/storyboards/`, git-ignored, not in dev) | Only `sb-round-1-hiring-steps` v1–v3: the five `milestone` labels all take 0.85 (v3: "Role brief" 0.4286 → 0.3643 of its card in p2–p7) | Stored projects are not rewritten; a new assembly or update gives the new sizes. The other five round-1 storyboards: no change |

Every other story-core test passed on that copy. The apps/story tests that assemble answers with templates (`v3-guide.test.ts`, `mixed-guide.test.ts`, `v3-report.test.ts`, `edit-store.test.ts`) were not run on it; the gates of P3.2 and P3.3 run them.

## Design

### Files: `types.ts` split (P3.1)

`packages/story-core/src/content-types.ts` (new) takes, unchanged and in the same order, everything from `export type ShapeKind` through `export type GroupLayout` in `types.ts` (today's lines 42 to 296: `ShapeKind`, `SlotContent` with its doc comment, `ColorScale`, `MarkerSide`, `ConnectorRoute`, `ListMarker`, `TextStyle`, `LINE_HEIGHT_KEYWORDS`, `LineHeightKeyword`, `NAME_SIZES`, `NameSize`, `MapRegionFlag`, `TextAlign`, `IconShape`, `CardSurface`, `CardVariant`, `GroupLayout`). Its imports are type-only: `ToneRole` from `./types`, `DrawingContent` from `./drawing`. Top comment: "What an element shows (`SlotContent`) and the small types it uses. Re-exported by `types.ts`; import them from there."

`types.ts` keeps everything else, imports the types it uses (`import type { SlotContent, … } from './content-types'`), and re-exports all of them:

```ts
export type { CardSurface, CardVariant, ColorScale, ConnectorRoute, GroupLayout, IconShape, LineHeightKeyword, ListMarker, MapRegionFlag, MarkerSide, NameSize, ShapeKind, SlotContent, TextAlign, TextStyle } from './content-types';
export { LINE_HEIGHT_KEYWORDS, NAME_SIZES } from './content-types';
```

No import site elsewhere changes (`./types` keeps every name). There is no runtime cycle: `content-types.ts` imports types only.

### The link (P3.2)

`types.ts`:

```ts
/**
 * The template an element was made from (TT P3, ADR-011). Set by `expandTemplates` on every copy and on every element inside it;
 * never written by a model (a written one is dropped). The templates themselves are not stored in the project.
 */
export interface TemplateLink {
  /** The template's name in the answer's `templates`. */
  id: string;
  /**
   * The element's place inside the template: its id with the copy's id and `--` taken off (`label` in `call--label`; a preset's
   * child of a panel `head` in the template: `head--title`). Omitted on the copy itself, the element that wrote `use`.
   */
  part?: string;
}
```

On `Element`, after `anchor`: `template?: TemplateLink;` with the comment "The template this element is a copy of, or a part of (`TemplateLink`). Omitted: made from no template."

**Rules of the link** (one test each):

1. The copy (the element that writes `use`) gets `{ id: <template name> }`.
2. Every element inside the copy whose id the template defines gets `{ id: <template name>, part: <its id as written in the template> }`, at any depth of `content.children`. Elements that come in through a slot value (an element given whole in `with`) get none.
3. A panel's preset children inherit the link of their panel: on a copy `{ id, part: '<preset part>' }` (`title`, `caption`, `figure`, `feature-2`); on a part `p` of a copy `{ id, part: 'p--<preset part>' }`. So the rule `part` = the element's id with the copy's id and `--` taken off holds for them too.
4. **The innermost template wins.** A template child that uses another template (`{ "id": "badge", "use": "chip" }` in `task`) is a copy of `chip`: `login--badge` gets `{ id: 'chip' }`, its children `{ id: 'chip', part: … }` (`login--badge--text` → part `text`). Its place in `task` stays readable through `parentId` (its parent is `login`, a copy of `task`). A template whose root uses another template (`big` = `{ "use": "small", … }`) makes copies of `small`.
5. A `template` key written by a model on any element (top level, in `content.children`, in a template) is removed before expansion; the link is the engine's alone.
6. Inline cards and lists (`expandCards`) and text versions (`areas/texts.ts`) get no link of their own; they are not taught by the v3 guide.

`free/templates.ts` (new export):

```ts
/** The id of the copy an element belongs to: its own id for a copy, its id less `--<part>` for a part; undefined without a link. For P4 (blocks) and P5 (variants). */
export function templateCopyId(element: { id: string; template?: TemplateLink }): string | undefined;
```

How `expandTemplates` sets it: a pre-pass `withoutWrittenLinks` removes `template` from every element record (records with an `id` and a `content` or `use`, through `content.children`) of the elements and of every template. In `instance`, after `filled` and `pruned`, a pass `linked(copy, id, name, own)` walks `content.children` (deep) and sets `template: { id: name, part }` on each record whose id is `${id}--${part}` with `part` in `own`; the root gets `template: { id: name }` after `...rest` (so the element beside `use` cannot overwrite it). Setting the link after `filled` keeps it out of the id renaming (`ID_KEYS` has `id`: a template with a child named like itself must not rename the link). The recursion `expandOne` then sets inner links over outer ones (rule 4).

`free/panel.ts`: in `addElement`, the preset children of a panel whose element has a link (read with a small guard: a record with a string `id` and an optional string `part`) get the link of rule 3. Written children keep the link `expandTemplates` gave them (`...plain`).

`validate.ts`: `const templateLink = z.object({ id, part: id.optional() }).strict();` and `const storedElementSchema = elementSchema.extend({ template: templateLink.optional() });`, used by `story.elements`. `elementSchema` itself does not change, so the script agent's schema (`agentScriptJsonSchema`) does not show `template`.

### `fit` (P3.3)

`content-types.ts`, beside `LINE_HEIGHT_KEYWORDS`:

```ts
/** How a label fits its box when its words do not (TT P3, ADR-011); `labelFit` (`areas/overflow.ts`) reads it. Not the element's `fit` (`ElementFit`, how the renderer paints a moving element). */
export const TEXT_FITS = ['shrink', 'same', 'none'] as const;
export type TextFit = (typeof TEXT_FITS)[number];
```

On the `kind: 'text'` member of `SlotContent`, after `lineHeight`:

```ts
/**
 * How it fits as a label in a panel when its words do not: `shrink` lowers its box alone (to 70%, and 56 as seen); `same` takes
 * the smallest share among the copies of its template part in the snapshot; `none` keeps its full size. Then cut with "…".
 * Omitted: `same` for an element made from a template (`Element.template`), else `shrink`. A text alone in an area keeps its own rule.
 */
fit?: TextFit;
```

`types.ts` re-exports `TEXT_FITS` and `TextFit`. `validate.ts`: `fit: z.enum(TEXT_FITS).optional()` in the text object of `slotContent`.

`areas/overflow.ts`:

```ts
/** Whether `value` is one of `TEXT_FITS`. */
export function isTextFit(value: unknown): value is TextFit;
/** The fit of a label: its content's `fit` when it is a `TextFit`; else `same` for an element with a `template`, else `shrink`. Total: an unknown value gives the default. */
export function labelFit(element: Element): TextFit;
/** The key the `same` labels of one template part share: template id and part (`JSON.stringify([id, part ?? null])`); undefined without a link. */
export function fitGroup(element: Element): string | undefined;
/** Today's `shrunkLabels` with `fit` (below). `compact`: the ids of the children of panels drawn compact in this picture; they form groups of their own. */
export function shrunkLabels(states: Record<string, ElementState>, elements: readonly Element[], ids: ReadonlySet<string>, measuring: Measuring, seenScale = 1, compact: ReadonlySet<string> = new Set()): Record<string, ElementState>;
```

A private `labelLeast(element, height, seenScale)` = `leastShare(readableHeight(element.content, height), seenScale)` is used by `labelShare` (unchanged result) and by `shrunkLabels`.

**`shrunkLabels`, in order:**

1. The labels: elements in `ids` that are labels (`isLabel`), with a state and a world box of positive size, as today.
2. Each label whose `labelFit` is not `none` gets its own share `labelShare(element, seen, measuring, seenScale)` and its floor `labelLeast(element, seen.height, seenScale)`. A `none` label is left as placed.
3. Each label whose fit is `same` and that has a `fitGroup` joins the group `fitGroup + (compact.has(id) ? ' compact' : '')`. The group's share is the smallest own share among its members. Members with another fit do not join and are not changed by the group.
4. The share applied: a group member takes `max(group share, its own floor)` (never more than its own share, never below its own floor); every other label its own share. `same` without a link is a group of one, so it acts as `shrink`.
5. Applied as today: `y + height × (1 − share) / 2`, `height × share`, width kept.

Every copy placed in the picture counts, seen or not (a copy waiting for its `reveal` step, a copy at opacity 0): the size then holds across the steps of one picture. Each snapshot is grouped on its own; an interim snapshot keeps its key frame's seen scale for the floor, as today.

`free/helpers.ts` `placed`: passes `compact` = the keys of `compactLook.places` and `compactLook.hidden` (an empty set without a compact look) as the sixth argument of `shrunkLabels`.

`free/fields.ts`: a text fit written on the element is a precise fault. `unknownFieldFaults` adds `misplacedFitFaults(scene)`: every element record of `scene.elements` (through `content.children`) and of `scene.templates` (each template and its `content.children`) whose `fit` is a `TextFit` gives `<at>: "fit" belongs inside "content".`, where `<at>` is `Element "<id>"`, `Template "<name>"` for a template's root, `Template "<name>", element "<id>"` for an element inside a template. `fit: "scale"` and `"reflow"` stay allowed and silent.

**Cut checks do not change.** A `same` label is never above its own share (it can only get the same or a lower box), so words that fit alone still fit; a `none` label that does not fit is cut and faulted by the existing checks (`text cut off with "…"`, `text cut off after two lines`).

### Guide text (P3.4, write it exactly)

In `apps/story/mixed/v3/core.md`:

1. *Building blocks* table, Text row, *Content* cell: add `, "fit": "same"` after `"lineHeight": "tight"`. *What it does* cell: append ` How a label shares its size with the other copies of its template: [Labels of copies](#labels-of-copies).` after the *Line height* link sentence.
2. `#### Words that do not fit`, first bullet: append ` The labels of copies of one template share one size: [Labels of copies](#labels-of-copies).`
3. At the end of `### Templates: one design, many copies` (after its last bullet, before `### Looks`), a new subsection:

````markdown
#### Labels of copies

The labels of copies of one template take one size: when one copy's words need a smaller size, that label is smaller in every copy, so the copies look alike. `"fit"` on a text says how its label fits:

- `"same"`: one size for this label in every copy of its template (what copies do unless told otherwise). Use it for names in a row of cards, steps or tiles.
- `"shrink"`: each copy as small as its own words need. Use it when the copies stand apart and need not match.
- `"none"`: never smaller; words that do not fit are cut with "…". Use it when the size matters more than the last words, as for a number.

`"same"` and `"shrink"` stop at 70% of the box and 56 high, then cut with "…". A name of two or three words fits better on two lines in a taller box, at full size:

```json
{ "templates": { "step": { "tone": "primary", "content": { "kind": "panel", "type": "card", "width": 320, "height": 240, "paper": "dark", "children": [
    { "id": "number", "content": { "kind": "text", "text": "{{number}}", "style": "caption", "align": "center" }, "box": { "x": 20, "y": 20, "width": 280, "height": 60 } },
    { "id": "name", "content": { "kind": "text", "text": "{{name}}", "style": "title", "align": "center", "lines": 2, "lineHeight": "tight", "fit": "same" }, "box": { "x": 20, "y": 90, "width": 280, "height": 130 } } ] } } },
  "elements": [
    { "id": "call", "use": "step", "with": { "number": "03", "name": "Manager call" } },
    { "id": "team", "use": "step", "with": { "number": "04", "name": "Team session" } } ] }
```
````

The heading `#### Labels of copies` must be the only heading of that name in `core.md`. `key-frames.md` is not edited (the storyboard guide takes the subsection from `core.md`); `mixed/l0/core.md` (mixed mode) is not edited.

### What P4 and P5 can rely on

- Copies of template `t` in a project: `elements.filter((e) => e.template?.id === t && e.template.part === undefined)`; the parts of a copy: elements whose `templateCopyId` is its id. The frames of a copy: the key snapshots whose states hold it.
- A part's key `template.id` + `part` is stable across copies (`fitGroup`), so a note or a variant can name "the label of every `milestone`".
- The project does not hold the templates (their slots, their variants). P5 resolves variants during expansion, where the answer's `templates` are at hand, and writes the result into the states.

## Steps

### [x] P3.1 `types.ts` split: content types in their own file

- Files:
  - `packages/story-core/src/content-types.ts` (create): the moved block and its imports (Design, *`types.ts` split*). Moved as is, comments included.
  - `packages/story-core/src/types.ts` (change): the block removed; type imports and re-exports added (Design). Nothing else.
- Tests: none new. The whole story-core suite and every consumer's typecheck prove the re-exports.
- Docs: `packages/story-core/AGENTS.md`, the `types.ts` row: "… Camera; what an element shows (`SlotContent`) and its small types are in `content-types.ts`, re-exported here".
- Acceptance: `pnpm check` green with no test edited; `types.ts` under 600 lines; `git diff --stat` shows only the two source files and `AGENTS.md`. Commit `refactor(story): element content types in their own file (TT P3.1)`.
- Parallel: no

### [x] P3.2 Copies keep their template

- Files:
  - `packages/story-core/src/types.ts` (change): `TemplateLink`, `Element.template` (Design).
  - `packages/story-core/src/validate.ts` (change): `templateLink`, `storedElementSchema` used by `story.elements` (Design).
  - `packages/story-core/src/free/templates.ts` (change): `withoutWrittenLinks`, the links in `instance`, `templateCopyId`; the file comment gains one sentence: "Each copy and each element inside it keeps `template` (`TemplateLink`): the template's name, and its place in it."
  - `packages/story-core/src/free/panel.ts` (change): links of preset children (rule 3).
  - `packages/story-core/src/index.ts` (change): `export type { TemplateLink }` in the `./types` type block; `templateCopyId` (find the line that exports from `./free/templates`, or add `export { templateCopyId } from './free/templates';` beside the other `./free/` exports).
  - `apps/story/frame-areas/*.project.json` (regenerate): `pnpm --silent --filter @visual-flow/story exec tsx scripts/frame-areas.ts` (all ids; it prints `ok` for each). Only the ten files of the Context table change.
  - `apps/story/src/components/box-demos/boxes-kanban.project.json` (regenerate): `pnpm --silent --filter @visual-flow/story exec tsx scripts/box-demos.ts`. Only this file changes.
- Tests:
  - `packages/story-core/src/__tests__/free-templates.test.ts` (change), `describe('the link to the template (TT P3.2)')`:
    - The `task` copy `login` has `template: { id: 'task' }`; `login--icon` and `login--name` have `{ id: 'task', part: 'icon' }` and `{ id: 'task', part: 'name' }`.
    - A template whose child is a panel `head` with a child `title`: `login--head` part `head`, `login--title` part `title`.
    - A template child that uses another template (`badge` uses `chip`, `chip` has a child `text`): `login--badge` is `{ id: 'chip' }`, `login--badge--text` is `{ id: 'chip', part: 'text' }`.
    - A template whose root uses another template (`big` = `{ use: 'small', with: { … }, look: { corners: 4 } }`): the copy has `{ id: 'small' }` and keeps `look.corners` 4.
    - A template with a child whose id is the template's own name (`task` with a child `task`): the copy's link id is `task` and the child's part is `task` (no renaming of the link).
    - A written `template` (`{ id: 'x' }`) on a top-level element without `use`, on a child, beside `use`, and inside a template: gone or replaced by the engine's link; the element without `use` has no `template` key.
    - An element given whole through a slot (`children: [{ id: 'q', use: 'score', with: { value: 1 } }, '{{extra}}']` with `extra` a full element record): the slot's element has no link.
    - `templateCopyId`: the copy → its id; `login--name` → `login`; `login--badge--text` (part `text`) → `login--badge`; an element without link → undefined.
    - The existing three cases stay unchanged.
  - `packages/story-core/src/__tests__/template-link.test.ts` (create):
    - `assembleFreeStory` of a one-picture answer (header-main; three copies of a `card` panel template with an icon and a `title` text; one copy of a panel template with `preset: 'item'` and `title`/`caption` slots): `project.story.elements` carry the links of rules 1 to 3 (`a--name` `{ id, part: 'name' }`; the preset copy `p`, `p--title` `{ id: 'tile', part: 'title' }`, `p--caption` part `caption`); `faults` equal those of the same answer assembled on dev (assert `[]`, the answer is written to have none).
    - A preset panel as a part (`head` with `preset: 'item'` in a template): `c--head--title` has part `head--title`; `templateCopyId` of it is `c`.
    - `assembleFreeScene` (mixed mode) of the same scene keeps the links in its project.
    - `assembleKeyFrames` of `KEY_FRAMES_FIXTURES.parcel` (deep copy) with `on-time` (a figure, no children) written as `{ id: 'on-time', use: 'kpi' }` and `templates: { kpi: <its record without id> }` added to the answer: `on-time` in the project has `{ id: 'kpi' }` and `faults` equal the unchanged fixture's.
    - Round trip: `loadProject(JSON.parse(JSON.stringify(project)))` keeps every link.
    - `validateProject` on a one-element inline project: accepts `{ id: 'card' }` and `{ id: 'card', part: 'name' }` and keeps them; refuses `{ id: '' }`, `{ id: 'card', part: 3 }`, `{ id: 'card', extra: 1 }`, `'card'` with an issue whose path starts `story.elements.0.template`.
    - `JSON.stringify(agentScriptJsonSchema())` does not contain `"template"`.
  - `apps/story`: `frame-areas.test.ts` and `box-demos.test.ts` pass against the regenerated files, unedited.
- Docs: `docs/product-modules/story/element-library.md`, *Copies of a template*: heading `— \`Done\` (TT P3)`; the six rules of the link in plain words; `templateCopyId`; that the templates are not stored in the project; the link to `text-and-fonts.md` keeps working (update its anchor in P3.4 when that heading changes).
- Acceptance: `pnpm check` green. Existing tests unedited. The regenerated stored files differ from `HEAD` only by `template` keys: for each changed file, parse `git show HEAD:<file>` and the new file, delete `template` from every element of the new one, and compare (a throwaway check outside the repo; commit nothing of it); no other file under `apps/story/frame-areas/` or `src/components/box-demos/` changes. `estimate-golden.txt` unchanged (`git diff --stat` shows nothing under `__snapshots__/`).
- Parallel: no

### [x] P3.3 `fit` on a text; labels of copies fit alike

- Files:
  - `packages/story-core/src/content-types.ts` (change): `TEXT_FITS`, `TextFit`, `fit?` on the text member (Design).
  - `packages/story-core/src/types.ts` (change): re-export `TEXT_FITS` and `TextFit`.
  - `packages/story-core/src/validate.ts` (change): `fit: z.enum(TEXT_FITS).optional()` in the text object.
  - `packages/story-core/src/areas/overflow.ts` (change): `isTextFit`, `labelFit`, `fitGroup`, `labelLeast`, `shrunkLabels` as in Design. Update the file comment and the `shrunkLabels` doc: copies of one template part share the smallest share (`same`, the default for copies), `none` is never lowered.
  - `packages/story-core/src/free/helpers.ts` (change): `placed` passes the compact ids (Design); update its doc comment ("… shrinks, alone or with the other copies of its template part (`fit`)").
  - `packages/story-core/src/free/fields.ts` (change): `misplacedFitFaults` called from `unknownFieldFaults` (Design).
  - `packages/story-core/src/index.ts` (change): `TEXT_FITS` and type `TextFit` from `./types`; `labelFit`, `fitGroup`, `isTextFit` on the `./areas/overflow` export line (beside `SHRINK_FLOOR`).
- Tests:
  - `packages/story-core/src/__tests__/label-fit.test.ts` (create):
    - `labelFit`: content `fit` wins (each of the three, with and without a link); with a link and no `fit` → `same`; without both → `shrink`; an unknown value (`'grow'` cast) → the default of each case. `isTextFit` true for the three, false for `'Same'`, `''`, `1`, `undefined`, `'toString'`.
    - `fitGroup`: `{ id: 'milestone', part: 'label' }`, `{ id: 'milestone', part: 'number' }` and `{ id: 'milestone' }` give three different keys; `{ id: 'a', part: 'b--c' }` and `{ id: 'a--b', part: 'c' }` differ; no link → undefined.
    - `shrunkLabels` unit cases (elements built inline: panels 480 × 200 placed by world states, a `title` child box 440 × 90 as fractions, as in `areas-overflow.test.ts`; links written by hand):
      - three `same` copies whose own shares are 1, 0.95 and 0.85 (choose the words in the test with `labelShare` so that they are) all get 0.85;
      - one copy of the three with `fit: 'shrink'`: it keeps its own share and the other two take the smaller of theirs;
      - one copy with `fit: 'none'`: its state is the placed one, unchanged, and it does not lower the others;
      - the floor per copy: two copies seen at 90 and one at 64 (panel world sizes set so), words that never fit: the 90 ones take 0.7, the 64 one takes 56 / 64;
      - `compact` holding one copy's label: that copy and the others are grouped apart (each side its own smallest);
      - a label with `fit: 'same'` and no link takes its own share;
      - two templates (`a` and `b`) whose labels share a part name: grouped apart;
      - a label not in `ids` neither moves nor counts.
    - Assembled (`assembleFreeStory`, estimate): the hiring-steps card, `milestone` = `card` panel 320 × 210 `paper: 'dark'`, children `number` (caption, center, box 20, 23, 280 × 60) and `label` (title, center, box 20, 87, 280 × 90); five copies "Role brief", "Recruiting", "Manager call", "Team session", "Offer" (numbers "01" to "05") in `main` of a `header-main` picture with a header title. With `fit: 'shrink'` on the template's label: the five `--label` heights are not all equal ("Team session" lower than "Role brief"). With no `fit` (the default) and with `fit: 'same'`: all five equal, equal to the smallest of the `shrink` heights, the `--number` heights unchanged, and `faults` equal to the `shrink` run's. With `fit: 'none'`: all five equal the "Role brief" `shrink` height, and the faults name `"team--label"` and `"call--label"` as cut. With `lines: 2`, `lineHeight: 'tight'`, label box height 130 and panel height 250: all five equal the "Offer" height and no fault names a `--label`. One copy named "Regional hiring committee of the north" (one line): all five at the floor share (equal heights), only that copy faulted as cut.
    - `validateProject` keeps each `fit` on a text; refuses `'grow'`, `'Same'`, `1` with an issue path ending `content.fit`.
  - `packages/story-core/src/__tests__/areas-overflow.test.ts` (change): in *a panel label never shrinks below readable (TM P6.fix, product owner)*, `teams` takes an optional template; the two existing `it.each` cases pass a copy of `TEAM` whose label has `fit: 'shrink'` and keep their numbers and comments (add `// TT P3: fit "shrink" keeps each copy on its own.`). A new case without it: `share(0)`, `share(1)` and `share(2)` all `toBeCloseTo(0.875, 12)`, `t0--name` has no fault, `t1--name` and `t2--name` one cut fault each, no "too small". No other existing test is edited.
  - `packages/story-core/src/__tests__/free-fields.test.ts` (change): `fit: 'same'` on a top-level element → exactly `Element "a": "fit" belongs inside "content".`; on a panel child, on a template root (`Template "step": "fit" belongs inside "content".`) and on an element inside a template (`Template "step", element "name": …`); `fit: 'scale'` and `'reflow'` on an element give no fault.
- Docs: `docs/product-modules/story/text-and-fonts.md`: *Labels*, the shrink bullet ends "… (`shrunkLabels`); copies of one template part take one size (`fit`)". *`fit`* section: the rule of Design in plain words (own share with its own `lines` and `lineHeight`; the group's smallest; never below its own floor; `none` never lowered; groups per snapshot, compact copies apart, every placed copy counts, seen or not; a `same` text without a template acts as `shrink`; `fit` is for labels in panels, a text alone in an area keeps its rule; cut checks unchanged). Status stays `ToDo (TT P3)` until P3.4.
- Acceptance: `pnpm check` green; estimate golden unchanged; `frame-areas.test.ts` and `box-demos.test.ts` pass with the files of P3.2 (no number moves). By hand, outside the repo: copy `apps/story/storyboards/sb-round-1-hiring-steps-24d229/` from `../VisualStory-storyboard-studio` into a scratch folder, run `assembleKeyFrames` on `v3.answer.json` with the speech segments of its `v3.project.json` (a throwaway `tsx` script importing `@visual-flow/story-core` from this worktree): in every snapshot the five `*--label` heights are equal (0.3643 of the card in p2 to p7, 0.15 in p1), against 0.4286 / 0.4071 / 0.3643 before.
- Parallel: no

### [x] P3.4 Guide, docs and status

- Files:
  - `apps/story/mixed/v3/core.md` (change): the three edits of Design (*Guide text*). Nothing else in the file.
- Tests:
  - `apps/story/src/lib/server/__tests__/v3-guide.test.ts` (change), `describe('Labels of copies (TT P3.4)')`:
    - The section from `#### Labels of copies` to the next heading has three bullets, in `TEXT_FITS` order, each starting `` - `"<fit>"`: `` and containing `Use it`.
    - Its `json` fence parses, has `"lines": 2` and `"fit": "same"` on the `name` child.
    - That fence's template with three copies ("Role brief", "Manager call", "Team session"; numbers "01", "03", "04") placed in `main` of a `header-main` picture with a header title, assembled with `assembleFreeStory` (types required): no faults, and the three `--name` heights are equal in the picture.
    - The Text row's content cell contains `"fit": "same"`. The existing cases (fences parse, elements use known fields, panels have a type) pass unedited.
  - `apps/story/src/lib/server/__tests__/key-frames-guide.test.ts` (change): the storyboard guide contains `#### Labels of copies` once and `"fit": "same"`.
- Docs:
  - `docs/product-modules/story/text-and-fonts.md`: heading `### \`fit\` — \`Done\` (TT P3)`; one line on where the guide teaches it (`mixed/v3/core.md`, *Labels of copies*, both guides).
  - `docs/product-modules/story/element-library.md`: the link to the `fit` heading follows its new anchor (`#fit--done-tt-p3`).
  - Root `AGENTS.md` feature map: row *Story element library*, code entries add `packages/story-core/src/free/templates.ts` (copies keep `template`, `templateCopyId`) and `content-types.ts`; tests add `free-templates.test.ts`, `template-link.test.ts`. Row *Story text and fonts*: code entries add `areas/overflow.ts` (`fit` of a label: `labelFit`, labels of copies share one size); tests add `label-fit.test.ts`.
  - `packages/story-core/AGENTS.md`: `areas/overflow.ts` row adds `fit` (`labelFit`, `fitGroup`; `same` labels of one template part take the group's smallest share, `none` never shrinks, compact copies apart); `free/` row: `templates.ts` sets `Element.template` (`TemplateLink`) and `templateCopyId`.
  - ADR-011 stays `Proposed` (P4 and P5 are left).
- Acceptance: `pnpm check` green. By hand: `loadKeyFramesGuide` and `loadV3Guide` output contain the subsection once; the guide version of a new run differs (computed).
- Parallel: no

## Risks and edge cases

- **A share is not a font size.** `same` shares the share of the box, as decided. Copies of one part whose boxes are seen at different heights in one picture (a `match`-less mix of cell sizes, one copy pinned or in an `auto` track) keep different letter sizes, in proportion to their boxes. In the reference stories and the round-1 storyboards the copies of one part have equal boxes, so equal shares are equal letters.
- **Untyped values.** `expandFreeScene` lays out before `parseProject`: `labelFit` and `fitGroup` must be total (an unknown `fit`, a `template` without `part`) and validation reports a bad `fit` as `story.elements.<n>.content.fit`.
- **Every placed copy counts, seen or not.** A copy at opacity 0 in a picture (it waits for its step, or left earlier but still has a state there) can lower the others. Chosen so a size holds across the steps of one picture; a model that dislikes it writes `"fit": "shrink"`.
- **Two lines in the hiring card's 90-high box make smaller letters** (31 px against 40 px shrunk on one line): the guide's example gives the two-line label a 130-high box.
- **`none` keeps the cut fault.** A model that writes `none` still hears that its words are cut; the fault's advice (a wider or lower box, fewer words) stays right.
- **Nested templates.** The innermost template wins; a template used as another template's root makes copies of the inner one. `parentId` keeps the outer relation. P4 lists copies by the innermost template.
- **The link is only engine-made.** `unknownFieldFaults` already faults a top-level `template` written by a model; written links deeper are removed silently by `expandTemplates`.
- **Mixed mode** (`assembleFreeScene`, `mixed/l0`) gets the link and the default `same` too; its guide is not changed. No stored mixed project uses templates but `boxes-kanban` (no number moves).
- **Merging with P1** (`fix/story-drawing-ink`, in review): P1 touches `free/design-faults.ts`, `Stage.tsx`, `core.md` *Drawings* and `index.ts` (a `drawing-contrast` export). P3 edits other lines of `core.md` and `index.ts`; rebase and keep both sides if git flags a hunk.
- **Stored studio projects** (`apps/story/storyboards/**/v<n>.project.json`, git-ignored) keep their old sizes until they are assembled again (a new version or an update).

## Deviations from the master plan

1. **A step added (P3.1): `types.ts` split.** `types.ts` is at 797 of 800 lines; the new fields would pass the maximum. The move is a refactor with no behaviour change, so it is its own commit (root `AGENTS.md`: do not mix refactors with features). The master plan's P3.1 to P3.3 become P3.2 to P3.4, same scope.
2. **Stored projects written again in P3.2.** Ten `frame-areas` projects and `boxes-kanban` gain `template` keys (their tests compare whole projects); no number in them changes. One existing test (`areas-overflow.test.ts`, TM P6.fix) changes its numbers under the default `same`; it keeps its intent with `fit: "shrink"` and gains a `same` case.
3. **Scope made explicit, not widened.** `fit` acts on labels in panels (the master plan's definition of a label); a text alone in an area keeps its rule. Copies drawn compact form groups of their own. A preset's children inherit their panel's link, so `same` also works for templates built on presets. A text fit written on the element gets a precise fault (`free/fields.ts`), as P2 did for `lineHeight`. `templateCopyId` is added for P4 and P5.
4. **The master plan names `shrunkLabels` grouping "by `template.id + part`".** Kept; the group also separates compact copies, and members with another `fit` stay out.

## Review

### Round 1 (2026-12-20) — fixed in TT P3.fix

1. **Blocking.** `key-frames/compare.ts` `ownRecord` counted `template` as a look change, so the studio's Compare marked every copy "looks different" between a version stored before P3 and one after. Fixed: `template` is left out like `anchor` and `focusSnapshotId`; test in `key-frames-compare.test.ts` (two projects differing only by links: same frames, same key visuals, no fixed-frame fault).
2. `apps/story/src/lib/server/mixed-join.ts` `renamed` renamed `template.id` (key `id`). Fixed: a `template` value passes through unchanged; test in `mixed-story.test.ts`.
3. `apps/story/src/app/api/free-agent/route.ts` passed a `template` written by the model to `assembleFreeProject`, so a malformed one failed the answer (rule 5: links come only from expansion). Fixed: removed from the answer's elements (deep through `content.children`) before assembly; test in its `route.test.ts`.
4. `areas/texts.ts`: text versions copied `...element` and inherited the link. Fixed: a version has no `template` (rule 6); test in `areas-texts.test.ts`.
5. `text-and-fonts.md`: "a `same` label is never lower than its own share" said the opposite; now "never above its own share (it can only get the same or a lower box)".
6. `text-and-fonts.md`: "so the size holds across the steps of a picture" gains "(without `reflow`)".
7. `mixed/v3/core.md` *Labels of copies*: "Each stops at 70% …" contradicted `none`; now "`same` and `shrink` stop at 70% of the box and 56 high". No guide test pins the line.
8. Noted, no change.
9. This status line set to "in review" and this record.
10. Noted, no change.
