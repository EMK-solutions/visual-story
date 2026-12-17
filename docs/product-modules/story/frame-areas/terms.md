# Frame areas: terms

> **Status:** `ToDo` (proposed with [ADR-008](../../../technical-architecture/adr-008-frame-areas.md))
> **Concept:** [README.md](./README.md)

These words are for the model's guide, the docs and the code alike. Where HTML or CSS has a word for the same thing, we use it, so models and people read it without a definition.

## Words that already exist and keep their meaning

| Term | Meaning | Defined in |
|---|---|---|
| **Project, story, scene, beat, speech segment** | The story structure | [AGENTS.md glossary](../../../../AGENTS.md#glossary), [ADR-002](../../../technical-architecture/adr-002-story-engine.md) |
| **Snapshot** | One still: a box per element, an optional camera. `key` (a stop) or `interim`. A picture with areas stores them, measured, in `Snapshot.areas` (name, role, level, parent, box, and on a leaf the ids it holds); the player ignores them | `types.ts` |
| **Picture** | A key snapshot as the author or the model describes it, before code measures it. After measuring it is a snapshot | [ADR-003](../../../technical-architecture/adr-003-key-snapshot-picture.md) |
| **Element** | Something seen, with a stable id across pictures | `types.ts` |
| **View** | The camera window of a picture: the part of the world the frame shows | `Snapshot.camera` |
| **Map region** | A country, canton or state on a map: the element kind `map-region` (was `region`; stored stories with `region` still load). "Region" alone is not a term of the engine | [ADR-004](../../../technical-architecture/adr-004-story-maps.md) |

## New words

| Term | Meaning | HTML or CSS analogue |
|---|---|---|
| **Area** | A named rectangle of the view. Either a **leaf area**, which holds elements, or a split area, which holds a grid of areas | grid area (`grid-template-areas`) |
| **Area name** | Lower case letters and digits, words joined by `-` (`aside-l`, `now`, `q3-plan`), at most 32 characters, unique in a picture | grid area name |
| **Area grid** | How an area (or the whole view) is split: `template` (rows of names; `.` is an empty cell), `columns`, `rows`, `gap`, and `divider` (a thin line in each column gap where the areas on its two sides differ) | `display: grid` with `grid-template-areas` |
| **Margin** | Space between the view's edge and its areas: 80 design pixels unless `margin` says otherwise. It and `gap` scale with the view, so they look the same at any zoom | `padding` |
| **Backdrop** | A flat panel the engine draws behind an area its `show` names. `show: { "header": false }` stops one that would be kept | `background` |
| **Area tree** | All the areas of one picture, at most 3 levels deep | the DOM tree of the layout boxes |
| **Level** | 1 is the split of the view, 2 a split inside a level-1 area, 3 a split inside a level-2 area | nesting depth |
| **Role** | What an area is for. It comes from the area's name (below) and tells the engine how to treat it | semantic element (`<header>`, `<main>`…) |
| **Area template** | A named, common grid: `header-main`, `columns`, `aside-main`… Shorthand for a grid the model could write out. Its track sizes are defaults that `columns` and `rows` override | a page template |
| **Placement** | What a leaf area does with its elements: one arrangement, one diagram, or free boxes | — |
| **Arrangement** | Elements set out in one area without lines: `center`, `row`, `column`, `grid`, `slots`, `stack` | flex and grid items |
| **Diagram** | An arrangement with lines and a meaning: `flow`, `timeline`, `tree`, `hub`, `cycle`, `in-out` | — |
| **Free placement** | Boxes the model writes itself: as shares (0 to 1) of a leaf area, or, in a free picture, in world units | `position: absolute` |
| **Free picture** | A picture without areas: world units, any camera. For cinematic scenes | — |
| **Move** | The change from one picture to the next. **Derived**: computed by the engine by comparing pictures. A **move preset** (`reveal`, `stagger`, `walkthrough`, `pin`, `dim`) expands to snapshots and timing the model could write itself | CSS transitions |
| **Anchor** | Where an element is fixed: `world` (default; it moves with the camera) or `view` (it stands still on screen while the camera moves) | `position: fixed` |
| **Spec v3** | The authoring format of this concept | — |

## Roles

The role is the area's name when the name is a role word, or the word before its first `-` (`aside-l` → `aside`). Any other name is a `section`. A `roles` map may set a role by hand (`"roles": { "agenda": "nav" }`). Area names are unique in a picture.

| Role | Typical place | Holds | The engine… |
|---|---|---|---|
| **`header`** | A row across the top of the view, or of a section | The title, maybe a subtitle, a logo, a date, "Step 2 of 4" | keeps its content until a picture gives other content; morphs a changed title in place (same element, words cross-fade); keeps the title at least as large as the largest label below it; anchors it to the view while the camera moves |
| **`main`** | The largest area | What the picture is about | replaces its content from picture to picture (not listed → leaves); targets it when the camera zooms without a target; checks that one element leads |
| **`aside`** | A column at the left or right edge (`aside-l`, `aside-r` when there are two) | Context: the topic being explained, items already covered, a legend | keeps its content; gives an element that moves in the compact look (icon and short label); is the target of `walkthrough` |
| **`nav`** | A column or a row at an edge | The agenda: one entry per scene or chapter | keeps its content; lights the entry of the current scene by itself; anchors it to the view |
| **`footer`** | A thin row at the bottom | A source, a date, a page topic, a logo | keeps its content; allows smaller type than the usual minimum (a text box 56 high as seen instead of 80); anchors it to the view; is the target of `pin` |
| **`section`** | Any other named area: a column, a row, a cell | Part of the content: `now`, `next`, `before`, `after`, `inputs` | replaces its content like `main`; follows reading order for `build` (rows top to bottom, then left to right) |

Candidates for later, not in the first version: `caption` (words under a figure that move with it), `legend` (a key that follows its map or chart), `figure` (an area for one visual and its caption).

### Order

Reading order is header, nav, main, sections (in template order), aside, footer. It drives `reveal` when no order is given, captions and the order a screen reader would read.

### Keep or replace, by role

| From picture A to picture B | `header`, `nav`, `aside`, `footer` | `main`, `section` |
|---|---|---|
| Same area in B, nothing placed in it | content kept | area is empty: a fault, unless B places elements |
| Same area in B, other elements placed | listed elements stay or enter, the rest leave | same |
| Area gone in B | content leaves, or moves where B places it | same |
| Area new in B | content enters | same |

`pin` and the role defaults replace spec v2's `others: keep`; `dim` replaces `others: dim`.

## Area templates

Shorthand for common grids. The model may write the grid itself instead; the two are the same thing. **The sizes below are defaults, not fixed:** `{ "template": "nav-main", "columns": ["30%", "1fr"] }` keeps the grid and changes the widths. The defaults come from what reads well at 1920 × 1080: a nav or aside wide enough for an icon and a two-word label (about 420 to 480 units) and no wider, so `main` keeps three quarters of the view.

| Name | Grid | Typical use |
|---|---|---|
| `main` | `"main"` | One thing, or a free scene inside a frame |
| `header-main` | `"header" / "main"`, rows `auto 1fr` | The usual slide. The header may hold more than a title |
| `header-main-footer` | `"header" / "main" / "footer"` | A slide with a source line |
| `columns` | `"a b c"` (2 to 4) | Now, next, later |
| `header-columns` | `"header header header" / "a b c"` | The same under a header |
| `rows` | `"top" / "bottom"` | A picture over its numbers |
| `aside-main` | `"aside main"`, columns `25% 1fr` | A topic on the left, its details on the right |
| `main-aside` | `"main aside"`, columns `1fr 25%` | The same, mirrored |
| `holy-grail` | `"header header header" / "aside-l main aside-r" / "footer footer footer"` | Two narrow columns around a wide one (a web term) |
| `nav-main` | `"nav main"`, columns `22% 1fr` | An agenda that stays, with the current topic beside it |
| `compare` | `"header header" / "before after"`, a `divider` | Before and after, old and new |

## Arrangements

Placement in one leaf area, without lines. Each keeps the elements' proportions unless `fit: "fill"`.

| Name | Places | Options | Was |
|---|---|---|---|
| `center` | one element, as large as it may be | `size` | layout `center` |
| `row` | side by side | `gap`, `widths`, `align`, `inset` | layout `row`, `arrange row` |
| `column` | one under another | `gap`, `heights`, `align`, `inset`, `numbers` | layout `column`, `arrange column` |
| `grid` | in rows and columns | `columns`, `at` (cells by name: `top-left`…) | layout `grid`, `arrange grid` |
| `slots` | in equal slots, filled up to a count | `count`, `aspect`, `order`, `placeholders` | free helper `fill` |
| `stack` | on top of one another, slightly offset (a deck, a pile) | `offset` | new |

`align` of a `row` or `column`: `spread` (the default) gives each element an equal cell over the whole leaf, the element in the middle of its cell; `start`, `center` and `end` pack the elements at that end of the leaf, `gap` apart, each at the size it would have in its cell, so a list starts at the top (`column`) or the left (`row`). In the other arrangements `align` says where an element smaller than its cell stands in it (`start`, `center`, `end`).

`inset` of a `row` or `column`: space kept free inside the leaf on every side, in design pixels scaled like `gap` (0 unless given, at most 200, never more than a third of the leaf). The elements are placed in the leaf shrunk by it, so a list does not touch the edges of its area or of the area's backdrop; an `auto` track counts it on both sides. In `slots`, `inset` is the space between each slot and the element in it.

A text alone in a leaf (`center`, or no `arrange`, and no `fit`) gets the leaf's width and is one line as high as the leaf allows, at most the role's text height (110, 64 in a `footer`) and low enough that its words fit across; its own `align` places the words. A **title card** is a text alone in a `main` leaf that is the whole view (the picture has no other leaf, such as the template `main`): its line is 200 instead of 110, still one line and still capped by the leaf and the width its words need (FA P5.7).

## Diagrams

An arrangement with lines and a meaning. Lines are an option with a default, never forced. Each diagram lists what it can't do; for anything else the model writes free boxes and its own lines.

| Name | Shape | Lines default | Was |
|---|---|---|---|
| `flow` | steps across or down | arrows | layout `sequence` |
| `timeline` | stops on one line, caption above, label below | the line | layout `timeline` |
| `tree` | one at the top, the rest in a row below | elbow | layout `tree` |
| `hub` | one in the middle, the rest around it | none | layout `ring` |
| `cycle` | around a circle, last back to first | arrows | layout `cycle` |
| `in-out` | inputs, one in the middle, outputs | arrows | layout `sides` |

## Move presets

| Name | Does | Was |
|---|---|---|
| `reveal` | a leaf's elements come one by one, one per speech segment | `reveal: one by one` (spec v2), free helper `build` |
| `stagger` | groups of elements move one after another | free helper `stagger` |
| `walkthrough` | items go from `main` to an `aside` one by one; `main` shows each one's detail | `zoom into X` + `sidebar` (KS `rail-detail`), the *Topics* demos (`shrink-rail`) |
| `pin` | an element goes to a `footer`, a corner or an `aside` and stays there | `others: keep`, the corner rule of `grid … at` |
| `dim` | everything but the named elements fades back | `others: dim` |
| `zoom`, `travel`, `back` | camera moves; `zoom` may name an element or an area | `via` |

## Names reviewed

Each name of today was checked for whether a model or a person reads it right. A name changed only where there was a clear reason. The old names stay accepted where stored data or free answers v1 use them.

| Name | Decision | Why |
|---|---|---|
| `build` (free helper) | **Renamed `reveal`** | Spec v2 calls the same thing `reveal` (`reveal: one by one`). It is the plainer word: things are revealed as they are spoken. `build` stays accepted in free answers v1 |
| `stagger` | **Kept**, not `reveal-by-group` | It is not the group form of `reveal`. `reveal` makes steps, one per speech segment, which step mode stops on. `stagger` only times the parts of one move (moves, entrances and exits alike) and makes no steps. `stagger` is the common animation term (CSS, GSAP, motion.dev `stagger()`) |
| `fill` (free helper, arrangement) | **Renamed `slots`** | `fill` is already `look.fill` (a panel's colour) and `fit: "fill"` (take the whole cell). `slots` says what it is: equal places that fill up to a count. `fill` stays accepted in free answers v1 |
| `place` (field of a v3 picture) | **Named `contents`** | `place` is the spec v2 verb |
| `in` (grid inside an area) | **Named `split`** | Says what happens: the area is split into areas |
| `title-…` templates | **Renamed `header-…`** | The area is a header that may hold more than a title |
| Template sizes (`nav-main` 22%, `aside-main` 25%) | **Defaults only** | `columns` and `rows` given with a template override them |
| `region` (map element kind) | **Renamed `map-region`** | "Region" is too general to belong to maps. Stored stories and scripts with `region` still load |
| `sequence` | **`flow`** in v3 | `steps` would read better, but it is already the field of `reveal` |
| `ring`, `sides` | **`hub`, `in-out`** in v3 | They name the meaning, not the drawing |
| `walkthrough`, `pin`, `dim`, `anchor`, `stack` | Kept | Plain, and nothing else uses them |
