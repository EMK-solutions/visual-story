# P3 — Areas engine

Master plan: [master-plan.md](./master-plan.md) · Status: in review

## Context

[Frame areas](../../frame-areas/README.md) ([ADR-008](../../../../technical-architecture/adr-008-frame-areas.md), [terms](../../frame-areas/terms.md)) let a picture split its view into named areas, nested up to 3 levels, each with a role. A leaf area holds an arrangement or free boxes. This phase builds the engine part in `packages/story-core/src/areas/` and lets a free scene (`free/helpers.ts`, `free/assemble.ts`) hold pictures with areas. The player is not touched: it reads boxes, and the resolved area tree is stored on the new optional `Snapshot.areas`, which it ignores.

Not in this phase: diagrams, `walkthrough`/`pin`/`dim`, `Element.anchor: "view"`, the compact look and the lit `nav` entry (P5); reference stories and a player section (P4); the guide, route and model runs (P6). The role registry already holds the facts those phases use, so they read one table.

Rules to follow: [root AGENTS.md](../../../../../AGENTS.md) (coding standards: no `any`, immutable updates, files ≤ 400 lines here, functions < 50 lines, no magic values; testing; git), [packages/story-core/AGENTS.md](../../../../../packages/story-core/AGENTS.md) (framework-free, no Node APIs in `src/`, no deck imports, pure functions, public API only through `src/index.ts`, tests in `src/__tests__/*.test.ts` importing modules by relative path). Spec v2 (`verbs/place*.ts`, `layouts/`, `layout.ts`) is frozen: read from it, never change it.

What earlier phases left:

- **P1**: the map kind is `map-region`, so "area" and "region" are free words.
- **P2**: the free helpers are in `packages/story-core/src/free/` (`arrange.ts`: `readArrange`, `cells`, `arranged`; `moves.ts`: `slots`, `stagger`, `helperElements`, `withHelpers`; `reveal.ts`; `helpers.ts`: `expandFreeScene`; `assemble.ts`: `assembleFreeScene`; `faults.ts`, `design-faults.ts`). Its *Out of scope* list hands P3 three things: `reveal` written as spec v2's string `"one by one"`, the arrangements `slots` and `stack` inside an area, and `reveal` in reading order of areas.
- **P2 review, open point**: the `"area"` field of `arrange` and `slots` is a rectangle in world units, while in v3 "area" names a frame area. Settled below (*The `area` field*).

## Design

### Decisions

