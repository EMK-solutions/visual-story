# P8 — Panel types and size rules

Master plan: [master-plan.md](./master-plan.md) · Status: in progress

## Context

The P7 review found a panel whose size comes from its words and that its area then scales down until the words are below readable. In *Launch review*, the panels `audience`, `message` and `ask` move into the `nav` column and take the compact look (F7): one row 110 high, as wide as the first text needs (`areas/compact.ts` `compactSize`). Renamed "Audience and partners" (a P7 edit), the compact panel is 538 wide with the estimate. The `nav` cell is 378.4 wide, so the panel is scaled to 378 × 77.3. The name is then 46.4 high as seen (47.9 with a per-character measurer) and the icon 54.8, and the checks say "labels in panels too small to read" and "compact panels too small for their icons". With 37 letters the name is 30 seen; with 50 letters it is 24.

What the product owner decided on 2026-12-19:

- "The panel properties should define if it can grow. It cannot be one rule fits all. For example, if visually it's important that several panels have the same height."
- "Clear is more important than concise in this case, as panel is a fundamental block of scene and element container."
- "Any existing data is not important. Important is the good architecture that fits most needs." Stored stories may change; the browser run shows each change.
- **The default size rule is the grid and flex model of CSS** (D3):
  - in a row, column or grid that spreads its cells equally, a panel takes its cell's share along the line and fills across it;
  - in a list packed at one end, in `center`, and alone, it keeps its shape.
- **Every panel has a required `type`** (D2):
  - the types are `card`, `tile`, `bar`, `note`, `badge` and `generic`;
  - a type is one row of one table, which sets the size defaults, the look and the words it is for;
  - one code path;
  - `sizing` overrides any type;
  - a panel may change type between pictures.
- A stretched panel keeps its icons and figures at their size near their sides, and is exempt from the shape check.
- The compact look stays inside its cell: a long name shrinks to its floor and is then cut (*Launch review*: the panel keeps 378 × 110; one fault instead of two).
- Panels that grow in height for a body are part of P8.
- The guide's *Panels* section is rewritten around the types table, clear first.
- The phase has small steps that can each be committed on their own.

After P8:

- every panel of a spec v3 answer names its `type`;
- the type decides how large the panel is in the cell its area gives it, its default paper, and which of its words may make it grow;
- `sizing` (`"shape"`, `"fill"`, a share, `"hug"`, `match`) overrides the type per axis;
- a panel whose box has another shape than its units never stretches its children;
- the compact look stays in its cell;
- the checks say *how* to make a panel larger;
- the guide teaches "pick a type from this table".

Decision records:

- [ADR-008](../../../../technical-architecture/adr-008-frame-areas.md) (areas, the compact look);
- [ADR-009](../../../../technical-architecture/adr-009-text-measure-and-fonts.md) (the measurer seam).

Module docs: [text-and-fonts.md](../../text-and-fonts.md), [frame-areas/README.md](../../frame-areas/README.md), [frame-areas/terms.md](../../frame-areas/terms.md), [frame-areas/migration.md](../../frame-areas/migration.md). The guide audit: [P8-guide-audit.md](./P8-guide-audit.md).

Rules to follow (link, not copy):

- [root AGENTS.md](../../../../../AGENTS.md): no `any`, immutable updates, files under 800 lines, functions under 50, no magic values, testing, git, *Before you finish*;
- [packages/story-core/AGENTS.md](../../../../../packages/story-core/AGENTS.md): a pure engine, public through `src/index.ts`, tests in `src/__tests__/`;
- `apps/story`: `@/` for `src/`, Vitest in node, `createElement` instead of `.tsx` tests; the drift fixtures of P6.8 (`components/lab/drift/long-texts.ts`).

What earlier phases left:

- **P5 (F7)**: the compact look ("never grows in a wide cell", but nothing stops it from shrinking in a narrow one).
- **P6**:
  - label shrink and cut (`areas/overflow.ts`: `SHRINK_FLOOR` 0.7, `leastShare` = max(0.7, 56 / seen), `shrunkLabels`, `labelFits`, `oneLineNeed`);
  - body heights (`text-lines.ts` `bodyHeight`; the lone-body exception P6.2b: content heights with every measurer, the estimate included);
  - "key frames decide" (`floorScales`);
  - the long-text fixture.
- **P7**: `withTextEdits`, used in tests here to lengthen a stored name.

### The panels in the stored answers

Checked 2026-12-19 on `b8d3cf2` with scratch scripts, not committed. The set: the 12 hand answers (`apps/story/frame-areas/`), the 10 drafts (`frame-areas/drafts/`) and the long-text fixture.

**`type` clashes with nothing.** No answer, template, fixture or stored JSON under `apps/story` writes a field `type`. No content kind of story-core reads one (`types.ts`). Neither the element fields (`ELEMENT_FIELDS`) nor the snapshot fields (`SNAPSHOT_FIELDS`) have it. The only nearby word is the guide's prose "type size" and "typeface" (lines 104 and 251); P8.11 rewrites them to "letter size" and "one font".

The panels by template, with their units, children, how they are placed, and the type the migration gives them (P8.2):

| Answer | Panel (template or id) | Units | Children | Placed by | Type |
|---|---|---|---|---|---|
| fa-agenda | `topic` | 1500 × 200 | icon, title, title | spread `column` | bar |
| fa-food-bank-history | `stop` | 360 × 480 | icon, title, title | timeline diagram | card |
| fa-four-corners | `point` | 640 × 200 | icon, title | `center` `size` 0.8 | card |
| fa-genetics | `topic` | 400 × 420 | icon, title | spread `row`; `center` 0.6; walkthrough (compact) | card |
| fa-genetics | `point` | 1100 × 150 | icon, title | `column` packed at the top | bar |
| fa-keep-goal | `goal` | 900 × 260 | icon, title | `center` 0.8; pinned (compact) | card |
| fa-keep-goal | `source` | 480 × 320 | icon, title | spread `row`; `center` 0.7 | card |
| fa-launch-review | `chapter` | 480 × 360 | icon, title | spread `row`; walkthrough (compact) | card |
| fa-launch-review | `note` | 1200 × 500 | icon, two-line title | alone | card |
| fa-now-next-later | `plan` | 600 × 150 | icon, title | `column` packed at the top | card |
| fa-old-new | `way` | 760 × 160 | icon, title | spread `column` | bar |
| fa-org-chart | `lead`, `person` | 640 × 220, 400 × 180 | icon, title, title | `center` 0.7; tree diagram | card |
| fa-planning-board | `tile` | 360 × 110 | title | `slots`; `column` packed at the top; `center` 0.9 | card |
| fa-planning-board | `part` | 380 × 150 | icon, title | alone in small areas | card |
| food-bank-history.opus | `year`; `milestone` | 300 × 120; 1000 × 560 | title; icon, title | `row` packed at the start; `center` | badge; card |
| four-corners.sol | `quadrant` | 800 × 340 | icon, caption, title | `center`, implicit, spread `column` | card |
| genetics.opus | `unit`; `topic` | 480 × 760; 1000 × 170 | icon, title | spread `row`, `center`; spread `column` | card; bar |
| keep-goal.sol | `goal`; `funding-card` | 1400 × 420; 520 × 330 | drawing, figure; icon, title | `center`, implicit; spread `row` | tile; card |
| now-next-later.opus | `event` | 520 × 170 | icon, title | `column` packed at the top | card |
| old-new.opus | `step` | 860 × 200 | icon, title | `column` packed at the top | bar |
| org-chart.sol | `dana`; `team-member` | 520 × 580; 520 × 290 | icon, title, caption | `center`; `free` | card |
| place-route.opus | `order` | 400 × 700 | 4 titles, 3 icons | alone in an aside | generic |
| quarterly-results.sol | `metric` | 480 × 270 | figure | `center`, spread `row`, `free` | tile |
| long-text fixture | `team`; `note`; `quote` | 480 × 200; 1000 × 300; 1200 × 300 | title; body; two-line title | spread `row`; spread `row`; alone | card; note; generic |

Other facts:

- Every v3 panel writes `paper: "dark"`.
- No answer uses `fit`, `sizing`, `hug` or `match` on a panel.
- No stored panel's words overflow (`measured-layout-stored.test.ts`: no faults in the 22).
- The box demos (`lib/server/box-demos.ts`, mixed mode) have 19 panels, placed by `states`, by `slots`, or by a free picture's spread `column` with `fit: "fill"` whose cells have the panels' own shape.
- **Compact panels**:
  - three hand stories have them: *Genetics* (217.9, 288.0, 272.4 and 299.1 wide), *Keep the goal* (461.8), *Launch review* (294.3, 292.4, 195.7);
  - all are exactly 110 high at the unit, with the estimate and with 0.507, 0.56 and 0.62 em per letter;
  - none is scaled down by its cell today.

### The effect on the stored stories (measured)

A scratch engine with D3 to D5, the type table of D2 and the migration's types above, compared with `b8d3cf2`, estimate, every key picture. The browser run (P8.13) shows each changed story.

| Answer | Type | Changed key pictures | Before → after (panel box, at unit 1) | Bottom band empty |
|---|---|---|---|---|
| fa-agenda | bar | p1 (and its steps) | 3 bars 1725 × 230 → 1760 × 230 (fill the width) | 7% → 7% |
| fa-genetics | card, bar | p1, p3 | p1: 4 cards 404 × 424 → 404 × 770; p3: 4 bars 1280 × 175 → 1290 × 175 | p1 23% → 7% |
| fa-keep-goal | card | p2 | 3 cards 555 × 370 → 555 × 620 | 7% → 7% |
| fa-launch-review | card | p1 | 3 cards 555 × 416 → 555 × 770 | 24% → 7% |
| fa-planning-board | card | the `slots` pictures | children no longer stretched in slots; largest change 0.06 px | — |
| genetics.opus | card, bar | p1, p3 | p1: 4 cards 410 × 649 → 410 × 770; p3: 4 bars 1026 × 174 → 1204 × 174 | p1 13% → 7% |
| keep-goal.sol | tile, card | p3, p4, p5 | cards 555 × 352 → 555 × 377 | 9% → 7% |
| old-new.opus | bar | p1, p2 | 6 bars 820 × 191 → 860 × 191 | 7% → 7% |
| org-chart.sol | card | p2 to p5 (`free` roster) | children no longer stretched; largest 0.6 px (an icon 130.5 × 131.2 → 130.5 × 130.5) | — |
| quarterly-results.sol | tile | p3 (`free`) | children no longer stretched; largest 0.03 px | — |
| long-text fixture | card, note, generic | p1 | 3 cards 555 × 231 → 555 × 799 | 34% → 7%; its empty-band fault goes |

- **Unchanged, byte for byte**:
  - hand: *Food bank*, *Four corners*, *Now, next, later*, *Old and new*, *Org chart*, *Place and route*, *Quarterly results*;
  - drafts: *Food bank*, *Four corners*, *Now, next, later*, *Place and route*, *Planning board*;
  - the six box demos (with a missing type read as `generic` in mixed mode).
