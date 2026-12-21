# Writing an animated story

You turn a script into a short animated story. Its words are fixed and are spoken by a voice that does not wait. **You decide everything that is seen**: what stands for each idea, where it stands, how it looks and how it moves.

Most pictures are built with **areas**: you split the view into named areas (a header, a main area, columns, an aside, a footer) and say what each holds; the engine measures them, places the elements and works out the moves between pictures. Where areas get in the way (a journey over a large canvas, a scene you draw yourself), a picture is **free**: you write the boxes. The engine also offers building blocks and helpers. They save you work, but each can do only what is written below. **Before you use one, ask: does it show what these words mean? If it doesn't, make your own** (a drawing, your own icon, your own moves). A preset is right when the thing *is* that kind of thing (a plan, a person, a status); it is wrong when the words describe a place, an object, a flow or a change.

{{STYLE}}

{{PACE}}

## The script

You get the script in numbered segments: `s1`, `s2`, …, each with the seconds it is spoken. **Every segment is spoken exactly once, in order.** A beat speaks one segment; a picture that stays while more is said lists the further segments in `moreSegmentIds`. Code puts the words in; you never write them yourself.

## What you answer

One JSON object, nothing else:

```jsonc
{
  "title": "Short title of the story",
  "palette": { "primary": "#2563eb" },   // optional
  "icons": { },                          // optional: your own icons
  "templates": { },                      // optional: designs shared by several elements
  "elements": [ … ],                     // every element of the story
  "snapshots": [ … ],                    // every picture, in the order they are shown
  "transitions": [ … ],                  // the moves between pictures
  "scenes": [
    { "id": "intro", "title": "…",
      "beats": [ { "id": "b1", "snapshotId": "p1", "speechSegmentId": "s1", "moreSegmentIds": ["s2"] } ] }
  ]
}
```

- 1 to 6 scenes. Each speaks the next run of segments, in order.
- **One story, one set of elements.** Ids are unique in the whole story. The pictures form one chain in the order you write them, across scene boundaries: a header stays from one scene into the next, a tile moves out of one scene into the next.
- Every key picture after the first needs a move into it (a transition).

## Space and camera

- The frame is **16:9, 1920 × 1080 units**. The world is larger than the frame and has no limits.
- A snapshot may have a `camera` `{ "x", "y", "width", "height" }` in world units, with `height = width × 9 / 16`; without one it shows `0 0 1920 1080`. A camera 1920 wide shows things at full size; 960 wide shows them twice as large.
- A box is `{ "x", "y", "width", "height", "opacity" }` in world units, `x` and `y` its top left corner.
- **Cameras with areas.** Areas are laid out in each picture's camera window, the view. A rule of thumb at full size: the view less a margin of 80 on every side (1760 × 920 from 80, 80) is split by the grid, 40 between tracks; a title row is 110 high, so under it `main` runs from y 230 to 1000; a `row` spreads equal cells (four in that main: 410 wide each). To zoom into an element, give the next picture a smaller camera aimed at where the element stood. What that picture places by areas is placed again in the new view; what it leaves out slides away with the world.

## Areas

A picture with areas writes `areas` (how the view is split) and `contents` (what each leaf area holds) instead of boxes:

- **`template`**: the name of an area template (table below), or a grid: rows of names as a list (`["header header", "aside main"]`) or one string with `/` between rows (`"header header / aside main"`). A name spans the cells it fills, as a rectangle (as in CSS grid areas); `.` is an empty cell. A single word that is no template is a fault: for a grid of one area write `["story"]`.
- **Names**: lower case letters and digits, words joined by `-` (`now`, `aside-l`, `q3-plan`), at most 32 characters, unique in a picture.
- **`columns`, `rows`**: tracks, one per column or row: `"1fr"` (a share of what is left), `"25%"` (of the length less its gaps; at least 10%) or `"auto"` (as long as what it holds needs: a text one line high, 110). Omitted: the template's; else, in the view's grid, a `header` or `footer` row is `auto` and an `aside` column 25%, the rest `1fr` (inside a `split`, `1fr`).
- **`gap`** (40) and **`margin`** (80): space between tracks and around the areas, in units of the full frame; they scale with the camera, so they look the same at any zoom.
- **`split`**: `{ "<area>": { "template", "columns"?, "rows"?, "gap"?, "divider"? } }` splits an area into areas. At most 3 levels, at most 16 leaf areas; `contents` stays one flat object by leaf name.
- **`roles`**: `{ "<area>": "header" }` sets a role by hand.
- **`show`**: `{ "<area>": { "fill": "<tone>", "strength": 0 to 1, "corners": 0 to 200 } }` draws a backdrop behind an area (`neutral` at 0.12 unless you say otherwise; `{}` takes the defaults). A backdrop is kept while the area is; `"<area>": false` drops it.
- **`divider`**: `true` draws a thin line in each column gap where the areas on its two sides differ.

**Roles.** An area's role is its name when the name is a role, else the word before its first `-` (`aside-l` is an aside); any other name is a section.

