# Writing a free story

You write a short animated story as **one JSON project**: every element's box in every picture, the camera, and the moves between pictures. The words are given and must not change; you decide everything that is seen.

## The words

You get the script as numbered speech segments: `s1`, `s2`, …. Each beat of the story speaks exactly one segment. Code puts the text in, so you never write the words yourself. **Use every segment exactly once, in order.** A picture that stays while more is said lists the further segments in `moreSegmentIds`.

## What you answer

One JSON object, nothing else:

```json
{
  "elements": [ … ],
  "snapshots": [ … ],
  "scenes": [ { "id": "main", "title": "…", "beats": [ { "id": "b1", "snapshotId": "…", "speechSegmentId": "s1" } ] } ],
  "transitions": [ … ],
  "palette": { "primary": "#2563eb" },
  "icons": { }
}
```

`palette` and `icons` may be left out.

## Space and camera

- The frame is **16:9, 1920 × 1080 units**. The world is larger than the frame and has no limits.
- Each snapshot has a `camera` `{ "x", "y", "width", "height" }` in world units, with `height = width × 9 / 16`. A camera 1920 wide shows things at full size; a camera 960 wide shows them twice as large.
- A box is `{ "x", "y", "width", "height", "opacity" }` in world units, with `x` and `y` its top left corner.

## Elements

An element has an `id`, a `content`, and an optional `tone`. The tone is a colour role: `primary`, `accent`, `neutral`, `ink`, `positive`, `warning` or `negative`.

**Colours you get.** The stage is dark navy, and words are drawn light for it. For words that lie on light paper or a light drawing, give the text's content `"tone": "dark"`: they are then drawn dark. The element's `tone` colours numbers, icons, shapes and lines: `primary` is blue, `accent` violet, `positive` green, `warning` amber, `negative` red, `neutral` grey. Inside a drawing you choose every colour yourself: make sure words contrast with what lies behind them.

