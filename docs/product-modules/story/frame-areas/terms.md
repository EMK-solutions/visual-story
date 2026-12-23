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

Placement in one leaf area, without lines. Each keeps the elements' proportions unless `fit: "fill"`; a panel sizes by its type (TM P8).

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

| Name | Shape | Contents | Lines default | Counts | Was |
|---|---|---|---|---|---|
| `flow` | steps across or down (`direction: "down"`) | `ids` in order | `arrows`, each item to the next | at least 2 | layout `sequence` |
| `timeline` | stops on one line, across or down (`direction: "down"`) | `ids` in order | `line`, each stop to the next | 2 to 7 | layout `timeline`; down: layout `sequence` |
| `tree` | `main` at the top, the rest in a row below | `main`, `ids` | `elbow`, `main` to each item | 2 to 6 below `main` | layout `tree` |
| `hub` | `main` in the middle, the rest around it | `main`, `ids` | `none` (`main` to each item when drawn) | at least 2 | layout `ring` |
| `cycle` | around a circle | `ids` in order | `arrows`, each to the next and the last back to the first | 3 to 8 | layout `cycle` |
| `in-out` | inputs, `main`, outputs | `main`, `inputs`, `outputs` | `arrows`, each input to `main`, `main` to each output | 1 to 5 a side | layout `sides` |

A diagram is one entry of `contents`: `{ "diagram": "timeline", "ids": [ … ] }`, with `lines` (`arrows`: straight with a head at the end; `line`: straight, no head; `elbow`: an elbow route, no head; `none`) and `size` (`small`, `normal`, `large`, as in spec v2). The geometry is spec v2's (`placeBody`), placed in the leaf's box; a count it refuses is a fault of the leaf (eight stops: `… at most 7 stops`). The engine draws each line as a `connector` with spec v2's id (`a--b`, `a--b--line`, `a--b--elbow--line`), seen only when both its ends are seen, so a `reveal` brings a line with the second of its items. A diagram is kept whole or not at all: when the next picture places one of its ids elsewhere, its leaf keeps nothing of it.

## Move presets

| Name | Does | Was |
|---|---|---|
| `reveal` | a leaf's elements come one by one, one per speech segment | `reveal: one by one` (spec v2), free helper `build` |
| `stagger` | groups of elements move one after another | free helper `stagger` |
| `walkthrough` | items go from `main` to an `aside` (or a `nav`) one by one | `zoom into X` + `sidebar` (KS `rail-detail`), the *Topics* demos (`shrink-rail`) |
| `pin` | an element goes to a `footer`, a corner or an `aside` and stays there | `others: keep`, the corner rule of `grid … at` |
| `dim` | the named elements fade back, or everything but the named ones | `others: dim` |
| `zoom`, `travel`, `back` | camera moves; `zoom` may name an element or an area (not built: the stories write their camera) | `via` |

`walkthrough`, `lit` and the compact look are built but not in the v3 guide; they wait for playback modes (roadmap PB).

As built (FA P5), a picture writes these fields beside `areas` and `contents`:

- **`walkthrough: { "ids": [ … ], "to"?: "<area>" }`** writes the target leaf as a column packed at the top (gap 16): `to`, else the first `aside`, else the first `nav`. The target must be an `aside` or `nav` the picture does not fill itself. In the move into the picture all its ids start one after another, in order, over the first 60%, whether they move or enter, each with its parts; what else enters comes from 60%. The next pictures keep the target (keep by role).
- **`pin: { "ids": [ … ], "to"?: … }`**: `to` is a `footer` or `aside` leaf, or a corner (`top-left`, `top-right`, `bottom-left`, `bottom-right`); omitted, the first footer, else the first aside, else `bottom-right`. A pin to a leaf adds the ids to the leaf, and keep by role holds them there. A corner pin stands 32 from the view's edges (several in one corner in a row, gap 16), stays in the next pictures until one places the id, and must not cover a placed element. Pinned panels take the compact look.
- **`dim: { "ids": [ … ] }`** fades those ids; **`dim: { "keep": [ … ] }`** fades every element of the `main` and section leaves but those (it needs areas). A diagram line whose two ends are faded fades too.
- **`lit: "<id>"`** fades the other entries of the `nav` or `aside` that holds the id: the current entry stands out.

Faded is opacity 0.55 at most (`FADED_OPACITY`), above the 0.5 at which a check counts an element as seen. `dim` and `lit` hold for one picture and its reveal steps, never for the next picture; an `opacity` written in `states` as a field of its own wins.

## Looks, words and sizes

- **Compact look.** A panel (an element with a size of its own) that moves into an `aside` or `nav` from an area of another role, or that is pinned, is drawn as its first icon and its first text in a row, 110 high and as wide as its words need, at most its cell (a long first text is drawn smaller, then cut, TM P8.9); its other parts are hidden. It stays compact while it stays in that role's area, and never grows in a wide cell. A panel first placed in an aside keeps its own look. The design checks know it: going compact and back is no change of shape, and its icon may be 64 high as seen instead of 96.
- **Title morph: `texts: { "<id>": "<words>" }`** on a picture changes the words of a text in a `header`. The engine makes a version of the element (`<id>--text-2`, `--text-3`, …; the same words reuse their version), places it where the text was and crossfades the two in place (old 0 to 50%, new 30% to 80% of the move).
- **Anchor.** The engine sets `anchor: "view"` on an element that, in every camera move it is seen in, is in a `header`, `nav` or `footer`, pinned to a corner, the backdrop of such an area or a divider, or is in an area (also an `aside`) the move's second picture keeps from the first. It then stands still on screen while the camera moves, and the player draws it above the world. An answer's own `anchor` wins; only top-level elements take it.
- **Text heights.** A text alone in a leaf is one line, at most 110 high (64 in a footer, 88 in a `header` at level 2 or 3, so a section label stays smaller than the title above it). A **title card**, a text alone in a `main` that is the whole view, may be 200.
- **One size for one kind.** Items of one template packed at one end of a `row` or `column` take one size in a picture, the smallest any of them gets; numbers (`stat`) that one `contents` entry places together take the width of the widest, so they have one type size.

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
| `type` of a panel: `card`, `tile`, `bar`, `note`, `badge`, `generic` (TM P8) | **New**, required in spec v3 | One table row per kind of panel, so the model picks what a panel is instead of tuning numbers. No answer, template or element field used `type` before; the guide's "type size" became "letter size" |
| `sizing` with `width`, `height` (`"shape"`, `"fill"`, `"hug"`, a share 0.1 to 1) and `match` (TM P8) | **New** | Not `fill` or `size`, which already mean `fit: "fill"`, `look.fill`, `center`'s `size` and a diagram's `size`. `hug` and `match` are the words of design tools (hug contents) |
| `types` (snapshot field, TM P8.8) | **New** | The plural of `type`, keyed by panel id, as `texts` is keyed by text id |
| "compact panels" in the faults | **"panels drawn small"** (TM P8.10) | The guide does not teach the word "compact" |