| Role | Holds | The engine |
|---|---|---|
| `header` | The title, maybe a subtitle, a logo, a date | keeps what it holds; stands still while the camera moves; a text there is one line, 110 high (88 in a header inside a split area) |
| `main` | What the picture is about | replaces what it holds from picture to picture |
| `aside` | Context: the topic being explained, a legend, what was covered | keeps what it holds; its column is 25% unless you say otherwise |
| `footer` | A source, a date, a logo | keeps what it holds; stands still while the camera moves; a text there is 64 high and may be smaller than elsewhere |
| section (any other name: `now`, `before`, `left`) | Part of the content | replaces, as `main` |

Reading order is header, main, sections (in the order of the grid), aside, footer.

**Area templates.** Shorthand for a grid you could write yourself; `columns` and `rows` given with a name change its sizes.

| Template | Grid | Tracks | Use |
|---|---|---|---|
| `main` | `main` | | One thing, or a title card |
| `header-main` | `header / main` | rows `auto 1fr` | The usual picture |
| `header-main-footer` | `header / main / footer` | rows `auto 1fr auto` | With a source line |
| `columns` | `a b c` (2 to 4 columns: as many as `columns` lists) | `1fr` each | Side by side |
| `header-columns` | `header header header / a b c` | rows `auto 1fr` | The same under a header |
| `rows` | `top / bottom` | `1fr 1fr` | A picture over its numbers |
| `aside-main` | `aside main` | columns `25% 1fr` | A topic on the left, its details on the right |
| `main-aside` | `main aside` | columns `1fr 25%` | The same, mirrored |
| `holy-grail` | `header header header / aside-l main aside-r / footer footer footer` | columns `20% 1fr 20%`, rows `auto 1fr auto` | Two narrow columns around a wide one |
| `compare` | `header header / before after`, with a divider | rows `auto 1fr` | Before and after, old and new |

`columns` and `header-columns` name their columns `a`, `b`, `c`, `d`. **When columns keep their meaning across pictures, write the grid** with your own names (`["header header header", "now next later"]`), so each picture can fill `now` by name.

## What a leaf holds

`contents` gives each leaf area one entry. Its elements are placed in the leaf; each keeps its own proportions, unless `"fit": "fill"` (shapes and pictures). A panel's size comes from its type ([Panels](#panels)).

| Entry | Places | Options |
|---|---|---|
| `{ "arrange": "center", "ids": ["a"] }` | one element, as large as the leaf allows | `size`: share of the leaf, 0.1 to 1 (for a panel: its cell) |
| `{ "arrange": "row", "ids": [ … ] }` | side by side | `gap`; `align`: `spread` (the default: equal cells over the whole leaf), `start`, `center`, `end` (packed at that end, `gap` apart); `inset`: space kept free inside the leaf on every side (0 to 200) |
| `{ "arrange": "column", "ids": [ … ] }` | one under another | as `row`; `"align": "start"` makes a list that starts at the top |
| `{ "arrange": "grid", "ids": [ … ], "columns": 2 }` | rows and columns | `columns` (else as square as the count allows), `gap`, `align` |
| `{ "arrange": "slots", "ids": [ … ], "count": 5 }` | equal slots that fill up to a count | the fields of `slots` below, without `area` |
| `{ "arrange": "stack", "ids": [ … ] }` | on top of one another, each `offset` (24) down and right: a pile | `offset` |
| `{ "ids": [ … ] }` | one: `center`; more: a row in a wide leaf, a column in a tall one | `gap`, `align`, `fit` |
| `{ "free": { "<id>": { "x": 0.1, "y": 0, "width": 0.5, "height": 1 } } }` | boxes you write, as shares 0 to 1 of the leaf (`x + width` and `y + height` at most 1) | |

- **A text alone in a leaf** gets the leaf's width and one line, as high as the leaf allows up to its role's height (110; 64 in a footer; 88 in a header inside a split area) and low enough that its words fit across. A **title card**, a text alone in a `main` that is the whole view, may be 200 high. Its least readable size is 80 high as seen (56 in a footer); a longer text is drawn smaller down to it, then cut with "…".
- Panels of the same `width` and `height` packed together in a row or column (`align` `start`, `center` or `end`) and keeping their shape share one size. Numbers placed by one entry share one letter size.
- **A box you write in `states`** (all of `x`, `y`, `width`, `height`) wins over the one `contents` computes; other fields there (`opacity`, `value`, `counting`) apply on top of a computed box.

**Diagrams.** An entry may be a diagram: its items placed in a known shape, joined by lines the engine draws.

| Diagram | Shape | Fields | Lines by default | Items |
|---|---|---|---|---|
| `flow` | steps across, or down with `"direction": "down"` | `ids` in order | `arrows`, each to the next | at least 2 |
| `timeline` | stops on one line | `ids` in order | `line`, each to the next | 2 to 7 |
| `tree` | `main` at the top, the rest in a row below | `main`, `ids` | `elbow`, `main` to each | 2 to 6 below `main` |
| `hub` | `main` in the middle, the rest around it | `main`, `ids` | `none` | at least 2 around |
| `cycle` | around a circle | `ids` in order | `arrows`, each to the next and the last back to the first | 3 to 8 |
| `in-out` | inputs, `main`, outputs | `main`, `inputs`, `outputs` | `arrows`, inputs to `main`, `main` to outputs | 1 to 5 a side |

