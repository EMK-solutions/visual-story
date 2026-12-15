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

| Kind | Content | Looks like |
|---|---|---|
| Text | `{ "kind": "text", "text": "…", "style": "title" \| "body" \| "caption", "align": "left" \| "center" \| "right" }` | Words on the stage, on one line. The box height sets the size of the letters: they are about half as high as the box. Give the box enough width: about 0.3 × box height per letter |
| Number | `{ "kind": "stat", "value": 400, "label": "for one parcel", "prefix": "≈", "suffix": " m", "sizedBy": "box" }` | A large number with a label, **on a white card**. Its value can change from snapshot to snapshot (state `value`), and it counts between them |
| Icon | `{ "kind": "icon", "icon": "lucide:<name>", "shape": "circle" \| "rounded" \| "square" \| "outline" \| "plain" }` | A [Lucide](https://lucide.dev/icons) icon, or one of yours as `custom:<id>` |
| Shape | `{ "kind": "shape", "shape": "rect" \| "rounded" \| "circle" \| "pill" \| "line", "label": "…" }` | A filled shape in its tone, with an optional label |
| Chip | `{ "kind": "chip", "text": "…", "icon": "lucide:<name>" }` | A small pill with words |
| Arrow | `{ "kind": "connector", "fromId": "a", "toId": "b", "arrow": "end", "route": "straight" \| "elbow" }` | A line from one element to another; its box is not used |
| Path | `{ "kind": "path", "points": [ { "x": 0, "y": 0 }, … ] }` | A line through world points. Its box is not used; give it `{ "x": 0, "y": 0, "width": 1, "height": 1 }` |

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

- **One thing leads each picture,** clearly larger than the rest.
- **The frame is used.** Nothing important is tiny: the box of a heading is at least 140 units high, of a label at least 90, of a small note at least 60 (the letters are half of that). Leave no large empty areas unless the emptiness is the point.
- **Pictures grow out of each other.** What stays moves to its new place instead of disappearing; a number changes its `value` instead of being replaced.
- **The camera moves for a reason:** into what is being said, and back out to show the whole.
- **Few colours,** and each one means something.
- **Nothing overlaps** unless it is meant to lie on top. Nothing important is cut off by the camera.

## Checks

Your answer is checked; if it fails, you get the faults back and answer again with the whole corrected JSON. The checks:

- it is valid;
- every segment is used once, in order;
- no two seen elements overlap in a key snapshot;
- nothing seen is cut off by the camera;
- moves don't make seen elements cross each other badly;
- no long silence.