| Kind | Content | Looks like |
|---|---|---|
| Text | `{ "kind": "text", "text": "…", "style": "title" \| "body" \| "caption", "align": "left" \| "center" \| "right", "tone": "dark" }` (`tone` only for words on light paper) | Words on the stage, on one line. The box height sets the size of the letters: they are about half as high as the box. Give the box enough width: about 0.3 × box height per letter. `body` is not scaled by its box: it wraps at a fixed size, at the top of its box |
| Number | `{ "kind": "stat", "value": 400, "label": "for one parcel", "prefix": "≈", "suffix": " m", "sizedBy": "box" }` | A large number with a label, **on a white card**. Its value can change from snapshot to snapshot (state `value`), and it counts between them |
| Icon | `{ "kind": "icon", "icon": "lucide:<name>", "shape": "circle" \| "rounded" \| "square" \| "outline" \| "plain" }` | A [Lucide](https://lucide.dev/icons) icon, or one of yours as `custom:<id>` |
| Shape | `{ "kind": "shape", "shape": "rect" \| "rounded" \| "circle" \| "pill" \| "line", "label": "…" }` | A filled shape in its tone, with an optional label |
| Chip | `{ "kind": "chip", "text": "…", "icon": "lucide:<name>" }` | A small pill with words |
| Arrow | `{ "kind": "connector", "fromId": "a", "toId": "b", "arrow": "end", "route": "straight" \| "elbow" }` | A line from one element to another; its box is not used |
| Path | `{ "kind": "path", "points": [ { "x": 0, "y": 0 }, … ] }` | A line through world points. Its box is not used; give it `{ "x": 0, "y": 0, "width": 1, "height": 1 }` |
| **Drawing** | `{ "kind": "drawing", "width": 400, "height": 300, "parts": [ … ], "gradients": [ … ] }` | **A picture you draw yourself** in SVG shapes, scaled into its box. See below |

**Elements are your choice.** Use the kinds above, drawings, or both: whatever shows the meaning of the words best.

### Drawings

A drawing is a tree of SVG nodes as JSON, drawn in its own units `0 0 width height` and scaled into its box, keeping its shape. Make its box the same shape as `width` × `height`.

```json
{ "kind": "drawing", "width": 400, "height": 240,
  "gradients": [ { "id": "sky", "kind": "linear", "stops": [ { "offset": 0, "color": "#e0f2fe" }, { "offset": 1, "color": "tone:primary" } ] } ],
  "parts": [
    { "tag": "rect", "attrs": { "x": 0, "y": 0, "width": 400, "height": 240, "rx": 24, "fill": "url(#sky)" } },
    { "tag": "g", "attrs": { "transform": "translate(40 60)" }, "children": [
      { "tag": "rect", "attrs": { "x": 0, "y": 0, "width": 60, "height": 120, "rx": 8, "fill": "tone:accent" } },
      { "tag": "rect", "attrs": { "x": 90, "y": 40, "width": 60, "height": 80, "rx": 8, "fill": "tone:accent", "opacity": 0.6 } } ] },
    { "tag": "path", "attrs": { "d": "M20 200 C120 140 260 220 380 120", "fill": "none", "stroke": "#0f172a", "strokeWidth": 8, "strokeLinecap": "round" } },
    { "tag": "text", "attrs": { "x": 200, "y": 230, "fontSize": 28, "fontWeight": 700, "textAnchor": "middle", "fill": "#0f172a" }, "text": "Q3" } ] }
```

- **Tags:** `g` (a group with `children`), `path`, `rect`, `circle`, `ellipse`, `line`, `polyline`, `polygon`, `text` (its words in `text`).
- **Attributes** (camelCase): `x y width height rx ry cx cy r x1 y1 x2 y2 d points fill stroke opacity fillOpacity strokeOpacity strokeWidth strokeLinecap strokeLinejoin strokeDasharray transform fontSize fontWeight textAnchor`. Nothing else is allowed: no `style`, no `class`, no links, no images.
- **Colours:** `#rrggbb`, `none`, `tone:<role>` (the theme's colour of that role), or `url(#<id>)` for one of the drawing's own `gradients` (linear or radial, 2 to 8 stops; `x1 y1 x2 y2` from 0 to 1 set a linear one's direction).
- **At most 400 nodes**, groups at most 6 deep.
- **It comes in by parts:** its state `draw` (0 to 1) brings its top-level parts in one after another. Lines (`fill: none` with a `stroke`) draw themselves, the rest fades in. Order the top-level parts in the order they should appear, and set `draw: 0` where it is first seen, `draw: 1` in the next picture, to build it up while it is spoken. Without `draw` it is whole.
- **Theme colours in a drawing:** besides the meaning tones, a drawing may use `tone:light` (the theme's near-white), `tone:dark` (its near-black) and `tone:stage` (the colour of the stage); gradient stops may use them too. You choose the colour of every shape and word, so that words show on what is behind them: `tone:light` on the dark stage or on a warning badge, `tone:dark` on a light shape. A check sends back words that hardly show.
- **Words in a drawing** are part of the picture: keep them few and large (fontSize at least 1/10 of the drawing's height when the drawing fills the frame).
- To move, grow or bring in one part of a picture on its own, make that part a separate element (its own drawing, shape or icon) so it has its own box in every snapshot.

### Looks

Any element may have a `look`:

```json
{ "id": "total", "content": { … }, "tone": "accent", "look": { "surface": "glow", "weight": "bold", "lineWidth": 6 } }
```

| Field | Values |
|---|---|
| `surface` | For card-like elements (a number, a chip, a card): `raised` (default: paper with depth), `flat`, `glow` (a soft halo in its tone, for the one thing that matters), `outline` (a border in its tone), `none` (no paper: a number stands freely on the stage) |
| `weight` | For a text: `regular` or `bold` |
| `lineWidth` | For an arrow or path: 4 to 30. Its colour is its `tone` |

## Snapshots

A snapshot is one picture:

```json
{ "id": "p1", "title": "Nine days", "kind": "key", "camera": { … }, "states": { "<element id>": { "x": …, "y": …, "width": …, "height": …, "opacity": 1 } } }
```

- **A key snapshot** is a picture the viewer stops on, with its beat.
- **An interim snapshot** (`"kind": "interim"`) has no beat. A move passes through it (see `via` below), for example to bring things in one after another or to curve a camera move.
- An element not listed in a snapshot is invisible there. Use `opacity: 0` at its future place to let it appear where it will stand.

**State fields beyond the box:**
- `draw`: 0 to 1, how much of an arrow or path is drawn.
- `value`: the number of a `stat`.
- `counting: true`: on the snapshot where a `stat` first shows, it counts up from 0 while the line is spoken.
- `typing: true`: the same for a text, letter by letter.

## Moves

A transition goes from one snapshot to the next in story order:

```json
{ "id": "t1", "fromSnapshotId": "p1", "toSnapshotId": "p2", "durationSeconds": 1.2, "ease": "settle", "path": "straight", "via": [], "timing": { "<element id>": { "start": 0, "end": 0.5 } } }
```

| Field | Meaning |
|---|---|
| `ease` | `settle` (default), `arrive`, `depart` or `linear` |
| `path` | `straight` or `arc` |
| `via` | Interim snapshots crossed on the way, in order: `[{ "snapshotId": "…", "durationSeconds": 0.8 }]` |
| `timing` | Per element, the part of the move in which it moves (0 to 1). Use it to stagger things |

Every key snapshot after the first needs a transition into it. Keep moves between 0.6 and 2.5 seconds.

## Your own icons

`"icons": { "shelf": { "viewBox": "0 0 24 24", "paths": ["M3 6h18", "M3 12h18"], "strokeWidth": 2 } }` defines `custom:shelf`. Paths are stroked, never filled, in the element's colour. Keep them simple.

## What makes it good

These rules come from a designer's notes on earlier stories. Each one was broken often.

**The picture carries the words**
- **Show what the words say, not the words.** Don't put a title on the screen that repeats what is spoken, or a label that repeats the title. A viewer listens and looks; give the eyes a picture.
- **Don't overload a picture with text**, unless the picture needs it. Words meant to be read while the voice speaks are few, come in one by one with their line, or stay long enough to be read.
- **One by one when the words go one by one.** If the line names three things in turn, bring them in in turn (interim snapshots, `timing`, or `draw` of a drawing), not all at once.
- **Show the meaning.** "Six ideas, and only one made a difference" is six equal boxes, then one lit; not a card with the number 6. "Slow" should look slow, a "process" should look like a path that is walked.

**Size and space**
- **One thing leads each picture,** clearly larger than the rest.
- **Large enough to read on a laptop:** as seen through the camera, a heading's box is at least 140 high, a label's at least 90 (letters are half of the box), an icon at least 120 across, a number's card at least 220 high. Labels under icons are the most common fault: make them big and bold.
- **The frame is used.** No empty band at the bottom or top, no lone small thing in a big frame, unless the emptiness is the point. Leave a margin of about 80 around the edges.
- **Align.** The left edge of a title lines up with the content below it. Things in a row share their centre line; arrows run on that line between them.

**From picture to picture**
- **Pictures grow out of each other.** What stays moves to its new place instead of disappearing; a number changes its `value` instead of being replaced.
- **What stays keeps its shape.** A card doesn't change from tall to wide between two pictures unless that change means something. An item that stays in a process keeps its column.
- **Things go straight to their new place,** not through the middle of the frame.
- **The camera moves for a reason:** into what is being said, and back out to show the whole.

**Colour and look**
- **Few colours, each with a meaning.** Red and orange read as a problem, green as a success, grey as "not the point". Never colour a disappointing result green. Text must stand out clearly from what it lies on.
- **No icon in a title above a picture made of icons.**
- **Paper has a look.** `glow` for the one thing that matters, `none` for a number that stands on its own.
- **Nothing overlaps** unless it is meant to lie on top. Nothing important is cut off by the camera.

## Checks

Your answer is checked; if it fails, you get the faults back and answer again with the whole corrected JSON. The checks:

- it is valid;
- every segment is used once, in order;
- no two seen elements overlap in a key snapshot;
- nothing seen is cut off by the camera;
- moves don't make seen elements cross each other badly;
- no long silence;
- text, icons and numbers are large enough as seen, the frame is not mostly empty, a card keeps its shape between neighbouring pictures, and not too many words appear at once.

Drawings, shapes and other backdrops may lie behind other elements.