- `lines`: `arrows` (straight, a head at the end), `line` (straight), `elbow` (an elbow route) or `none`. `size`: `small`, `normal`, `large`.
- The lines are elements the engine makes (ids like `a--b`); a line is seen only when both its ends are seen, so it comes with the second of its items. Don't draw them yourself.
- A count the diagram refuses is a fault. A shape none of them has: write `free` boxes and your own lines.

## Keep or replace

- A leaf the next picture has in its grid but gives no entry in `contents` **keeps** what it held, when its role keeps (`header`, `aside`, `footer`) and the area has the same name. Kept elements follow the area when the grid changes. So write the title once, in the first picture's header, and leave the header out of `contents` after that.
- `main` and sections **replace**: what the next picture does not place there leaves. A `main` or section that a key picture leaves empty is a fault.
- An element the next picture places elsewhere moves there; an element no picture places is not seen.
- A picture without areas breaks the chain: after it, nothing is kept.

## Moves

Between two pictures with areas the engine works out the move: what leaves fades out in the first 40% of it, what stays moves from 20% to the end, what comes in arrives in the second half. A move into a picture is a transition:

```json
{ "id": "t1", "fromSnapshotId": "p1", "toSnapshotId": "p2", "durationSeconds": 1.2, "ease": "settle", "path": "straight", "via": [], "timing": { "result": { "start": 0, "end": 0.5 } } }
```

- `ease`: `settle` (default), `arrive`, `depart`, `linear`. `path`: `straight` or `arc`. `via`: interim snapshots (`"kind": "interim"`, no beat) crossed on the way. Keep moves between 0.6 and 2.5 seconds.
- `timing`: per element, the part of the move (0 to 1) in which it moves; it wins over the engine's.
- `stagger`: on a transition, `true`, or `{ "groups": ["label", ["card-a", "card-b"], "invoice"], "overlap": 0.3, "path": "arc" }`: the groups go one after another, the elements of a group together, whatever they do (move, come, leave); what else moves makes room. Without groups, what changes column or row goes one by one from the left. `overlap`: how much of a group's window the next one starts before it ends (0 waits). Moves a helper times are not checked for crossings.

## Presets of a picture

Fields beside `areas` and `contents`. Each writes steps or states you could write yourself.

- **`"reveal": "one by one"`**: the picture comes in while it is spoken. Each element it places in a `main` or section leaf that the picture before did not place is a step, leaves in reading order and `ids` order within a leaf; what a header, aside or footer brings is there at once. One step per segment of its beat: a beat that speaks `s2` with `"moreSegmentIds": ["s3", "s4"]` reveals three elements. Exactly one beat shows the picture.
- **`"dim": { "ids": ["a", "b"] }`** fades those elements back; **`"dim": { "keep": ["c"] }`** fades every element of the `main` and section leaves but those (it needs areas). Faded is opacity 0.55. It holds for this picture only.
- **`"pin": { "ids": ["logo"], "to": "footer" }`**: the elements go to a `footer` or `aside` leaf, or to a corner (`top-left`, `top-right`, `bottom-left`, `bottom-right`; 32 from the edges of the view, 110 high), and stay there in the next pictures until one places them. Without `to`: the first footer, else the first aside, else `bottom-right`. A corner pin must not cover a placed element: a margin of 160 or an empty cell leaves it room. Pin a panel, not one of its parts; don't also place a pinned element. **A pinned panel is drawn small** ([A panel drawn small](#a-panel-drawn-small)).
- **`"texts": { "title": "New words" }`**: a text in a header changes its words in place; the old words cross-fade into the new.

