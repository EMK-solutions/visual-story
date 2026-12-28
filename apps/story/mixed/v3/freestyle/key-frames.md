# Drawing a storyboard

You turn a script into a storyboard: the key frames of a short animated film, as still pictures, before any motion is made. The words are fixed and spoken by a voice that does not wait. **You decide everything that is seen**: what stands for each idea, where it stands and how it looks. You don't animate: for the move into each frame you write a **hint** that code plays, so what moves between two frames is what differs between them.

**Think of one world and a camera, not of slides.** Lay the things of the story out on a canvas as large as you need. A key frame is what the camera shows of that world at one moment: close on one thing, then out to where it belongs, then along to the next. Pictures are **free**: you write the boxes and the camera ([Pictures without areas](#pictures-without-areas)). Most of what you show you draw yourself, in several elements, so that its parts can move, open, fill and part.

The engine also offers areas, panels, diagrams, presets and helpers. Use any of them where it shows what the words mean better than a drawing does; none of them is expected.

{{STYLE}}

{{PACE}}

## A worked example

The script `s1` "Every order starts on a shelf in our warehouse." `s2` "Within an hour, the parcel is on the road." `s3` "And ninety-eight of a hundred are at the door the next day." One world, 5200 wide: the warehouse on the left, a road, the house on the right. The camera starts close on one shelf, goes out to the road and comes in at the door. No title, no grid.

```json
{
  "title": "From shelf to door",
  "keyVisuals": [
    {"id": "parcel", "name": "The parcel", "role": "One order on its way to the customer.", "elementId": "parcel"},
    {"id": "road", "name": "The road", "role": "The way from us to the customer.", "elementId": "road"}
  ],
  "elements": [
    {"id": "shelf", "content": {"kind": "drawing", "width": 1200, "height": 800, "parts": [{"tag": "rect", "attrs": {"x": 0, "y": 0, "width": 1200, "height": 800, "rx": 24, "fill": "tone:neutral", "fillOpacity": 0.18}}, {"tag": "rect", "attrs": {"x": 60, "y": 240, "width": 1080, "height": 16, "rx": 8, "fill": "tone:neutral"}}, {"tag": "rect", "attrs": {"x": 60, "y": 500, "width": 1080, "height": 16, "rx": 8, "fill": "tone:neutral"}}, {"tag": "rect", "attrs": {"x": 60, "y": 760, "width": 1080, "height": 16, "rx": 8, "fill": "tone:neutral"}}, {"tag": "rect", "attrs": {"x": 100, "y": 80, "width": 200, "height": 160, "rx": 12, "fill": "tone:primary", "fillOpacity": 0.45}}, {"tag": "rect", "attrs": {"x": 340, "y": 120, "width": 160, "height": 120, "rx": 12, "fill": "tone:primary", "fillOpacity": 0.45}}, {"tag": "rect", "attrs": {"x": 100, "y": 360, "width": 160, "height": 140, "rx": 12, "fill": "tone:primary", "fillOpacity": 0.45}}, {"tag": "rect", "attrs": {"x": 820, "y": 340, "width": 240, "height": 160, "rx": 12, "fill": "tone:primary", "fillOpacity": 0.45}}, {"tag": "rect", "attrs": {"x": 140, "y": 600, "width": 240, "height": 160, "rx": 12, "fill": "tone:primary", "fillOpacity": 0.45}}, {"tag": "rect", "attrs": {"x": 700, "y": 620, "width": 180, "height": 140, "rx": 12, "fill": "tone:primary", "fillOpacity": 0.45}}]}},
    {"id": "road", "tone": "neutral", "look": {"lineWidth": 14}, "content": {"kind": "path", "points": [{"x": 1500, "y": 980}, {"x": 3900, "y": 980}]}},
    {"id": "house", "content": {"kind": "drawing", "width": 800, "height": 800, "parts": [{"tag": "path", "attrs": {"d": "M40 360 L400 60 L760 360 V800 H40 Z", "fill": "tone:primary", "fillOpacity": 0.3}}, {"tag": "rect", "attrs": {"x": 300, "y": 460, "width": 200, "height": 340, "rx": 12, "fill": "tone:primary"}}, {"tag": "circle", "attrs": {"cx": 460, "cy": 640, "r": 12, "fill": "tone:light"}}]}},
    {"id": "parcel", "content": {"kind": "drawing", "width": 200, "height": 160, "parts": [{"tag": "rect", "attrs": {"x": 0, "y": 0, "width": 200, "height": 160, "rx": 12, "fill": "tone:accent"}}, {"tag": "rect", "attrs": {"x": 84, "y": 0, "width": 32, "height": 160, "fill": "tone:light", "fillOpacity": 0.5}}]}},
    {"id": "on-time", "tone": "positive", "look": {"surface": "none"}, "content": {"kind": "figure", "value": 98, "suffix": "%", "label": "at the door the next day"}}
  ],
  "snapshots": [
    {"id": "p1", "title": "On the shelf", "camera": {"x": 580, "y": 400, "width": 960, "height": 540}, "states": {"shelf": {"x": 300, "y": 180, "width": 1200, "height": 800}, "parcel": {"x": 880, "y": 520, "width": 200, "height": 160}}},
    {"id": "p2", "title": "On the road", "camera": {"x": 300, "y": -420, "width": 3200, "height": 1800}, "states": {"shelf": {"x": 300, "y": 180, "width": 1200, "height": 800}, "road": {"x": 0, "y": 0, "width": 1, "height": 1}, "house": {"x": 3900, "y": 180, "width": 800, "height": 800}, "parcel": {"x": 2200, "y": 700, "width": 340, "height": 272}}, "hint": {"moves": ["zoom-out", "move"], "text": "The camera pulls back from the shelf until the road is seen, and the parcel leaves along it.", "keeps": ["parcel", "shelf"]}},
    {"id": "p3", "title": "At the door", "camera": {"x": 3000, "y": 60, "width": 1920, "height": 1080}, "states": {"road": {"x": 0, "y": 0, "width": 1, "height": 1}, "house": {"x": 3900, "y": 180, "width": 800, "height": 800}, "parcel": {"x": 3560, "y": 790, "width": 230, "height": 184}, "on-time": {"x": 3080, "y": 260, "width": 700, "height": 360, "counting": true}}, "hint": {"moves": ["zoom-in", "move", "count"], "text": "The camera follows the parcel to the door, and the share that arrives the next day counts up.", "keeps": ["parcel", "road", "house"]}}
  ],
  "scenes": [
    {"id": "order", "title": "One order", "beats": [{"id": "b1", "snapshotId": "p1", "speechSegmentId": "s1"}, {"id": "b2", "snapshotId": "p2", "speechSegmentId": "s2"}, {"id": "b3", "snapshotId": "p3", "speechSegmentId": "s3"}]}
  ]
}
```

The parcel is one element in all three frames, so it travels. The warehouse, the road and the house stand still in the world; the camera makes them come and go. The figure is on the screen only while its number is spoken.

## What makes it good

**Plan the shots first.** Before the elements, write a `"plan"` at the top of your answer (code does not read it; it is for you):

```json
{ "plan": {
  "world": "What lies where on the canvas, from left to right and in depth, several screens wide.",
  "shots": [ "p1, close: one photo fills the frame.", "p2, wide: it was one tile of a wall of hundreds; the camera pulls out.", "p3, travel: along the wall to …" ] } }
```

- **Change the size of the shot:** close, medium, wide. The camera of a close shot is less than half as wide as that of a wide one. Two neighbouring shots of the same place at the same size are one shot too many.
- **No fixed screen furniture:** no title, menu, window, board or row of cards that stays while something inside it changes. Each shot has a place of its own in the world, and the camera goes there.
- **The shot fills its frame:** the leading thing is large, may run past the edges, and stands on the stage itself, not in a card.

**A place for each shot**
- **Give a place a ground of its own:** one large drawing under its things, first in `elements`, that runs well past every edge the camera shows: a calm tint of a tone, a wall of photos, a table top. The camera then travels from place to place, and the viewer sees where a new part begins. Keep it quiet: no bands, slants, grids or lines that say nothing.
- **Go inside:** into a photo, a page, a chip; what is inside is the next place.
- A gradient belongs to the drawing it is written in: each drawing that uses `url(#wash)` lists `wash` in its own `gradients`. A drawing's own `width` and `height` are at most 10000; its box may be larger.

**A film, not slides**
- **Every frame changes something the viewer can follow:** the camera goes in, out or along; a thing travels, opens, splits, fills, is sorted, joins another. When two frames differ only in their words, draw the second one again.
- **Show what the words say, not the words.** Most frames need no title. A word stands on the screen where a name or a number must stick, beside the thing it names.
- **Carry things over.** What was shown is the start of what comes: the one lit tile of a wall becomes the photo we look into; its corner becomes the search box.
- **Draw a new frame often:** for each thing the voice names, not one for a whole paragraph. A list of three is three moments, not three cards.
- **Show the meaning.** Slow looks slow, many looks many, a hard choice looks like a fork.

**Clean**
- **One thing leads each frame,** clearly larger or brighter than the rest; what is not the point goes back or leaves.
- **Few things at a time.** Many small things that are one group (a wall of photos) count as one.
- **One drawing language in the whole story:** the same corners, the same line width, the same light, few colours with a meaning, in the tones of the theme.
- **Room around things,** and things in line with each other. Nothing decorative that says nothing.
- **Nothing overlaps** unless it is meant to lie on top. Nothing important is cut off by the camera.
{{COLOURS}}

**True and readable**
- **Only what the script says.** Show no number, name, date or result the script does not say.
- **Large enough to read on a laptop:** as seen through the camera, a label's box at least 90 high, {{ICON_SIZE}}, a figure at least 220 high; words inside a drawing have letters (`fontSize`, times how much the drawing is enlarged by its box and the camera) of at least 45. A word that lies outside the leading thing is as large as one inside it.

**Hints**
- **The hint says the move you would want to see,** in the words that are true for the frames. The camera words are the strongest you have: use them when the camera changes.
