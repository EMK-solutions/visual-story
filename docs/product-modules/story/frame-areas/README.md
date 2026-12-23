# Frame areas: how a picture divides its space

> **Module:** Story playback
> **Status:** `InProgress` (the engine is built, see [section 5](#5-what-the-engine-does-today); diagrams, move presets and the view anchor are built; the spec v3 guide and a first round of model drafts exist, P6)
> **Decision:** [ADR-008](../../../technical-architecture/adr-008-frame-areas.md) (Proposed)
> **Terms:** [terms.md](./terms.md) · **Versions and migration:** [migration.md](./migration.md)

This is the concept we will build next. It replaces the two regions of spec v2 (`title` and `body`) and its 13 layouts with four families:

- **areas**, a grid of named parts of the frame that may nest;
- **arrangements** and **diagrams**, how elements sit in one area;
- **moves**, how one picture becomes the next.

It also folds free scenes ([ADR-007](../../../technical-architecture/adr-007-free-pictures.md)) into the same format, so the model writes one kind of picture.

## 1. The picture in four layers

![A picture in four layers: areas, placement, elements, moves](./diagrams/01-picture-layers.svg)

| Layer | Says | Written by |
|---|---|---|
| 1. **Areas** | How the frame is split, and what each part is for (its **role**) | The model, as a grid of names, like CSS `grid-template-areas` |
| 2. **Placement** | How elements sit in one leaf area: an **arrangement** (row, column, grid…), a **diagram** (timeline, tree…), or **free** boxes | The model picks one per leaf area |
| 3. **Elements** | What is seen: text, icon, card, number, drawing, map | The model, as today |
| 4. **Moves** | How the picture becomes the next | The engine derives them, as in ADR-003; the model may name a **move preset** or write timing itself |

The engine measures layers 1 to 3 into one box per element (`Snapshot.states`), as `place` and the free helpers do today. The player is unchanged: it reads boxes.

## 2. Principles

The principles as the product owner set them, each with a comment. Where the comment proposes something else, it says so.

### P1. Areas by default, free where areas get in the way

The model places elements in one of two ways:

- **with areas** (preferred): the picture names its areas, and elements are arranged in them;
- **free**: the model writes every box in world units and moves the camera as it likes. This is for cinematic scenes: a journey over a large canvas, a map, a drawing that is the whole picture.

> **Decided: one format, not two modes.** A free picture is a picture without areas, not a separate mode with its own answer format. And a leaf area can hold free boxes, given as shares of the area. So the choice is per area, not per scene: a header that stays, and a cinematic drawing in `main` below it.
>
> **Why.** Mixed mode today joins two formats scene by scene (`mixed-story.ts`), and an element can't move from a free scene into a layouts scene. With one format the two are one story, and the most common hybrid, a fixed frame around a free picture, can be written at all.
>
> **Caution, from the gallery.** Free scenes beat the spec route because the spec forced a few plain parts ([ADR-007](../../../technical-architecture/adr-007-free-pictures.md)). Areas must not bring that back. They only split space: what goes in an area stays the model's choice, and so do free boxes and drawings.

### P2. The top-level split: any grid, with named areas

1. **Any grid.** The frame is split by a grid of names, as in CSS. Common cases:

   ![Common top-level area templates](./diagrams/02-area-templates.svg)

   The templates in the picture are examples, not a closed list. Two narrow columns around a wide one is `"aside-l main aside-r"` with `columns: ["20%", "60%", "20%"]`. The model is not limited to a catalogue of grids.

2. **Names carry a role.** The area's name gives its role when the name is one of the role words: `header`, `main`, `aside`, `nav`, `footer`. Any other name (`now`, `before`, `inputs`) is a `section`. `aside-l` and `aside-r` are both `aside`: the role is the word before the first `-`. A `roles` map can override the role of a name. Roles and how the engine uses them are defined in [terms.md](./terms.md#roles).

> **Decided: "areas", not "regions".** CSS calls these parts *grid areas*, and models and people know `grid-template-areas`. The map element kind `region` (a country or canton, ADR-004) is renamed `map-region`, so the plain word is not reserved for maps.
>
> **Decided: the role is `header`, not `title`.** The area holds the title, and often more: a subtitle, a logo, a date, "Step 2 of 4". `title` stays the name of the text style (`style: "title"`). This follows HTML: `<header>` holds the `<h1>`.

### P3. Areas nest, up to 3 levels

An area may hold its own grid of areas instead of elements. The frame's split is level 1, a split inside one of its areas is level 2, and one inside that is level 3.

![Nesting up to three levels](./diagrams/03-nesting.svg)

Your example, two rows with their own insides, is the picture above:

- the top row (`plan`) is a header over three columns;
- the third column (`later`) is a 2 × 2 grid;
- the bottom row (`story`) holds free boxes.

> **Comment: 3 levels is right.** At 1920 × 1080, with the smallest text (20 px, `MIN_TEXT`) and icon (48 px) the checks allow, a fourth level would hold almost nothing readable. Cards and groups that hold their own parts are elements, not areas: their insides don't count as a level.

### P4. Arrangements, diagrams and moves: the old layouts, sorted

You are right that the 13 layouts mix three things. Sorted:

![Four families](./diagrams/04-families.svg)

| Old layout | Is really | New name | Why |
|---|---|---|---|
| `center`, `row`, `column`, `grid` | how elements sit in one area | arrangements `center`, `row`, `column`, `grid` | Pure placement, no lines. Already the free helper `arrange` |
| `columns` | a split of space | area template `"a b c"` | Each column is an area, with its own arrangement |
| `sidebar` | a split of space | area template `"aside main"` | The rail is an `aside` area |
| `compare` | a split of space, plus a divider and headers | area template `"before after"` with a `divider` | Two sections side by side. Each side may hold anything |
| `sequence` | elements in a row, with arrows | diagram `flow` | Lines and order are part of it |
| `timeline`, `tree`, `cycle` | elements on a shape, with lines | diagrams `timeline`, `tree`, `cycle` | Same |
| `ring` | items around a hub, with lines | diagram `hub` | "Ring" said the shape, not the meaning |
| `sides` | inputs, a system, outputs, with arrows | diagram `in-out` | Its parts are not areas: the arrows join them |
| `zoom into X` + `sidebar` (old `rail-detail`) | a move | move preset `walkthrough` | It is about how pictures follow each other |
| `others: keep` and the corner rule | a move | move preset `pin` | Same |
| `others: dim` | a move | move preset `dim` | Same |

Rules for diagrams, from the [minimal guide proposal](../plans/mixed-mode/minimal-guide-proposal.md#the-presets-that-bake-in-too-much):

- lines and arrows are options with defaults, never forced (`lines: none | straight | elbow | arrows`);
- each diagram says what it can't do, and "write it free" is always the way out.

**Do the presets need a title baked in? No.** No arrangement, diagram or move holds a title. A title is a text element in a `header` area, and any area can have a header row (the `plan` area above has one). The old `title` region and `title-layout` become the `header` role and an arrangement in that area.

> **Proposed: area templates as presets too.** The common grids get names a model may use instead of writing the grid: `header-main`, `columns`, `aside-main`, `compare`, `holy-grail`… Each name is shorthand for a grid the model could write out, so the two always agree. Its track sizes are defaults: `columns` and `rows` given with the template name override them.

### P5. A new version beside the old one

Less breaks than it seems, because the player reads boxes, not authoring formats:

![Versions](./diagrams/06-versions.svg)

- **Spec v2** (title and body, 13 layouts, the `place` verb) is frozen: it gets no new fields. Its stored specs keep compiling, and its tests keep running.
- **The free answer v1** (L0 guide, `arrange`, `build`, `fill`, `stagger`, templates; in v3 `build` is called `reveal` and `fill` is called `slots`, and the old names stay accepted) becomes part of **spec v3**: a v1 picture is a v3 picture without areas. Its helper code moves from `apps/story/src/lib/server/` into story-core.
- **Spec v3** is this concept.
- **Every compiled project plays as before.** Migration is only for sources we want to edit or regenerate in v3, and they become the test set. The proposed marks per story are in [migration.md](./migration.md).

## 3. What the model writes

The names of this section were reviewed against today's names; the reasons are in [terms.md](./terms.md#names-reviewed).

A sketch, to be fixed in the plan. It extends the free answer, so a v1 free picture is still valid.

**One picture with areas:**

```jsonc
{
  "id": "p2", "kind": "key",
  "areas": {
    "template": ["header header", "aside main"],
    "columns": ["24%", "1fr"],
    "rows": ["auto", "1fr"],
    "gap": 40
  },
  "contents": {
    "header": { "arrange": "row", "ids": ["title"] },
    "aside":  { "arrange": "column", "ids": ["genetics", "ecology", "evolution"] },
    "main":   { "diagram": "timeline", "ids": ["y1998", "y2007", "y2021"], "lines": "straight" }
  }
}
```

**Nested areas.** Area names are unique in a picture, and `split` gives the grid of an area that is split into areas. The `contents` keys stay flat.

```jsonc
"areas": {
  "template": ["plan", "story"], "rows": ["3fr", "2fr"],
  "split": {
    "plan":  { "template": ["header header header", "now next later"], "rows": ["auto", "1fr"] },
    "later": { "template": ["a b", "c d"] }
  }
},
"contents": {
  "header": { "arrange": "row", "ids": ["title"] },
  "now":    { "arrange": "column", "ids": ["invoice", "reminders"] },
  "a": { "ids": ["export"] }, "b": { "ids": ["login"] },
  "story":  { "free": { "route": { "x": 0.05, "y": 0.1, "width": 0.9, "height": 0.8 } } }
}
```

**Rules:**

| Rule | Detail |
|---|---|
| Tracks | `%`, `fr`, or `auto` (the size of what is placed, e.g. a header as high as its title). Each `%` at least 10 |
| Grid | `template` rows of names; a name spans the cells it fills, as a rectangle (as in CSS) |
| Depth | at most 3 levels; at most 16 leaf areas in a picture |
| Leaf | holds elements through `contents`: one arrangement, one diagram, or `free` (boxes as shares 0 to 1 of the area) |
| Explicit boxes win | a box in `states` overrides what placement computed, as with `arrange` today |
| No areas | the picture is free: boxes in world units, any camera (today's free scene) |
| The view | areas are laid out in the picture's camera window, the view, minus a margin (80 units at full size) |
| Visible areas | areas are invisible by default; `show: { "aside": { "fill": "neutral" } }` gives one a backdrop (a panel the engine adds) |

**Moves.** The engine derives them between any two pictures, as `place` does today: what stays moves, what is new enters, what is not listed leaves. Roles add two things:

- **Defaults per role:** `header`, `nav`, `footer` and `aside` keep what they hold until a picture gives them other content or drops the area. `main` and sections replace.
- **Area moves:** when the grid changes (an aside appears), areas with the same name change their boxes, and what is in them moves with them.

Move presets are named on the picture or the transition, and each one expands to snapshots and timing the model could write itself:

| Move preset | What it does |
|---|---|
| `reveal` | the leaf's elements come one by one, one per speech segment (spec v2's `reveal`, the free helper `build`) |
| `stagger` | groups move one after another (today's `stagger`) |
| `walkthrough` | items leave `main` for an `aside` one by one, while `main` shows the detail of each |
| `pin` | an element goes to a `footer`, a corner or an `aside`, and stays there across pictures |
| `dim` | everything but the named elements fades back |
| camera | `zoom` into an element or an area, `travel`, `back` (today's `via`) |

## 4. How roles drive the engine

![Roles in motion](./diagrams/05-roles-in-motion.svg)

The full table is in [terms.md](./terms.md#roles). In short, the engine uses roles for:

| Use | Example |
|---|---|
| **Continuity** | An area with the same name and role in the next picture is the same place: what it holds doesn't move |
| **Keep or replace** | `header`, `nav`, `footer` and `aside` keep their content by default; `main` and sections replace theirs |
| **Looks** | An element that moves into an `aside` or `nav` takes the compact look (icon and short label); one in a `footer` takes small type |
| **Size rules** | The title in a `header` is never smaller than the largest label below it; a `footer` may use smaller type than the usual minimum |
| **Camera** | `header`, `nav` and `footer` are anchored to the view (`Element.anchor: "view"`, new): they stand still on screen while the camera travels or zooms |
| **Move presets** | `walkthrough` needs a `main` and an `aside`; `pin` looks for a `footer` or a corner |
| **Nav** | The `nav` entry of the current scene is lit by itself (new). Today the *Chapters* demos park each chapter's icon in a rail by hand |
| **Checks** | Elements stay inside their area; an empty leaf area is a fault; `main` has one element that leads |
| **Reading order** | Header, nav, main, aside, footer: the order for reveal steps, captions and screen readers |
| **Labels** | The key-frame gallery groups frames by their top-level template (`frame-labels.ts`) |

## 5. What the engine does today

Phase P3 of the [plan](../plans/frame-areas/master-plan.md) built the engine in `packages/story-core/src/areas/`. A free scene (`expandFreeScene`, `assembleFreeScene`) takes pictures with areas; the player only reads boxes, and the measured areas are stored on `Snapshot.areas` for editing, roles and labels. The decisions (D1 to D15) are in [P3-areas.md](../plans/frame-areas/P3-areas.md#decisions).

**Fields as built:**

| Field | What it takes |
|---|---|
| `areas.template` | the name of an area template (`header-main`, `compare`…), or a grid: rows of names as a list, or one string with `/` between rows. `.` is an empty cell. A single word that is no template is a fault, so a typo never becomes an area |
| `columns`, `rows` | tracks `"1fr"`, `"25%"`, `"auto"`. Omitted: the template's, else, in the view's grid, by role (`header`, `nav`, `footer` rows `auto`; `aside` columns `25%`, `nav` `22%`), else `1fr`; inside a `split`, `1fr`. A cell that spans every column (a header across the width) takes no part in its column's default, one that spans every row none in its row's, so `["header header", "aside main"]` gives the aside its 25% (FA P5.8a) |
| `gap`, `margin` | space between tracks (40) and around the areas (80), in design pixels of the 1920 × 1080 frame, scaled with the view: a camera 960 wide halves them on the world, so they look the same on screen. Gaps longer than their grid are a fault |
| `divider` | a thin line in each column gap where the areas on its two sides differ; `compare` has one |
| `split` | the grid of an area, by its name; areas nest at most 3 levels, at most 16 leaves |
| `roles` | a role set by hand; otherwise the name (`aside-l` is an `aside`), else `section` |
| `show` | a backdrop behind an area (a flat plate, `neutral` at 0.12 unless `fill`, `strength`, `corners` say otherwise); `false` stops one that would be kept. Shown again later with another look, the backdrop gets a new id (`<area>--area-2`): the old one fades out while the new one fades in |
| `contents` | per leaf: `center` (with `size`), `row`, `column`, `grid`, `slots`, `stack` (with `offset`), an entry without `arrange` (`center` for one id, else a row in a wide leaf and a column in a tall one), `free` boxes as shares 0 to 1 of the leaf, or a diagram (P5) |
| `walkthrough`, `pin`, `dim`, `lit`, `texts` | fields of the picture beside `areas` (P5; see below and [terms.md](./terms.md#move-presets)) |

**Rules as built:**

- **`%` tracks** are shares of the length less its gaps, so `["25%", "75%"]` with a gap fits exactly. **`auto` tracks** take the size of what the leaf holds: a text one line high (110, 64 in a footer), scaled down to the leaf's width; in a `header`, `nav` or `footer` an icon or logo counts as one line too, so the row stays one line high; an area split into areas, what its grid needs (so that each of its tracks gets what it needs); a leaf of `slots` or `free` boxes gives 15% (open question 1, answered: the resolver measures the contents itself, and `measureLayout` stays as it is; a test checks both agree on `fr` grids).
- **`area` in `arrange` and `slots`** is the name of an area of the picture, or a rectangle `{ x, y, width, height }` in world units as before.
- **Explicit boxes win**: a box written in `states` (all of `x`, `y`, `width`, `height`) beats the one `contents` computes; other written fields (`opacity`, `value`…) stay on top of a computed box. The picture-level `arrange` keeps its own rule (its box wins), and an element placed by both is a fault.
- **Keep or replace**: a leaf the next picture names but fills with nothing keeps what the picture before held in it, when it has the same name and role there and the role keeps (`header`, `nav`, `aside`, `footer`). The kept elements are placed in the leaf's new box, so they follow the area when the grid changes; an element the next picture places itself (in `contents`, `arrange` or `slots`, or with its own box outside the area) is not kept. A `main` or section left empty is a fault. The chain follows the written order of the scene's snapshots; a picture without areas breaks it.
- **`reveal: "one by one"`** (or `"one-by-one"`; `"together"` is no reveal): one step per element the picture places in a `main` or section leaf that the one before did not place, leaves in reading order, `ids` order within a leaf. What a `header`, `nav`, `aside` or `footer` brings is there at once, so a first picture's title and labels are no steps. Another word is a fault; in a picture without areas a word is ignored, as in free answers v1.
- **A text alone in a leaf** (`center` or no `arrange`, no `fit`) gets the leaf's width and one line as high as the leaf allows, at most the role's text height (110, 64 in a footer, 88 in a `header` at level 2 or 3) and low enough that its words fit across. A title card, a text alone in a `main` that is the whole view, may be 200 high (P5.7). It is never below 80 as seen (56 in a footer); a longer title is cut with "…" and faulted (TM P6).
- **`row` and `column`** spread over the leaf in equal cells (`align: "spread"`, the default), or pack at one end with `align: "start"`, `"center"` or `"end"`, so a list starts at the top. `inset` keeps them that far from the leaf's edges on every side (P4.3).
- **Moves between two pictures with areas** without a `stagger`: what leaves fades in the first 40%, what moves goes from 20% to the end, what enters comes in the second half. The helpers' timing and the model's own `timing` win.
- **Checks**: a key picture's leaf with nothing seen in it is a fault (the placeholders of `slots` count as something); so is an element reaching more than 2% (of its own area) outside its leaf. A text in a `footer` may be 56 high as seen instead of 80.

**Stories with several scenes** (P4): `assembleFreeStory` (`packages/story-core/src/free/story.ts`) builds a free answer with several story scenes as one project. All its pictures are expanded as one free scene: one element set, one chain of pictures in written order, so a header stays and an element moves across a scene boundary (the October scene of the planning board flows into November by a move, not a cut). The beats are then grouped back into their scenes, the steps of a `reveal` with the beat they come from.

**The reference set** (P4): six stories written by hand in spec v3, rows 1, 2, 3, 4, 7 and 11 of the [first wave](./migration.md#first-wave-the-v3-reference-set-proposed). Each answer is `apps/story/frame-areas/<id>.answer.json`, beside the project it compiles to (`<id>.project.json`, written only by `apps/story/scripts/frame-areas.ts`). Each speaks the words of its gallery pattern. The player shows them in the parked section *Static-slide presets*, one group per story, beside the kept v1 of its old use case; the gallery lists each as version `v3-hand` of its pattern. A test (`apps/story/src/lib/server/__tests__/frame-areas.test.ts`) checks that each compiles without faults to the committed project, keeps what its kept areas hold, and has the pictures, scenes and levels of the plan.

**Diagrams** (P5): a leaf's entry `{ "diagram": "flow" | "timeline" | "tree" | "hub" | "cycle" | "in-out", … }` is placed by spec v2's geometry (`placeBody`) in the leaf's box (`areas/diagram.ts`). Its lines come from its ids, not from the geometry, and the engine draws them as connectors seen only when both ends are seen; in a move, a new line draws in the last 40% and a line that goes retracts in the first 35%. The schema names what a diagram needs and refuses (`a tree needs "main" and "ids".`, `an in-out has no "ids".`, `only a flow or a timeline has a "direction".`, `"x" is listed twice.`); a count spec v2 refuses is a fault of the leaf (`…: contents.main: …`, for eight stops one with `at most 7 stops`). A `flow` and a `timeline` run across, or with `"direction": "down"` one under another on one middle line, which suits a tall or narrow picture; a timeline that goes down is placed by the geometry of a sequence, with a timeline's plain lines, counts and words in its faults (spec v2's own `timeline` has no direction). Its items are measured with the project's measurer (`itemSpec` gets the scene's measuring; panels keep their own size).

**The view anchor** (P5): `Element.anchor: "view"` (top-level elements only; a child follows its parent) is resolved in the timeline, not at compile time: during a move, an anchored element blends its two ends as places on screen and is put back into the world through the camera of that moment (`anchor.ts`: `toView`, `fromView`; `stateAt`, `blendSnapshots`). So it stands still on screen for every ease and path, also with a timing window, and the player, step mode and the checks see the same. The engine sets the field (`areas/anchor-fields.ts`) on an element that, in every move that changes the camera and in which it is seen, is in a `header`, `nav` or `footer` leaf, in a corner pin, the backdrop of such a leaf or a divider, or is in a leaf (also an `aside`) that the move's second picture keeps from the first (D8); an answer's own `anchor` wins. Projects without camera moves are unchanged. The player draws anchored elements and their parts in a layer above every world element, so the world passes under them. The motion check does not count a crossing between an anchored element and a world element when the camera changes, the anchored element stays at its place on screen and the world element's world box stays the same in the move: that element moves on screen only because the camera moves, as content scrolls under a header (P5.10a, review of P5).

**`dim` and `lit`** (P5, `areas/fade.ts`): per picture, never carried. `dim: { "ids" }` fades those ids, `dim: { "keep" }` everything in `main` and section leaves but those, `lit` the other entries of its `nav` or `aside`; faded is `min(opacity, 0.55)`. A state written without `opacity` fades as if it were 1. Faults: `"dim" is { "ids": [ … ] } or { "keep": [ … ] }.`, `dim "keep" needs areas; name the elements to fade with "ids".`, `lit "x" is not in a nav or aside area of this picture.`

**The compact look** (P5, `areas/compact.ts`): a panel that comes into an `aside` or `nav` from an area of another role, or that is pinned, is its first icon (78 square) and its first text (66 high, as wide as its words) in a row 110 high; its other parts are hidden, and it never grows in a wide cell, and never shrinks in a narrow one: its row takes at most the cell, and a long first text is drawn smaller, then cut with "…" (TM P8.9). It stays compact while it stays in an area of that role. The design checks exempt the change of shape, and its icon is checked against 64 instead of 96 (`DESIGN_LIMITS.compactIcon`, P5.4b).

**Panel types** (TM P8, [text-and-fonts.md *Panel types and size*](../text-and-fonts.md#panel-types-and-size)): every panel of a spec v3 answer names its `type`: `card`, `tile`, `bar`, `note`, `badge` or `generic`. The type and the cell its area gives it decide its size on screen, by the grid and flex model of CSS: in a row, column or grid that spreads its cells a panel takes its cell along the line and fills across it, packed, in `center` or alone it keeps its shape; the type refines this per axis (a `tile` always keeps its shape, a `bar` takes the whole width). `sizing` overrides the type per axis (`shape`, `fill`, a share of the cell, `hug`) and `match` gives panels of one picture one size; a picture's `types` draws a panel as another type from then on. A panel's children keep their size when its shape changes, so panels are no longer checked for their shape between pictures. Mixed mode reads a missing type as `generic`.

**`walkthrough`** (P5, `areas/walkthrough.ts`): writes the target `aside` (else `nav`) as a column packed at the top, gap 16. In the move into the picture all its ids start one after another over the first 60%, those that move and those that enter alike, each with its parts, so a panel never arrives empty; what else enters comes from 60% (P5.4b). The move counts as choreographed, as with a `stagger`. Faults: `walkthrough needs an aside or nav area; add one or name it with "to".`, `walkthrough goes to an aside or nav area; "main" is a main.`, `contents.aside is written; walkthrough fills it.`

**`pin`** (P5, `areas/pin.ts`): to a `footer` or `aside` leaf (the ids join it and stay by keep or replace) or to a corner (32 from the view's edges, kept until a picture places the id, `cornerFaults` when it covers a placed element). Faults: `pin goes to a footer or aside area, or to a corner (…); "main" is neither.`, `"x" is pinned and placed in "main"; do one.`, `pin needs areas.`, `pin names elements that do not exist: x.`, `pin the panel "goal", not its part "goal-name".`

**The title morph** (P5, `areas/texts.ts`): `texts: { "title": "Team board · November" }` gives a header text new words through a version element (`title--text-2`) in its place; the two crossfade (0 to 50%, 30% to 80%). Faults: `texts names "x", which no header area of the picture holds.`; an element of the answer named like a version: `"title--text-2" is a name the engine uses for the new words of "title" (texts); rename the element.`

**Sizes shared by kind** (P5.6): panels with equal units that keep their shape, packed at one end of a `row` or `column`, take the smallest scale any of them gets, and the leaf is packed again (G10); numbers that one `contents` entry places together take the width of the widest (`areas/stat-widths.ts`, G12), and a number keeps the decimals it is written with. A text in a nested header is at most 88 (G11); icons and logos there keep the line of 110. Area backdrops are no panels for the shape check (G2); a number that counts in a `reveal` counts only in the first step it is seen in (G9).

**Fields a free answer may write** (review of P5, `free/fields.ts`): snapshots, transitions, elements and a transition's `stagger` have a list of known fields. Any other field is a fault instead of being dropped without a word: a field of spec v3 written in the wrong place says where it belongs (`"show" belongs inside "areas".`, `"stagger" belongs on a transition.`, `"anchor" belongs on an element.`). A snapshot may write `types` (a panel drawn as another type from that picture on, TM P8.8), a misspelling names the field it means (`"dims" is not a field of a snapshot; did you mean "dim"?`).

**Contents the layout can not measure** (RS P5.fix, `free/content-faults.ts`): the layout runs before the project is validated, so a figure without a `label`, words that are a number or null, a number that is words, or a `kind` that does not exist made the assembly throw. They are checked first, for every element and everything inside its panels, templates filled in, and the fault names the element and what to write (`Element "wait": a figure needs a "label", the words beside its number: write "label": "…" in its "content".`). An empty label is allowed.

**Checks of every still** (review of P5, `free/still-faults.ts`): in every picture of a free answer, key or interim, a camera keeps the frame's shape (`a camera keeps the frame's shape (height = width × 9/16); this one is 960 × 720.`, within 1 unit), and no text covers more than 20% of the smaller box of another seen text or icon (`texts overlap: "door" and "hall".`); two parts of one panel, and a part and its parent, do not count, and a lane's title counts as a text in the lane's top left corner.

**Not built:** named columns for `header-columns` (G5): the guide says to write the grid when columns keep their names (`["header header header", "now next later"]`). The camera `zoom` preset and the check that one element leads in `main` stay unbuilt: the P6 guide does not ask for them and the stories write their camera.

**The guide and the drafts (P6):** the spec v3 guide is `apps/story/mixed/v3/core.md` (loaded by `src/lib/server/v3-guide.ts`; the style, pace and colour parts are the L0 part files). It teaches areas, the templates `main`, `header-main`, `header-main-footer`, `columns`, `header-columns`, `rows`, `aside-main`, `main-aside`, `holy-grail` and `compare`, contents, the six diagrams, keep or replace, derived moves, `reveal`, `dim`, `pin`, `texts`, `stagger`, `timing`, `via` and pictures without areas. It leaves out `walkthrough`, `lit`, the role `nav`, the compact look as a technique and writing `anchor`, because they wait for playback modes; the engine still accepts them. The route `/api/v3-agent` has three modes: `model` (up to three attempts in one chat), `prompt` (the system prompt and user message, no model call) and `answers` (checks answers written elsewhere, for the agent path). The runner is `mixed-run --format v3` with `--set sol|opus`, `--prompt <dir>`, `--answers <dir>`, `--gallery` and `--keep-faults`; the report tables come from `scripts/v3-report.ts`. A worktree's server reads the main checkout's `.env.local` once at start (`src/instrumentation.ts`, `shared-env.ts`). Ten drafts (five by GPT-6.2 Sol, five by Opus 5.5) are gallery versions `v3-sol` and `v3-opus`, judged against `v3-hand`: see [the report](../test-plans/frame-areas-v3-drafts.md).

**Areas in "How this frame was made"**: the inspector under the player and in the gallery's Play view lists a v3 frame's top-level areas by type (`Frame areas: header, main`), each with its share of the view, the number of items it holds and its nested areas, plus the items outside every area, which have their own boxes. It reads the areas the engine stored on the snapshot (`Snapshot.areas`, `src/lib/frame-area-rows.ts`), so it works for every v3 story, hand-written or drafted. For a gallery version `v3-…` it also reads the answer (`frame-areas/<id>.answer.json`, or `frame-areas/drafts/<id>.<model>.answer.json` for a draft): the badge names the template (`areas: header-main`, or `own grid`) and "As written" shows the picture as the model wrote it. Older formats show no areas.

**The reference set, part 2** (P5): rows 5, 6, 8, 9, 10 and 12 (`fa-genetics`, `fa-keep-goal`, `fa-food-bank-history`, `fa-org-chart`, `fa-launch-review`, `fa-place-route`), beside part 1 in the player and the gallery. Row 10 speaks words of its own (`apps/story/frame-areas/fa-launch-review.narration.md`) and has no gallery version.

## 6. What it gives over spec v2 and free scenes

| Need | Spec v2 | Free scenes | Areas (v3) |
|---|---|---|---|
| Any grid: 3 columns under a header, two narrow and one wide, rows | Partly, fixed bands | Yes, box by box | Yes, by name |
| Footer, right aside, nav | No (roadmap KL7) | By hand | Yes |
| A layout inside a layout | No | By hand | Yes, 3 levels |
| A drawing beside a list | No | Yes | Yes: `free` in one area, `column` in another |
| Things that stay on screen across pictures | `others: keep` | By hand | By role |
| A review note can name a part | Yes (fields) | Hard (boxes) | Yes (areas and roles) |
| Cinematic journeys over a large canvas | No | Yes | Yes: a picture without areas |

## 7. Open questions

1. **Auto tracks.** Answered in P3: the resolver computes track sizes itself, `auto` from the size of what the leaf holds; `measureLayout` is unchanged (see [section 5](#5-what-the-engine-does-today)).
2. **Area moves on a camera move.** When the camera zooms and the new picture has a new grid, should the old areas fade or follow the camera? Proposal: what is anchored to the view stays, the rest follows the world.
3. **How many presets.** Start with the arrangements and `reveal`, `stagger`, `pin`, then add diagrams and `walkthrough` only where the models' own versions are worse, as in the [L0 levels](../plans/mixed-mode/minimal-guide-proposal.md#the-levels).
4. **Maps.** A map is an element in a leaf area. The map verbs (`zoom`, `open`, `raise`) keep working inside it, and a country or canton on it is a `map-region`.