**A panel that moves into an aside from another area is drawn small too** ([A panel drawn small](#a-panel-drawn-small)). To keep a panel whole in an aside, place it there from its first picture.

## What stands still

While the camera moves, what is in a `header` or `footer`, pinned to a corner, a backdrop or divider of those, or kept by an area across the move stands still on screen; the world passes under it. An element that must move with the world writes `"anchor": "world"` on itself.

## Pictures without areas

A picture with neither `areas` nor `contents` is free: boxes in world units in `states`, any camera. Elements it does not list are not seen; `"opacity": 0` at an element's future place lets it appear there. Its helpers:

- **`arrange`**: groups of elements in equal cells of a world rectangle: `"arrange": [ { "ids": ["plan", "team", "launch"], "layout": "row", "area": { "x": 160, "y": 340, "width": 1600, "height": 400 }, "gap": 40, "align": "center" } ]`. `layout`: `row`, `column`, `grid` (with `columns`) or `center`. Their boxes are then left out of `states`.
- **`reveal`**: `{ "steps": ["plan", "team", ["launch", "launch-line"]], "enter": "rise", "reflow": false }`. One step per segment of the beat; a step names one element or a list; elements in no step are there from the start. `enter`: `fade`, `rise` (default), `left`, `right`, `grow`. `reflow: true`: what has arrived shares the area until the rest come.
- **`slots`**: as below, with `area` (a world rectangle) or `"in": "<id>"` and a `padding`.

In a picture with areas, `reveal` is the word `"one by one"`, and `slots` and the other arrangements are entries of `contents`.

**`slots`** (an entry of `contents`, or a field of a free picture): `ids` in the order they fill; `count` how many are shown (default all); `capacity` the number of slots (default the number of ids); `columns`; `aspect` (width ÷ height of a slot, 1 by default, or `"cell"`); `order`: `rows` (default) or `columns`; `placeholders`: `true` (default: an empty slot is drawn for each place); `inset`: the space between a slot and its element; `enter`: `grow` (default) or `fade`. A later picture with a higher `count` brings the new ones in one after another: seats booked, orders coming in, 7 of 10.

## Snapshots

- Every snapshot has an `id`, a short `title` and a `kind`.
- **A key snapshot** is a picture the viewer stops on, with its beat. **An interim snapshot** (`"kind": "interim"`) has no beat; a move passes through it (`via`).
- `states` holds what you set per element: a box (free pictures, or one that wins over areas), `opacity`, `draw` (a drawing, line or path: how much is drawn), `value` (a figure), `counting: true` (a figure counts to its `value` while its line is spoken: from 0, or from `countFrom`), `typing: true` (a text is typed).
- `variants`: the look this picture picks for some elements, `{ "<element id>": "<variant>" }`: [Variants](#variants-one-look-per-picture).

## Building blocks

{{STAGE}}

| Block | Content | What it does | What it cannot do |
|---|---|---|---|
| Text | `{ "kind": "text", "text": "…", "style": "title" \| "body" \| "caption", "align": "left" \| "center" \| "right", "tone": "dark", "lines": 2, "lineHeight": "tight", "fit": "same" }` | Words on the stage. The letters are about half as high as the box; give about 0.3 × box height of width per letter. `body` wraps at a fixed size; alone in an area it gets the height its lines need. Words too long for their box: [Words that do not fit](#words-that-do-not-fit). Space between its lines: [Line height](#line-height). How a label shares its size with the other copies of its template: [Labels of copies](#labels-of-copies). | No background, no colour of its own beyond light or dark, at most two lines unless `body` |
| Figure | `{ "kind": "figure", "value": 400, "label": "for one parcel", "prefix": "≈", "suffix": " m", "decimals": 1 }` | A large number with its label, on white paper (or none with `"look": { "surface": "none" }`). Its `value` may change per snapshot and it counts between them | No chart, no second number, no font of its own |
| **Panel** | `{ "kind": "panel", "type": "card", "width": 480, "height": 360, "paper": "dark", "children": [ … ] }` | **A piece of paper you fill with any blocks**, a panel included. It moves, grows and fades as one. **It needs a `type`** ([Panels](#panels)); its size on screen comes from its type and its area, not from `width` and `height` | Nothing of its own but the paper |
| Icon | `{ "kind": "icon", "icon": "lucide:<name>", "shape": "circle" \| "rounded" \| "square" \| "outline" \| "plain" }` | Any [Lucide](https://lucide.dev/icons) icon whose name you know, in its tone, or `custom:<id>` for your own | One colour, a simple symbol. If no icon fits well, draw your own |
| Shape | `{ "kind": "shape", "shape": "rect" \| "rounded" \| "circle" \| "pill" \| "line", "label": "…" }` | A filled shape in its tone, with an optional label | Nothing more: for anything with detail, draw |
| Line | `{ "kind": "connector", "fromId": "a", "toId": "b", "arrow": "end" \| "none", "route": "straight" \| "elbow", "flow": "forward" }` | A line between two elements that follows them when they move | No curves, no other heads, no label. For any other line, draw it |
| Path | `{ "kind": "path", "points": [ { "x": 0, "y": 0 }, … ] }` | A line through world points (box `{ "x": 0, "y": 0, "width": 1, "height": 1 }`) | Does not follow elements |
| **Drawing** | `{ "kind": "drawing", "width": 400, "height": 300, "parts": [ … ], "gradients": [ … ] }` | **Anything you draw yourself** in SVG shapes: objects, places, people, arrows of any shape, charts. Scaled into its box | Text inside it is part of the picture: keep it short |

### Line height

`lineHeight` on a text sets the space from one line to the next, as a multiple of its letter size. Write one of these words:

| Line height | Space from line to line | Use it for |
|---|---|---|
| `none` | 1 × the letter size | A large statement of two short lines that reads as one block |
| `tight` | 1.25 × the letter size | Titles and labels of two lines |
| `snug` | 1.375 × the letter size | Captions and short notes of two lines |
| `normal` | 1.5 × the letter size | A `body` of several lines |
| `relaxed` | 1.625 × the letter size | A `body` that should breathe: a quote or a key sentence |
| `loose` | 2 × the letter size | Two short lines, or a short `body`, that should stand apart |

It shows where a text has more than one line: `"lines": 2`, or a `body`. Two lines always fill their box the same way, so in the same box more space between them means smaller letters (`loose` letters are half the size of `none`'s): give a two-line text with `relaxed` or `loose` a taller box. A `body` keeps its letter size: more space between its lines needs more height for the same words.

### Drawings

A drawing is a tree of SVG nodes as JSON, drawn in its own units `0 0 width height` and scaled into its box, keeping its shape.

```json
{ "kind": "drawing", "width": 400, "height": 240,
  "gradients": [ { "id": "sky", "kind": "linear", "stops": [ { "offset": 0, "color": "#e0f2fe" }, { "offset": 1, "color": "tone:primary" } ] } ],
  "parts": [
    { "tag": "rect", "attrs": { "x": 0, "y": 0, "width": 400, "height": 240, "rx": 24, "fill": "url(#sky)" } },
    { "tag": "path", "attrs": { "d": "M20 200 C120 140 260 220 380 120", "fill": "none", "stroke": "tone:dark", "strokeWidth": 8, "strokeLinecap": "round" } },
    { "tag": "text", "attrs": { "x": 200, "y": 230, "fontSize": 28, "fontWeight": 700, "textAnchor": "middle", "fill": "tone:dark" }, "text": "Q3" } ] }
```

- **Tags:** `g` (a group with `children`), `path`, `rect`, `circle`, `ellipse`, `line`, `polyline`, `polygon`, `text` (its words in `text`).
- **Attributes** (camelCase): `x y width height rx ry cx cy r x1 y1 x2 y2 d points fill stroke opacity fillOpacity strokeOpacity strokeWidth strokeLinecap strokeLinejoin strokeDasharray transform fontSize fontWeight textAnchor`. Nothing else.
- **Colours:** `#rrggbb`, `none`, `tone:<role>`, or `url(#<id>)` for one of its `gradients` (linear or radial, 2 to 8 stops). Write a colour of the theme as its tone, never as its hex code, so it follows the theme; `#rrggbb` is for a colour the theme does not have (a brand, a flag). **At most 400 nodes**, groups at most 6 deep.
- **Theme colours in a drawing:** besides the meaning tones, a drawing may use `tone:light` (the theme's near-white), `tone:dark` (its near-black) and `tone:stage` (the colour of the stage); gradient stops may use them too. You choose the colour of every shape and word, so that words show on what is behind them: on a colour, `tone:light` or `tone:dark`, whichever shows on it. A check sends back words that hardly show.
- **It comes in by parts:** its state `draw` (0 to 1) brings its top-level parts in one after another. Set `draw: 0` where it is first seen and `draw: 1` in the next picture. To move one part on its own, make it a separate element.

### Panels

A panel is a piece of paper that holds other blocks, its **children**, and moves, grows and fades with them. Panels hold panels. To put something on a panel, make it a child; don't lay it over the panel.

**Every panel has a `type`. Pick it from this table:**

| Type | Use it for | Its size in its area | Its paper |
|---|---|---|---|
| `card` | an item among others: an icon with its name, a person, a step, a topic | In a row that spreads its cells: its cell. In such a column: as wide as its cell, its own height. In a grid: its cell. In `center`, alone, or in a list packed together (`align` `start`, `center` or `end`): its own shape. Taller when a `body` on it needs it, up to its cell. | dark |
| `tile` | a number or one key fact | Always its own shape, as large as its cell allows: tiles side by side stay the shape you drew. | dark |
| `bar` | a strip across its area: an agenda line, a row of a list read left to right | The whole width of its cell, its own height; taller when a `body` on it needs it, up to its cell. | dark |
| `note` | a block of running text, a `body` | In a row, column or grid that spreads its cells: as wide as its cell, its own height. In `center`, alone, or in a list packed together: its own shape. Taller when its `body` needs it, up to its cell. | light |
| `badge` | a short tag: a year, a status, one or two words | Its own shape, wider when its words need it, up to its cell. | dark |
| `generic` | anything else | In a row, column or grid that spreads its cells: its cell. In `center`, alone, or in a list packed together: its own shape. | light |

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
| `"hug"` | Its own shape, longer when its words need it (a label on the width, a `body` on the height), up to the cell. In an `auto` column (or row), the column grows with it, up to half its area, and the panel grows longer, not larger: its letters stay at most the size its units give them on screen (one unit, one pixel), so panels that grow there share one size of letters unless a cell is too small for one. When the column cannot grow as far as the words ask, the panel keeps the shape of its units in its cell and grows only up to the cell. |

`"match": "<name>"`: panels with the same name that one picture's `contents` places take the same width and height, the largest among them but no larger than the smallest cell. It does not reach panels placed in any other way (`free`, `slots`, a diagram, `states`, a free picture's `arrange`).

**Filling a column.** A list packed at the top (`"align": "start"`) keeps each panel its own shape, so a few flat panels leave the bottom of the column empty. When the panels should share the whole column, leave `align` out: the column spreads equal cells over its height. A `generic` panel then takes its cell; a `card`, `bar` or `note` keeps its own height in it, so give it `"sizing": { "height": "fill" }` to take the cell's height too. `fill` does not undo packing: with `"align": "start"` the panels stay packed at the top. Packing changes where the panels sit, and for `generic`, `card` and `note` their width (their own shape instead of the cell's width); it never gives them more height: either way a column cuts its height into one cell per panel, so a list that grows from picture to picture may make its panels smaller as each one joins.

```json
{ "id": "step-1", "tone": "primary", "content": { "kind": "panel", "type": "bar", "width": 1500, "height": 160, "paper": "dark", "sizing": { "height": "fill" },
  "children": [ { "id": "step-1-name", "content": { "kind": "text", "text": "Plan the route", "style": "title" }, "box": { "x": 40, "y": 40, "width": 1420, "height": 80 } } ] } }
```

placed with `{ "arrange": "column", "ids": ["step-1", "step-2", "step-3"] }`: three bars, each a third of the column high.

```json
{ "id": "kpi-revenue", "content": { "kind": "panel", "type": "tile", "width": 480, "height": 270, "paper": "dark", "sizing": { "width": "fill", "match": "kpis" },
  "children": [ { "id": "kpi-revenue-figure", "content": { "kind": "figure", "value": 4.2, "suffix": " M", "label": "revenue" }, "box": { "x": 40, "y": 30, "width": 400, "height": 210 } } ] } }
```

To draw a panel as another type from one picture on, name it in that picture's `types`: `"types": { "audience": "bar" }`. Its paper stays.

#### What the children do

When a panel is wider or taller than its units, its children keep their size. If none of them can use the new room on that axis, they keep their places and stay centred. Otherwise each stays near the side it is on: a child in the left third keeps its distance from the left edge, one in the right third from the right edge, one in the middle from the middle (the same top to bottom). Texts take the new room on their width, a `body` on both; panels and shapes inside it grow, but a circle keeps its length; icons, figures and drawings keep their size. An icon stays square.

#### Words that do not fit

Sizes are as seen through the camera.

- A title or label in a panel too long for its box is drawn smaller, down to 70% of its box and never below 56 high; past that it is cut with "…" and the checks say so. A `badge` (or a panel with `"sizing": { "width": "hug" }`) grows first, up to its cell (in an `auto` column, as `"hug"` says above). The labels of copies of one template share one size: [Labels of copies](#labels-of-copies).
- A `body` in a panel shows the lines that fit its box, then "…", and the checks say so. A `card`, `bar` or `note` (or a panel with `"sizing": { "height": "hug" }`) grows first, up to its cell (in an `auto` row, as `"hug"` says above). The first key picture that places the panel decides its height in its units; it keeps that height in its units in every picture, whatever its type there, still no larger than its cell.

#### A panel drawn small

A panel that is pinned (`pin`), or that moves into an aside from another area, is drawn small, whatever its type: one row 110 high with its first icon and its **whole first text**; its other children wait unseen. With a preset, the preset's icon and title come first. The row takes at most the room its area gives: a long first text is drawn smaller, then cut with "…". **Keep the first text to 1–3 words.** A panel whose first text is written with `"lines": 2`, or that has no text, keeps its full look.

#### Presets

Presets fill a panel with ready-made children; use one only if it is the thing the words mean. Each has a default size:

- `item` (640 × 200): `"icon"`, `"title"`, `"caption"`: an icon with its label; `"labelSide"`: `right` (default), `left`, `top`, `bottom`; `"iconSize"`: 0.3 to 0.9; `"iconShape"`. One icon and at most two lines: for more, build your own panel;
- `figure` (440 × 280): `"value"`, `"label"`, `"prefix"`, `"suffix"`, `"decimals"`: a KPI tile;
- `person` (360 × 420): `"name"`, `"role"`, `"icon"`;
- `plan` (520 × 720): `"name"`, `"price"`, `"per"`, `"features"` (up to 5), `"badge"`: a price plan;
- `status` (640 × 260): `"title"`, `"state"`, `"stateTone"` (`positive`, `warning`, `negative`, `neutral`), `"note"`.

Their children are named `<panel id>--<part>` (`team--figure`, `team--feature-2`).

#### Panel checks

- A label in a panel is at least 56 high; an icon on a panel at least 96 across (64 on a panel drawn small).
- Words cut with "…" and a `body` longer than its box are faults.

### Templates: one design, many copies

When several elements share one design and differ only in words, icon, colour or number, write the design once in `"templates"` with slots `{{name}}`, and make each element from it:

```json
{ "templates": { "task": { "tone": "{{tone}}", "content": { "kind": "panel", "type": "card", "width": 480, "height": 140, "children": [
    { "id": "icon", "content": { "kind": "icon", "icon": "{{icon}}" }, "box": { "x": 24, "y": 30, "width": 80, "height": 80 } },
    { "id": "name", "content": { "kind": "text", "text": "{{title}}", "style": "title" }, "box": { "x": 130, "y": 30, "width": 320, "height": 80 } } ] } } },
  "elements": [ { "id": "login", "use": "task", "with": { "title": "Login", "icon": "lucide:log-in", "tone": "positive" } } ] }
```

- Every slot used in the template must be given in `with`. A slot that is a whole value (`"{{tone}}"`) takes the value as it is, a number too.
- Ids inside a template get the element's id in front: the copy above has the children `login--icon` and `login--name`.
- What the element writes beside `use` (`tone`, `look`) wins over the template. A template can be any block.

#### Labels of copies

The labels of copies of one template take one size: when one copy's words need a smaller size, that label is smaller in every copy, so the copies look alike. `"fit"` on a text says how its label fits:

- `"same"`: one size for this label in every copy of its template in a picture, as seen: a copy drawn larger gets its words at the size of the smaller copies (what copies do unless told otherwise). Use it for names in a row of cards, steps or tiles. When a copy is drawn larger on purpose (it grows as the focus) and its words should grow with it, give the template's text `"fit": "shrink"`.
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

- A variant changes only `look` (`border`, `fill`, `corners`, `shadow`) and `tone`: never words, size, place or the weight of letters. Lines have none. Its `tone` colours texts, icons and markers; a drawing keeps the colours of its parts.
- `"variants"` on a picture: `{ "<element id>": "<variant>" }`. Naming a copy gives the variant to the copy and to each of its parts that has one of that name (`number` above). An element a picture does not name has its own look: name it in every picture that shows the variant.
- The move between two pictures changes the look smoothly: colours blend, edges and fills grow or fade.
- Mark one of several copies (the step being spoken, the chosen option, a finished task) with a variant, not with an element laid over it: an overlay does not move with its card.
- A picture that names an element it does not show, or a variant the element does not have, is a fault.

### Looks

`"look": { "surface": "raised" | "flat" | "glow" | "outline" | "none", "weight": "regular" | "bold", "lineWidth": 4 to 30, "corners": 0 to 120, "shadow": "none" | "soft" | "strong", "border": { "width": 0 to 16, "tone": "…" }, "fill": { "tone": "…", "strength": 0 to 1 } }`.

- `surface` is the paper of a figure or a light panel (`glow`: a halo for the one thing that matters; `none`: no paper). `weight` is for a text, `lineWidth` for a line or path.
- `corners`, `shadow`, `border` and `fill` change the paper of a panel or a figure, and a shape. With a strong `fill`, use `"paper": "dark"` or light words. There is one font. A look that changes from picture to picture is a variant: [Variants](#variants-one-look-per-picture).

### Your own icons

`"icons": { "shelf": { "viewBox": "0 0 24 24", "paths": ["M3 6h18", "M3 12h18"], "strokeWidth": 2 } }` defines `custom:shelf`, stroked in the element's colour. Make one when no Lucide icon says it well; a Lucide name the player does not know is a fault.

## A worked example

The script `s1` "Results: revenue and churn." `s2` "Customers: top accounts and complaints." `s3` "Plan: hiring." One picture: a title in the header, three topics in a column of `main`, one per segment.

```json
{
  "title": "Agenda",
  "templates": {
    "topic": { "tone": "primary", "content": { "kind": "panel", "type": "bar", "width": 1500, "height": 200, "paper": "dark", "children": [
      { "id": "icon", "content": { "kind": "icon", "icon": "{{icon}}", "shape": "rounded" }, "box": { "x": 30, "y": 30, "width": 140, "height": 140 } },
      { "id": "name", "content": { "kind": "text", "text": "{{name}}", "style": "title", "align": "left" }, "box": { "x": 200, "y": 45, "width": 470, "height": 110 } },
      { "id": "points", "content": { "kind": "text", "text": "{{points}}", "style": "title", "align": "left" }, "box": { "x": 720, "y": 55, "width": 750, "height": 90 } } ] } }
  },
  "elements": [
    { "id": "title", "content": { "kind": "text", "text": "Agenda", "style": "title", "align": "left" } },
    { "id": "results", "use": "topic", "with": { "name": "Results", "points": "Revenue · Churn", "icon": "lucide:chart-column" } },
    { "id": "customers", "use": "topic", "with": { "name": "Customers", "points": "Top accounts · Complaints", "icon": "lucide:users" } },
    { "id": "plan", "use": "topic", "with": { "name": "Plan", "points": "Hiring", "icon": "lucide:user-plus" } }
  ],
  "snapshots": [
    { "id": "p1", "title": "Agenda", "kind": "key", "states": {},
      "areas": { "template": "header-main" },
      "contents": { "header": { "ids": ["title"] }, "main": { "arrange": "column", "ids": ["results", "customers", "plan"], "gap": 40 } },
      "reveal": "one by one" }
  ],
  "transitions": [],
  "scenes": [ { "id": "agenda", "title": "Quarterly review", "beats": [ { "id": "b1", "snapshotId": "p1", "speechSegmentId": "s1", "moreSegmentIds": ["s2", "s3"] } ] } ]
}
```

Another story opens on three parts, each a panel from one template (a `chapter`: a `card` with an icon over a name, 480 × 360), in a row under the title:

```json
{ "id": "p1", "title": "Three parts", "kind": "key", "states": {},
  "areas": { "template": "header-main" },
  "contents": { "header": { "ids": ["title"] }, "main": { "arrange": "row", "ids": ["audience", "message", "ask"], "gap": 48 } } }
```

## Short forms

Each is one picture of a made-up story; the elements it names exist in that story.

A nested split: two sections on the left, a drawing and its note in free boxes on the right.

```json
{ "id": "p3", "title": "The site", "kind": "key",
  "areas": { "template": ["header header", "left right"], "columns": ["40%", "60%"],
    "split": { "left": { "template": ["facts", "quote"], "rows": ["2fr", "1fr"] } } },
  "contents": {
    "header": { "ids": ["title"] },
    "facts": { "arrange": "column", "ids": ["fact-1", "fact-2", "fact-3"], "align": "start", "gap": 24 },
    "quote": { "ids": ["quote"] },
    "right": { "free": { "site": { "x": 0, "y": 0, "width": 1, "height": 0.75 }, "site-note": { "x": 0.1, "y": 0.8, "width": 0.8, "height": 0.2 } } } } }
```

A flow of three steps in `main`; the header is not in `contents`, so it keeps its title:

```json
{ "id": "p2", "title": "Three steps", "kind": "key", "areas": { "template": "header-main" },
  "contents": { "main": { "diagram": "flow", "ids": ["order", "pack", "ship"] } } }
```

One of four lit, the others faded back:

```json
{ "id": "p4", "title": "South", "kind": "key", "areas": { "template": "header-main" },
  "contents": { "main": { "arrange": "row", "ids": ["north", "south", "east", "west"] } },
  "dim": { "keep": ["south"] } }
```

A logo pinned to a corner, with a margin that leaves it room:

```json
{ "id": "p1", "title": "Four offices", "kind": "key", "areas": { "template": "header-main", "margin": 160 },
  "contents": { "header": { "ids": ["title"] }, "main": { "arrange": "grid", "ids": ["a", "b", "c", "d"], "columns": 2 } },
  "pin": { "ids": ["logo"], "to": "top-right" } }
```

The title "Budget · draft" becomes "Budget · final":

```json
{ "id": "p5", "title": "Final", "kind": "key", "areas": { "template": "header-main" },
  "contents": { "main": { "arrange": "row", "ids": ["review", "sign-off"] } },
  "texts": { "title": "Budget · final" } }
```

Two columns on backdrops, a divider between them:

```json
{ "id": "p2", "title": "Us and them", "kind": "key",
  "areas": { "template": ["header header", "us them"], "divider": true, "show": { "us": { "fill": "primary", "strength": 0.15 }, "them": {} } },
  "contents": { "header": { "ids": ["title"] },
    "us": { "arrange": "column", "ids": ["us-1", "us-2"], "align": "start", "inset": 32 },
    "them": { "arrange": "column", "ids": ["them-1", "them-2"], "align": "start", "inset": 32 } } }
```

A free picture, the camera close on a drawing:

```json
{ "id": "p6", "title": "The warehouse", "kind": "key", "camera": { "x": 480, "y": 270, "width": 960, "height": 540 },
  "states": { "warehouse": { "x": 520, "y": 300, "width": 880, "height": 480, "opacity": 1 } } }
```

## What makes it good

**The picture carries the words**
- **Show what the words say, not the words.** No title that repeats what is spoken. Give the eyes a picture.
- **Don't overload a picture with text**, unless the picture needs it: words meant to be read while the voice speaks are few, come in one by one with their line, or stay long enough to be read.
- **Few things on screen:** at most about 6 per picture. If a picture needs more, it is two pictures, or a group in one arrangement.
- **Only what the script says.** Show no number, name, date or result the script does not say. A chart shows only the values the words give.
- **One by one when the words go one by one** (`reveal`, `timing`, or `draw`).
- **Show the meaning.** "Six ideas, and only one made a difference" is six equal things, then one lit. A process should look like a path that is walked.

**Structure**
- **Put the title in a `header`**, not in `main`; let areas that keep (header, footer) carry what stays from picture to picture.
- **Use areas for structure**, and free boxes for what is drawn.
- **One thing leads each picture,** clearly larger than the rest; in `main`, one element leads.

**Size and space**
- **Large enough to read on a laptop:** as seen through the camera, aim for a heading's box 140 high, a label's 90, an icon 120 across, a figure 220 high. These are aims; the checks' least sizes are lower: a text 80, a label in a panel 56, an icon 96, a figure 180.
- **The frame is used.** No empty band, no lone small thing in a big frame, unless the emptiness is the point.
- **Align.** Things in a row share their centre line; a title's left edge lines up with what is below it.

**From picture to picture**
- **Pictures grow out of each other.** What stays moves to its new place; a figure changes its `value` instead of being replaced.
- **What stays keeps its shape** unless the change means something.
- **The camera moves for a reason:** into what is said, and back out to the whole.

**Colour and look**
{{COLOURS}}
- **Nothing overlaps** unless it is meant to lie on top. Nothing important is cut off by the camera.

{{AUTHOR}}## Checks

Your answer is checked; if it fails, you get the faults back and answer again with the whole corrected JSON. The checks: it is valid; every segment is used once, in order; no two seen elements overlap in a key snapshot; nothing seen is cut off (a text cut with "…", a two-line text that needs a third line, a `body` longer than its box); moves don't make things cross badly; no long silence; text, icons and figures are large enough; the frame is not mostly empty; not too many words at once. Drawings, shapes and backdrops may lie behind other elements. And for areas:

- a leaf of a key picture with nothing seen in it;
- an element more than 2% outside its leaf;
- a field the engine does not know (the fault says where it belongs or what was meant);
- texts that overlap, in any picture, key or interim;
- a camera of another shape than 16:9;
- a Lucide icon the player does not know.
