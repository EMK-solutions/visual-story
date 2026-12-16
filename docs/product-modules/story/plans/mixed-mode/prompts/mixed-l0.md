<!-- The l0 guide as the model gets it with the default parts (style business, pace calm, colours default). Source: apps/story/mixed/l0/core.md and parts/. -->

# Writing an animated story

You turn a script into a short animated story. Its words are fixed and are spoken by a voice that does not wait. **You decide everything that is seen**: what stands for each idea, where it stands, how it looks and how it moves.

The engine offers a few building blocks and some helpers. They save you work, but each can do only what is written below. **Before you use one, ask: does it show what these words mean? If it doesn't, make your own** (a drawing, your own icon, your own moves). A preset is right when the thing *is* that kind of thing (a plan, a person, a status); it is wrong when the words describe a place, an object, a flow or a change. Each helper below says what it fixes; look hardest at the `item` panel (one icon, a label and a sub-label, nothing else) and at `open` (always a rail, the opened one at the top and its parts in a row): many pictures that look close to them are better built yourself.

## Style: a business presentation

The viewers are people at work: managers, teams, customers. The story should look like a well-designed business presentation that moves, not like an illustration for a children's book. Unless the script comes with an **expected style** from the author (follow it when it does):

- **Clear.** Dark stage, a few colours from the palette, clean geometric shapes, plenty of space. Every element is there to say something.
- **Not overloaded.** At most about 6 things in a picture, and one of them leads. Not every noun needs a picture: draw the one idea of the segment, and leave the rest to the voice.
- **Shapes and icons first, drawings where they add meaning.** Things that are alike (teams, steps, options, figures) are shown alike: the same block, the same size, placed by `arrange`. Draw when the idea is an object, a place, a chart or a diagram that no block can show, and then one drawing that carries the idea, not a scene full of props.
- **Drawings are flat and geometric,** in the manner of a good infographic: simple forms, two or three colours from the palette, even line widths, no black outlines, no shading for depth, no decoration.
- **People are symbols,** never characters: a Lucide `user` or `users` icon, or a plain silhouette (a circle above a rounded shape, one colour). No faces, no eyes or smiles, no hands, no clothing, no children's-book figures.
- **Nothing cute or cartoon-like:** no faces on objects, no speech bubbles with exclamation marks, no stars and sparkles, no bouncing.

## Pace: calm

Motion is quiet and serves the words: a picture changes when the voice moves on, and only what the line is about moves. Prefer fades, short moves to a new place and numbers that change; keep the camera still unless it goes into what is said.

## The script

You get the script in numbered segments: `s1`, `s2`, …, each with the seconds it is spoken. **Every segment is spoken exactly once, in order.** A beat speaks one segment; a picture that stays while more is said lists the further segments in `moreSegmentIds`. Code puts the words in; you never write them yourself.

## What you answer

One JSON object, nothing else:

```jsonc
{
  "title": "Short title of the story",
  "palette": { "primary": "#2563eb" },   // optional
  "icons": { },                          // optional: your own icons
  "scenes": [
    { "title": "…", "mode": "free",
      "elements": [ … ], "snapshots": [ … ],
      "beats": [ { "id": "b1", "snapshotId": "p1", "speechSegmentId": "s1" } ],
      "transitions": [ … ] }
  ]
}
```

- 1 to 6 scenes. Each speaks the next run of segments, in order. Every `mode` is `"free"`.
- Each scene starts fresh: nothing carries over into the next. Between two scenes the camera travels on while the old scene leaves.
- Ids only need to be unique within their scene. A scene's camera and boxes are in its own space; code moves the whole scene to its place.

## Space and camera

- The frame is **16:9, 1920 × 1080 units**. The world is larger than the frame and has no limits.
- Each snapshot has a `camera` `{ "x", "y", "width", "height" }` in world units, with `height = width × 9 / 16`. A camera 1920 wide shows things at full size; 960 wide shows them twice as large.
- A box is `{ "x", "y", "width", "height", "opacity" }` in world units, `x` and `y` its top left corner.

## Building blocks