- **In total**: 10 of 22 stored projects change; 43 of 262 panel placements in key pictures; 13 of 82 key pictures. **0 new faults**; 1 fault fewer (the fixture's empty band).
- **The children of a filled card do not move.** None of them can take height (icon and one-line title), so they keep their places, centred, and the paper grows around them (D4). Measured: *Launch review* `audience--icon` stays at 265, 453 (185 square), and `audience--name` at 103, 673.
- **With every panel `generic`**, the types' evidence: 10 answers and 48 placements change. Two of the changes would be unwanted:
  - KPI tiles fill their row: *Quarterly results* draft p2, 856 × 482 → 856 × 770;
  - *Old and new*'s list bars fill their column's cell height: 181 → 193.

  `tile` and `bar` keep both shapes. This is why the first set has them.
- **Golden test** (`apps/story/src/lib/__tests__/__snapshots__/estimate-golden.txt`). Only the digests over the regenerated stored projects change; P8 changes none of the digested functions, and `type` and `sizing` do not reach the project's elements. The lines, measured:
  - **P8.3** (children keep their shape): 1 line, `gallery/use-cases/c05-quarterly-kpis/v3-sol-gpt-6.2-sol.project.json statFit` (its figures' boxes move by 0.03 px).
  - **P8.4** (the box by type): 7 lines, each `withChildren` (their top-level boxes change):
    - `frame-areas/fa-agenda.project.json`
    - `frame-areas/fa-genetics.project.json`
    - `frame-areas/fa-keep-goal.project.json`
    - `frame-areas/fa-launch-review.project.json`
    - `gallery/use-cases/kl3-04-zoom-sidebar-biology/v3-opus-claude-opus-5-5.project.json`
    - `gallery/use-cases/kl3-06-move-on-keep-goal/v3-sol-gpt-6.2-sol.project.json`
    - `gallery/use-cases/kl5-08-compare-old-new/v3-opus-claude-opus-5-5.project.json`
  - Every other step: no line.

  The snapshot is never rewritten with `-u`: the implementer edits exactly these lines by hand to the new digests, after the lead approves them in that step. Any other changed line stops the step and is reported.

## Design

### D1. The decisions, and the audit's open points

| Open point (audit) | Answer |
|---|---|
| 1. Does the default keep the proportions or take the whole box? | Neither everywhere: the grid and flex model (D3). In a spread row, column or grid a panel takes its cell; packed, in `center` or alone it keeps its shape. The type refines this (D2), and `sizing` overrides it. |
| 2. What do children do when the shape changes? | They keep their size. On an axis where some child can take room, they stay near their side; where none can, they keep their places and are centred (D4). This holds for every panel and every placer (cells, `slots`, `free`, `states`). |
| 3. Is a share of the leaf or of the cell? | Of the **cell**: the leaf for `center` (× `size`), one equal cell for `row`, `column`, `grid` and `stack`. |
| 4. Field names | `type` (required; the table of D2), `sizing: { width, height, match }` with `"shape"`, `"fill"`, `"hug"` or a share from 0.1 to 1; the snapshot field `types` (D7). `fill` keeps its meaning (the whole cell). |
| 5. Hug, match and the shape check | Panels are exempt from the shape check: their children never stretch (D4), which is what it protects. Cards (`kind: "card"`) keep it. |

### D2. Panel types (story-core, `free/panel-types.ts`)

One table, one code path. A type sets:

- how long the panel is on each axis in its cell (D3);
- which of its words may make it grow (D5);
- its default paper.

Written values win: `paper` over the type's paper, `sizing` over the type's axes. Presets (ready-made children) and templates (copies) are separate and combine with any type.

```ts
// packages/story-core/src/free/panel-types.ts (create)
export const PANEL_TYPE_NAMES = ['card', 'tile', 'bar', 'note', 'badge', 'generic'] as const;
export type PanelType = (typeof PANEL_TYPE_NAMES)[number];

/**
 * How one axis of a panel is chosen in its cell (D3):
 * - `shape`: as the shape of its units allows;
 * - `fill`: the cell;
 * - `line`: the cell in a spread row, column or grid, else `shape`;
 * - `across`: the cell across a spread line (a row's height, a column's width) or in a grid, else `shape`.
 */
export type AxisRule = 'shape' | 'fill' | 'line' | 'across';

/** Which words make a panel longer than its rule (D5): one-line labels on the width, bodies on the height. */
export interface PanelGrowth {
  width?: 'labels';
  height?: 'bodies';
}

export interface PanelTypeRow {
  width: AxisRule;
  height: AxisRule;
  grows: PanelGrowth;
  paper: PanelPaper;
  /** One line for the guide and the faults: what the type is for. */
  use: string;
}

export const PANEL_TYPES: Readonly<Record<PanelType, PanelTypeRow>>;

/** Reads `content.type`: `required` (spec v3) faults a missing type; otherwise a missing type is `generic`. An unknown type is always a fault. */
export function readPanelType(value: unknown, panelId: string, required: boolean): { type: PanelType; faults: string[] };
```

The first set. The rows are refined from the drafts and the hand answers (Context): every panel of the 22 fits one of them, and `generic` remains only for the composite *order* panel of the place-and-route draft.

| Type | For | Width | Height | Grows | Paper |
|---|---|---|---|---|---|
| `card` | an item among others: an icon and its name, a person, a step, a topic (23 of the 31 panel kinds in the answers) | `line` | `across` | height, for a body | dark |
| `tile` | a number or one key fact, as a square-ish block (the KPI tiles, the goal with its figure) | `shape` | `shape` | — | dark |
| `bar` | a strip across its area: an agenda line, a row of a list read left to right (aspect 4 or more in the answers) | `fill` | `shape` | height, for a body | dark |
| `note` | a block of running text, a `body` | `line` | `shape` | height, for a body | light |
| `badge` | a short tag: a year, a status, one or two words | `shape` | `shape` | width, for its label | dark |
| `generic` | anything else; the default rule | `line` | `line` | — | light |

`use` strings, word for word:

- card: `an item among others: an icon with its name, a person, a step`
- tile: `a number or one key fact, keeping its shape`
- bar: `a strip across its area: an agenda line, a list row`
- note: `a block of running text (a body)`
- badge: `a short tag: a year, a status, one or two words`
- generic: `anything else: as large as its cell in a spread row, column or grid, else its own shape`

Notes on the table:

- `generic` keeps today's default paper (`light`), so the mixed mode is unchanged.
- The other papers follow the answers: 22 of 22 write `dark`. A note's body reads best dark on light.
- Types do not restyle their texts: a text keeps its `style`. "The words it is for" means which words make it grow (D5) and what the guide says to put on it.

Faults, word for word. A fault stops the answer, as an unknown preset does:

- missing, when required: `Panel "<id>" needs a "type": card, tile, bar, note, badge or generic. Pick what it is (the guide's table of panel types).`
- unknown: `Panel "<id>": "type" "<value>" is not a panel type; the types are card, tile, bar, note, badge and generic.`

**Where a type is required**:

- `assembleFreeStory` (spec v3: the v3 route and runner, `checkV3Answer`, the key frames' `assembleStoryboard`, the drift fixtures, the browser's measured layout) passes `requirePanelTypes: true` to `expandFreeScene`.
- `assembleFreeScene` (mixed mode, whose L0 guide teaches no types) does not; a missing type there is `generic`. The six box demos stay byte-identical (measured).

### D3. The box in the cell

`sizing` per axis, written on the panel's content (a template carries it):

```ts
// packages/story-core/src/free/panel-size.ts (create)
/** A written axis: `shape`, `fill`, `hug` (shape, grown for its words: labels on width, bodies on height), or a share of the cell 0.1 to 1. */
export type AxisSizing = 'shape' | 'fill' | 'hug' | number;
export interface PanelSizing { width?: AxisSizing; height?: AxisSizing; match?: string }
export const SIZING_SHARE = { least: 0.1, most: 1 } as const;
export const MATCH_NAME_LENGTH = 40;
export function readPanelSizing(value: unknown, panelId: string): { sizing?: PanelSizing; faults: string[] };

/** One axis as the engine uses it: a rule or a share, and whether its words may grow it. */
export interface AxisPlan { rule: AxisRule | { share: number }; grows: boolean }

/** A panel as it is sized in one picture: its type in that picture (D7), its axes after `sizing`, its units and the units its words ask for (D5). */
export interface PanelPlan { type: PanelType; width: AxisPlan; height: AxisPlan; match?: string; units: Size; hugged: Size }
export type PanelPlans = ReadonlyMap<string, PanelPlan>;

/** The plan of a panel: the type's row, each axis replaced by `sizing` where written (`shape` → shape; `fill` → fill; `hug` → shape, grows; share → share). */
export function panelPlan(type: PanelType, sizing: PanelSizing | undefined, units: Size, hugged: Size): PanelPlan;

/** The panel's box in `cell`. `spread`: the cell is one of a spread row, column or grid; `layout`: which. */
export function plannedBox(cell: Box, plan: PanelPlan, layout: ArrangeLayout, spread: boolean, align?: 'start' | 'center' | 'end'): { box: Box; isShape: boolean };
```

`sizing` faults, word for word:

- `Panel "<id>": "sizing" is an object such as { "width": "fill" }.`
- `Panel "<id>": "sizing" has no field "<key>"; its fields are width, height and match.`
- `Panel "<id>": "sizing.<axis>" is "shape", "fill", "hug" or a share of the cell from 0.1 to 1.`
- `Panel "<id>": "sizing.match" is a name of at most 40 characters.`

`{}` reads as no sizing.

**The rule.** With the cell `C`, `s0 = min(C.width / units.width, C.height / units.height)` and `S = units × s0` (today's `fitted`), each axis is:

| Rule | Length |
|---|---|
| `shape` | `S`'s length |
| `fill` | `C`'s length |
| `{ share: k }` | `k × C`'s length |
| `line` | `C`'s if `spread`, else `S`'s |
| `across` | `C`'s if `spread` and (the layout is `grid`, or a `row` and this is the height, or a `column` and this is the width), else `S`'s |

Then, when the axis `grows`: `min(C's length, max(length, hugged × s0))`.

The box is placed in the cell by `align` on both axes (`start` 0, `center` or none 0.5, `end` 1 of the room left). **When both axes come out as `S`'s lengths, `plannedBox` returns `fitted(cell, units, align)` itself** with `isShape: true`, so a panel that keeps its shape is placed bit for bit as today. That is what keeps 12 of the 22 projects byte-identical.

**`spread`**: a `row`, `column` or `grid` whose entry has no `align` (or `align: "spread"`), in an area. That covers an entry without `arrange` that becomes a row or column, and a free picture's `arrange` spec without `align`. `center`, `stack`, and a `row` or `column` with `align` `start`, `center` or `end` (packed) are not spread.

**Where it applies**: wherever an arrangement gives a cell (`free/arrange.ts` `arranged`, used by areas and by a free picture's `arrange`). `slots`, diagrams, `free` shares, `states`, a box in a parent panel and corner pins give their own box. The compact look sizes itself (D8).

**`fit` no longer applies to panels**: their plan decides. Measured: the kanban box demo's `fit: "fill"` cells have the panels' shape, and a `generic` panel in its spread column takes the cell, so the result is identical. `fit` stays for shapes and pictures.

**Packing and G10**:

- Packed rows and columns are packed after the boxes are made (`packedBoxes`).
- `sharedPackedSizes` (G10) is given only the panels whose box `isShape`; a panel stretched by its plan keeps its own box.

`free/arrange.ts`:

```ts
export interface ArrangedCell { cell: Box; layout: ArrangeLayout; spread: boolean; align?: 'start' | 'center' | 'end'; isShape: boolean }
export function arrangedWithCells(states, specs, elements, shown?, sizes?, measuring?, plans?: PanelPlans): { states: Record<string, ElementState>; cells: Record<string, ArrangedCell> };
/** Unchanged signature plus `plans`: `arrangedWithCells(...).states`. */
export function arranged(states, specs, elements, shown?, sizes?, measuring?, plans?): Record<string, ElementState>;
```

An id with a plan takes `plannedBox`; an id without one runs today's code (`fill ? cell : placedIn(...)`).

### D4. Children keep their shape

When a panel's box has another shape than its units, `placed()` (`free/helpers.ts`) writes its children's fractions anew for that box: wherever the box comes from, for every panel but a compact one (it has its own places, D8).

The scale of the units in the paper `P` is `s = min(P.width / U.width, P.height / U.height)`. An axis is stretched when `P` is longer than `U × s` by more than `1e-9 × P`. What each kind of child does on a stretched axis:

| Child | Width | Height |
|---|---|---|
| a `body` text | grows | grows |
| any other text | grows (more room for its words) | keeps its length (its letters keep their size) |
| `plate`, `group` (a panel), `shape`, `lane` | grows | grows |
| anything else (icon, figure, chip, drawing, photo, map) | keeps its length | keeps its length |

On a stretched axis of length `L` in units:

- **If no child can grow on that axis**, every coordinate maps by `P/2 + (e − L/2) × s`: the children keep their places relative to each other, centred. This is the card that fills its row: its icon and name stay where they were and the paper grows around them (measured: *Launch review* `audience--icon` stays at 265, 453).
- **Otherwise**, every coordinate maps by the side it is near:

  ```
  map(e) = e ≤ L/3   →  e × s                  (its distance to the start)
           e ≥ 2L/3  →  P − (L − e) × s        (its distance to the end)
           otherwise →  P/2 + (e − L/2) × s    (its distance to the middle)
  ```

  A child that grows maps both edges; a child that keeps its length maps its centre and keeps `length × s`. The map rises with a slope of at least `s` and never jumps backwards, so no two children overlap more than in the units. This is the bar that fills the width: its title widens to the right while its icon stays at the left (measured: *Agenda* `results--name` 541 → 558 wide).

On an axis that is not stretched, the fractions stay as written: no recomputation, so no float drift. A panel stretched on neither axis keeps its `places` entries.

```ts
// free/panel-size.ts
export function stretchAxes(element: Element): { width: boolean; height: boolean };
/** Children's fractions of `units` → fractions of a paper of size `paper` (D4). */
export function spreadPlaces(children: ReadonlyArray<{ element: Element; place: Box }>, units: Size, paper: Size): Map<string, Box>;
/** The share of the extra length an edge-to-edge span gets under `map`: a(end) − a(start), a = 0, 0.5 or 1 by third. */
export function spanGain(start: number, end: number, length: number): number;
```

`placed()` processes `elements` in order (a panel before its children) and keeps each child's world box, so a nested panel spreads by its own world shape. Then `shrunkLabels` runs as before.

Moves interpolate the panel's box and its children's fractions: the two ends are exact, and midway is close.

**The shape check skips panels.** `designFaults(project, compact, measurer, panels)` and `freeFaults(…, scope, panels)` take the panel ids (`ExpandedScene.panels: string[]`, new), and `shapeFaults` skips them.

### D5. Growing for words (hug)

- **Width, for one-line labels** (`badge`, or `sizing.width: "hug"`):
  - The panel's direct text children that are not `body` and not `lines: 2` ask, in units, for `oneLineNeed(measuring, text, box.height, kind, look)`. Their letters follow their box height, so the need is in units and the same in every picture.
  - A label with `g = spanGain(x, x + w, U.width) > 0` asks for `U.width + (need − w) / g`. `hugged.width` is the largest of these and `U.width`.
  - It is computed at expansion, for panels that grow on width.
- **Height, for bodies** (`card`, `bar`, `note`, or `sizing.height: "hug"`):
  - A body's letters are 30 px at its resting box (P6.2b), so its lines depend on its width in the world.
  - **The first picture that places the panel** (in written order) decides, from its `s0` and paper width `P.width`, for each body child:
    - world width `w × s0 + spanGain(x, x + w, U.width) × (P.width − U.width × s0)`;
    - need in units `bodyHeight(measuring, text, worldWidth) / s0`;
    - `hugged.height = max(U.height, U.height + (need − h) / gv)`, with `gv = spanGain(y, y + h, U.height) > 0`.
  - Later pictures keep the decided height, as the stage keeps a body's lines from its resting box.
- **Both work with every measurer, the estimate included** (the P6.2b precedent), so the server's stored layout and faults agree with the browser. Measured: no stored panel grows; no stored words overflow.
- **Needs**: `contentNeeds` is fed `huggedSizes(sizes, plans)`, so an `auto` track gives a growing panel room.

### D6. `match`

- Panels with the same `sizing.match` among the boxes one picture's `contents` place take, per axis, `min(largest length, smallest cell length)`. Each is placed in its own cell by its `align`.
- Changed packed entries are packed again.
- A free picture's `arrange` does not match; compact panels do not; a `reveal` step matches what it places.

```ts
// areas/panel-match.ts (create)
export function matchedBoxes(boxes: Readonly<Record<string, Box>>, cells: Readonly<Record<string, ArrangedCell>>, plans: PanelPlans, packed: readonly PackedEntry[]): Record<string, Box>;
```

### D7. A type per picture

A panel may be drawn as another type from one picture on, and still move as one element:

```json
{ "id": "p3", "types": { "audience": "bar" }, … }
```

- `types` is a snapshot field (`SNAPSHOT_FIELDS`). It holds from that picture on, in written order, until another picture's `types` names the panel, as `texts` does.
- It changes the panel's size rules (D3, D5) only. Its paper stays its element's (light paper is a plate, dark a group; an element keeps its kind).

Faults:

- `Snapshot "<id>": types names "<x>", which is not a panel.`
- `Snapshot "<id>": types gives "<x>" the type "<value>"; the types are card, tile, bar, note, badge and generic.`

### D8. The compact look in its cell

`cappedBoxes` becomes `compactBoxes(boxes, cells, input)`:

- **When the cell holds `size × unit`**: today's code, unchanged.
- **Otherwise**: the box is `{ width: min(C.width, size.width × u), height: min(C.height, 110 × u) }`, placed by the alignment. Its id goes into `Placement.capped`, then `ResolvedPicture.cappedCompact`.

`placed()` gives those panels `compactPlacesIn(panel, elements, box)`. The row is the box's height (`k = height / 110`): the icon is 78 × k at 16 × k; the first text runs from 110 × k (16 × k without an icon) to the right edge less 16 × k, starts 22 × k from the top and is 66 × k high. The name then shrinks and is cut (P6).

The compact look ignores type and `sizing`, and does not match. Corner pins do not change.

| *Launch review*, `nav` cell 378.4 wide at unit 1 | Today | After P8.9 (estimate; per character 0.507) |
|---|---|---|
| "Audience" (own 294) | 294 × 110 | the same |
| "Audience and co" (own 426; 409) | 378 × 97.7, name 58.6 seen | 378 × 110, name 59.4 seen (62.7), whole |
| "Audience and partners" (own 538; 521) | 378 × 77.3, name 46.4, icon 54.8, two faults | 378 × 110, name 56 seen and cut, icon 78, one fault (the cut) |
| 37 and 50 letters | name 30 and 24 | name 56, cut |

### D9. Checks and wording that says how

The first sentence of every message stays, apart from the compact icon fault. The guide does not teach the word "compact", so "compact panels" becomes "panels drawn small".

| Fault | Today's advice | After P8.10 |
|---|---|---|
| labels in panels too small | `… make the panel or the area that arranges it larger.` | `… A panel's "width" and "height" are its units, not its size on screen: give it a larger cell (a larger area, fewer panels beside it, a closer camera), a type or "sizing" that fills an axis with room, or give the text a taller box in the panel's units.` |
| panels or cards too small for their icons | `Their icon grows with them: make each larger, or the area that arranges it, so its icon is at least 96 across.` | `Their icon grows with them: give each a larger cell (a larger area, fewer panels beside it, a closer camera), or the icon a larger box in the panel's units, so it is at least 96 across.` |
| compact panels too small for their icons | `compact panels too small for their icons: … Make the area that holds them larger, so each icon is at least 64 across.` | `panels drawn small too small for their icons: … A panel drawn small is one row, 110 high, in its area: give the area more room (taller or wider, fewer panels in it), so each icon is at least 64 across.` |
| text cut off with "…" | `Make its box that wide, lower its box, or say it in fewer words.` | The same. Plus, for a child of a panel not drawn small: ` In a panel, its box is in the panel's units: widen it there, or give the panel "sizing": { "width": "hug" } (or the type "badge") to let it grow to fit, up to its cell.` Plus, for the text of a panel drawn small: ` A panel drawn small is one row in its area: shorten its first text to 1–3 words, or give the area more room.` |
| body text longer than its box (`still-faults.ts`) | `Give its box more height or width (a body keeps its type size), or say it in fewer words.` | `Give its box more height or width (a body keeps its letter size), or say it in fewer words.` Plus, for a body in a panel: ` In a panel, the types "note", "card" and "bar" grow to fit it, up to their cell; or give the panel "sizing": { "height": "hug" }.` |
| changes its shape | unchanged | unchanged; panels are no longer checked (D4) |

`apps/story/src/lib/frame-layout.ts` `panelLines`: after the paper, `type card`; after the preset, `sizing width hug, height fill, match teams` when written (a share is written `width 0.6`). Also `types: audience bar` in the frame's own lines when the picture has `types`.

### D10. The guide

`apps/story/mixed/v3/core.md` *Panels* is built around "every panel has a `type`; pick it from this table", with `generic` last and `sizing` after the table as the override. The full text is in P8.11. A test reads:

- the types table against `PANEL_TYPE_NAMES`;
- the numbers against the engine's constants;
- every panel example, compiled in a minimal answer;
- every `sizing` in the section, with `readPanelSizing`.

### D11. Stored data and migration

- **The hand answers, the drafts and the long-text fixture get `type` on every panel**, written by a script from the table in Context (P8.2), and are kept typed.
- **The drafts are migrated, not kept as untyped history.** The browser's *Measured here* (P4, P7) assembles their answers in the gallery's *Play*, and `v3-story.test.ts` compares their assembly with the gallery projects. Untyped, both would fail. What the model wrote is kept in the gallery's `.input.json` and `.prompt.json` (unchanged) and in the git history.
- `docs/product-modules/story/frame-areas/migration.md` gets a section *P8: panel types*:
  - the table;
  - the rule used (an item with an icon and words: card; a number: tile; aspect 4 or more read left to right: bar; a body: note; a short tag: badge; the rest: generic);
  - that the drafts' types were added by migration, not by the model.
- The stored projects are regenerated by `scripts/frame-areas.ts` (hand) and a new `scripts/v3-drafts.ts` (drafts → their gallery project files), in the steps that change them (P8.3, P8.4).

## Steps

The golden test is never run with `-u`. A step whose acceptance lists golden lines edits exactly those lines after the lead approves the new digests; any other change stops the step.

### [x] P8.1 Panel types and `sizing`: the table and the readers

- Files:
  - `packages/story-core/src/free/panel-types.ts` (create, under 120 lines): D2 (`PANEL_TYPE_NAMES`, `PanelType`, `AxisRule`, `PanelGrowth`, `PanelTypeRow`, `PANEL_TYPES`, `readPanelType`).
  - `packages/story-core/src/free/panel-size.ts` (create, under 120 lines in this step): D3's `AxisSizing`, `PanelSizing`, `SIZING_SHARE`, `MATCH_NAME_LENGTH`, `readPanelSizing`, `AxisPlan`, `PanelPlan`, `PanelPlans`, `panelPlan`.
  - `packages/story-core/src/free/panel.ts` (change):
    - `Panels` gets `types: Map<string, PanelType>` and `sizings: Map<string, PanelSizing>`;
    - `expandPanels(written, measuring, requireTypes = false)` reads both after `out.sizes.set`;
    - the default `paper` becomes `PANEL_TYPES[type].paper`. For `generic` that is `light`, as today; no stored panel omits its paper.
  - `packages/story-core/src/free/helpers.ts` (change): `expandFreeScene(scene, { measuring?, requirePanelTypes? })` passes it on. In this step **no caller sets it** (a missing type reads as `generic`), and the readers' results are not yet used for layout.
  - `packages/story-core/src/index.ts` (change): export `PANEL_TYPES`, `PANEL_TYPE_NAMES`, `readPanelType`, `readPanelSizing`, `SIZING_SHARE`, the types `PanelType`, `PanelSizing`, `AxisSizing`, and, if they are not exported yet, `SHRINK_FLOOR` and `COMPACT_HEIGHT` (for the guide test of P8.11).
- Tests: `packages/story-core/src/__tests__/panel-types.test.ts` (create):
  - `PANEL_TYPES` has exactly the six names in that order; each row as D2's table says (rules, grows, paper);
  - `readPanelType`:
    - `'card'` → card;
    - `undefined` with `required` false → generic, no fault; with `required` true → the missing fault;
    - `'Card'`, `'panel'`, `3` → the unknown fault (whatever `required`);
  - `readPanelSizing`:
    - `undefined` and `{}` → none;
    - `{ width: 'fill' }`, `{ height: 0.5 }`, `{ width: 'hug', match: 'teams' }`, `{ width: 'shape' }` → as written;
    - `'fill'` → the object fault;
    - `{ width: 'wide' }`, `{ width: 0.05 }`, `{ width: 1.2 }`, `{ height: NaN }` → the axis fault;
    - `{ size: 1 }` → the field fault;
    - `{ match: '' }`, `{ match: 'x'.repeat(41) }` → the match fault;
  - `panelPlan`:
    - `card` without sizing → width `line`, height `across` + grows;
    - `card` with `{ height: 'shape' }` → height `shape`, no grow;
    - `tile` with `{ width: 'hug' }` → width `shape` + grows;
    - `generic` with `{ width: 0.6 }` → `{ share: 0.6 }`;
    - `match` carried;
  - `expandPanels`:
    - a panel with `type: 'note'` and no paper → a plate (light);
    - `type: 'card'` and no paper → a group (dark);
    - `paper: 'light'` with `card` → a plate;
    - `requireTypes` true and no type → the missing fault.
- Docs: `packages/story-core/AGENTS.md`, the `free/` row: "`panel-types.ts`: the table of panel types (TM P8); `panel-size.ts`: a panel's `sizing`, its plan, its box in a cell and its children that keep their shape".
- Acceptance: `pnpm check` passes; no stored file changes; the golden file is unchanged; every existing test passes unchanged.
- Commit: `feat(story): panel types and sizing, read (TM P8.1)`
- Parallel: no

### [x] P8.2 Types in the stored v3 answers

- Files:
  - `apps/story/scripts/panel-types.ts` (create): writes `type` into every panel content (templates by name, elements by id) of the answers named in Context's table. It reads `frame-areas/*.answer.json`, `frame-areas/drafts/*.answer.json` and `frame-areas/fixtures/long-texts.json`, and the table is a constant in the script. It never overwrites a `type` already written. It fails, naming the panel, when an answer has a panel not in the table. It writes JSON with 2 spaces and a final newline, as the files are written now.
  - The 21 answer files (10 hand answers with panels, 9 drafts with panels, the fixture) (change, by the script): `"type"` added next to `"kind": "panel"`.
  - `apps/story/scripts/v3-drafts.ts` (create): assembles each `frame-areas/drafts/<id>.<key>.answer.json` with its words (as `v3-story.test.ts` finds them) into its gallery project file. Same output format as `scripts/frame-areas.ts`; prints the faults; with ids, only those.
  - `docs/product-modules/story/frame-areas/migration.md` (change): the section *P8: panel types* (D11).
- Tests:
  - `apps/story/src/lib/server/__tests__/panel-types-stored.test.ts` (create): every panel content in the 21 files has a `type` of `PANEL_TYPE_NAMES`, equal to the script's table (exported from the script's table module; if a script cannot be imported in tests, put the table in `apps/story/src/lib/server/panel-type-table.ts` and import it from both).
  - `v3-story.test.ts`, `frame-areas.test.ts`, `measured-layout-stored.test.ts`, `long-texts.test.ts`: pass unchanged. In this step types do not yet drive the layout, so the projects are the same.
- Docs: the migration note above.
- Acceptance:
  - `pnpm check` passes.
  - `scripts/frame-areas.ts` and `scripts/v3-drafts.ts` rewrite no project file (`git status` shows only the answers, the scripts, the test and `migration.md`).
  - The golden file is unchanged.
- Commit: `chore(story): panel types in the stored v3 answers (TM P8.2)`
- Parallel: no

### [x] P8.3 Children keep their shape; the shape check skips panels

- Files:
  - `packages/story-core/src/free/panel-size.ts` (change): `stretchAxes`, `spanGain`, `spreadPlaces` (D4, with the "no child can grow: centred" rule).
  - `packages/story-core/src/free/helpers.ts` (change):
    - `placed()` spreads every non-compact panel whose box has another shape than its units, in element order, nested panels by their world shape (D4);
    - `ExpandedScene.panels`.
    - If `placed()` passes 50 lines, move the loop into `spreadChildren` in `panel-size.ts`.
  - `packages/story-core/src/free/design-faults.ts`, `free/faults.ts`, `free/story.ts` (change): the `panels` parameter, and `shapeFaults` skips them (D4).
  - Regenerated: `frame-areas/fa-planning-board.project.json`; the gallery projects of the org-chart and quarterly-results drafts (`scripts/v3-drafts.ts`).
  - `apps/story/src/lib/__tests__/__snapshots__/estimate-golden.txt` (change, by hand, after the lead's approval): the line `gallery/use-cases/c05-quarterly-kpis/v3-sol-gpt-6.2-sol.project.json statFit`.
- Tests: `packages/story-core/src/__tests__/panel-spread.test.ts` (create):
  - `spanGain`: `(20, 460, 480)` → 1; `(250, 350, 600)` → 0; `(40, 160, 300)` → 0.5; `(0, 200, 600)` → 0 (an edge at exactly L/3 is in the first third).
  - `spreadPlaces`, units 600 × 200, paper 1200 × 200 (s = 1), with a title `{ 110, 22, 474, 66 }` and an icon `{ 16, 16, 78, 78 }`:
    - title → x 110 / 1200, width 1074 / 1200, y and height `toBe` as before;
    - icon → x 16 / 1200, width 78 / 1200;
    - a centred title `{ 150, …, 300 }` → x 150 / 1200, width 900 / 1200;
    - a middle text `{ 250, …, 100 }` → x 550 / 1200, width 100 / 1200.
  - Units 400 × 420, paper 404 × 770 (a card filling its row; children an icon and a one-line title): no child grows on height, so both keep their world y and height (`toBeCloseTo`), centred.
  - A body `{ 40, 40, 920, 120 }` in units 1000 × 300, paper 1000 × 600 → y 40 / 600, height 270 / 600.
  - Paper of the units' shape → every place `toBe` its input.
  - Five children in a row without overlap in the units → none overlaps after a 3× stretch.
  - End to end:
    - a panel in `slots` whose slot is wider than its units → its icon stays square;
    - a panel in `free` the same;
    - a nested panel inside a stretched panel → its icon square;
    - two key pictures where a panel's shape changes by 1.5 → no shape fault (cards still have theirs: `free-design-faults.test.ts` passes).
- Docs: none in this step (P8.13).
- Acceptance:
  - `pnpm check` passes.
  - `git status`: exactly the three regenerated project files and the one golden line change; the diff of the projects is in children's fractions only. Record the largest change in world px: about 0.06 for the planning board, 0.6 for the org chart, 0.03 for the results.
  - `v3-story.test.ts`, `frame-areas.test.ts` and `measured-layout-stored.test.ts` pass against the regenerated files.
- Commit: `feat(story): a panel never stretches its children; panels leave the shape check (TM P8.3)`
- Parallel: no

### [x] P8.4 The box in the cell, by type and `sizing`

- Files:
  - `packages/story-core/src/free/panel-size.ts` (change): `plannedBox` (D3); `resolvedPlans(types, sizings, sizes): PanelPlans` with `hugged = units`.
  - `packages/story-core/src/free/arrange.ts` (change): `ArrangedCell`, `arrangedWithCells`, `arranged(…, plans?)`; panels with a plan ignore `fit` (D3).
  - `packages/story-core/src/areas/contents.ts` (change): `PlaceInput.plans`; `Placement.cells`; `arrangedBoxes` through `arrangedWithCells`; G10 gets only `isShape` panels.
  - `packages/story-core/src/areas/picture.ts` (change): `PictureContext.plans`.
  - `packages/story-core/src/free/helpers.ts` (change): `Expanded.plans`, given to the picture context and to the free picture's `arranged`.
  - Regenerated: `frame-areas/fa-agenda`, `fa-genetics`, `fa-keep-goal`, `fa-launch-review` (`.project.json`); the gallery projects of the genetics, keep-goal and old-new drafts.
  - The golden file (change, by hand, after the lead's approval): the 7 `withChildren` lines listed in Context.
  - Existing story-core tests that pin a panel's box in a spread line, and whose subject is not panel size (expected among `areas-inset.test.ts`, `areas-gaps.test.ts`, `free-moves.test.ts`, `areas-diagrams*.test.ts`): their panel gets `type: 'tile'` (keeps its shape, as before). Each such test is named in the commit body. A test about panel size is changed to the new rule instead, with the reason in the commit body.
- Tests: `packages/story-core/src/__tests__/panel-box.test.ts` (create):
  - `plannedBox`, units 600 × 200:
    - cell 1000 × 400, `generic` in a spread `row` → the cell; packed (`align: 'start'`) → `fitted`'s box `toEqual`, `isShape` true;
    - `card` in a spread `row` → the cell; in a spread `column` → width 1000, height 333.33; in a `grid` → the cell;
    - `bar` in `center` → width 1000, height 333.33;
    - `tile` in a spread `row` → `fitted`'s box;
    - `generic` with `{ width: 0.5 }` in a spread row → width 500, height 400, x 250;
    - `card` with `{ height: 'shape' }` in a spread row → height 333.33;
    - in cell 2000 × 400 (s0 = 2), `hugged` 900 × 200 and a plan that grows on width with rule shape → width 1800, x 100; align `start` → x 0; `hugged` 1200 → width 2000.
  - End to end with areas (estimate), three panels 400 × 420 with an icon and a title in a spread `row` of `main`:
    - `card` → each its cell, the icon's world box unchanged from base;
    - `tile` → as base;
    - the same in a `column` packed at the top → as base for every type but `bar` (full width);
    - a `fit: 'fill'` entry with a `tile` panel → the tile keeps its shape.
  - The stored answers: *Launch review* p1 cards 555 × 770 at unit 1 (±1), *Agenda* p1 bars 1760 wide, *Genetics* p1 bottom band below 10% (the fault list has no empty band).
- Docs: none in this step (P8.13).
- Acceptance:
  - `pnpm check` passes.
  - `git status`: exactly the 7 project files and 7 golden lines, plus the named tests.
  - The regenerated projects give no fault (`measured-layout-stored.test.ts`).
  - In each changed project, the changed boxes are the ones of Context's table.
- Commit: `feat(story): panels size by their type in their cell (TM P8.4)`
- Parallel: no

### [x] P8.5 Growing on width, and `match`

- Files:
  - `packages/story-core/src/free/panel-size.ts` (change): `resolvedPlans` computes `hugged.width` for plans that grow on width (D5); `huggedSizes(sizes, plans)`.
  - `packages/story-core/src/areas/panel-match.ts` (create, under 100 lines): `matchedBoxes` (D6).
  - `packages/story-core/src/areas/contents.ts` (change): `placeContents` calls `matchedBoxes` before `sharedPackedSizes`.
  - `packages/story-core/src/areas/picture.ts` (change): `contentNeeds` gets `huggedSizes`.
- Tests: `packages/story-core/src/__tests__/panel-hug.test.ts` (create; estimate and `perCharMeasurer(0.507)`):
  - a `badge` 480 × 200 with a title `{ 20, 55, 440, 90 }`:
    - "North" → `hugged` = units;
    - "Team leads in every region we serve today" → `hugged.width` = 480 + `oneLineNeed`(…, 90, 'title') − 440;
    - with `lines: 2`, as a body, inside a nested panel, or at `{ 200, 55, 100, 90 }` (gain 0) → 480;
  - three such badges in a spread `row` of `main` 1760 wide: the first as without growing, the second wider with its name whole (`labelFits`), the third its cell's width with the cut fault;
  - `huggedSizes` without growing panels → `toBe` `sizes`;
  - an `auto` row holding a growing badge is higher than without;
  - `matchedBoxes`:
    - widths 300 and 500 in cells 600 → both 500; in cells 400 and 600 → both 400;
    - three panels across two areas → equal;
    - a packed row whose panel grew → packed again, no overlap;
    - no match → `toBe` the input;
    - a compact panel → unchanged;
    - a `reveal` step with one of two → its own size.
- Docs: none (P8.13).
- Acceptance: `pnpm check` passes; no stored file changes (no stored panel grows or matches); the golden file is unchanged.
- Commit: `feat(story): panels that grow for their label, and panels that match (TM P8.5)`
- Parallel: no

### [x] P8.6 Growing on height for a body

- Files:
  - `packages/story-core/src/free/panel-size.ts` (change): `huggedHeight(plan, bodies, paperWidth, s0, measuring)`; `PanelPlan.bodies` (units boxes of direct body children).
  - `packages/story-core/src/free/arrange.ts` (change): for a plan that grows on height without a decided height, `arrangedWithCells` computes it and returns `ArrangedCell.huggedHeight`.
  - `areas/contents.ts`, `areas/picture.ts` (change): `Placement.hugHeights`, `ResolvedPicture.hugHeights`.
  - `free/helpers.ts` (change): `expandFreeScene` keeps the decided heights over its written snapshots (beside the `Chain`), for the area and free paths. The first picture that places the panel decides; later pictures' plans get `hugged.height`.
- Tests: `packages/story-core/src/__tests__/panel-hug-height.test.ts` (create; estimate and `perCharMeasurer(0.507)`):
  - the fixture's `note` (1000 × 300, body `{ 40, 40, 920, 120 }`) as `type: 'note'` with the long words, alone in `center` of `main`:
    - height = (300 + (`bodyHeight`(m, words, world width) / s0 − 120) / 0.5) × s0, capped by the cell;
    - no body-cut fault;
    - the short words → 300 × s0;
  - a second picture with a closer camera → the same height in units;
  - the first picture in a narrow cell, the second in a wide one → the second keeps the first's units;
  - a `card` with a body in a spread `row` → the row's height (fill wins), no cut when the row is tall enough;
  - a `tile` with the same body → no growth, the body-cut fault.
- Docs: none (P8.13).
- Acceptance: `pnpm check` passes; no stored file changes; the golden file is unchanged.
- Commit: `feat(story): panels that grow to hold their body text (TM P8.6)`
- Parallel: no

### [x] P8.7 The type is required in spec v3

- Files:
  - `packages/story-core/src/free/story.ts` (change): `assembleFreeStory` passes `requirePanelTypes: true`.
  - Story-core tests that assemble spec v3 answers with panels (`areas-overflow.test.ts`, `free-panel.test.ts`, `free-text-fields.test.ts`, `unknown-style.test.ts`; any other the check finds): their panels get the type their shape asks for (D2's table). Name each in the commit body.
- Tests: `packages/story-core/src/__tests__/panel-types-required.test.ts` (create):
  - `assembleFreeStory` with a panel without `type` → no project, the missing fault;
  - with `type: 'box'` → the unknown fault;
  - `assembleFreeScene` (mixed mode) with the same panel → assembles, read as `generic`;
  - a template panel with `type` → each user has it;
  - a preset panel (`preset: 'figure'`) without `type` in spec v3 → the missing fault.
- Docs: none (P8.13).
- Acceptance: `pnpm check` passes; no stored file changes (every stored v3 panel is typed since P8.2); the box-demo test passes unchanged.
- Commit: `feat(story): every panel of a spec v3 answer names its type (TM P8.7)`
- Parallel: no

### [x] P8.8 A type per picture

- Files:
  - `packages/story-core/src/free/fields.ts` (change): `types` in `SNAPSHOT_FIELDS`.
  - `packages/story-core/src/free/helpers.ts` (change): `readPictureTypes(value, where, panels)` (in `panel-types.ts`) with D7's faults. `expandFreeScene` keeps each panel's type from picture to picture (as `texts`); each picture's plans use it.
  - `apps/story/src/lib/frame-layout.ts` (change): the frame's `types` line (D9).
- Tests: `packages/story-core/src/__tests__/panel-types-picture.test.ts` (create):
  - a `card` in a spread `row` in p1, `types: { a: 'tile' }` in p2 with the same row → p2 keeps its shape, p3 (no `types`) too;
  - `types: { a: 'card' }` in p3 → back to the cell;
  - the panel is one element in every picture (same id, the move interpolates);
  - `types` naming a text → the "not a panel" fault; an unknown type → its fault;
  - the paper stays the element's.
- Docs: none (P8.13).
- Acceptance: `pnpm check` passes; no stored file changes.
- Commit: `feat(story): a panel may change its type from one picture on (TM P8.8)`
- Parallel: no

### [x] P8.9 The compact look stays in its cell

- Files:
  - `packages/story-core/src/areas/contents.ts` (change): `cappedBoxes` → `compactBoxes(boxes, cells, input)`; `Placement.capped` (D8).
  - `packages/story-core/src/areas/compact.ts` (change): `compactPlacesIn` (D8), sharing the constants with `compactSize` without changing what `compactSize` returns.
  - `packages/story-core/src/areas/picture.ts` (change): `ResolvedPicture.cappedCompact`.
  - `packages/story-core/src/free/helpers.ts` (change): `placed()` uses `compactPlacesIn` for those panels.
- Tests: `packages/story-core/src/__tests__/areas-compact-cell.test.ts` (create):
  - `compactPlacesIn`, box 378.4 × 110:
    - icon `{ 16/378.4, 16/110, 78/378.4, 78/110 }`;
    - text x 110/378.4, width (378.4 − 126)/378.4;
    - box 378.4 × 55 → icon 39 square;
    - without an icon, text from 16;
    - a two-line first text → null.
  - *Launch review* from disk, edited with `withTextEdits` (`elements/#audience/with/name`):
    - "Audience" → the stored project exactly;
    - "Audience and partners" (estimate and 0.507), in every key picture where `audience` is compact:
      - 110 × unit high and its cell's width;
      - its icon child 78 × unit;
      - `audience--name` 56 seen;
      - the faults hold the cut fault for `audience--name`, no "too small to read", no "too small for their icons";
    - 50 letters → the same.
  - A cell lower than 110 × unit → the cell's height, and the icon fault when 78 × k × seen < 64.
  - `areas-compact.test.ts`: passes unchanged.
- Docs: `docs/product-modules/story/frame-areas/README.md`, *The compact look*: "it never grows in a wide cell" → "it never grows in a wide cell, and never shrinks in a narrow one: its row takes at most the cell, and a long first text is drawn smaller, then cut with "…" (TM P8.9)".
- Acceptance: `pnpm check` passes; the new cases fail on base (77.3 high there); no stored file changes; the golden file is unchanged.
- Commit: `fix(story): the compact look stays in its cell, its name is cut instead (TM P8.9)`
- Parallel: no

### [x] P8.10 Checks that say how, and the inspector

- Files:
  - `packages/story-core/src/free/design-faults.ts` (change): D9's wording (labels in panels, card icons, panels drawn small, the cut fault split by parent).
  - `packages/story-core/src/free/still-faults.ts` (change): D9's body-cut wording.
  - `apps/story/src/lib/frame-layout.ts` (change): `type` and `sizing` in `panelLines` (D9).
- Tests:
  - `packages/story-core/src/__tests__/panel-faults.test.ts` (create), each message word for word:
    - a label too small in a panel;
    - a label cut in a panel (the `hug`/`badge` sentence);
    - a top-level title cut (no panel sentence);
    - a compact name cut (the one-row sentence);
    - a compact icon below 64 (`panels drawn small too small for their icons`);
    - a body cut in a `tile` (the `note`/`card`/`bar` sentence);
    - a top-level body cut (no panel sentence).
  - Tests that pin a changed message (`areas-compact.test.ts`, `areas-overflow.test.ts`, `free-design-faults.test.ts`, `measure-seam.test.ts`, `measured-room.test.ts`, `still-faults.test.ts`, `apps/story/src/components/lab/drift/__tests__/long-texts.test.ts`, `v3-report.test.ts`): change only the pinned advice, "compact panels" → "panels drawn small", and "type size" → "letter size"; name each in the commit body.
  - `apps/story/src/lib/__tests__/frame-layout-panels.test.ts` (create):
    - `type: 'card'` with `sizing: { width: 'hug', height: 'fill', match: 'teams' }` → `type card` and `sizing width hug, height fill, match teams`;
    - `{ width: 0.6 }` → `sizing width 0.6`;
    - a picture with `types: { a: 'bar' }` → `types: a bar`;
    - `frame-layout-motion.test.ts` passes.
- Docs: none (P8.13).
- Acceptance: `pnpm check` passes; no stored file changes; the golden file is unchanged.
- Commit: `feat(story): checks that say how to make a panel larger; types in the inspector (TM P8.10)`
- Parallel: yes (with P8.11: disjoint files)

### [x] P8.11 The guide: panel types first

- Files: `apps/story/mixed/v3/core.md` (change).
  - The section `### Panels` (lines 207 to 229 on base) is replaced by the text below, word for word. The `<…>` lines stand for today's text, moved as it is.
  - In the other places:
    - line 90 → `` `contents` gives each leaf area one entry. Its elements are placed in the leaf; each keeps its own proportions, unless `"fit": "fill"` (shapes and pictures). A panel's size comes from its type ([Panels](#panels)). ``
    - line 94, the `size` cell → `` `size`: share of the leaf, 0.1 to 1 (for a panel: its cell) ``.
    - line 103 → keep its first two sentences and add ` Its least readable size is 80 high as seen (56 in a footer); a longer text is drawn smaller down to it, then cut with "…".`
    - line 104 → `` - Panels of the same `width` and `height` packed at one end of a row or column (`align` `start` or `end`) and keeping their shape share one size. Numbers placed by one entry share one letter size. ``
    - line 147, its last sentence → `` **A pinned panel is drawn small** ([A panel drawn small](#a-panel-drawn-small)). ``
    - line 150 → `` **A panel that moves into an aside from another area is drawn small too** ([A panel drawn small](#a-panel-drawn-small)). To keep a panel whole in an aside, place it there from its first picture. ``
    - line 160 → drop `, "fit": "contain"`.
    - line 180, the Text row's third cell → `` Words on the stage. The letters are about half as high as the box; give about 0.3 × box height of width per letter. `body` wraps at a fixed size; alone in an area it gets the height its lines need. Words too long for their box: [Words that do not fit](#words-that-do-not-fit) ``.
    - line 182, the Panel row → second cell `` `{ "kind": "panel", "type": "card", "width": 480, "height": 360, "paper": "dark", "children": [ … ] }` ``; third cell `` **A piece of paper you fill with any blocks**, a panel included. It moves, grows and fades as one. **It needs a `type`** ([Panels](#panels)); its size on screen comes from its type and its area, not from `width` and `height` ``.
    - line 251 → `There is one typeface.` becomes `There is one font.`
    - line 376 → `` - **Large enough to read on a laptop:** as seen through the camera, aim for a heading's box 140 high, a label's 90, an icon 120 across, a figure 220 high. These are aims; the checks' least sizes are lower: a text 80, a label in a panel 56, an icon 96, a figure 180. ``
    - line 391 → `a panel keeps its shape between neighbouring pictures` is removed from the list (panels are no longer checked; cards are not in the guide).
  - Every other JSON example in the guide that holds a panel (the worked *Agenda* answer, lines 259 to 292) gets the type of Context's table (`topic` → `bar`; the chapters → `card`).

The new section:

````markdown
### Panels

A panel is a piece of paper that holds other blocks, its **children**, and moves, grows and fades with them. Panels hold panels. To put something on a panel, make it a child; don't lay it over the panel.

**Every panel has a `type`. Pick it from this table:**

| Type | Use it for | Its size in its area | Its paper |
|---|---|---|---|
| `card` | an item among others: an icon with its name, a person, a step, a topic | In a row: its share of the row's width, as tall as the row. In a column: as wide as the column, its own height. In a grid: its cell. Alone or in a list packed at one end: its own shape. Taller when a `body` on it needs it. | dark |
| `tile` | a number or one key fact | Always its own shape, as large as its place allows: tiles side by side stay the shape you drew. | dark |
| `bar` | a strip across its area: an agenda line, a row of a list read left to right | The whole width of its place, its own height; taller when a `body` on it needs it. | dark |
| `note` | a block of running text, a `body` | As wide as its cell in a row, column or grid; its own height, taller when its `body` needs it, up to its place. | light |
| `badge` | a short tag: a year, a status, one or two words | Its own shape, wider when its words need it, up to its place. | dark |
| `generic` | anything else | In a row, column or grid that spreads its cells: its cell. Packed at one end, in `center` or alone: its own shape. | light |

```json
{ "id": "audience", "tone": "primary", "content": { "kind": "panel", "type": "card", "width": 480, "height": 360, "paper": "dark",
  "children": [
    { "id": "audience-icon", "content": { "kind": "icon", "icon": "lucide:users", "shape": "circle" }, "box": { "x": 150, "y": 40, "width": 180, "height": 180 } },
    { "id": "audience-name", "content": { "kind": "text", "text": "Audience", "style": "title", "align": "center" }, "box": { "x": 20, "y": 240, "width": 440, "height": 100 } } ] } }
```

| Field | Needed | Default | What it is |
|---|---|---|---|
| `type` | **yes** | none | The table above. |
| `width`, `height` | no | the preset's, else 600 × 400 | The panel's **units**: the space its children's boxes are written in, and its shape. **Not its size on screen.** |
| `children` | yes, unless it has a `preset` | none | Blocks, each with a `box` in the panel's units. Their ids are ids of the story: a snapshot may set a child's `opacity`, `value` or `draw`, and a line may join two children. Leave their boxes out of `states`. |
| `arrange` | no | none | Places children in equal cells of an area in the panel's units. It is a list, as in a free picture: `[ { "ids": ["a", "b"], "layout": "row", "area": { "x": 40, "y": 40, "width": 520, "height": 200 } } ]`, not the word of `contents`. |
| `paper` | no | the type's | `light`: white paper, words drawn dark. `dark`: a tinted pane in the panel's tone with a fine edge, words light. `none`: only its children show. |
| `preset` | no | none | Ready-made children (below). Any type takes a preset. |
| `sizing` | no | the type's | Overrides the type's size (next). |

#### How large a panel is on screen

`contents` gives the panel a **cell**: the leaf for `center` (or its `size` share of it), one equal cell of a `row`, `column`, `grid` or `stack`. The type says how much of the cell the panel takes. **To show a panel larger, give it a larger cell**: a larger area, fewer panels beside it, a closer camera. Larger `width` and `height` do not make it larger on screen; they make its children smaller in it. A panel placed by its own box (`free`, `slots`, a diagram, `states`, a box in a parent panel) takes that box, whatever its type.

`sizing` overrides the type, per axis:

| `sizing` on an axis | The panel's length on that axis |
|---|---|
| `"shape"` | As large as the cell allows in the shape of its units. |
| `"fill"` | The cell's whole length. |
| a number from 0.1 to 1 | That share of the cell's length. |
| `"hug"` | Its own shape, longer when its words need it (a label on the width, a `body` on the height), up to the cell. |

`"match": "<name>"`: panels with the same name in one picture take the same width and height, the largest among them but no larger than the smallest cell.

```json
{ "id": "kpi-revenue", "content": { "kind": "panel", "type": "tile", "width": 480, "height": 270, "paper": "dark", "sizing": { "width": "fill", "match": "kpis" },
  "children": [ { "id": "kpi-revenue-figure", "content": { "kind": "figure", "value": 4.2, "suffix": " M", "label": "revenue" }, "box": { "x": 40, "y": 30, "width": 400, "height": 210 } } ] } }
```

To draw a panel as another type from one picture on, name it in that picture's `types`: `"types": { "audience": "bar" }`. Its paper stays.

#### What the children do

When a panel is wider or taller than its units, its children keep their size. If none of them can use the new room on that axis, they keep their places and stay centred. Otherwise each stays near the side it is on: a child in the left third keeps its distance from the left edge, one in the right third from the right edge, one in the middle from the middle (the same top to bottom). Texts take the new room on their width, a `body` on both; panels and shapes inside it grow; icons, figures and drawings keep their size. An icon stays square.

#### Words that do not fit

Sizes are as seen through the camera.

- A title or label in a panel too long for its box is drawn smaller, down to 70% of its box and never below 56 high; past that it is cut with "…" and the checks say so. A `badge` (or `"width": "hug"`) grows first.
- A `body` in a panel shows the lines that fit its box, then "…", and the checks say so. A `note`, `card` or `bar` (or `"height": "hug"`) grows first; its lines are those of the first picture that shows it.

#### A panel drawn small

A panel that is pinned (`pin`), or that moves into an aside from another area, is drawn small, whatever its type: one row 110 high with its first icon and its **whole first text**; its other children wait unseen. With a preset, the preset's icon and title come first. The row takes at most the room its area gives: a long first text is drawn smaller, then cut with "…". **Keep the first text to 1–3 words.** A panel whose first text is written with `"lines": 2`, or that has no text, keeps its full look.

#### Presets

<today's preset list, unchanged, with "Their children are named `<panel id>--<part>` …">

#### Checks of panels

- A label in a panel is at least 56 high; an icon on a panel at least 96 across (64 on a panel drawn small).
- Words cut with "…" and a `body` longer than its box are faults.
- Things placed wholly on a much larger dark panel lie on it; they do not overlap it.
````

- Tests: `apps/story/src/lib/server/__tests__/v3-guide.test.ts` (change), a new `describe('the Panels section (TM P8.11)')`:
  - `tableNames(section, 'Type')` equals `[...PANEL_TYPE_NAMES]`;
  - the section holds the texts:
    - `` `${Math.round(SHRINK_FLOOR * 100)}%` `` (0.7 × 100 is not exactly 70 in floating point);
    - `never below ${DESIGN_LIMITS.panelTextHeight} high`;
    - `at least ${DESIGN_LIMITS.iconSize} across (${DESIGN_LIMITS.compactIcon} on a panel drawn small)`;
    - `one row ${COMPACT_HEIGHT} high`;
    - `from ${SIZING_SHARE.least} to 1`;
  - the guide holds `least readable size is ${DESIGN_LIMITS.textHeight} high as seen (${DESIGN_LIMITS.smallTextHeight} in a footer)` and `a figure ${DESIGN_LIMITS.statHeight}`;
  - every JSON fence that is an element with `content.kind === 'panel'`:
    - placed alone in `center` of `main` in the minimal answer of `packages/story-core/src/__tests__/free-story.test.ts`, it assembles with `assembleFreeStory` (project not null) and gives no fault starting with `Panel "`;
    - its `sizing` reads without faults;
    - there are at least two such fences, one with `sizing`;
  - every `"sizing": { … }` in a table cell of the section, wrapped as `{ <cell> }`, reads without faults;
  - `"types": { … }` in the section parses;
  - the existing cases pass: the forbidden words (`compact`, `"nav"`, …), the fences that parse, the *Agenda* answer that compiles without faults (now with types), the known fields (`types` is a snapshot field). An assertion quoting a replaced sentence changes to the new one (named in the commit body).
- Docs: `P8-guide-audit.md`: a closing line `Settled by P8.11: the Panels section is built around panel types; open points answered in P8-panel-size.md D1.`
- Acceptance:
  - `pnpm check` passes.
  - Read the section once as the model would: every field, value and number is stated once; the types table comes first, `generic` last, and `sizing` after it.
  - `git diff --stat` touches only `core.md`, `v3-guide.test.ts` and the audit file.
- Commit: `docs(story): the v3 guide's Panels section, built on panel types (TM P8.11)`
- Parallel: yes (with P8.10)

### [x] P8.12 The panel-size fixture on `/lab/drift`

- Files:
  - `apps/story/frame-areas/fixtures/panel-sizes.json` (create). It has the format `{ id: 'tm-panel-sizes', segments, answer }`, one segment per picture, `scenes`, `beats` and `transitions` as in `long-texts.json`. Pictures:
    - p1 *Generic*: `header-main`; three `generic` panels 400 × 420 (icon and title) in a spread `row` of `main`, then the same three in p2 packed at the start;
    - p3 *Cards*: the same as `card`; p4 the same in a spread `column`;
    - p5 *Tiles and bars*: two `tile` panels with figures in a spread `row` (they keep their shape), and in p6 three `bar` panels 1500 × 160 in a column packed at the top;
    - p7 *Badge*: three `badge` panels (the long-text fixture's `team` with `type: 'badge'`) named "Audience", "Regional team leads", "Team leads in every region we serve today", in a spread `row` (they keep their shape and grow for their words);
    - p8 *Match*: two badges with `sizing: { match: 'teams' }`, "North" and "Regional team leads";
    - p9 *Note*: one `note` with the long words of `note-long`, alone;
    - p10 *Types*: p1's row with `types: { <the first>: 'tile' }`;
    - p11 and p12 *Drawn small*: three `card` panels as in `fa-launch-review` (its `chapter` template), in a spread `row`, then moved into a `nav-main` `nav` column, named "Audience", "Audience and partners", "Audience and partners in every region of the world".
  - `apps/story/src/components/panel-sizes-fixture.ts` (create): `export const PANEL_SIZES_FIXTURE: unknown = fixture;`.
  - `apps/story/src/components/lab/drift/long-texts.ts` (change):
    - `PANEL_SIZES_ID`, `PANEL_SIZES_LABEL = 'Panel sizes (fixture)'`;
    - `DriftFixtureId`, `DriftStoryId = FrameAreaId | DriftFixtureId`;
    - `isDriftFixture`, `fixtureSource(id)`, `fixtureStored(id)`; `longTextsSource` and `longTextsStored` stay as wrappers;
    - `driftLabel` names both.
  - `components/lab/drift/use-drift-source.ts` (change): `isDriftFixture`.
  - `components/lab/drift/DriftCheck.tsx` (change): a button *Run the panel-size fixture*.
- Tests: `apps/story/src/components/lab/drift/__tests__/panel-sizes.test.ts` (create, node; with the estimate and with `perCharMeasurer(0.507)`):
  - 12 segments;
  - p1: each generic panel is its cell; p2: their shapes;
  - p3 the cards fill the row's height; p4 the column's width;
  - p5 the tiles keep 480 × 270's shape; p6 the bars are the leaf's width;
  - p7: the first badge's own width, the second wider with its name whole, the third its cell's width with the cut fault;
  - p8: equal widths;
  - p9: no body-cut fault;
  - p10: the first panel keeps its shape, the other two fill;
  - p12: the three compact panels are 110 × unit high, the third's name is cut with the one-row sentence, and there is no "too small for their icons" fault;
  - `driftLabel('tm-panel-sizes')` → `Panel sizes (fixture)`.
  - `long-texts.test.ts`, `drift-check.test.ts` and `drift-check-run.test.ts` pass (a counted button list gets the new button).
- Docs: `docs/product-modules/story/text-and-fonts.md`, *Drift check*: the panel-size fixture, what each picture shows.
- Acceptance:
  - `pnpm check` passes.
  - Preview (`.claude/launch.json` config `story-3011`): `/lab/drift` → *Run the panel-size fixture* ends `Done`; no console errors. Stop the server.
- Commit: `test(story): a panel-size fixture on the drift page (TM P8.12)`
- Parallel: no

### [x] P8.13 Run it in the browser, record it, close the docs

- Run (port 3011, config `story-3011`, the Browser pane visible), and record in *Results*:
  1. The player, *Static-slide presets*, in *Measured here*, Inter, each of the 12 reference stories. For the four that change (*Agenda*, *Genetics*, *Keep the goal*, *Launch review*): the changed key frames against Context's table, numbers from the inspector. For the others: no visible change.
  2. The gallery's *Play* of the 10 drafts: the five that change (Context's table), each changed frame.
  3. *Launch review*: `audience` renamed "Audience and partners", then a 50-letter name. Expect a row 110 high, the name 56 seen and cut, one fault, the icon unchanged. The same in Lora.
  4. `/lab/drift`: both fixtures in Inter and Lora; the reports.
  5. The fixture's pictures p1 to p12, as D3 to D8 say.
- Files:
  - this phase file (change): *Results*, *Preview notes*, *Plan items for the lead*.
  - `docs/product-modules/story/text-and-fonts.md` (change):
    - a section *Panel types and size* after *Overflow*: the types table, the grid and flex default, `sizing`, `types` per picture, the children, growing with every measurer, the compact look in its cell, the checks' wording, a link to the guide;
    - *Code* table: `free/panel-types.ts`, `free/panel-size.ts`, `areas/panel-match.ts`, `compactPlacesIn`, `scripts/panel-types.ts`, `scripts/v3-drafts.ts`;
    - `US-TF-006: A panel's size follows its type — Done` ("Every panel names its type; the type and its area decide its size; `sizing` overrides it; a long name is cut, never shrinks its panel below readable"). The module stays `InProgress` (P9).
  - `docs/product-modules/story/frame-areas/README.md` (change):
    - a paragraph *Panel types* after *The compact look*;
    - *Sizes shared by kind*: "items of one template" → "panels with equal units that keep their shape";
    - *Fields a free answer may write*: `types`.
  - `docs/product-modules/story/frame-areas/terms.md` (change):
    - *Arrangements*: "keeps the elements' proportions unless `fit: "fill"`" → "… unless `fit: "fill"`; a panel sizes by its type";
    - *Looks*, compact: "at most its cell";
    - the reviewed names: `type` and the six types, `sizing`, `hug`, `match`, `types`.
  - `docs/technical-architecture/adr-008-frame-areas.md` (change): one line under its consequences: "TM P8: every panel has a type, which with its area decides its size (the CSS grid and flex model); the compact look takes at most its cell (text-and-fonts.md *Panel types and size*)."
  - `AGENTS.md` (change), feature map row *Story text and fonts*: code `free/panel-types.ts`, `free/panel-size.ts`, `areas/panel-match.ts`, `scripts/panel-types.ts`, `scripts/v3-drafts.ts`, `frame-areas/fixtures/panel-sizes.json`; tests of P8.
  - `docs/product-modules/story/roadmap.md` (change): the TM row: "P8 panel types and size rules", next P9.
- Tests: none new; `pnpm check` passes.
- Acceptance: the results are recorded with numbers; each finding is fixed in a commit of this step (named in *Results*) or listed under *Plan items for the lead*.
- Commit: `docs(story): panel types and size rules, results (TM P8.13)`
- Parallel: no

## Results

<!-- P8.13 -->

Run on 2026-12-19, dev server of the worktree (`pnpm exec next dev --port 3011` in `apps/story`), on `365283d`. Boxes are read from the stage (`data-element-id`), in design pixels of the 1920 × 1080 frame. Screenshots (not committed) in `C:/Users/evgen/AppData/Local/Temp/claude/s/217569566906/scratchpad/p8/`.

1. **The player, *Static-slide presets*, *Measured here*, Inter.** The changed key frames match Context's table:

   | Story | Key frame | Measured | Context |
   |---|---|---|---|
   | *Agenda* | p1 | 3 bars 1760 × 230; icons 161 square at the left; `results--name` 558 wide | 1760 × 230; 541 → 558 |
   | *Zoom into Genetics* | p1 | 4 cards 404 × 770; icons 161.6 square, centred | 404 × 770 |
   | *Zoom into Genetics* | p3 (camera ×2) | 4 bars 645 × 87.3 seen (1290 × 175 at unit 1); the four compact panels 55 seen (110) | 1290 × 175 |
   | *Goal stays visible* | p2 | 3 cards 555 × 620, *Stored* the same | 555 × 620 |
   | *Launch review* | p1 | 3 cards 555 × 770; `audience--icon` 265, 453, 184.9 square; `audience--name` 103, 673 | the same |

   Screenshots: `agenda-p1-measured.jpg`, `genetics-p1-measured.jpg`, `genetics-p3-measured.jpg`, `keep-goal-p2-measured.jpg`, `keep-goal-p2-stored.jpg`, `launch-review-p1-measured.jpg`.
2. **The gallery's *Play*, *Measured here*, Inter**: *Genetics* (Opus) p1 4 cards 410 × 770, p3 4 bars 1204 × 174.5; *Keep the goal* (Sol) p3 to p5 cards 555 × 377; *Old and new* (Opus) 6 bars 860 × 190.7. Each as Context's table. `gallery-genetics-opus-p3-measured.jpg`.
3. **The *Launch review* trigger** (P7 *Texts* editor, `audience` renamed): "Audience and partners" in Inter: `audience` 378.4 × 110 in `nav` in every picture where it is drawn small, icon 78, `audience--name` 56 high and cut; the faults are one cut fault per picture (*Audience*, *Message*, *Ask*) with the one-row advice, nothing "too small"; the edit laid out in 11.4 ms. In Lora the same boxes and faults (needs 317 against 326 in Inter). The 50-letter name `Audience, partners and team leads in every region!`: the same boxes in Inter and Lora; it is also cut in *Three parts*, where the card cannot hold 50 letters (the panel advice). `launch-review-audience-and-partners-inter.jpg`, `launch-review-50-letters-lora.jpg`. The edits were discarded with *Discard all edits*; `localStorage` holds no text edits.
4. **`/lab/drift`**:
   - the twelve stories: Inter and Lora, 0 overflow in both layouts, 0 checks, no faults of the measured layout; text boxes changed between the stored and the measured layout 15 of 343 (Inter), 17 of 343 (Lora): *Genetics*, *Launch review* and *Goal stays visible*, whose labels the real font shrinks less or more;
   - the panel-size fixture: Inter 4 of 44 boxes changed, 3 checks, 4 overflowing texts in each layout (`badge-3--name`, `chapter-3--name` twice, `chapter-2--name`), the same in Lora; `drift-panel-sizes-inter.jpg`;
   - the long-text fixture: Inter and Lora, 3 overflowing texts in each layout (`east--name`, `title-cut`, `note-long--words`), the cut body back with its fault; its other faults below.
5. **The panel-size fixture, p1 to p12** (the estimate, from the test's assembly; `panel-sizes.test.ts` checks each with the estimate and 0.507 em per letter; in the browser the drift check finds 4 of 44 text boxes changed and no panel overflow): generic panels 554.7 × 770 in the spread row and 554.7 × 665.6 packed; cards 554.7 × 770 in the row, 1760 × 240.7 in the column; tiles 856 × 481.5; bars 1760 wide; badges 552, 587.4 (its name whole) and 1760 (cut); matched badges both 932.2 × 365; the note 1232 × 521 (its shape 493 high), body whole; p10's tile keeps 554.7 × 665.6 while the other two fill; p12's three panels 110 high, the long names cut with the one-row advice, no icon fault.

No console errors on any page. The Browser pane could not be brought to the front from this session (`show_pane`: the session is open in no window); no timings were taken in this run, so it does not matter for the numbers.

No finding needed a fix in this step.

## Preview notes

<!-- P8.12, P8.13 -->

- **P8.12** (dev server of this worktree, `pnpm exec next dev --port 3011` in `apps/story`): `/lab/drift` → *Run the panel-size fixture* ends `Done`, Inter, 12 stills, 46 texts, 4 of 44 boxes changed between the stored and the measured layout, no console errors. The texts cut in both layouts are the ones meant to be: `badge-3--name` (p7), `chapter-3--name` (p11, p12) and `chapter-2--name` (p12).

## Plan items for the lead

<!-- P8.13 -->

- **The cut advice on a badge** says `or give the panel "sizing": { "width": "hug" } (or the type "badge")` also when the panel is already a badge that grew to its cell (panel-size fixture p7). A badge at its cell can only get a larger cell or fewer words; the sentence could leave out the type when the panel already grows on width.
- **The long-text fixture's faults**: with `note-long` a tile, picture *Cut* has, besides its cut faults, "the bottom 33% of the frame is empty" (both panels keep their shape in a 770-high row); picture *Body* has "the bottom 38% of the frame is empty" and the fixture "2 moves pass through an empty view", in Inter and Lora. The fixture exists to show cut texts; these faults are noise on the drift page's report. Not changed here.
- **For the storyboard plan (SB), with review nit N8**: `apps/story/mixed/v3/key-frames.md` line 176 still lists "a panel keeps its shape between neighbouring frames" among the checks. Panels are no longer checked for their shape (D4), so the sentence is stale; the SB plan owns that guide, so P8 leaves it (N7).
- **US-TF-006**: the phase file names the user story US-TF-006; the lead's brief said US-TF-005 if none exists, but US-TF-005 is the aspect-ratio story (P9). The P8 story is US-TF-006, `Done`.

## Risks and edge cases

- **Other producers of spec v3 answers must write `type`.** These are the storyboard studio (`key-frames/assemble.ts` uses `assembleFreeStory`) and any prompt other than `mixed/v3/core.md` that teaches panels. From P8.7 on, their answers without types fail with the missing-type fault. The lead checks the storyboard plan's prompts before P8.7 merges.
- **The type table is a first set.** A model may force a panel into the wrong type (a number in a `card`). The guide's "use it for" column and `generic` are the guard, and a row can be added without new code paths.
- **Children map by thirds, not by layout.** A design that needs its children laid out again needs the panel's `arrange` and P9's reflow.
- **Centred children in a tall card** leave equal paper above and below. Measured on the stored cards this is the look of today with taller paper. If the owner wants the content at the top instead, it is one rule in `spreadPlaces`.
- **Growing on height and the resting box.** The first picture that *places* the panel decides; the stage takes a body's resting box at the first picture where it is *seen*. They differ only when the panel enters at opacity 0 in a picture of another scale.
- **`types` changes sizing, not paper.** A `card` drawn as a `note` keeps dark paper.
- **Mixed mode reads a missing type as `generic`.** Old mixed answers (not stored) would lay out with the grid and flex default; the six box demos are unchanged (measured).
- **Faults stop the answer**: a missing or unknown type, a bad `sizing` or `types`. The model gets them back and answers again.
- **The compact cap with a real measurer**: no stored compact name reaches its cell up to 0.62 em per letter; P8.13 run 1 checks Inter and Lora.

## Lead decisions (2026-12-19)

- The phase file, its 14 deviations and the 8 golden lines it names (P8.3: 1, P8.4: 7) are approved; the product owner said stored data is not a constraint. Any golden line beyond those named stops the step.
- The storyboard studio (`key-frames/assemble.ts`, plan SB, worked on in parallel) is a producer of spec v3 answers whose guide this plan does not own. In P8.7 it reads a missing `type` as `generic`, like mixed mode, so its prompts and fixtures keep working; the SB plan adopts types on its own. Its fixtures may get types if a test needs them.
- Default papers per type and centred children in a filled card stay as designed; the product owner is told and may change them later.

On the review (2026-12-19):

- **X1, fit-content** (product owner, 2026-12-19, "Grow longer"): a panel that grows with its content (`hug` on an axis: a badge on its width, a note on its height) in an `auto` track grows **longer** on that axis. The track gives it the room its words ask for, and the panel takes its scale from that grown size, so its letters keep their size and its name or body fits; it is never scaled up as a whole. It stops at its cell only when the track is not `auto`. This replaces P8.5's rule that a badge "stops at its cell and is cut" in `auto` tracks (deviation 5 holds for tracks that are not `auto`).
- **X2** (lead): the height a panel's bodies ask for is decided by the first **key** picture that places it, not the first written one ("key frames decide", P6). An interim picture before it takes the key's height, as `floorScales` does for labels.
- **X3** (lead): the guide says how to fill a column with panels (leave `align` out; `"sizing": { "height": "fill" }` for a `card`, `bar` or `note`), with a small example.
- **Plan item 2** (lead): the long-text fixture's extra faults predate P8; documented as expected in `text-and-fonts.md`, the fixture unchanged.

On the P8.5 to P8.9 report:

- **P8.12 p7** (a badge that grows for its name): use a spread `column` of `main`, as in P8.5's test. A badge in a spread row of three already fills its cell.
- **The long-text fixture**: `note-long` gets the type `tile`, so the fixture again shows P6's cut body with its fault (it exists to show cut text). The cut-body assertion in `long-texts.test.ts` comes back; the test's other P8 edits stay. The panel-size fixture (P8.12) shows a note that grows for its body.
- **Live v3 model runs fail on missing types between P8.7 and P8.11.** Accepted: all of P8 ships in one pull request, so no released state has it. P8.11 makes the guide teach types; after it, every panel in the guide's examples has a type, and `v3-guide.test.ts` compiles the guide's examples with types required.

## Deviations from the master plan

1. **Panel types** (owner, 2026-12-19): a required `type` from a table of six. The master plan's "defaults by role" becomes "defaults by type"; roles keep only the compact look.
2. **The default is the grid and flex model** (owner): fill in spread rows, columns and grids; keep the shape when packed, centred or alone. It replaces the master plan's "`fill` default".
3. **Stored stories change** (owner: "existing data is not important"):
   - the 21 v3 answers get types by script;
   - 10 of 22 stored projects are regenerated (Context's table);
   - 8 golden lines change, by hand, with the lead's approval in P8.3 and P8.4.

   The master plan said "stored answers unchanged under the defaults".
4. **No keyword `fixed`**: a share is a number from 0.1 to 1 of the **cell**. `sizing` has `"shape"` to keep a type from filling.
5. **`hug` stops at the cell**, with no maximum field. It grows one-line labels on width and bodies on height (`badge`; `card`, `bar`, `note`; or `"hug"`).
6. **`match` applies to any panel**, within one picture's `contents`.
7. **Children never stretch** (D4), for every panel and every placer, and panels leave the shape check. This also changes the planning board, the org-chart draft and the results draft by under 1 px.
8. **`fit` no longer applies to panels.** It stays for shapes and pictures.
9. **A type per picture** is the snapshot field `types`; it changes sizing only, not paper.
10. **Mixed mode reads a missing type as `generic`**; spec v3 requires it.
11. **The drafts are migrated** (types added by script, gallery projects regenerated by a new `scripts/v3-drafts.ts`), not kept as untyped history. Untyped, the browser's measured layout and `v3-story.test.ts` would fail on them.
12. **Thirteen steps instead of four**:
    - master P8.1 → P8.1 to P8.5 and P8.7, P8.8;
    - master P8.2 → P8.6, P8.9, P8.10;
    - master P8.3 → P8.11;
    - master P8.4 → P8.12 (a fixture of its own), P8.13.
13. **Look by type is the default paper only.** A badge drawn as a pill (`corners`) is possible as a later row value. It would change the look of the food-bank draft's year tags, so it is not done here.
14. **Fault wording**: "compact panels" → "panels drawn small" (the guide does not teach "compact"); "type size" → "letter size" (the word `type` now names panel types). Every other message keeps its first sentence and gains advice.

### In the steps

Approved by the lead:

- **P8.2**: 20 answer files get types, not 21 (the count in the step was one too many).
- **P8.2**: the script inserts `"type"` as one line next to `"kind": "panel"`; it does not re-print the files.
- **P8.4**: `apps/story/src/components/lab/drift/__tests__/long-texts.test.ts` was edited (named in the P8.4 commit).

Recorded by the implementer:

- **P8.5**, the test "three badges in a spread `row` of `main` 1760 wide": in a spread row of three, a 480 × 200 badge's shape already spans its cell (560 × 233 of 560 × 920), so it cannot grow. The test uses a spread `column` of `main` (cells 1760 × 280), where the first badge keeps its shape (672 wide), the second grows to hold its name, and the third, with a longer name (`Team leads in every region we serve today, and the partners who work with each of them`), stops at its cell's width with the cut fault. **P8.12 p7** has the same row of three and the same problem; it is for the lead to decide there.
- **P8.5**, the test "an `auto` row holding a growing badge is higher than without": a wider panel never needs more height in a row (its need across scales it down), so the test checks the axis that grows: an `auto` **column** (`columns: ["auto", "1fr"]`) holding a growing badge is wider than with a `tile`.
- **P8.5**: a panel resized by a match is left out of G10 (`sharedPackedSizes`), as a panel its plan stretches is (D3).
- **P8.6**, an existing test edited: `apps/story/src/components/lab/drift/__tests__/long-texts.test.ts` asserted the body-cut fault of the fixture's `note-long`. That panel is a `note` (P8.2) in a spread row, so it now grows to hold its body and the fault is gone, as D5 says. The assertion now checks that `note-long--words` has no fault and that `note-long` is taller than `note-short`. The fixture no longer shows a cut body in a panel; giving `note-long` the type `tile` would bring it back (for the lead). Context's "no stored panel grows" held for the 22 projects, not for this fixture.
- **P8.6**, the test "alone in `center` of `main`": in the whole of `main` (s0 = 1.76) the fixture's long words fit the body's box, so nothing grows. The test places the note in `center` with `size: 0.6` (a cell 1056 × 552), where it must grow. A test of the free picture's `arrange` path is added.
- **P8.6**: the steps of a `reveal` keep the height their whole picture decided (`decidedPlans`), in areas and in a free picture.
- **P8.7** (lead decision): `assembleFreeStory` takes `requirePanelTypes` (default true); `assembleKeyFrames` passes false, so the storyboard studio reads a missing type as `generic`, its guide, prompts, `KEY_FRAMES_FIXTURES` and tests unchanged. A test assembles the parcel fixture with an untyped panel.
- **P8.7**, two `apps/story` edits the step did not name, so that `pnpm check` passes: the guide's worked *Agenda* answer (`mixed/v3/core.md`) gets `"type": "bar"` on its `topic` template, the value P8.11 gives it (`v3-guide.test.ts` compiles that answer with `assembleFreeStory`); `v3-story.test.ts`'s icon test gets `type: 'card'` on its panel. The rest of the guide stays for P8.11. Until P8.11, model runs on the v3 guide (`v3-agent`, `v3-run`, the studio's v3 mode) get the missing-type fault for every panel the model writes without a type.
- **P8.7**, the callers of `assembleFreeStory` and `expandFreeScene` in `apps/story`: types required in `lib/server/v3-story.ts` (`checkV3Answer`: the v3-agent route, `storyboard-run.ts` in v3 mode, `v3-run`, `scripts/v3-drafts.ts`), `lib/server/frame-areas.ts` (the hand answers: `api/frame-areas`, `scripts/frame-areas.ts`), `lib/measure/measured-layout.ts` (*Measured here* in the player and the gallery's *Play*, fed only hand answers and the drafts), `components/lab/drift/long-texts.ts`; not required in `lib/server/key-frames-story.ts` (`assembleKeyFrames`: the key-frames APIs and the studio's key-frames mode) and `lib/server/mixed-story.ts` (`assembleFreeScene`). No file in `apps/story` calls `expandFreeScene`.
- **P8.8**: `types` that is not an object gets a third fault, `Snapshot "<id>": "types" is an object such as { "audience": "bar" }.`; D7 names only the other two.
- **P8.8**: `apps/story/src/lib/__tests__/frame-layout-panels.test.ts` is created here with the `types` line's cases; P8.10 adds its `type` and `sizing` cases to it.
- **P8.8**: the per-picture plans live in `free/helpers.ts` (`picturePlans`, `keepDecided`, a `PanelChain` beside the `Chain`) and `free/panel-size.ts` (`typedPlans`); `readPictureTypes` is in `free/panel-types.ts`. `expandFreeScene` is 60 lines (56 before P8).
- **P8.9**: the 50-letter name of the test is `Audience, partners and team leads in every region!`. The test of a cell lower than 110 × unit passes on base too (there the panel was scaled into the cell, which gives the same height and icon); it pins that D8 keeps it. The `Launch review` cases fail on base, at 77.3 high (39.3 for 50 letters).
- **P8.10**: a cut text's advice is chosen by its parent: the panel sentence when one of the cut texts lies on a panel of the answer (`ExpandedScene.panels`, passed to `designFaults`), the one-row sentence when one lies on a panel drawn small in that picture. A line lists every cut text of a picture, so it may carry both. `bodyCutFaults` and `stillFaults` take the same `panels` (default none) for the body sentence.
- **P8.10**, an existing test edited that the step did not name: `areas-compact-cell.test.ts` (P8.9) pins "compact panels too small for their icons"; it now reads "panels drawn small". The tests named in the step that pin no changed message (`areas-overflow`, `measure-seam`, `measured-room`, `long-texts`, `v3-report`) are unchanged.
- **P8.11**: the heading `#### Checks of panels` is `#### Panel checks`. The first contains `## Checks`, which `v3-guide.test.ts` and `key-frames-guide.test.ts` (the SB guide laid over `core.md`) find with `indexOf` as the guide's last section; the rename keeps both unchanged.
- **P8.11**: the templates example (`task`) also gets `"type": "card"`, and the prose of the `chapter` example says it is a `card`, so every panel the guide shows has a type (lead decision 3). A test checks that every `"kind": "panel"` in the guide is followed by a type of the table.
- **P8.12**, the fixture differs from the step's sketch where the step's numbers do not hold: (1) p7 badges in a spread `column` (lead decision 1), the third named `Team leads in every region we serve today, and the partners who work with each of them across the world`: with the step's name, or P8.5's, it shrinks and fits in the cells of `header-main` (230 high), so it is never cut; (2) the generic and card panels are 400 × 480 (icon 200, name box 120 high), so the packed row of p2 leaves no empty-band fault and the cards in a column (p4, gap 24) keep labels and icons above their least sizes; (3) p9's note is 1000 × 400 in `center` with `size: 0.7`: alone in the whole of `main` it needs no growth (P8.6), and at 1000 × 300 it leaves an empty-band fault; it grows from 1232 × 493 to 1232 × 521; (4) p8's badges use a template `match-tag` with `"sizing": { "match": "teams" }`; (5) `t3` and `t11` have `stagger: true`, so the row-to-column moves do not cross; (6) the fixture is written by hand as JSON (884 lines, indent 2). A test file of its own, `panel-sizes-button.test.ts`, checks the new button; `drift-check.test.ts` and `drift-check-run.test.ts` are unchanged.
- **P8.12**, the long-text fixture (lead decision 2): `note-long` is an element of its own with `type: "tile"` (a template's content cannot be overridden per element), its child named `note-long--words` as before; `panel-type-table.ts` lists it, `migration.md` notes it, and `long-texts.test.ts` asserts the cut body again (its other P8 edits stay).

## Review

<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

### Review round 1 (2026-12-19), fixed in P8.fix

Five blocking findings fixed, X1 decided by the product owner, X2 and X3 by the lead, the nits fixed.

- **B1, children stretched mid-move.** `blendNested` (`nesting.ts`): a child of a panel's paper (a plate, or a group with no layout) that keeps its length (`keepsLength`, `child-stretch.ts`) and has one shape at both ends rides the panel by its relative centre and blends its world size while the panel changes its shape. *Launch review* p1 → p2: `audience--icon` was 117 × 196 at t = 5.49; every icon now stays square (`panel-review-fix.test.ts`, fails on 74e0173). The boxes of the `group` verb (with a layout) keep the relative blend (`box-pictures.test.ts` unchanged).
- **B2, advice that cannot work.** "Labels too small" no longer offers a type or `sizing`. A cut label offers `hug` or `badge` only on a panel whose box in that picture is narrower than its cell and that does not grow on width (`roomToGrow`, `ExpandedScene.room`, `freeFaults(…, room)`); otherwise: "Its panel cannot grow wider in its place: give it a larger cell (a larger area, fewer panels beside it), or say it in fewer words." A cut body likewise on height. The type names come from `PANEL_TYPES` (`growingTypes`). Tests in `panel-faults.test.ts`: a card in a spread row, a badge grown to its cell, the 50-letter *Launch review* name, a note grown to its `auto` row's limit.
- **B3, `"width": "hug"` bare.** The guide writes `"sizing": { "width": "hug" }`; a panel `width` or `height` written but not a positive number is the fault `Panel "<id>": "width" is its units, a number; to let it grow write "sizing": { "width": "hug" }.` (and for height).
- **B4, a body panel in an `auto` track.** The picture that decides a body's height is laid out again with it (`measuredPicture`), so the `auto` track gives it room there as in every later picture; with X1 two equal pictures give equal boxes.
- **B5, a type change dropped the decided height.** `decidedPlans` keeps a decided height as the panel's least height whatever its type (`withLeastHeight`): a note drawn as a `tile` stays 1056 × 468, its body whole.
- **X1** in `plannedBox` (`scaleBase`): a panel that grows on an axis whose track is `auto` (`ResolvedArea.auto`, `ArrangeSpec.auto`) takes its scale from its hugged size. `panel-hug.test.ts`: the badge in an `auto` column now holds its name, no cut fault.
- **X2** in `expandFreeScene` (`expandSnapshots`): key pictures decide; when an interim picture placed a panel first, the pictures are expanded once more with the decided heights.
- **X3** in the guide, *Filling a column*.
- **Nits**: N1 `expandFreeScene` 40 lines (`expandSnapshots`, `expandedSnapshots`); N3 the guide's *Use it for* and *Its paper* columns tested against `PANEL_TYPES` (the `use` strings are the guide's words); N4 the guide says "cell" throughout, `align: center` is packed, G10 covers `center`, `match` only among panels `contents` places; N5 a circle keeps its length (`stretchAxes`); N6 the guide's "lie on it" line under *Panel checks* removed, "make it a child" kept; N7 the stale sentence removed from `mixed/l0/core.md` (for `key-frames.md`, see *Plan items for the lead*); N9 the `types` paper test also checks the note's size; N10 `picturePlans` returns the next types; N11 the inspector's default paper is the type's; N12 a text on any panel is checked against 56.

Checked against 74e0173 in Node (estimate and `perCharMeasurer(0.507)`, every picture of the 12 hand answers, the 10 drafts and both fixtures): no box changes in any story; no fault added or lost in the 22 stored stories (N12 adds none); in the two fixtures only the advice of three cut faults changes (`east--name`, `badge-3--name`, `chapter-3--name`: a larger cell instead of `hug`) and the body advice lists the types as `"card", "bar" and "note"`. No stored project and no golden line changes.

### Review round 2 (2026-12-19), fixed in P8.fix2

Five blocking findings and the nits of the re-review, each checked with the review's scripts (`p8rr/`) against e0021cf and 74e0173.

- **1, titles swelled mid-move** (`nesting.ts` `keptSize`). A child of a panel keeps its length per axis where `stretchAxes` says so (an icon on both, a text that is not a body on its height): its length there blends between its two ends on its **panel's** clock, and its centre rides the relative box. Under a panel anchored to the view the lengths blend where they are seen (`toView` / `fromView` with the move's cameras), as the panel does; a first try that blended world lengths let *Goal stays visible*'s goal icon outgrow its view-anchored panel mid-zoom (70.7 in a 91.7 panel) and added a motion crossing fault. The P8.fix condition "the panel changes its shape and the child keeps its own" is gone. Measured: *Launch review* p1 → p2 `audience--name` 104 → 66, peak 104 (was 162.9); `keptChildren` heights of all 132 stored projects stay within their two ends at 41 samples per move (3 projects broke it on e0021cf: *Genetics*, *Keep the goal*, *Launch review*). Mid-move boxes change in 6 of the 132 projects against e0021cf: the hand *Genetics* (worst 28.6, `genetics--name`), *Keep the goal* (61.9, `goal--icon` p1 → p2: it now keeps its share of its panel, 224.7 in a 323.9 panel where it was 162.9), *Launch review* (56.2), *Planning board* (0.1), the Sol draft of *Quarterly results* (102.3: `revenue--figure` was wider than its panel mid-move, 612 in 585; now 527) and the Opus draft of *Genetics* (14.5). `box-pictures.test.ts` unchanged. `keepsLength` is no longer used and is removed.
- **2, cut-label advice** (`design-faults.ts`). A label's letters follow its panel, so a larger cell or box of the same shape scales the width it needs and its room together. For a panel that cannot grow wider: "…and a larger cell scales its letters with it: in the panel's units, lower the text's box or widen it, or say it in fewer words." A cell is named only for a panel whose box is wider for its height than its units (its width follows its cell): "give the panel a wider cell of the same height". `PanelRoom` gains `cell` (panels placed in a cell) and `wide`; `ExpandedScene.room` stores them (`StoredRoom`). `BODY_IN_FULL_PANEL` unchanged.
- **3, X1 with two growing panels and `match`** (`free/arrange.ts` `entryScale`, `free/panel-size.ts` `ownScale`, `plannedBox`'s `most`). In an `auto` track the panels of one entry take one scale, the smallest any of them takes alone in its cell: the scale the track was sized at, held by the panel whose words set it. `match` applies after. Two badges ("North", "Regional team leads in the north") in an `auto` column, spread or packed, with and without `match`, estimate and 0.507: names one height (90), no cut; with `match` both 791.6 × 200 (was 791.6 × 329.8 with `b-name` cut).
- **4, X1 in a capped `auto` row** (`scaleBase`). The hugged base is used only when the cell holds the hugged length on the growing axis at the scale its other axis gives, at most the unit the track's needs were measured at (`AutoTrack.unit`, passed from `areas/contents.ts`); otherwise the plain rule, its growth capped at the cell. The note in an `auto` row capped at 440: 1466.7 × 440, body 1349 wide, 3 lines of 4, no fault (was 946 × 440 and cut). An `auto` row that holds the grown note still makes it longer on height only (1000 wide). Tests fixed: `panel-faults.test.ts` (the body cut in a capped row now uses twice the words) and `panel-review-fix.test.ts` (the `auto` row note).
- **5, the guide's packing sentence** (`mixed/v3/core.md`, *Filling a column*): packing changes only where panels sit; a column cuts its height into one cell per panel, so a growing list makes its panels smaller either way (`packed.mts`: `s1` 187.7 → 162.5 → 122 → 95 high with `align: start`; `x3.mts` unchanged).
- **Nits**:
  - X2: a seeded height reaches only the interim pictures before the key picture that decides it (`withSeed`); an earlier key picture keeps its own size (`x2.mts` B: p1 as a `tile` 1056 × 316.8, as without the interim picture; it was 1056 × 468.4). The second run happens only when a key picture made a panel an interim picture measured first taller than its units and than the interim one did (`isEarlyGrowth`).
  - Panels placed by their own box get "a box", never "a cell": a cut label "give the panel a box wider for its height", a cut body "give it a larger box" (`still-faults.ts` `BODY_IN_OWN_BOX`).
  - The guide: a circle keeps its length; the `note` row keeps its own shape in `center`, alone or packed; a decided height is kept in the panel's units, still no larger than its cell; the `hug` row and *Words that do not fit* say that an `auto` track grows at most to half its area, that panels placed together there share one letter size, and that a track that cannot grow far enough leaves the panel at its units' scale, growing up to the cell.
  - B3: `Panel "<id>": "width" is its units, a positive number; …`, only when types are required (spec v3). Mixed mode (and the studio's key frames, which also read a missing type as `generic`) reads such a value as the preset's size, as before P8.
  - `text-and-fonts.md`: the X1 limits, the mid-move rule and the advice corrected. Root `AGENTS.md`: `child-stretch.ts` in the *Story text and fonts* row.

Checked in Node (estimate and `perCharMeasurer(0.507)`, the 12 hand answers, the 10 drafts and both fixtures): every assembled project is identical to e0021cf's and to 74e0173's, so the stored key pictures are unchanged; no fault is added or lost in the 22 stories; in the two fixtures only the advice of three cut labels changes (`east--name`, `badge-3--name` with the wider-cell sentence, `chapter-3--name`). The golden test passes unchanged; no line was edited. Assembly of the 12 reference stories: 66.4 to 69.2 ms in all with the estimate (e0021cf 68.6), 58.3 to 61.9 ms with 0.507 (59.0); the largest is *Planning board*, 19.3 to 20.8 ms.

The known limit of this round (the shared scale per entry let a short panel alone in another leaf of the `auto` track take more than the unit) is resolved in round 3 by the cap at the unit.

### Review round 3 (2026-12-19), fixed in P8.fix3

One blocking finding and the nits of the final review, approved by the product owner as a small last fix; each checked with the review's scripts (`p8rr/`, `p8rr/fix3/`) against 79c262d.

- **B1, the guide's packing sentence** (`mixed/v3/core.md`, *Filling a column*): "Packing changes where the panels sit, and for `generic`, `card` and `note` their width (their own shape instead of the cell's width); it never gives them more height", and a list that grows "may" make its panels smaller. A packed list keeps each panel "its own shape" (was "height"), and a new sentence says that `fill` does not undo packing: with `"align": "start"` the panels stay packed at the top (`packsize.mts`: a `card`, `note` or `generic` with `"height": "fill"` and `start` stays 672 × 280, spread 1760 × 280; a `bar` 1760 × 280 either way).
- **Item 3 / N4 / N5, the `auto` track's unit caps a fit-content panel** (`free/panel-size.ts` `fitContentBase`, `baseAndScale`, `fitContentScale`; `free/arrange.ts` `entryScale`). A panel on its grown base takes at most `auto.unit`, in `plannedBox` and `plannedBoxWithBodies`; `entryScale` takes the smallest scale over the fit-content panels of the entry only, and gives it only to them. A panel that does not grow in the track is as large as its cell allows again: `tiles-auto.mts` tile 533.3 × 300 in a 300-high `auto` row (was 480 × 270, held by the other tile). `twoleaves.mts`: "North" 480 × 200, name 90, in each of the three layouts (two leaves was 791.6 × 329.8, name 148.4); `match.mts` and `autocol.mts` unchanged. The guide's `hug` row: the panel's letters stay at most the size its units give them on screen (one unit, one pixel), so panels that grow there share one letter size unless a cell is too small for one. Tests in `panel-review-fix.test.ts`.
- **N1, X2's trigger** (`isEarlyGrowth`): the second run happens only when the key picture made the panel taller than the interim picture did (`>`; was `!==`), as its comment says. `x2b.mts` D (interim narrow, key wide): the interim picture keeps its own height (units 522.7, 5 of 6 lines; was seeded with the key's 323, 2 of 6); E unchanged; `x2.mts` A to C unchanged.
- **N2**: the cut-label advice says "a larger cell of the same shape scales its letters with it" (`CUT_IN_FULL_PANEL`, `CUT_IN_WIDE_CELL`); `wide` stays the box's shape against its units, as `cards-ratio.mts` shows a wider cell helps only then (three and two cards 2.50 need/room, one wide card 1.70; a cell of the same shape, 860 × 440 against the frame, 1.66).
- **N3**: a panel a diagram places gets its own sentence (`CUT_IN_DIAGRAM`, `PanelRoom.diagram`): "Its panel is placed by its diagram, which sets its box in the shape of its units: in the panel's units, lower the text's box or widen it, or say it in fewer words." Deviation from the review's wording: no "larger diagram", as a diagram's items stop at their units (`diag.mts`: a timeline or cycle in the whole frame or half of it, 2.50 need/room; only a timeline squeezed below its units, 3.57, gains from more room). A panel whose box `states` writes over its cell gets the advice of its own box, from the box it ends with (`pictureRoom` in `areas/picture.ts` drops it from the cells and the diagram).
- **N7**: a text on a panel gets only its panel's sentence, never the generic "Make its box that wide…" (`CUT_OUTSIDE_PANEL`, only for a cut text on no panel); `CUT_IN_PANEL` now says "On a panel, the text's box is in the panel's units: widen it or lower it there, … or say it in fewer words."
- **N8**: `PanelRoom`, `NO_ROOM`, `StoredRoom`, `storedRoom`, `readRoom`, `joinedRoom`, `roomToGrow` moved to `free/panel-room.ts`; `packages/story-core/AGENTS.md` and `text-and-fonts.md` updated.
- **N9**: `v3-guide.test.ts` ties the guide's "up to half its area" to `AUTO_MOST` (exported from story-core).
- **N6**: of the 57 story scripts in `apps/story/scripts/`, only the `place` verb demo (`place-layouts.script.json`) moves differently from 74e0173, mid-move only (`scripts-blast.mts`, 272 sampled boxes, the children of its panels riding the kept-size blend of `nesting.ts`, P8.fix2): its `back-title` no longer overshoots its two ends. Against 79c262d no script changes.

Checked in Node (estimate and `perCharMeasurer(0.507)`, the 12 hand answers, the 10 drafts and both fixtures): all 48 assembled projects are identical to 79c262d's, so the stored key pictures are unchanged; no fault is added or lost. Only advice wording changes, in the two fixtures: `east--name` and `chapter-3--name` (a larger cell "of the same shape", without the generic sentence), `badge-3--name` (likewise, with the wider-cell sentence), and *Drawn small*'s `chapter-2--name`, `chapter-3--name` (the compact sentence alone). The golden test passes unchanged. Assembly of the 12 reference stories: 68.6 to 70.1 ms with the estimate (79c262d 70.2 to 71.9), 59.1 to 61.7 ms with 0.507 (60.4 to 61.0); the largest is *Planning board*, 19.6 to 22.4 ms.