| # | Decision | Why |
|---|---|---|
| D1 | **The resolver computes track sizes itself and does not build a `FrameLayout` for `measureLayout`.** `measureLayout` and `LayoutTrack` stay unchanged. A test checks that, for grids of `fr` tracks, the resolver's boxes equal `measureLayout`'s | `%` and `auto` have to be turned into lengths outside `measureLayout` anyway (they need the container's size and the contents' sizes); once they are lengths only the `fr` share is left (a few lines). Dividers, backdrops and P5's diagrams and `nav` need the track lines, which `measureLayout` does not return. `auto` rows need the column widths first, which with `measureLayout` means measuring twice. And `measureLayout`/`LayoutTrack` are part of the stored `Snapshot.layout` the editor uses: not touching them keeps that format stable. This changes the wording of master plan P3.2 and of ADR-008's consequences (see *Deviations*) |
| D2 | **`area` in `arrange` and `slots` entries of a snapshot is either a string, the name of an area of the picture (its world box is used), or the rectangle `{ x, y, width, height }` in world units as before.** No rename, no alias | Stored answers keep working unchanged. A string can only mean a named area, so the two forms never clash. In a picture with areas the model mostly writes `contents` and never needs the field; the string form helps when a helper (`slots` with `in`, a snapshot-level `arrange` across two leaves) must target a split area |
| D3 | **A box written in `states` (all four of `x`, `y`, `width`, `height` numbers) wins over the box `contents` computes for that element**; the other written fields (`opacity`, `value`, `draw`…) are kept on top of a computed box. The snapshot-level `arrange` keeps P2's behaviour (its computed box wins) | The concept's rule "explicit boxes win". `arrange` is frozen behaviour for stored answers, so the rule applies to `contents` only. The difference is written in the guide in P6 |
| D4 | **Lengths an area picture names (`gap`, `margin`, `offset`, a slots `gap` and `inset`) are design pixels of the 1920 × 1080 frame, scaled by the view**: world length = value × `unit`, `unit = view.width / frame.designWidth`. Free boxes in `contents` are shares 0 to 1 of their area. The rectangle form of D2 stays in world units | A picture zoomed in (a camera 960 wide) then keeps the same gaps on screen. Shares need no unit |
| D5 | **`%` tracks are shares of the container's length minus its gaps**, not of the whole length as in CSS | `["25%", "75%"]` with a gap then fits exactly; nothing overflows |
| D6 | **Default tracks by role** when a grid omits `rows` or `columns`: a row whose named cells all have roles with `defaultRow` (`header`, `footer`, `nav`: `auto`) gets that track; a column whose named cells all have roles with `defaultColumn` (`aside`: `25%`, `nav`: `22%`) gets that; every other track is `1fr`. **Only in the view's grid** (review round 1): inside a `split`, a track without a size is `1fr`, so an area split into areas of its own role fills it. An `auto` track whose cell is a split area is as long as its grid needs (the largest need per line, summed with the gaps, recursively), not the 15% fallback | `["header", "main"]` written without `rows` gets a header as high as its title, as the template `header-main` does. A header split into `header-title header-logo` gets the room its title and logo need |
| D7 | **A template string** is an area template's name when it is one (`"header-main"`); a string with whitespace or `/` is a grid (`/` separates rows, whitespace separates names); any other single word is a fault (a typo of a template name must not become an area). An array of strings is a grid, one string per row. `.` is an empty cell, as in CSS | Matches the concept's examples (`"nav-main"`, `"aside-l main aside-r"`, `["header header", "aside main"]`) and catches typos |
| D8 | **Keep-or-replace works on `contents`, before placement.** A leaf in picture B with the same name and role as a leaf of the picture before it, whose role keeps (`header`, `nav`, `aside`, `footer`), and for which B has no `contents` entry, gets the entry of the picture before (less the ids B places elsewhere: in its own `contents`, `arrange` or `slots`), resolved in B's box. Its `show` entry comes with it unless B's `show` names the area. A replacing role (`main`, `section`) left without content is an empty area, a fault | One rule gives terms.md's table: kept elements follow the area when the grid changes, and nothing is copied box by box |
| D9 | **The chain of pictures** is the order of a scene's `snapshots` as written. Only consecutive snapshots with `areas` chain; a snapshot without `areas` (a free picture) breaks the chain | Deterministic, and models write pictures in order. Beat order would be ambiguous for a snapshot that beats reuse |
| D10 | **`reveal: "one by one"`** in a picture with areas: one step per element `contents` places that the picture before did not place, in reading order of the leaves and in `ids` order inside a leaf. `"one-by-one"` is read the same; `"together"` is no reveal (no fault); any other string there is a fault. Without areas a string `reveal` is ignored, as before P3 (a `build` beside it still reveals). The object form of P2 stays | P2 deferred it to P3; reading order is the concept's default |
| D11 | **Derived timing between two area pictures**: elements that leave fade in `0–0.4`, elements that stay and change their box move in `0.2–1`, elements that enter come in `0.5–1` (`place`'s settle windows). Only when both ends of a transition have areas and the transition has no `stagger`. The helpers' timing (`slots`) and the model's own `timing` win | The concept's "moves derived as `place` does". No change for free answers v1 (they have no areas) |
| D12 | **Backdrops and dividers are elements the engine adds**: `show.<area>` adds a `plate` with id `<area>--area`; when a later picture of the scene shows the same area's backdrop with another look, it gets the next id (`<area>--area-2`, …), so the old backdrop leaves and the new one enters; the same look keeps its id; `divider: true` on a grid adds a thin `shape: "line"` with id `<owner>--divider-<n>` (`view` for the top grid). The `--` ids follow the engine's own (`--step-`, `--slot-`). The template `compare` sets `divider: true` | Reference story 7 (P4) needs the divider of `compare`. `plate` is what the light panel helper already makes |
| D13 | **Text sizes of the footer**: a text placed in a leaf whose role allows small text (`footer`) needs a box of at least 56 as seen (`DESIGN_LIMITS.smallTextHeight`), not 80. The other checks keep their limits and messages | terms.md: a footer may use smaller type. 56 gives letters of about 29 px at 1080p |
| D14 | **`assembleFreeProject` (the free-agent route) is unchanged.** Pictures with areas go through `expandFreeScene` and `assembleFreeScene` (the mixed route, and P4's stories) | `assembleFreeProject` does not expand helpers at all; a v3 route is P6 |
| D15 | **`SCHEMA_VERSION` stays 2.** `Snapshot.areas` is optional and needs no migration; the snapshot schema is a non-strict `z.object`, so an older story-core drops the field and still plays the project | The repository's rule: the version moves only with a migration |

### Module layout

```
packages/story-core/src/areas/
  types.ts         AREA_ROLES, AreaRole, AREA_NAME, AREA_LIMITS, AreaTrack, AreaGridSpec, AreasSpec, AreaShow,
                   ARRANGEMENTS, ArrangementName, ArrangedContents, FreeContents, ShareBox, AreaContents,
                   ResolvedArea, SnapshotArea                                     (P3.1)
  schema.ts        areaGridSchema, areasSchema, contents schemas, readAreasSpec, readContents, slotEntriesOf (P3.1)
  roles.ts         ROLE_FACTS, RoleFacts, areaRoleOf, readingOrder                (P3.1)
  stored.ts        snapshotAreaSchema, storedAreaIssues                           (P3.2)
  templates.ts     AREA_TEMPLATE_NAMES, AreaTemplateName, AREA_TEMPLATES, AreaTemplate, gridOf  (P3.3)
  parse.ts         parseGrid, ParsedGrid, GridCell, areaTree, AreaTree, GridNode, AreaNode     (P3.3)
  tracks.ts        trackSpans, TrackSpan, defaultTracks                           (P3.4)
  resolve.ts       resolveAreas, AreaLayout, ResolvedGrid, AreaNeed               (P3.4)
  needs.ts         contentNeeds                                                   (P3.5)
  contents.ts      placeContents, Placement                                       (P3.5)
  continuity.ts    withKept                                                       (P3.6)
  drawn.ts         drawnParts, DrawnParts                                         (P3.6)
  picture.ts       resolvePicture, ResolvedPicture, PictureContext, withExplicitBoxes (P3.6)
  free-fields.ts   withAreaFields, oneByOneSteps, REVEAL_ONE_BY_ONE               (P3.7)
  move-timing.ts   AREA_MOVE_WINDOWS, areaMoveTiming                              (P3.7)
  checks.ts        AREA_CHECK_LIMITS, areaFaults                                  (P3.8)
```

Imports inside story-core are relative. `areas/` may import from `../types`, `../kinds`, `../nesting`, `../verbs/arrange` (`Box`, `Size`), `../verbs/children` (`naturalSize`, `textSize`, `textWidth`), `../verbs/card-text` (`LABEL_HEIGHT`), `../free/arrange` (`arranged`, `KnownSizes`), `../free/aliases` (`readRenamedField`) and its own files. It never imports `verbs/place*`, `layouts/`, `free/helpers.ts` or `free/moves.ts` (both import `areas/`). `free/moves.ts` imports `slotEntriesOf` from `../areas/schema`; `areas/schema.ts` imports only `./types` and `../types`, so the slot entrances are written there as the literal `['grow', 'fade']` and a test checks they equal `SLOT_ENTRANCES`.

### Types (`areas/types.ts`)

```ts
import type { ToneRole } from '../types';

export const AREA_ROLES = ['header', 'main', 'aside', 'nav', 'footer', 'section'] as const;
export type AreaRole = (typeof AREA_ROLES)[number];

/** An area name: lower case, digits, words joined by "-" (`aside-l`, `now`, `q3-plan`). At most 32 characters. */
export const AREA_NAME = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

export const AREA_LIMITS = {
  /** Levels of areas: the view's split is 1. */
  levels: 3,
  /** Leaf areas in one picture. */
  leaves: 16,
  /** Smallest `%` track. */
  minPercent: 10,
  /** Longest area name. */
  nameLength: 32,
} as const;

/** A grid track: a share of what is left (`"1fr"`), a percentage of the container less its gaps (`"25%"`), or as long as its contents need (`"auto"`). */
export type AreaTrack = 'auto' | `${number}fr` | `${number}%`;

/** How an area (or the view) is split. Lengths are design pixels of the frame, scaled by the view (D4). */
export interface AreaGridSpec {
  /** An area template's name, or rows of names (D7). */
  template: string | string[];
  columns?: AreaTrack[];
  rows?: AreaTrack[];
  /** Space between tracks. Omitted: 40. */
  gap?: number;
  /** A thin line in each column gap, where the areas on its two sides differ. */
  divider?: boolean;
}

/** A backdrop the engine draws behind an area; `false` drops one that would be kept (D8). */
export type AreaShow = false | { fill?: ToneRole; strength?: number; corners?: number };

/** The `areas` field of a picture in spec v3. */
export interface AreasSpec extends AreaGridSpec {
  /** Space between the view's edge and the areas. Omitted: 80. */
  margin?: number;
  /** The grid of an area that is split into areas, by the area's name. */
  split?: Record<string, AreaGridSpec>;
  /** Roles set by hand, by area name. */
  roles?: Record<string, AreaRole>;
  /** Areas that show a backdrop, by name. */
  show?: Record<string, AreaShow>;
}

export const ARRANGEMENTS = ['center', 'row', 'column', 'grid', 'slots', 'stack'] as const;
export type ArrangementName = (typeof ARRANGEMENTS)[number];

/** Elements set out in a leaf area. Without `arrange`: `center` for one element; for more, `row` when the area is wider than high, else `column`. */
export interface ArrangedContents {
  arrange?: ArrangementName;
  ids: string[];
  gap?: number;
  align?: 'start' | 'center' | 'end';
  fit?: 'contain' | 'fill';
  /** `grid`, `slots`. */
  columns?: number;
  /** `center`: share of the area it may fill, 0.1 to 1. Omitted: 1. */
  size?: number;
  /** `stack`: how far each element lies from the one before, down and to the right. Omitted: 24. */
  offset?: number;
  /** `slots`: the fields of the slots helper (P2), without `area`, `in`, `padding`. */
  capacity?: number;
  count?: number;
  aspect?: number | 'cell';
  order?: 'rows' | 'columns';
  placeholders?: boolean;
  placeholderTone?: ToneRole;
  inset?: number;
  enter?: 'grow' | 'fade';
  name?: string;
}

/** A share of a leaf area, 0 to 1 on each axis. */
export interface ShareBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Boxes the model writes itself, as shares of the leaf area, by element id. */
export interface FreeContents {
  free: Record<string, ShareBox>;
}

export type AreaContents = ArrangedContents | FreeContents;

export const isFreeContents = (contents: AreaContents): contents is FreeContents => 'free' in contents;

/** An area measured in the world. */
export interface ResolvedArea {
  name: string;
  role: AreaRole;
  level: 1 | 2 | 3;
  /** The area it lies in; omitted at level 1. */
  parent?: string;
  box: { x: number; y: number; width: number; height: number };
  isLeaf: boolean;
}

/** An area as the project stores it (`Snapshot.areas`). `ids` is present on a leaf (maybe empty) and absent on a split area. */
export interface SnapshotArea {
  name: string;
  role: AreaRole;
  level: 1 | 2 | 3;
  parent?: string;
  box: { x: number; y: number; width: number; height: number };
  ids?: string[];
}
```

`types.ts` (the project) gets `import type { SnapshotArea } from './areas/types';` and on `Snapshot`:

```ts
  /** The areas of a picture of spec v3, measured: for editing, roles and labels. The player ignores it. */
  areas?: SnapshotArea[];
```

`types.ts` is 786 lines; with these 4 lines it stays under 800. Write no longer comment.

### Roles (`areas/roles.ts`)

```ts
export interface RoleFacts {
  /** Keeps its content when the next picture has the area and places nothing in it (D8). */
  keeps: boolean;
  /** Reading order: lower reads first (header, nav, main, section, aside, footer). */
  readingRank: number;
  /** Its text may be smaller than the usual minimum (D13). */
  smallText: boolean;
  /** Design pixels of one line of text, for `auto` tracks (P3.5). */
  autoTextHeight: number;
  /** Track of a row only this role fills, when the grid gives none (D6). */
  defaultRow?: AreaTrack;
  /** Track of a column only this role fills, when the grid gives none (D6). */
  defaultColumn?: AreaTrack;
  /** P5: stands still on screen while the camera moves (`Element.anchor: "view"`). */
  anchoredToView: boolean;
  /** P5: an element that moves in takes the compact look (icon and short label). */
  compactLook: boolean;
  /** P5: lights the entry of the current scene. */
  lightsCurrent: boolean;
  /** P5: a camera `zoom` without a target goes here. */
  zoomTarget: boolean;
  /** P5: the check that one element leads. */
  leads: boolean;
  /** P5: the move preset that targets this role. */
  presetTarget?: 'walkthrough' | 'pin';
}

export const ROLE_FACTS: Readonly<Record<AreaRole, RoleFacts>>;
export function areaRoleOf(name: string, roles?: Readonly<Record<string, AreaRole>>): AreaRole;
export function readingOrder<T extends { name: string; role: AreaRole; parent?: string }>(areas: readonly T[]): T[];
```

| Role | keeps | readingRank | smallText | autoTextHeight | defaultRow | defaultColumn | anchoredToView | compactLook | lightsCurrent | zoomTarget | leads | presetTarget |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `header` | true | 0 | false | 110 | `auto` | — | true | false | false | false | false | — |
| `nav` | true | 1 | false | 110 | `auto` | `22%` | true | true | true | false | false | — |
| `main` | false | 2 | false | 110 | — | — | false | false | false | true | true | — |
| `section` | false | 3 | false | 110 | — | — | false | false | false | false | false | — |
| `aside` | true | 4 | false | 110 | — | `25%` | false | true | false | false | false | `walkthrough` |
| `footer` | true | 5 | true | 64 | `auto` | — | true | false | false | false | false | `pin` |

110 is `kindSpec('text').baseSize.height` (read it from `KIND_REGISTRY`, do not repeat the number); 64 is `LABEL_HEIGHT` of `verbs/card-text.ts` (import it).

`areaRoleOf(name, roles)`: `roles?.[name]` when set; else `name` when it is a role word other than `section`; else the part before the first `-` when that part is a role word other than `section` (`aside-l` → `aside`, `main-2` → `main`); else `section`.

`readingOrder(areas)`: the input is in tree order (depth first, template order). Group by `parent`; sort each sibling group by `readingRank`, stable (template order among equals); emit depth first: an area, then its children in their sorted order. Returns a new array.

### Input schema (`areas/schema.ts`)

Zod 4. Every object is strict, so a typo is a fault.

- `track`: `z.string().regex(/^(?:auto|\d+(?:\.\d+)?(?:fr|%))$/, 'a track is "auto", a share like "1fr" or a percentage like "25%"')`.
- `gridFields`: `template: z.union([z.string().min(1), z.array(z.string().min(1)).min(1).max(8)])`, `columns: z.array(track).min(1).max(6).optional()`, `rows: z.array(track).min(1).max(8).optional()`, `gap: z.number().min(0).max(400).optional()`, `divider: z.boolean().optional()`.
- `areaGridSchema = z.strictObject(gridFields)`.
- `areaShowSchema = z.union([z.literal(false), z.strictObject({ fill: z.enum(TONE_ROLES).optional(), strength: z.number().min(0).max(1).optional(), corners: z.number().min(0).max(200).optional() })])`.
- `areasSchema = z.strictObject({ ...gridFields, margin: z.number().min(0).max(400).optional(), split: z.record(z.string(), areaGridSchema).optional(), roles: z.record(z.string(), z.enum(AREA_ROLES)).optional(), show: z.record(z.string(), areaShowSchema).optional() })`.
- Contents: one schema per form; `readContents` picks the schema by the keys, so the messages are about that form:
  - has `free` → `z.strictObject({ free: z.record(z.string().min(1), shareBox) })` with at least one key; `shareBox` = four numbers 0 to 1, refined: `x + width ≤ 1.001` and `y + height ≤ 1.001` ("a free box lies inside its area: x + width and y + height at most 1");
  - has `diagram` → no schema; the fault `` `${where}: contents.${name}: diagrams are not built yet; use an arrangement (center, row, column, grid, slots, stack) or free boxes.` `` (P5 replaces this);
  - has `arrange` → a string of `ARRANGEMENTS`, else the fault `` `${where}: contents.${name}: "arrange" must be one of center, row, column, grid, slots, stack.` ``; then the schema of that arrangement:
    - common: `ids: z.array(z.string().min(1)).min(1)` (refined: no id twice), `gap: z.number().min(0).max(400).optional()`, `align: z.enum(['start','center','end']).optional()`, `fit: z.enum(['contain','fill']).optional()`;
    - `center`: common, `ids` of length 1 ("center holds one element; use row, column or grid for more"), `size: z.number().min(0.1).max(1).optional()`;
    - `row`, `column`: common;
    - `grid`: common, `columns: z.number().int().min(1).max(12).optional()`;
    - `stack`: common, `offset: z.number().min(0).max(200).optional()`;
    - `slots`: `ids`, `capacity: z.number().int().min(1).max(200).optional()`, `count: z.number().int().min(0).optional()`, `columns`, `aspect: z.union([z.number().min(0.1).max(20), z.literal('cell')]).optional()`, `order: z.enum(['rows','columns']).optional()`, `gap`, `placeholders: z.boolean().optional()`, `placeholderTone: z.enum(TONE_ROLES).optional()`, `inset: z.number().min(0).max(200).optional()`, `enter: z.enum(['grow','fade']).optional()`, `name: z.string().min(1).optional()`;
  - otherwise (implicit) → common.

```ts
/** The `areas` of a picture, or the faults that make it unusable. `where`: `Snapshot "p2"`. */
export function readAreasSpec(value: unknown, where: string): { spec: AreasSpec | null; faults: string[] };
/** The `contents` of a picture by area name; entries with faults are left out. */
export function readContents(value: unknown, where: string): { contents: Record<string, AreaContents>; faults: string[] };
/** The `slots` entries of a snapshot's `contents`, as raw objects without their area: for `helperElements`, which makes their placeholders before any area is measured. */
export function slotEntriesOf(contents: unknown): Array<Record<string, unknown>>;
```

Fault texts: an array for `areas` → `` `${where}: "areas" is the grid of the picture: { "template", … }, not a list.` ``; a Zod issue → `` `${where}: areas.${issue.path.join('.')}: ${issue.message}` `` (`areas` alone when the path is empty), and `` `${where}: contents.${name}.${path}: ${message}` `` for contents. `contents` that is not an object → `` `${where}: "contents" is an object of area names.` ``. The schema output is cast to the interfaces in one place each, with the comment that the schema checks the form (as `validate.ts` does). `slotEntriesOf` returns, for each record entry of `contents` whose `arrange === 'slots'`, the entry without `arrange` (no validation: `helperElements` reads it as it reads snapshot `slots`).

### Stored areas (`areas/stored.ts`)

```ts
export const snapshotAreaSchema: z.ZodType<SnapshotArea>;   // strictObject
/** What is wrong with the stored areas of the snapshots. */
export function storedAreaIssues(snapshots: readonly Snapshot[], elementIds: ReadonlySet<string>): string[];
```

`snapshotAreaSchema`: `name` (`AREA_NAME`, max 32), `role` (`AREA_ROLES`), `level` (1, 2 or 3), `parent` optional string, `box` (`x`, `y` finite, `width`, `height` ≥ 0), `ids` optional array of non-empty strings.

`storedAreaIssues`, per snapshot with `areas`, messages in the style of `referenceIssues`:
- `` `snapshot "${id}": area "${name}" is listed twice` ``;
- `` `snapshot "${id}": area "${name}": unknown parent "${parent}"` ``;
- `` `snapshot "${id}": area "${name}": level ${level} does not follow its parent's ${parentLevel}` `` (level 1 has no parent; a child's level is its parent's + 1);
- `` `snapshot "${id}": area "${name}" holds areas and cannot list elements` `` (an area that is some area's `parent` and has `ids`);
- `` `snapshot "${id}": area "${name}": unknown element "${elementId}"` ``;
- `` `snapshot "${id}": element "${elementId}" is in the areas "${a}" and "${b}"` ``.

`validate.ts`: the snapshot schema gets `areas: z.array(snapshotAreaSchema).optional()`; `referenceIssues` pushes `...storedAreaIssues(story.snapshots, elementIds)` after `nestingIssues`.

### Area templates and parser (`areas/templates.ts`, `areas/parse.ts`)

```ts
export const AREA_TEMPLATE_NAMES = ['main', 'header-main', 'header-main-footer', 'columns', 'header-columns', 'rows', 'aside-main', 'main-aside', 'holy-grail', 'nav-main', 'compare'] as const;
export type AreaTemplateName = (typeof AREA_TEMPLATE_NAMES)[number];

export interface AreaTemplate {
  /** Rows of names. For `columns` and `header-columns`, the grid for the given number of columns (2 to 4). */
  grid: (columnCount: number) => string[];
  /** Number of columns when `columns` is not given; fixed templates ignore the argument of `grid`. */
  columnCount: number;
  /** Whether `columns` may change the number of columns (2 to 4). */
  hasFreeColumns: boolean;
  columns: AreaTrack[] | ((columnCount: number) => AreaTrack[]);
  rows: AreaTrack[];
  divider?: true;
  /** Typical use, from terms.md: the guide's text in P6. */
  use: string;
}
export const AREA_TEMPLATES: Readonly<Record<AreaTemplateName, AreaTemplate>>;

/** A grid spec with its template expanded: rows of names and the tracks (given, from the template, or by role, D6). */
export function gridOf(spec: AreaGridSpec, roles: Readonly<Record<string, AreaRole>> | undefined, where: string): {
  rows: string[][];
  columns: AreaTrack[];
  rowTracks: AreaTrack[];
  divider: boolean;
  template?: AreaTemplateName;
  faults: string[];
};
```

| Template | Grid | Columns | Rows | Other |
|---|---|---|---|---|
| `main` | `main` | `1fr` | `1fr` | |
| `header-main` | `header` / `main` | `1fr` | `auto 1fr` | |
| `header-main-footer` | `header` / `main` / `footer` | `1fr` | `auto 1fr auto` | |
| `columns` | `a b c` (2 to 4: `a b`, `a b c`, `a b c d`) | `1fr` each | `1fr` | count from `columns` |
| `header-columns` | `header header header` / `a b c` (2 to 4) | `1fr` each | `auto 1fr` | count from `columns` |
| `rows` | `top` / `bottom` | `1fr` | `1fr 1fr` | |
| `aside-main` | `aside main` | `25% 1fr` | `1fr` | |
| `main-aside` | `main aside` | `1fr 25%` | `1fr` | |
| `holy-grail` | `header header header` / `aside-l main aside-r` / `footer footer footer` | `20% 1fr 20%` | `auto 1fr auto` | |
| `nav-main` | `nav main` | `22% 1fr` | `1fr` | |
| `compare` | `header header` / `before after` | `1fr 1fr` | `auto 1fr` | `divider: true` |

`gridOf`:
1. The template: a known name → that template; a string with whitespace or `/` → rows = split on `/`, each row split on whitespace; any other string → `` `${where}: "${value}" is not an area template (${AREA_TEMPLATE_NAMES.join(', ')}). For a grid of one area write ["${value}"].` ``; an array → one row per string, split on whitespace.
2. A template with `hasFreeColumns`: the count is `spec.columns.length` when given; outside 2 to 4 → `` `${where}: the template "${name}" has 2 to 4 columns; "columns" lists ${n}.` ``.
3. Tracks: `spec.columns` / `spec.rows` win; else the template's; else, in the view's grid, D6 (`ROLE_FACTS[...].defaultRow/defaultColumn` of the roles of the named cells, through `areaRoleOf(name, roles)`; `.` cells are ignored; a track with no named cell is `1fr`); inside a split, `1fr` (`gridOf`'s `isTop` argument, false for a split).
4. Counts: a given `columns` whose length differs from the grid's column count → `` `${where}: the grid has ${c} columns; "columns" lists ${n}.` ``; the same for rows.
5. `divider`: `spec.divider ?? template.divider ?? false`.

```ts
/** 0-based cell of an area in its grid. */
export interface GridCell { column: number; row: number; columnSpan: number; rowSpan: number }
export interface ParsedGrid {
  columnCount: number;
  rowCount: number;
  /** Name per cell, `null` for `.`. */
  cells: Array<Array<string | null>>;
  spans: ReadonlyMap<string, GridCell>;
  /** Names in order of first appearance, row by row. */
  order: string[];
}
/** Rows of names to the cells each name covers. */
export function parseGrid(rows: readonly (readonly string[])[], where: string): { grid: ParsedGrid | null; faults: string[] };

export interface AreaNode {
  name: string;
  role: AreaRole;
  level: 1 | 2 | 3;
  parent?: string;
  cell: GridCell;
  /** Present when the area is split into areas. */
  split?: GridNode;
}
export interface GridNode {
  /** The split area's name; `null` for the view. */
  owner: string | null;
  /** Level of the areas in it. */
  level: 1 | 2 | 3;
  grid: ParsedGrid;
  columns: AreaTrack[];
  rows: AreaTrack[];
  /** Design pixels (D4). */
  gap: number;
  divider: boolean;
  areas: AreaNode[];
}
export interface AreaTree {
  root: GridNode;
  byName: ReadonlyMap<string, AreaNode>;
  /** Leaves in tree order (depth first, template order). */
  leaves: AreaNode[];
  /** Design pixels (D4). */
  margin: number;
  template?: AreaTemplateName;
  roles: Readonly<Record<string, AreaRole>>;
  show: Readonly<Record<string, AreaShow>>;
}
/** The area tree of a picture, checked. */
export function areaTree(spec: AreasSpec, where: string): { tree: AreaTree | null; faults: string[] };
```

`parseGrid` faults (each names the grid, e.g. `` `${where}: areas` `` or `` `${where}: areas.split.plan` ``):
- rows of different lengths → `` `…: every row of the template needs the same number of names; row ${r} has ${n}, row 1 has ${m}.` ``;
- a name not matching `AREA_NAME` or longer than 32 → `` `…: "${name}" is not an area name: lower case letters, digits and "-" (aside-l).` ``;
- a name whose cells are not one filled rectangle → `` `…: the area "${name}" is not a rectangle; its cells must form one block.` ``;
- a grid of only `.` → `` `…: the template names no area.` ``.

`areaTree`: `gridOf` + `parseGrid` for the view, then for each area whose name is a key of `split`, recursively for its grid. Faults:
- a name in two grids, or twice in one picture → `` `${where}: the area "${name}" is named twice; area names are unique in a picture.` ``;
- a split at level 3 → `` `${where}: the area "${name}" is at level 3 and cannot be split; areas nest at most 3 levels.` ``;
- a key of `split`, `roles` or `show` that is no area → `` `${where}: areas.${field}.${key} names no area of the picture.` ``;
- more than 16 leaves → `` `${where}: the picture has ${n} leaf areas; at most 16.` ``.
`margin` defaults to 80, `gap` to 40. Roles through `areaRoleOf(name, spec.roles)`.

### Tracks and resolver (`areas/tracks.ts`, `areas/resolve.ts`)

```ts
/** Start (from the container's start) and length of a track, world units. */
export interface TrackSpan { start: number; size: number }

/**
 * World spans of the tracks along one axis. `free = total − gap × (n − 1)`; `%` is a share of `free`;
 * `auto` is `autoSizes[i]` (world units), or `free × AUTO_FALLBACK` when undefined, at most `free × AUTO_MOST`;
 * `fr` shares what is left. Space no track takes stays empty at the end.
 */
export function trackSpans(tracks: readonly AreaTrack[], total: number, gap: number, autoSizes: readonly (number | undefined)[], where: string): { spans: TrackSpan[]; faults: string[] };
```

Constants: `AUTO_FALLBACK = 0.15`, `AUTO_MOST = 0.5`. Faults: a `%` below 10 → `` `${where}: a "%" track must be at least 10%; "${track}" is less.` ``; the `%` tracks together above 100 → `` `${where}: the "%" tracks add up to ${sum}%; at most 100%.` ``; gaps longer than the length (`total < gap × (n − 1)`) → `` `${where}: the gaps between the tracks (${gaps}) are longer than the area (${total}); use a smaller "gap" or "margin".` ``; fixed tracks (`%`, `auto`) longer than `free` → `` `${where}: the tracks need more room than the area has; use fewer or smaller "%" tracks.` `` (the `fr` tracks then get 0). A `0fr` track is a fault (`fr` must be above 0).

```ts
/** What the contents of a leaf need along one axis, in world units; `across`: the leaf's length on the other axis, when known. Undefined: nothing to measure. */
export type AreaNeed = (leaf: string, axis: 'width' | 'height', across?: number) => number | undefined;

export interface ResolvedGrid {
  owner: string | null;
  /** The world box the grid fills. */
  box: { x: number; y: number; width: number; height: number };
  /** World spans (absolute). */
  columns: TrackSpan[];
  rows: TrackSpan[];
  cells: Array<Array<string | null>>;
  divider: boolean;
  /** World units. */
  gap: number;
}
export interface AreaLayout {
  /** Every area in tree order. */
  areas: ResolvedArea[];
  grids: ResolvedGrid[];
  faults: string[];
}
export function resolveAreas(tree: AreaTree, view: { x: number; y: number; width: number; height: number }, unit: number, needs: AreaNeed, where: string): AreaLayout;
```

The resolution algorithm:

1. `inner` = the view less `tree.margin × unit` on each side.
2. For a grid in a box (the view's grid in `inner`, a split area's grid in that area's box, without margin), `gap = node.gap × unit`:
   1. **Columns.** For an `auto` column `c`: the largest need `'width'` over the areas whose `cell.column === c` and `cell.columnSpan === 1`; spanning areas do not count. A leaf's need is `needs(leaf, …)`; a split area's is what its grid needs (`tracksNeed` in `tracks.ts`, review round 2): per line the largest need of its single-track areas (heights across the widths its columns give), recursively; `auto` lines add their need, `fr` lines need the largest need per share times all shares, a `%` line its need divided by its share (the largest of these wins), plus the gaps. `trackSpans(columns, box.width, gap, autoWidths)`.
   2. **Rows.** For an `auto` row `r`: the largest need `'height'` across `leafWidth` over the areas with `cell.row === r` and `cell.rowSpan === 1` (split areas as in 1), where `leafWidth` is the width the columns give the leaf (its column spans plus the gaps between them). `trackSpans(rows, box.height, gap, autoHeights)`.
   3. An area's box: `x = box.x + columns[c].start`, `width = columns[c + span − 1].start + columns[c + span − 1].size − columns[c].start`; the same for `y`, `height`.
   4. Record a `ResolvedGrid` (absolute spans: add `box.x` / `box.y` to `start`).
   5. Recurse into each split area with its box.
3. `areas` lists the areas depth first in template order (an area, then the areas of its split), `isLeaf` when it has no `split`.

A cross-check test asserts that a grid of `fr` tracks only gives the same boxes as `measureLayout` with `{ display: 'grid', columns: [{ fr }], rows: [{ fr }], gap, children: one per area with column, row, columnSpan, rowSpan }` in the same box (D1).

**Worked examples** (view 1920 × 1080 at 0, 0, `unit` 1, margin 80, gap 40; `inner` = 80, 80, 1760 × 920). The tests use these numbers.

- `header-main`, the header's need 110: rows `auto 1fr` → header 80, 80, 1760 × 110; main 80, 230, 1760 × 770.
- `aside-main`: `free` = 1720, 25% = 430 → aside 80, 80, 430 × 920; main 550, 80, 1290 × 920.
- The concept's nested example: `template: ["plan", "story"]`, rows `3fr 2fr`; `split.plan`: `["header header header", "now next later"]`, rows `auto 1fr`, header need 110; `split.later`: `["a b", "c d"]`. Then plan 80, 80, 1760 × 528; story 80, 648, 1760 × 352; header 80, 80, 1760 × 110; now 80, 230, 560 × 378; next 680, 230, 560 × 378; later 1280, 230, 560 × 378; a 1280, 230, 260 × 169; b 1580, 230, 260 × 169; c 1280, 439, 260 × 169; d 1580, 439, 260 × 169. Levels: plan, story 1; header, now, next, later 2; a to d 3.
- The same `header-main` with a camera of 960 × 540 at 480, 270 (`unit` 0.5): margin 40, gap 20, header need 55 → header 520, 310, 880 × 55; main 520, 385, 880 × 385.

### Contents and needs (`areas/contents.ts`, `areas/needs.ts`)

```ts
export interface Placement {
  /** Computed world boxes of placed elements (D3 is applied later, by `withExplicitBoxes`). */
  boxes: Record<string, { x: number; y: number; width: number; height: number }>;
  /** `slots` entries in the rectangle form, one per leaf that holds `slots`: the slots helper places them (P2). */
  slots: Array<Record<string, unknown>>;
  /** The ids each leaf holds, in its `ids` order (for `free`: key order). */
  idsByLeaf: Record<string, string[]>;
  faults: string[];
}

/** The boxes of every element the contents place. `shown`: only these take a cell in center, row, column, grid (the steps of a reveal with `reflow`). */
export function placeContents(input: {
  leaves: readonly ResolvedArea[];
  contents: Readonly<Record<string, AreaContents>>;
  elements: readonly Element[];
  sizes: KnownSizes;
  unit: number;
  where: string;
  shown?: ReadonlySet<string>;
}): Placement;

/** What each leaf's contents need, for `auto` tracks. */
export function contentNeeds(input: {
  contents: Readonly<Record<string, AreaContents>>;
  roles: ReadonlyMap<string, AreaRole>;
  elements: readonly Element[];
  sizes: KnownSizes;
  unit: number;
}): AreaNeed;
```

Placement per leaf (`box` = the leaf's world box, `gap = (entry.gap ?? 40) × unit`):

| Form | Boxes |
|---|---|
| `center`, `row`, `column`, `grid` | `arranged({}, [{ ids, layout, area, gap, columns, align, fit }], elements, shown, sizes)` from `free/arrange.ts`; for `center` with `size` s, `area` = the box shrunk to s of its width and height about its centre |
| implicit | as `center` for one id; for more, `row` when `box.width ≥ box.height`, else `column` |
| `stack` | `o = (offset ?? 24) × unit`; `n` ids; the cell is `box.width − o(n−1)` × `box.height − o(n−1)` (zero or less → the fault `` `${where}: contents.${leaf}: ${n} elements do not fit in a stack in this area; use fewer or a smaller "offset".` ``); element `i` is `arranged` as `center` (with `align`, `fit`) in the cell moved by `i × o` right and down |
| `slots` | no boxes here: a `slots` entry `{ ids, area: box, gap: (gap ?? 24) × unit, inset: (inset ?? 0) × unit, …the other slots fields }` goes to `slots` |
| `free` | each id: `{ x: box.x + s.x × box.width, y: box.y + s.y × box.height, width: s.width × box.width, height: s.height × box.height }` |

Faults: a `contents` key that is no area → `` `${where}: contents.${key} names no area of the picture.` ``; a key that is a split area → `` `${where}: contents.${key}: the area "${key}" is split into areas; place elements in its areas.` ``; an unknown id → `` `${where}: contents.${key} names elements that do not exist: ${ids}.` ``; an element with a `parentId` → `` `${where}: contents.${key}: "${id}" lies on "${parentId}"; place "${parentId}" instead.` ``; an id in two leaves → `` `${where}: "${id}" is placed in the areas "${a}" and "${b}"; place it once.` ``. A leaf with faults places nothing.

Needs (`AreaNeed` from `contentNeeds`), in world units (design sizes × `unit`). The size an element needs:
- `text`: `h = ROLE_FACTS[role].autoTextHeight` of the leaf's role; one line → `{ width: textWidth(text, h), height: h }`; `lines: 2` → `textSize(text, h, 2)`;
- a panel (an id in `sizes`): that size;
- `drawing`: `{ width, height }` of its content;
- anything else: `naturalSize(element, elements)`.
- in a leaf whose role has `defaultRow: 'auto'` (`header`, `nav`, `footer`), every element except a two-line text is at most `autoTextHeight` high (110; 64 in a footer), scaled with its shape: an icon or a logo is one line, so the row stays one line high (review round 2).

Per leaf and axis (`gap` scaled; elements scaled by `s ≤ 1` so they fit `across` when it is given):

| Form | `width` | `height` (with `across` = the leaf's width) |
|---|---|---|
| `center`, implicit with one id | the element's width | its height × min(1, across ÷ its width) |
| `row`, implicit with more ids on the `height` axis | sum of widths + gaps | the largest height × min(1, (across − gaps) ÷ sum of widths) |
| `column`, implicit with more ids on the `width` axis | the largest width | sum over ids of height × min(1, across ÷ width), + gaps |
| `grid` (`k` columns, default `ceil(√n)`, `r` rows) | k × largest width + gaps | r × largest height × min(1, (across − gaps) ÷ (k × largest width)) + gaps |
| `stack` | largest width + o(n−1) | largest height + o(n−1) |
| `slots`, `free`, a leaf without contents | undefined | undefined |

### One picture (`areas/picture.ts`, `continuity.ts`, `drawn.ts`)

```ts
export interface PictureContext {
  elements: readonly Element[];
  sizes: KnownSizes;
  frame: Frame;            // DEMO_FRAME for free scenes
  /** The previous picture with areas in the chain (D9). */
  before?: ResolvedPicture;
}

export interface ResolvedPicture {
  id: string;
  areas: ResolvedArea[];
  grids: ResolvedGrid[];
  /** The contents in effect, kept ones included (D8). */
  contents: Readonly<Record<string, AreaContents>>;
  /** The show entries in effect, kept ones included. */
  show: Readonly<Record<string, AreaShow>>;
  /** The leaf each placed element is in. */
  leafOf: ReadonlyMap<string, string>;
  /** Computed boxes of placed elements; `shown` as in `placeContents`. */
  boxes: (shown?: ReadonlySet<string>) => Record<string, { x: number; y: number; width: number; height: number }>;
  slots: Array<Record<string, unknown>>;
  drawn: DrawnParts;
  stored: SnapshotArea[];
  faults: string[];
}

/** A snapshot's areas and contents measured; null when it has no `areas`. With faults, everything but `faults` is empty. */
export function resolvePicture(snapshot: Readonly<Record<string, unknown>>, context: PictureContext): ResolvedPicture | null;

/** D3: a written box (all four numbers) wins; otherwise the computed box, with the written fields beyond the box on top and `opacity` 1 unless written. */
export function withExplicitBoxes(written: Readonly<Record<string, ElementState>>, computed: Readonly<Record<string, { x: number; y: number; width: number; height: number }>>): Record<string, ElementState>;
```

`resolvePicture(snapshot, context)`:
1. `snapshot.areas` undefined or `null` → `null` (`contents: null` reads as no contents, the P2 rule for null fields). `where = Snapshot "${id}"`.
2. `readAreasSpec`, `readContents`; then `areaTree`. Faults so far → an empty picture with the faults.
3. `view = snapshot.camera ?? { x: 0, y: 0, width: frame.designWidth, height: frame.designHeight }`; `unit = view.width / frame.designWidth`.
4. `withKept(tree, contents, before)` → the contents and show in effect (D8; B's own show is `tree.show`).
5. `contentNeeds(...)` → `resolveAreas(tree, view, unit, needs, where)`.
6. `placeContents(...)` once without `shown` (for `leafOf`, `slots`, faults); `boxes(shown)` calls it again with `shown`.
7. `drawnParts(...)`; an element of the scene whose id equals a drawn id → `` `${where}: "${id}" is a name the engine uses for areas; rename the element.` ``.
8. `stored`: each resolved area with `ids` = `idsByLeaf[name] ?? []` on leaves, none on split areas.

```ts
/** D8: contents and show of the leaves B leaves without contents, carried from the picture before when their role keeps. */
export function withKept(tree: AreaTree, contents: Readonly<Record<string, AreaContents>>, before: ResolvedPicture | undefined): {
  contents: Record<string, AreaContents>;
  show: Record<string, AreaShow>;
  kept: string[];
};
```

For each leaf `L` of `tree.leaves` without a `contents` entry: when `before` has a leaf with the same name and the same role, `ROLE_FACTS[role].keeps`, and `before.contents[L]` exists: carry it, less the ids that B's own `contents` place and the ids B's own `arrange` and `slots` place (`withKept`'s fourth argument, read by `resolvePicture`) (for `free`, drop those keys; for an arrangement, filter `ids`; `center` with its one id gone, or no ids left → not carried). Carried areas are listed in `kept`. After the areas are measured, `resolvePicture` drops from a kept leaf the ids whose box B writes in full in `states` with its centre outside the leaf (B moved them away; review round 2), and measures again when it dropped any; the stored `ids` follow. Then `show`: B's own entries; for each kept area that B's `show` does not name, `before.show[area]` when it is not `false`. `show` entries of value `false` are dropped from the result (they only stop a carry).

```ts
export interface DrawnParts {
  elements: Element[];
  states: Record<string, ElementState>;
}
export function drawnParts(tree: AreaTree, layout: AreaLayout, show: Readonly<Record<string, AreaShow>>, unit: number): DrawnParts;
```

- **Backdrop** per `show` entry (an area, leaf or split): `{ id: '<name>--area', tone: fill, content: { kind: 'plate' }, look: { surface: 'flat', shadow: 'none', corners, fill: { tone: fill, strength } } }` with `fill = entry.fill ?? 'neutral'`, `strength = entry.strength ?? 0.12`, `corners = entry.corners ?? 24`; its state is the area's box, opacity 1. `drawnParts` gets what the engine drew for the scene's earlier pictures (`PictureContext.drawn`): a backdrop whose tone and look differ from the one with its id takes `backdropId(name, 2)`, then 3, …; one with the same look keeps that id. `DrawnParts.backdrops` gives each shown area's backdrop id; between two area pictures where an area's backdrop id changes, the old one fades in `0–0.5` and the new one in `0.3–0.8` (`BACKDROP_SWAP_WINDOWS`, `backdropSwapTiming` in `move-timing.ts`).
- **Dividers** per grid with `divider`: for each gap between column `j` and `j + 1`, the rows where both cells are named and differ; each run of such rows is one line. Index `n` counts the grid's lines from 1, gap by gap, top to bottom. `{ id: '<owner ?? "view">--divider-<n>', tone: 'neutral', content: { kind: 'shape', shape: 'line' } }`, box `x = (columns[j] end + columns[j + 1].start) / 2 − w / 2`, `width = w = 4 × unit`, `y` = the run's first row start, `height` = its last row end − `y`; opacity 1.

### Free scenes with areas (`free/helpers.ts`, `areas/free-fields.ts`, `areas/move-timing.ts`)

```ts
export const REVEAL_ONE_BY_ONE = 'one by one';
/** D2: `arrange` and `slots` entries whose `area` names an area get its box; the picture's contents slots are added to the snapshot's slots under the name the snapshot uses (`slots` or `fill`). */
export function withAreaFields(snapshot: Readonly<Record<string, unknown>>, picture: ResolvedPicture | null, where: string): { snapshot: Record<string, unknown>; faults: string[] };
/** D10: one step per element the picture places that `before` did not, leaves in reading order. */
export function oneByOneSteps(picture: ResolvedPicture, before: ResolvedPicture | undefined): string[][];

export const AREA_MOVE_WINDOWS = { leaving: { start: 0, end: 0.4 }, moving: { start: 0.2, end: 1 }, entering: { start: 0.5, end: 1 } } as const;
/** D11: timing windows of the move between two area pictures. */
export function areaMoveTiming(before: Readonly<Record<string, ElementState>>, after: Readonly<Record<string, ElementState>>): Record<string, { start: number; end: number }>;
```

`withAreaFields` faults: a string `area` in a picture without areas → `` `${where}: arrange ${i}: "area" names "${name}", but the picture has no areas; give { "x", "y", "width", "height" }.` `` (`slots ${i}` for slots); a string that names no area → `` `${where}: arrange ${i}: "area" names "${name}", which is no area of this picture.` ``; an id that `contents` places and the snapshot's `arrange` places too → `` `${where}: "${id}" is placed by "contents" (area "${leaf}") and by "arrange"; place it once.` ``.

`areaMoveTiming`: an element is seen when its opacity is above 0.01. Seen in `before` only → `leaving`; in `after` only → `entering`; in both with `x`, `y`, `width` or `height` changed by 1 or more → `moving`; else no window.

Changes in `free/helpers.ts` (it stays under 300 lines; move code into `areas/free-fields.ts` if it would not):
- `expandFreeScene` walks the snapshots with `before: ResolvedPicture | undefined` (set to the snapshot's picture, or `undefined` after a snapshot without areas) and collects the drawn elements (first one per id wins). The scene's elements become `[...drawn elements, ...elements]` before `withStatDecimals`.
- `expandSnapshot(snapshot, expanded, known, before)`:
  1. `picture = resolvePicture(snapshot, { elements, sizes, frame: DEMO_FRAME, before, drawn })`; a snapshot without `areas` but with `contents` (not `null`) → `` `${where}: "contents" needs "areas": name the areas of the picture first.` ``.
  2. `withAreaFields(snapshot, picture, where)` → the snapshot the P2 readers read (`readArrange`, `readRenamedField`, `readHelpers`).
  3. A string `reveal` with a picture: `"one by one"` or `"one-by-one"` → `{ steps: oneByOneSteps(picture, before) }` read by `readReveal` as `reveal` (a `build` beside it → `` `${where}: write "reveal" only; "build" is its old name.` ``); another string → `` `${where}: reveal "${value}" is not known; write "one by one" or { "steps": [ … ] }.` ``. Without a picture the snapshot is left as it is: `readRenamedField` ignores a string `reveal` and reads `build`, as before P3 (no fault).
  4. States: `base(shown) = picture ? { ...written, ...withExplicitBoxes(written, picture.boxes(shown)) } : written`; the `picture(shown)` closure becomes `withChildren(elements, placed(withHelpers(helpers, written, arranged(base(shown), specs, elements, shown, sizes)), places, elements))` (the model's written states stay the `model` of `withHelpers`), then `picture.drawn.states` on top.
  5. The written snapshot loses `areas` and `contents`; a picture adds `areas: picture.stored` to it and to its reveal step pictures.
- `timedTransitions`: for a transition whose `fromSnapshotId` and `toSnapshotId` both had pictures and which has no `stagger`, `timing = { ...areaMoveTiming(before, after), ...helped, ...own }`.
- `ExpandedSnapshot` gets `picture: ResolvedPicture | null`.

`free/moves.ts`: `helperElements` adds `slotEntriesOf(snapshot.contents)` (each with `area: { x: 0, y: 0, width: 1, height: 1 }`, only to read its capacity, name and placeholders) to the entries it reads, so contents slots get their placeholders.

### Checks per area (`areas/checks.ts`, `free/design-faults.ts`, `free/faults.ts`)

```ts
export const AREA_CHECK_LIMITS = { outside: 0.02, seenOpacity: 0.5 } as const;
/** Faults of the key snapshots with areas: empty leaf areas, elements outside their area. */
export function areaFaults(project: Project): string[];
```

Per key snapshot (`kind` omitted or `key`) with `areas`, world boxes through `resolveWorldStates`, `name = Picture "${title || id}"`:
- **Empty leaf**: no id of `ids` seen (opacity ≥ 0.5), and no seen placeholder of the slots helper (an element of kind `shape` with an id `<name>--slot-<n>`) with its centre in the leaf: a `slots` leaf counts its placeholders as content → `` `${name}: the area "${area}" is empty. Place elements in it, or leave the area out.` ``; for a `main` or `section`: `` `${name}: the area "${area}" is empty. A ${role} replaces what it held: place elements in it, or leave the area out.` ``.
- **Outside**: a seen id whose box lies more than 2% (of its own area) outside its leaf's box → `` `${name}: "${id}" reaches ${percent}% outside its area "${area}". Make it smaller, or give "${area}" more room.` ``.

`designFaults` (D13): `seenElements` unchanged; `sizeFaults` gets the ids of leaves whose role has `smallText` in that snapshot's `areas`. Those texts use `DESIGN_LIMITS.smallTextHeight` (56, new key) and are reported in their own line: `` `${name}: footer text too small to read: ${list}. A text box in a footer must be at least ${DESIGN_LIMITS.smallTextHeight} high as seen.` ``; they are not in the usual list. Every other message stays byte for byte.

`freeFaults`: `[...segmentFaults, ...pictureFaults, ...designFaults, ...areaFaults, ...motionFaults, ...silenceFaults]`.

### Public API (`src/index.ts`, P3.8)

```ts
// Frame areas (spec v3): a picture's areas, their roles and templates, checks (areas/)
export { AREA_LIMITS, AREA_NAME, AREA_ROLES, ARRANGEMENTS } from './areas/types';
export type { AreaContents, AreaGridSpec, AreaRole, AreaShow, AreasSpec, AreaTrack, ArrangedContents, ArrangementName, FreeContents, ResolvedArea, ShareBox, SnapshotArea } from './areas/types';
export { ROLE_FACTS, areaRoleOf, readingOrder } from './areas/roles';
export type { RoleFacts } from './areas/roles';
export { AREA_TEMPLATES, AREA_TEMPLATE_NAMES } from './areas/templates';
export type { AreaTemplate, AreaTemplateName } from './areas/templates';
export { areaFaults } from './areas/checks';
```

None of these names is exported today (checked: `index.ts` exports the unrelated `Area` of `verbs/common.ts`, and `roleOf` exists only as private functions in `frame-labels.ts` and `verbs/spec-elements.ts`).

## Steps

### [x] P3.1 Types, input schema and roles
- Files:
  - `packages/story-core/src/areas/types.ts` (create): everything of *Types* above except the `types.ts` change.
  - `packages/story-core/src/areas/schema.ts` (create): `areaGridSchema`, `areaShowSchema`, `areasSchema`, the contents schemas, `readAreasSpec`, `readContents`, `slotEntriesOf`, as in *Input schema*. Imports `TONE_ROLES` from `../types` and its own `./types`; no `free/` import.
  - `packages/story-core/src/areas/roles.ts` (create): `RoleFacts`, `ROLE_FACTS` (the table; 110 from `KIND_REGISTRY.text.baseSize.height` via `kindSpec('text')`, 64 from `LABEL_HEIGHT` of `../verbs/card-text`), `areaRoleOf`, `readingOrder`.
- Tests:
  - `src/__tests__/areas-schema.test.ts`: the README's two examples (`areas` and `contents` of the single picture and of the nested one) read without faults and give the expected values; `template` as a string and as an array; a track `"30px"` and `"0.5"` give the track message with the path (`areas.columns.0`); an unknown key (`areas.colums`) is a fault naming it; `areas` as an array gives its own fault; `show: { aside: false }` is read; `contents` forms: free (a share above 1, `x + width` = 1.2, an empty `free`), implicit, each arrangement with its options; `offset` on a `row` is a fault; `center` with two ids; an `arrange: "circle"`; a `diagram` entry; ids twice in one entry; `contents` not an object; a faulty entry is left out while the others are read; `slotEntriesOf` returns the slots entries without `arrange` and ignores the rest; the slots `enter` values of the schema equal `SLOT_ENTRANCES` of `free/moves.ts`.
  - `src/__tests__/area-roles.test.ts`: `areaRoleOf` for each role word, `aside-l`, `aside-r`, `main-2`, `header-top`, `now`, `asides`, `section` (→ `section`), a `roles` override (`agenda` → `nav`; `header` → `section`); `ROLE_FACTS` keeps exactly `header`, `nav`, `aside`, `footer`; only `footer` has `smallText`; reading ranks give header, nav, main, section, aside, footer; `readingOrder` on the README's nested tree (with `story` set to `main`) gives `story`, `plan`, `header`, `now`, `next`, `later`, `a`, `b`, `c`, `d`; siblings of equal rank keep template order.
- Docs: none (P3.8 writes the docs once).
- Acceptance: `pnpm --filter @visual-flow/story-core test` and `typecheck` pass; the new tests cover every fault text of `schema.ts`.
- Parallel: no (every later step needs it).

### [x] P3.2 `Snapshot.areas` in the project
- Files:
  - `packages/story-core/src/areas/stored.ts` (create): `snapshotAreaSchema`, `storedAreaIssues`, as in *Stored areas*.
  - `packages/story-core/src/types.ts` (change): the import and the `Snapshot.areas` field of *Types*; stays ≤ 800 lines.
  - `packages/story-core/src/validate.ts` (change): `areas: z.array(snapshotAreaSchema).optional()` in the snapshot schema; `...storedAreaIssues(story.snapshots, elementIds)` in `referenceIssues`.
- Tests:
  - `src/__tests__/areas-stored.test.ts`: a project (built inline, pattern of `timeline.test.ts`) whose key snapshot stores the nested example's areas parses with `parseProject` and keeps `areas` (not stripped); each issue of *Stored areas* produced by a small change (a name twice, unknown parent, level 2 without parent, level 3 under level 1, `ids` on a split area, an unknown element, one element in two areas); a bad role and a negative width fail the schema with the path; a project without `areas` parses as before; `SCHEMA_VERSION` is still 2.
- Docs: none.
- Acceptance: story-core `test` and `typecheck` pass; every existing fixture and replay test passes unchanged (no project gains or loses fields).
- Parallel: yes (after P3.1, with P3.3 to P3.5; touches only `stored.ts`, `types.ts`, `validate.ts`).

### [x] P3.3 Area templates and the grid parser
- Files:
  - `packages/story-core/src/areas/templates.ts` (create): `AREA_TEMPLATE_NAMES`, `AreaTemplateName`, `AreaTemplate`, `AREA_TEMPLATES` (the table, `use` texts from terms.md), `gridOf`.
  - `packages/story-core/src/areas/parse.ts` (create): `GridCell`, `ParsedGrid`, `parseGrid`, `AreaNode`, `GridNode`, `AreaTree`, `areaTree`.
- Tests:
  - `src/__tests__/area-templates.test.ts`: every template expands to its grid and tracks; `columns` and `header-columns` with 2 and 4 `columns` and with none (3); 5 columns is a fault; `{ template: "nav-main", columns: ["30%", "1fr"] }` keeps the grid with the new widths; a template with a wrong number of `rows`; `"header-mian"` is the not-a-template fault; `"aside-l main aside-r"` and `"header / main"` are grids; `compare` has `divider`, and `divider: false` turns it off; D6: `["header", "main"]` without rows → `auto 1fr`; `["aside main"]` → `25% 1fr`; `["nav main"]` → `22% 1fr`; `["header main"]` (one row) → rows `1fr`; `["now next later"]` → three `1fr`; a `roles` override changes a default.
  - `src/__tests__/areas-parse.test.ts`: `parseGrid` spans of `["header header", "aside main"]`; an L-shaped name (`["a a", "a b"]`); a split name (`["a b a"]`); ragged rows; a bad name (`Main`, `aside_l`, 33 letters); `.` cells (`["header header", ". main"]`); only `.`. `areaTree` on the README's nested example: levels, parents, roles, leaves in order (header, now, next, a, b, c, d, story); a name in two grids; a level-3 split (a fourth level); a `split`, `roles` or `show` key that names no area; 17 leaves (a 17-name row); defaults `margin` 80, `gap` 40.
- Docs: none.
- Acceptance: story-core `test` and `typecheck` pass.
- Parallel: yes (after P3.1, with P3.2 and P3.5).

### [x] P3.4 Track sizes and the resolver
- Files:
  - `packages/story-core/src/areas/tracks.ts` (create): `TrackSpan`, `trackSpans`, `AUTO_FALLBACK`, `AUTO_MOST`.
  - `packages/story-core/src/areas/resolve.ts` (create): `AreaNeed`, `ResolvedGrid`, `AreaLayout`, `resolveAreas` (the algorithm of *Tracks and resolver*).
- Tests:
  - `src/__tests__/area-tracks.test.ts`: `fr` shares with gaps; `%` of the length less gaps (`["25%", "1fr"]` in 1760 with gap 40 → 430 and 1290); `auto` from the sizes, from the fallback (15%), capped at 50%; `9%` is a fault; `%` adding to 110 is a fault; `["60%", "60%"]` (fits per track, not together) is the sum fault; fixed tracks longer than the room → the room fault and `fr` at 0; only `%` tracks leave space empty at the end.
  - `src/__tests__/areas-resolve.test.ts`: the four worked examples of *Design* (needs stubbed: the header 110, or 55 at `unit` 0.5); an `auto` column from a stubbed width need; an `auto` row that takes the largest need of its single-row leaves and ignores a leaf spanning two rows; `across` is the leaf's resolved width (assert the stub's argument); `grids` holds the view's grid and each split's with absolute spans and `cells`; the cross-check of D1 with `measureLayout` on `["a b c", "d e e"]` with `columns: ["1fr", "2fr", "1fr"]`, rows `["1fr", "1fr"]`, gap 40.
- Docs: none.
- Acceptance: story-core `test` and `typecheck` pass; the worked example numbers hold to 1e-6 (`toBeCloseTo(value, 6)`).
- Parallel: yes after P3.3 (needs its tree types), with P3.2 and P3.5.

### [x] P3.5 Contents per leaf and what they need
- Files:
  - `packages/story-core/src/areas/contents.ts` (create): `Placement`, `placeContents` (the placement table, the faults).
  - `packages/story-core/src/areas/needs.ts` (create): `contentNeeds` (the needs table).
- Tests:
  - `src/__tests__/area-contents.test.ts` (leaves given as `ResolvedArea` literals): `row` of three icons in 80, 230, 1760 × 770 equals `arranged` with the same area and gap; `center` with `size: 0.5`; implicit one id → centre; implicit three ids in a wide leaf → row, in a tall leaf → column; `grid` with `columns: 2`; `stack` of three with offset 24 (boxes step by 24, all the same size), at `unit` 0.5 (step 12), and too many for the area (the fault); `slots` gives an entry with the leaf box as `area` and scaled `gap`/`inset`, no boxes; `free` shares to world boxes; `shown` leaves the unshown out of a row so the others share it; faults: unknown key, split key, unknown id, a child element (with `parentId`), an id in two leaves; `idsByLeaf` keeps `ids` order.
  - `src/__tests__/area-needs.test.ts`: a one-line text in a header needs 110 high (55 at `unit` 0.5) and `textWidth(text, 110)` wide; in a footer 64; a two-line text `textSize(…, 2)`; a `row` of two texts on the height axis shrinks when `across` is smaller than their widths; `column` sums heights and gaps; `grid` and `stack`; a panel uses its size from `sizes`; a drawing its own size; `slots`, `free` and a leaf without contents give `undefined`.
- Docs: none.
- Acceptance: story-core `test` and `typecheck` pass.
- Parallel: yes (after P3.1, with P3.2 to P3.4; touches only its two new files).

### [x] P3.6 One picture: keep or replace, backdrops and dividers, stored areas
- Files:
  - `packages/story-core/src/areas/continuity.ts` (create): `withKept` (D8).
  - `packages/story-core/src/areas/drawn.ts` (create): `DrawnParts`, `drawnParts` (D12).
  - `packages/story-core/src/areas/picture.ts` (create): `PictureContext`, `ResolvedPicture`, `resolvePicture`, `withExplicitBoxes`.
- Tests:
  - `src/__tests__/area-continuity.test.ts`: A `header-main` with the title in `header`, B `header-main` with only `main` → the header's entry is carried and listed in `kept`; B places the title in `main` → the header is not carried (its one id is gone); B is `aside-main` (no header) → nothing carried; B names the header with other ids → B's entry; a `main` left without contents is not carried; same name, other role (`roles` override) → not carried; a `free` header entry is carried without the keys B places; `show` of a kept header is carried, `show: { header: false }` stops it, B's own `show` wins; carried over two pictures (A → B → C).
  - `src/__tests__/area-drawn.test.ts`: a backdrop for `show.aside` with the defaults and with `fill`, `strength`, `corners`; on a split area; `compare` gives one divider between `before` and `after` over the second row only (x in the middle of the gap, width 4, at `unit` 0.5 width 2); `["a b", "a c"]` with `divider` gives one line over both rows; `["a b", "c c"]` gives one line over the first row; ids `view--divider-1` and `plan--divider-1` for a split grid.
  - `src/__tests__/areas-picture.test.ts`: `resolvePicture` of the README's single picture (elements inline) gives the stored areas with `ids` per leaf and boxes inside their leaves; with a camera the areas lie in the camera window; a snapshot without `areas` → `null`; faults from the schema, the tree and the contents carry `Snapshot "p2"` and leave everything else empty; an element called `aside--area` is the reserved-name fault; `withExplicitBoxes`: a full written box wins, a written `opacity: 0.4` stays on the computed box, a written `x` alone is replaced; `before` passed in → a kept header in the stored areas of B.
- Docs: none.
- Acceptance: story-core `test` and `typecheck` pass.
- Parallel: no (needs P3.2 to P3.5).

### [x] P3.7 Free scenes accept pictures with areas
- Files:
  - `packages/story-core/src/areas/free-fields.ts` (create): `REVEAL_ONE_BY_ONE`, `withAreaFields`, `oneByOneSteps`.
  - `packages/story-core/src/areas/move-timing.ts` (create): `AREA_MOVE_WINDOWS`, `areaMoveTiming`.
  - `packages/story-core/src/free/helpers.ts` (change): as in *Free scenes with areas*; no change to what a snapshot without `areas` and `contents` gives.
  - `packages/story-core/src/free/moves.ts` (change): `helperElements` reads `slotEntriesOf(snapshot.contents)` too.
- Tests:
  - `src/__tests__/area-move-timing.test.ts`: leaving, entering, moving and unchanged elements; an element at opacity 0 in both ends gets no window; a box changed by 0.5 is unchanged.
  - `src/__tests__/areas-free-scene.test.ts` (pattern of `free-helpers.test.ts`, through `expandFreeScene` and `assembleFreeScene` with three segments):
    - two `header-main` pictures, the title in the header only in the first: the second keeps it, at the same box; both snapshots of the project carry `areas`; no `contents` or input `areas` is left on them; `assembleFreeScene` returns a project and no faults;
    - the second picture `aside-main` with the first's three items placed in `aside` (a `column`) and a new item in `main`: the items move into the aside; the transition gets the windows of D11 (the item that enters `0.5–1`, the moved ones `0.2–1`, the title that leaves `0–0.4`); a transition with its own `timing` for one id keeps it; with `stagger` no D11 windows;
    - `reveal: "one by one"` on a picture whose `main` holds three new items (and a kept header): three steps in `ids` order, the header in none; with `build` beside it the fault; in a picture without areas it is ignored without a fault, and a `build` beside it still reveals;
    - `contents` slots in `main`: placeholders exist (`--slot-` ids) and the slots lie inside `main`;
    - `arrange` with `area: "main"` places as the leaf box; `area: "nowhere"` and a string in a picture without areas give their faults; an id in `contents` and in `arrange` gives the placed-twice fault;
    - `show` and `compare`'s divider: the elements `aside--area` and `view--divider-1` are in the scene's elements once, with states in the pictures that show them, and none in a picture that does not;
    - an explicit box in `states` for an element in `contents` wins;
    - a free picture between two area pictures breaks the chain: the third picture's empty header is not filled;
    - `contents` without `areas` gives its fault.
  - Unchanged and must pass: every `free-*.test.ts`, `apps/story/src/lib/server/__tests__/mixed-story.test.ts`, `box-demos.test.ts`, `apps/story/src/app/api/mixed-agent/__tests__/`, `free-agent/__tests__/`.
- Docs: none.
- Acceptance: `pnpm --filter @visual-flow/story-core test`, `typecheck`; `pnpm --filter @visual-flow/story test`; `pnpm --silent --filter @visual-flow/story exec tsx scripts/box-demos.ts` and then `git status apps/story/src/components/box-demos/` shows no change (free answers v1 compile byte for byte as before).
- Parallel: no.

### [x] P3.8 Checks per area, public API and docs
- Files:
  - `packages/story-core/src/areas/checks.ts` (create): `AREA_CHECK_LIMITS`, `areaFaults`.
  - `packages/story-core/src/free/design-faults.ts` (change): `DESIGN_LIMITS.smallTextHeight: 56` (with a comment), footer texts by D13; every other message unchanged.
  - `packages/story-core/src/free/faults.ts` (change): `areaFaults` in `freeFaults` after `designFaults`.
  - `packages/story-core/src/index.ts` (change): the export block of *Public API*, after the free scene exports.
- Tests:
  - `src/__tests__/areas-checks.test.ts` (projects built inline with stored areas): an empty `main` (role message), an empty `aside` (plain message), a leaf whose only element is at opacity 0.3 (empty), an interim snapshot with an empty leaf (no fault), an element 1% outside its leaf (no fault) and 10% outside (fault with the percentage), a child of a panel in a leaf is not checked by itself; a snapshot without `areas` gives nothing.
  - `src/__tests__/free-design-faults.test.ts` (extend): a text 60 high in a footer leaf → no fault; 50 high → the footer message; a text 60 high in `main` → the usual message, unchanged.
  - `src/__tests__/areas-free-scene.test.ts` (extend): `assembleFreeScene` of a picture with an empty `main` returns the empty-area fault.
- Docs:
  - `docs/product-modules/story/frame-areas/README.md`: Status `InProgress`; a short section *What the engine does today* (after section 4): the fields as built (template string or name, tracks, `gap`, `margin`, `divider`, `split`, `roles`, `show`, `contents` with the six arrangements and `free`), D2 (`area` as a name or a rectangle), D3, D4, D5, D8 to D11, D13, and what waits for P5 (diagrams, presets, anchor, looks); open question 1 answered (`auto` from the contents, D1).
  - `docs/product-modules/story/frame-areas/terms.md`: the area name rule; `.` cells; `margin`, `divider`, `show: false`; `Snapshot.areas` in *Words that already exist* (Snapshot row); footer minimum 56.
  - `docs/technical-architecture/adr-008-frame-areas.md`: in *Consequences*, the resolver line becomes "the resolver (area tree to world boxes; `%` and `auto` tracks from the contents; `measureLayout` unchanged, its grid semantics checked by a test)".
  - `docs/product-modules/story/roadmap.md`: the FA1 row names what P3 built and that `Element.anchor` comes with P5.
  - `packages/story-core/AGENTS.md`: a row for `areas/` (files and their exports, one line each, as the `free/` row does); the `free/` row mentions that a free scene's pictures may have areas.
  - Root `AGENTS.md`, feature map row *Story frame areas*: code entry points `packages/story-core/src/areas/` (`types.ts`, `schema.ts`, `roles.ts`, `templates.ts`, `parse.ts`, `tracks.ts`, `resolve.ts`, `contents.ts`, `needs.ts`, `continuity.ts`, `drawn.ts`, `picture.ts`, `free-fields.ts`, `move-timing.ts`, `checks.ts`, `stored.ts`), `free/helpers.ts`; tests `packages/story-core/src/__tests__/areas-*.test.ts`, `area-*.test.ts`.
- Acceptance: `pnpm check` passes; the box-demos check of P3.7 still holds; by hand: read the README section against D1 to D15.
- Parallel: no.

## Risks and edge cases

- **Free answers v1 change behaviour.** Everything new runs only when a snapshot has `areas` or `contents`, or a string `area`. The box demos (byte for byte) and the existing `free-*` tests guard it (P3.7).
- **Two rules for explicit boxes.** `contents` lets a written box win (D3); the snapshot-level `arrange` does not (P2). A model that mixes both may be surprised; P6's guide says it, and the placed-twice fault stops the same element in both.
- **`auto` needs are estimates.** Text widths come from `textWidth`, as everywhere in the engine. A long title in an `auto` header gets the height of one line and is scaled to fit the width; when that makes it too small, `designFaults` says so. A row only of `slots` or `free` leaves falls back to 15%.
- **Lengths scale with the view (D4)** but the rectangle form of `area` and snapshot-level `arrange` gaps do not. Tests pin both.
- **Keep across a changed grid.** A kept header in a narrower area is placed again in its new box: it moves and may shrink. That is the concept's "areas with the same name change their boxes, and what is in them moves with them".
- **The chain follows written order (D9).** A scene that jumps back to an earlier picture (a beat reusing a snapshot) still resolves each picture once, in written order; a kept area of the reused picture keeps what its written predecessor held.
- **Backdrops and dividers are real elements.** They take part in `pictureIssues` (`plate` and `shape` are backdrops there, so no overlap faults), coverage and motion checks. A model cannot name them in `reveal` steps (they are not in `known`).
- **`types.ts` is near the 800-line limit.** The `SnapshotArea` type lives in `areas/types.ts`; only the field and its import go into `types.ts`.
- **Import cycles.** `free/helpers.ts` → `areas/picture.ts` → `free/arrange.ts`, and `free/moves.ts` → `areas/schema.ts`. `areas/` never imports `free/helpers.ts` or `free/moves.ts`, and `areas/schema.ts` imports no `free/` file, so there is no cycle. The implementer checks this with `tsc` and by reading the imports.
- **P4 needs more than P3 gives.** P3 assembles one free scene with areas (`assembleFreeScene`). A reference story with several story scenes needs an entry that joins them, which P4 or P6 adds. Row 4 of the reference set ("grid with cells by name") has no `at` option in P3: it places its four items in reading order or as a 2 × 2 area grid. `at`, `widths`, `heights` and `numbers` (terms.md) are not built.
- **Concurrent edits.** Other sessions merge into `dev`; sync with `origin/dev` before the PR (memory: *Sync dev before merge*), especially `AGENTS.md`, `roadmap.md` and `free/`.

## Deviations from the master plan

1. **The resolver does not build a `FrameLayout` for `measureLayout` (D1).** The master plan's P3.2 says "resolver to `FrameLayout`, measured with `measureLayout`", and ADR-008's consequences say `measureLayout` "gains `auto` tracks". This plan computes the tracks in `areas/tracks.ts` and leaves `measureLayout` and `LayoutTrack` unchanged; a test checks that both agree on `fr` grids. P3.8 updates the ADR's wording. The lead's brief allowed this choice.
2. **Eight steps instead of five.** The draft's P3.1 to P3.5 become: P3.1 types, schema, roles; P3.2 `Snapshot.areas` (stored, validated); P3.3 templates and parser; P3.4 tracks and resolver; P3.5 contents and needs; P3.6 one picture (keep or replace, backdrops, dividers, stored areas); P3.7 free scenes with areas (derived timing, `area` names, `reveal: "one by one"`); P3.8 checks, public API, docs. P3.2, P3.3 to P3.4 and P3.5 can run in parallel after P3.1.
3. **Added from the concept and from P2's hand-over:** `reveal: "one by one"` in reading order (D10), the `stack` arrangement and `center`'s `size`, `show` backdrops and the `divider` of `compare` (D12; reference story 7 in P4 needs it), `.` empty cells, default tracks by role (D6), the string form of `area` (D2), derived timing windows between area pictures (D11), a smaller text minimum in a footer (D13).
4. **Not built here, though the concept lists them:** the `at`, `widths`, `heights` and `numbers` options of the arrangements; the "one element leads in `main`" check; the header-title size rule; all of these are in the role table for P5 or wait for a reference story that needs them. `assembleFreeProject` (the free-agent route) does not accept areas (D14).

## Review
<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

### Round 1

Findings of the review of P3.1 to P3.8, each reproduced by a script before the fix, and the lead's decisions:

| # | Kind | Finding | Decision and fix |
|---|---|---|---|
| B1 | blocking | A string `reveal` in a picture without areas became a fault, where `dev` ignores it and still reads a `build` beside it: free answers v1 that compiled on `dev` failed | Without areas the snapshot is left as it is (`withAreas` in `free/helpers.ts`); `readRenamedField` ignores the string and reads `build`. Test: ignored without areas, `build` beside it still reveals |
| B2 | blocking | `assembleMixedProject` refused a free scene with an area picture: `renamed` (mixed join) does not rename the `ids` of `Snapshot.areas`, so the joined project named unknown elements; area boxes were not moved with the scene | `mixed-join.ts` renames the element ids in `story.snapshots[].areas[].ids` only, and `shifted` adds `dx` to each `areas[].box.x`. Test in `mixed-story.test.ts`: an area picture in scene 2 gives a project without faults, prefixed area ids and shifted boxes |
| Plan-1 | plan | Role default tracks (D6) applied inside a `split` too: an aside split into two rows got a `25%` column (107 of 430 wide), a header split into title and logo got an `auto` row inside an `auto` row of 15%, and texts too small | D6 applies only in the view's grid; inside a split a track without a size is `1fr`. An `auto` track whose cell is a split area is measured from its grid's needs, recursively. Tests: header split `3fr 1fr` has no size faults; aside split into two rows fills the aside's width |
| Plan-2 | plan | A `slots` leaf with `count: 0` was an empty area: its placeholders were not counted | `areaFaults` counts a seen placeholder (`<name>--slot-<n>`) whose centre lies in the leaf as content. Test with capacity 6, count 0 |
| Plan-3 | plan | A backdrop shown again later with another look kept the first look: the scene holds one element per id | A different look takes the next id (`<area>--area-2`, …; `backdropId(area, version)`), so the old backdrop leaves and the new one enters; the same look keeps the id. Test |
| N1 | nit | A kept area carried an id B places with its own `arrange` or `slots`: a false "placed twice" fault | `withKept` also drops the ids B's `arrange` and `slots` place. Tests |
| N2 | nit | `"one-by-one"` was not read; another string was dropped silently | Both spellings are read in a picture with areas; another string there is a fault |
| N3 | nit | `areas: null` and `contents: null` were faults | Treated as absent (the P2 rule for null fields) |
| N4 | nit | Gaps longer than a grid's length gave areas of height 0 without a fault | Fault naming the grid (`areas` or `areas.split.<name>`) when `total < gap × (n − 1)`. Test with the input of the review |
| N5 | nit | `areas/` imports `../free/aliases`, which the import list did not allow | Added to the allowed imports |

Fix commit: `fix(story): review fixes for the areas engine (FA P3.fix)`.

### Round 2

Findings of the second review, on the fixes of round 1, each reproduced by a script; the lead accepted all of them:

| # | Kind | Finding | Decision and fix |
|---|---|---|---|
| Plan-A | plan | A header holding a title and a logo grew to the logo's natural size (200): the `auto` row took the largest element | In a leaf whose role has `auto` rows (`header`, `nav`, `footer`), each element's height need is capped at the role's `autoTextHeight` (110; 64 in a footer), its width scaled with it; a two-line text keeps two lines (`needs.ts`). Tests in `area-needs` and `areas-free-scene` (the header stays 110) |
| N1 | nit | A split's need summed its lines, so `fr` lines of unequal needs shrank below them (`nav-a nav-b` 150/250 gave 200 each; the 3-level case gave `r2` 65 of 70) | `tracksNeed`: `fr` lines need the largest need per share × all shares, `%` lines their need ÷ share (the largest wins), `auto` lines add theirs, plus the gaps. Tests: two-row split header, `nav-b` ≥ 250, `r2` ≥ 70 |
| N2 | nit | A kept area listed an element B moves away with a full box in `states`: "reaches 100% outside its area" | A kept leaf drops the ids whose written box has its centre outside the leaf, from the carried entry and the stored `ids`. Test with the review's input (no outside fault; the header is then empty, which `areaFaults` reports); a title nudged inside the header stays listed |
| N3 | nit | Any element with a `--slot-<n>` id counted as a placeholder | Only elements of kind `shape` with such an id count. Test |
| N4 | nit | An area's backdrop that changes its look swapped in two separate windows (old out `0–0.4`, new in `0.5–1`): a gap with no backdrop | The old backdrop fades in `0–0.5`, the new one in `0.3–0.8`, overlapping. Test |
| N5 | nit | `reveal: "together"` (spec v2's other word) on a picture with areas was a fault | Read as no reveal, without a fault. Test |

Fix commit: `fix(story): areas engine, review round 2 (FA P3.fix2)`.