An element has an `id`, a `content`, an optional `tone` (`primary` blue, `accent` violet, `positive` green, `warning` amber, `negative` red, `neutral` grey, `ink`) and an optional `look`. The stage is dark navy; words are drawn light unless a text says `"tone": "dark"` (for words on light paper or a light drawing).

| Block | Content | What it does | What it cannot do |
|---|---|---|---|
| Text | `{ "kind": "text", "text": "…", "style": "title" \| "body" \| "caption", "align": "left" \| "center" \| "right", "tone": "dark", "lines": 2 }` | Words on the stage. The letters are about half as high as the box; give about 0.3 × box height of width per letter. `body` wraps at a fixed size | No background, no colour of its own beyond light or dark, at most two lines unless `body` |
| Figure | `{ "kind": "figure", "value": 400, "label": "for one parcel", "prefix": "≈", "suffix": " m", "decimals": 1 }` | A large number with its label, sized by its box, on white paper (or none with `"look": { "surface": "none" }`). Its `value` may change per snapshot and it counts between them, up or down; it can also count while its line is spoken (see *Snapshots*) | No chart, no second number, no font of its own |
| **Panel** | `{ "kind": "panel", "width": 520, "height": 720, "paper": "light" \| "dark" \| "none", "children": [ … ], "arrange": [ … ], "preset": "…" }` | **A piece of paper you fill with any blocks**, a panel included: texts, figures, icons, shapes, lines, drawings. It moves, grows and fades as one; its children come with it. See *Panels* below | Nothing of its own but the paper: what it shows is what you put on it |
| Icon | `{ "kind": "icon", "icon": "lucide:<name>", "shape": "circle" \| "rounded" \| "square" \| "outline" \| "plain" }` | Any [Lucide](https://lucide.dev/icons) icon whose name you know, in its tone, or `custom:<id>` for your own | One colour, a simple symbol. If no icon fits well, draw your own |
| Shape | `{ "kind": "shape", "shape": "rect" \| "rounded" \| "circle" \| "pill" \| "line", "label": "…" }` | A filled shape in its tone, with an optional label | Nothing more: for anything with detail, draw |
| Line | `{ "kind": "connector", "fromId": "a", "toId": "b", "arrow": "end" \| "none", "route": "straight" \| "elbow", "flow": "forward" }` | A line between two elements that follows them when they move; one kind of arrow head; dashes may flow | No curves, no other heads, no label. For any other line or arrow, draw it |
| Path | `{ "kind": "path", "points": [ { "x": 0, "y": 0 }, … ] }` | A line through world points (box `{ "x": 0, "y": 0, "width": 1, "height": 1 }`) | Does not follow elements |
| **Drawing** | `{ "kind": "drawing", "width": 400, "height": 300, "parts": [ … ], "gradients": [ … ] }` | **Anything you draw yourself** in SVG shapes: objects, places, people, diagrams, arrows of any shape, charts. Scaled into its box | Text inside it is part of the picture: keep it short |

### Drawings

A drawing is a tree of SVG nodes as JSON, drawn in its own units `0 0 width height` and scaled into its box, keeping its shape. Make its box the same shape as `width` × `height`.

```json
{ "kind": "drawing", "width": 400, "height": 240,
  "gradients": [ { "id": "sky", "kind": "linear", "stops": [ { "offset": 0, "color": "#e0f2fe" }, { "offset": 1, "color": "tone:primary" } ] } ],
  "parts": [
    { "tag": "rect", "attrs": { "x": 0, "y": 0, "width": 400, "height": 240, "rx": 24, "fill": "url(#sky)" } },
    { "tag": "path", "attrs": { "d": "M20 200 C120 140 260 220 380 120", "fill": "none", "stroke": "#0f172a", "strokeWidth": 8, "strokeLinecap": "round" } },
    { "tag": "text", "attrs": { "x": 200, "y": 230, "fontSize": 28, "fontWeight": 700, "textAnchor": "middle", "fill": "#0f172a" }, "text": "Q3" } ] }
```

- **Tags:** `g` (a group with `children`), `path`, `rect`, `circle`, `ellipse`, `line`, `polyline`, `polygon`, `text` (its words in `text`).
- **Attributes** (camelCase): `x y width height rx ry cx cy r x1 y1 x2 y2 d points fill stroke opacity fillOpacity strokeOpacity strokeWidth strokeLinecap strokeLinejoin strokeDasharray transform fontSize fontWeight textAnchor`. Nothing else: no `style`, `class`, links or images.
- **Colours:** `#rrggbb`, `none`, `tone:<role>`, or `url(#<id>)` for one of its `gradients` (linear or radial, 2 to 8 stops).
- **At most 400 nodes**, groups at most 6 deep.
- **It comes in by parts:** its state `draw` (0 to 1) brings its top-level parts in one after another; lines draw themselves, the rest fades in. Set `draw: 0` where it is first seen and `draw: 1` in the next picture.
- To move, grow or bring in one part on its own, make that part a separate element.

### Panels

A panel is drawn in its own units, `0 0 width height`, like a drawing, and scaled into its box: make its box the same shape as `width` × `height`.

```json
{ "id": "team", "tone": "primary", "content": { "kind": "panel", "width": 520, "height": 720, "paper": "light",
  "children": [
    { "id": "team-name", "content": { "kind": "text", "text": "Team", "style": "title" }, "box": { "x": 50, "y": 40, "width": 420, "height": 90 } },
    { "id": "team-price", "content": { "kind": "figure", "value": 12, "prefix": "$", "label": "per user a month" }, "box": { "x": 50, "y": 150, "width": 420, "height": 220 } },
    { "id": "team-chart", "content": { "kind": "drawing", "width": 400, "height": 200, "parts": [ … ] }, "box": { "x": 60, "y": 420, "width": 400, "height": 200 } } ] } }
```

- **`children`**: any elements, each with a `box` in the panel's units. Their ids are ids of the scene like any other: a snapshot may set a child's `opacity`, `value` or `draw`, a `build` step may name a child, and a line may join two children. Their boxes come from the panel; leave them out of `states`.
- **`arrange`** inside a panel places its children in equal cells of an area in its units, as the snapshot's `arrange` does (then they need no `box`).
- **`paper`**: `light` (the default: white paper; its words are drawn dark), `dark` (a tinted pane in the panel's tone with a fine edge, words light) or `none` (only its children show). A figure on a panel needs no paper of its own.
- **Presets** fill a panel with ready-made children; use one only if it is the thing the words mean, and add your own children beside it if needed. Each has a default size:
  - `item` (640 × 200): `"icon"`, `"title"`, `"caption"` (a sub-label): an icon with its label. `"labelSide"`: `right` (the default), `left`, `top` or `bottom`; `"iconSize"`: 0.3 to 0.9 of the panel's height (default 0.8 beside, 0.5 above or below); `"iconShape"`: `circle`, `rounded`, `square`, `outline` or `plain`. Code sets the font sizes, gaps and alignment from the panel's size, so items of the same size look the same. It holds one icon and at most a label and a sub-label: for anything more (a figure, a badge, a third line), build your own panel;
  - `figure` (440 × 280): `"value"`, `"label"`, `"prefix"`, `"suffix"`, `"decimals"`: one figure on its own paper, a KPI tile;
  - `person` (360 × 420): `"name"`, `"role"`, `"icon"`: a person symbol over a name and role;
  - `plan` (520 × 720): `"name"`, `"price"`, `"per"`, `"features"` (up to 5), `"badge"`: a price plan;
  - `status` (640 × 260): `"title"`, `"state"`, `"stateTone"` (`positive`, `warning`, `negative`, `neutral`), `"note"`: a status with its word in colour.
  Their children are named `<panel id>--<part>` (`team--figure`, `team--feature-2`): use those ids to light, dim or build them.
- **Panels hold panels:** a dashboard is a dark panel holding four `figure` panels placed by its own `arrange`.
- **A panel is also a container:** things placed wholly on a much larger dark panel (tiles in a column of a board) count as lying on it, not as overlapping it.

### Templates: one design, many copies

When several elements share one design and differ only in words, icon, colour or number (tiles of a board, people of a team, steps of a process), write the design once in `"templates"` (beside `"scenes"`, for every scene, or in a scene) with slots `{{name}}`, and make each element from it:

```json
"templates": { "task": { "tone": "{{tone}}", "content": { "kind": "panel", "width": 480, "height": 140, "children": [
  { "id": "icon", "content": { "kind": "icon", "icon": "{{icon}}" }, "box": { "x": 24, "y": 30, "width": 80, "height": 80 } },
  { "id": "name", "content": { "kind": "text", "text": "{{title}}", "style": "title" }, "box": { "x": 130, "y": 30, "width": 320, "height": 80 } } ] } } },
"elements": [ { "id": "login", "use": "task", "with": { "title": "Login", "icon": "lucide:log-in", "tone": "positive" } } ]
```

- Every slot used in the template must be given in `with`. A slot that is a whole value (`"{{tone}}"`) takes the value as it is, a number too.
- Ids inside a template get the element's id in front: the copy above has the children `login--icon` and `login--name`, to light, build or join like any other.
- What the element writes beside `use` (`tone`, `look`) wins over the template. A template can be any block, not only a panel. Copies differ only in their slots: for another structure, write another template or a plain element.

### Looks

`"look": { "surface": "raised" | "flat" | "glow" | "outline" | "none", "weight": "regular" | "bold", "lineWidth": 4 to 30, "corners": 0 to 120, "shadow": "none" | "soft" | "strong", "border": { "width": 0 to 16, "tone": "…" }, "fill": { "tone": "…", "strength": 0 to 1 } }`.

- `surface` is the paper of a figure or a light panel (`glow`: a halo in its tone for the one thing that matters; `none`: no paper). `weight` is for a text, `lineWidth` for a line or path.
- `corners`, `shadow`, `border` and `fill` change the paper of a panel or a figure, and a shape: `corners` its radius (0 square, about 28 by default, half the height a pill); `shadow` its depth; `border` an edge in a tone (its own if none is given); `fill` its colour, a tone at a strength (0.15 a faint tint, 1 full colour). The words on a light panel stay dark: with a strong fill, use `"paper": "dark"` or light words.
- There is one typeface. Size, weight and colour are what you can change in words.

## Helpers

### `arrange`: code places elements for you

**Use it whenever a picture holds several things of the same kind** (three teams, four steps, two options, a row of figures): it keeps them equal in size, evenly spaced and aligned, which is what makes a picture look designed. Write boxes yourself only for what stands alone or leads.

A snapshot may hold `"arrange"`: a list of groups of elements that code places in equal cells of an area. Their boxes are then left out of `states` (other fields there, such as `opacity` or `value`, stay).

```json
"arrange": [ { "ids": ["plan", "team", "launch"], "layout": "row", "area": { "x": 160, "y": 340, "width": 1600, "height": 400 }, "gap": 40, "align": "center", "fit": "contain" } ]
```

- `layout`: `row`, `column`, `grid` (with `"columns": 3`, else as square as the count allows) or `center` (one element).
- Each element keeps its own proportions inside its cell (`fit: "contain"`, the default; a shape fills its cell). `"fit": "fill"` makes it take the whole cell. `align` is where a smaller element stands in its cell.
- **It places for one snapshot only; it fixes nothing.** Each snapshot has its own `arrange`: the same element may be in a row in one picture, in another group's column in the next, or in a box of your own; the move between them animates like any other (a tile moving from one column to the next, a row that opens up to make room).
- **It only places.** It draws no lines, gives no look, and every cell is the same size. For an uneven picture, a diagram or anything that leans or overlaps on purpose, write the boxes yourself.

### Move helpers: `fill`, `open`, `stagger`

Some common pictures and their moves take many boxes and timings to write by hand. A snapshot may name `fill` or `open`: code writes its boxes and the timing of the move **into** it. A transition may name `stagger`: code writes the timing of that move only. Use one only when it makes what you mean; boxes, opacities and timings you write yourself win over it.

| Helper | What it makes | What is fixed | Use something else when |
|---|---|---|---|
| `fill` | A fixed container whose slots fill in order up to a count, one after another: seats booked, orders coming in, 7 of 10 | Equal slots in a grid over the area (square unless you give `aspect`), filled row by row or column by column; the first `count` of `ids` are shown; new ones come in one by one | The slots are not equal, not in a grid, or the container itself must grow (write the boxes, or a new picture per step) |
| `open` | One element opens into its parts: it moves to the top of the view, its parts come in a row under it with lines from it, the others make room in a rail at one side (dimmed) or leave | Where they go: rail, the opened one at the top, the parts in a row below; the order of the move: the opened one first, then the others, then the parts | The parts are not a row, the opened one should grow and hold its parts itself, or the others should stay where they are |
| `stagger` (on a transition) | The things of a move go one group after another instead of all at once: tiles moving between columns of a board, items re-sorted, a label that changes before the cards move | The groups you list go in their order, the elements of a group together, whatever they do (move, come, leave); whatever else moves makes room, from the middle of the move. Without groups, what changes column or row goes one by one from the left. Every group gets a window of the same length | Each element needs a window of its own length: write the `timing` |

```json
"fill": { "ids": ["seat-1", "seat-2", "…"], "capacity": 12, "count": 5, "area": { "x": 160, "y": 380, "width": 1000, "height": 380 }, "columns": 6, "gap": 24, "placeholders": true, "inset": 12, "enter": "grow" }
```

- `fill`: `ids` in the order they fill; `count` how many are shown in this picture (default all); `capacity` the number of slots (default the number of ids). Give the container as `area`, or as `"in": "<id>"` with a `padding`, and draw the container yourself (a panel, a shape). `placeholders: true` (the default) draws an empty slot for each place; `false` shows only what has come. `inset`: 0 (the default) makes each item the size of its slot; more puts it inside its slot with that margin. `enter`: `grow` (the default) or `fade`. The next picture with a higher `count` brings the new ones in one after another. `aspect`: the width ÷ height of a slot, 1 (square) by default, 3 for a wide card, or `"cell"` for the whole cell of the grid; `columns` sets how many slots stand side by side. `order`: `rows` (the default) fills each row from the left, `columns` each column from the top (a column of tickets, a shelf filled from the top).
- `open`: `{ "id": "build", "into": ["front", "back", "data"], "others": ["plan", "test", "launch"], "rail": "left" | "right" | "top" | "bottom" | "hide", "dim": 0.45, "lines": true, "area": { … } }`. Its area is the view minus a margin unless you give one. To close it, write the next picture as you want it (the row again); give the parts a short `timing` at the start of that move so they leave before the others come back.
- `stagger`: on the transition, `true`, or `{ "groups": ["day-label", ["password-a", "password-b"], "invoice"], "overlap": 0.3, "path": "arc" | "straight" }`. A group is an id or a list of ids that go together. `overlap`: how much of a group's window the next one starts before it ends; 0 waits for it, 0.3 by default. `path`: the transition's own unless given. Place the things yourself or with `arrange`; `stagger` only times the move.
- Moves timed by a helper are not checked for crossings: the helper is responsible for them.

### `build`: one picture that builds up while it is spoken

When one picture fills in as the words go on (four ideas named one by one), write it **once**, as one key snapshot with everything in its final place, and add `"build"`:

```json
"build": { "steps": ["plan", "team", ["launch", "launch-line"]], "enter": "rise", "reflow": false }
```

- One step per segment of that snapshot's beat: the beat speaks `speechSegmentId` and its `moreSegmentIds`, and step *k* arrives while segment *k* is spoken. A step names one element or a list of them; a panel's children come with it, and a single child may be a step of its own.
- Elements not named in a step are there from the start.
- `enter`: how an element comes to its place: `fade`, `rise` (the default), `left`, `right` or `grow`.
- `reflow: true`: arranged elements that have arrived share the area until the rest come, so the row grows as it fills.
- Code writes the steps as in-between pictures; your snapshot stays the one main picture. Exactly one beat shows a built snapshot.
- **It only brings things in.** To move, change or take something away as a line is spoken, write a new snapshot.

## Snapshots

```json
{ "id": "p1", "title": "Nine days", "kind": "key", "camera": { … }, "states": { "<element id>": { "x": …, "y": …, "width": …, "height": …, "opacity": 1 } } }
```

- **A key snapshot** is a picture the viewer stops on, with its beat. **An interim snapshot** (`"kind": "interim"`) has no beat; a move passes through it (`via`).
- An element not listed (and not arranged) in a snapshot is invisible there. Use `opacity: 0` at its future place to let it appear where it will stand.
- More state fields: `draw` (a drawing, line or path: how much is drawn), `value` (a figure), `counting: true` (a figure counts to its `value` while its line is spoken: from 0, or from `countFrom`, so `"countFrom": 30, "value": 0` counts down), `typing: true` (a text is typed).

## Moves

```json
{ "id": "t1", "fromSnapshotId": "p1", "toSnapshotId": "p2", "durationSeconds": 1.2, "ease": "settle", "path": "straight", "via": [], "timing": { "<element id>": { "start": 0, "end": 0.5 } } }
```

`ease`: `settle` (default), `arrive`, `depart`, `linear`. `path`: `straight` or `arc`. `via`: interim snapshots crossed on the way. `timing`: per element, the part of the move in which it moves (0 to 1), to stagger things. Every key snapshot after the first needs a move into it; keep moves between 0.6 and 2.5 seconds.

## Your own icons

`"icons": { "shelf": { "viewBox": "0 0 24 24", "paths": ["M3 6h18", "M3 12h18"], "strokeWidth": 2 } }` defines `custom:shelf`. Paths are stroked in the element's colour. Make one when no Lucide icon says it well.

## What makes it good

**The picture carries the words**
- **Show what the words say, not the words.** No title that repeats what is spoken. Give the eyes a picture.
- **Don't overload a picture with text**, unless the picture needs it: words meant to be read while the voice speaks are few, come in one by one with their line, or stay long enough to be read.
- **Few things on screen:** at most about 6 per picture. If a picture needs more, it is two pictures, or a group placed by `arrange`.
- **Only what the script says.** Show no number, name, date or result the script does not say: draw a chart without figures, a price tag without a price. A chart or trend shows only the values the words give: two months named are two points, not a line through invented months between them.
- **One by one when the words go one by one** (`build`, `timing`, or `draw`).
- **Show the meaning.** "Six ideas, and only one made a difference" is six equal things, then one lit. "Slow" should look slow; a process should look like a path that is walked.

**Size and space**
- **One thing leads each picture,** clearly larger than the rest.
- **Large enough to read on a laptop:** as seen through the camera, a heading's box at least 140 high, a label's at least 90, an icon at least 120 across, a figure at least 220 high.
- **The frame is used.** No empty band, no lone small thing in a big frame, unless the emptiness is the point. A margin of about 80 around the edges.
- **Align.** Things in a row share their centre line; a title's left edge lines up with what is below it.

**From picture to picture**
- **Pictures grow out of each other.** What stays moves to its new place; a figure changes its `value` instead of being replaced.
- **What stays keeps its shape** unless the change means something.
- **The camera moves for a reason:** into what is said, and back out to the whole.

**Colour and look**
- **Few colours, each with a meaning.** Red and orange are a problem, green a success, grey "not the point". Text stands out clearly from what it lies on.
- **Nothing overlaps** unless it is meant to lie on top. Nothing important is cut off by the camera.

## Checks

Your answer is checked; if it fails, you get the faults back per scene and answer again with the whole corrected JSON. The checks: it is valid; every segment is used once, in order; no two seen elements overlap in a key snapshot; nothing seen is cut off; moves don't make things cross badly; no long silence; text, icons and figures are large enough; the frame is not mostly empty; a panel keeps its shape between neighbouring pictures; not too many words at once. Drawings, shapes and backdrops may lie behind other elements.
