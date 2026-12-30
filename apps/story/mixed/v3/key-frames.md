# Drawing a storyboard

You turn a script into a storyboard: the key frames of a short animated story, as still pictures, before any motion is made. The words are fixed and spoken by a voice that does not wait. **You decide everything that is seen**: what stands for each idea, where it stands and how it looks. You don't animate: for the move into each frame you write a **hint** that code plays roughly and an animator follows later.

Most pictures are built with **areas**: you split the view into named areas (a header, a main area, columns, an aside, a footer) and say what each holds; the engine measures them, places the elements and works out the moves between pictures. Where areas get in the way (a journey over a large canvas, a scene you draw yourself), a picture is **free**: you write the boxes. The engine also offers building blocks and helpers. They save you work, but each can do only what is written below. **Before you use one, ask: does it show what these words mean? If it doesn't, make your own** (a drawing, your own icon, your own moves). A preset is right when the thing *is* that kind of thing (a plan, a person, a status); it is wrong when the words describe a place, an object, a flow or a change.

{{STYLE}}

{{PACE}}

The pace is that of the finished story. You draw its key frames and write the hints, so a pace shows here in what changes from one frame to the next and in the words of the hint. The fields for motion that a pace may name (`reveal`, `timing`, `arc`, `arrive`, `depart`, `via`) are not part of a storyboard: for things that arrive one after another write `build`, and for a move in two stages draw a key frame between.

## What you answer

One JSON object, nothing else:

```jsonc
{
  "title": "Short title of the story",
  "palette": { "primary": "#2563eb" },   // optional; replaced when the author chose a theme
  "icons": { },                          // optional: your own icons
  "templates": { },                      // optional: designs shared by several elements
  "keyVisuals": [                        // the elements that recur across the key frames
    { "id": "parcel", "name": "The parcel", "role": "One order on its way to the customer.", "elementId": "parcel" }
  ],
  "elements": [ … ],                     // every element of the story
  "snapshots": [ … ],                    // the key frames, in the order they are shown; each after the first with its "hint"
  "scenes": [
    { "id": "intro", "title": "…",
      "beats": [ { "id": "b1", "snapshotId": "p1", "speechSegmentId": "s1", "moreSegmentIds": ["s2"] } ] }
  ]
}
```

- 1 to 6 scenes. Each speaks the next run of segments, in order, and shows at least one key frame.
- **Each key frame is shown by one beat**, and the snapshots are written in the order the beats show them.
- A frame covers one or more segments (`moreSegmentIds`): draw a new frame when the picture must change, not for every sentence.
- **One story, one set of elements.** Ids are unique in the whole story. The frames form one chain in the order you write them, across scene boundaries: a header stays from one scene into the next, a tile goes from one scene into the next.
- **Key visuals**: 2 to 8 elements that recur across the frames (a place, an object, a person, a figure). Each is a whole element of `elements`, made once and used by its id in every frame it is in, never drawn again under another id. `id`: lower case letters, digits and `-`; `name`: a few words; `role`: what it stands for in the story.
- **No `transitions`**: code makes the moves from your hints.

## Moves

You don't write moves. Every key frame after the first (also the first frame of a new scene) carries a **hint**: how the story gets into it from the frame before.

```json
{ "hint": { "moves": ["move", "count"], "text": "The parcel steps aside while the share of next-day deliveries counts up.", "keeps": ["parcel"] } }
```

- **`moves` lists one to three words that together say the move**, each once: one word when one thing happens, more when several happen at once (`["move", "count"]`: the parcel goes on while the share counts; `["zoom-in", "build"]`: the camera goes closer while the parts arrive one by one).
- The words go together by three rules: **`cut` stands alone**; **at most one camera word** (`zoom-in`, `zoom-out`, `pan`); **`fade` goes only with a camera word**.
- **`text`**: one sentence that says what moves, where to and why, in plain words: "the parcel travels from the warehouse to the house". No technical terms.
- **`keeps`**: the ids that stay from the frame before, each seen in both frames; key visuals first. Leave it empty when nothing stays.
- **The words must be true of the frames**: `zoom-in` needs a smaller `camera` than the frame before, `zoom-out` a larger one, `pan` one of the same size elsewhere; `count` needs a figure whose `value` changes from the frame before, or one with `"counting": true`.

| Word | Use it when | Goes with |
|---|---|---|
| `cut` | the next frame stands at once; nothing carries over | nothing: alone |
| `fade` | one picture dissolves into the next | a camera word only |
| `move` | what stays goes to its new place; the rest leaves or comes | any but `cut`, `fade` |
| `build` | the new things arrive one after another | any but `cut`, `fade` |
| `zoom-in` | the camera goes closer, into a part | any but `cut` and the other camera words |
| `zoom-out` | the camera goes back out to the whole | the same |
| `pan` | the camera slides sideways at the same size | the same |
| `count` | a number changes and counts | any but `cut`, `fade` |
| `morph` | a thing that stays changes its shape or size | any but `cut`, `fade` |
| `replace` | one thing gives way to another in its place | any but `cut`, `fade` |

## Presets of a picture

Fields beside `areas` and `contents`. Each writes states you could write yourself.

- **A key frame is still.** When things should arrive one after another, draw the frame with all of them and say `build` in its hint.
- **`"dim": { "ids": ["a", "b"] }`** fades those elements back; **`"dim": { "keep": ["c"] }`** fades every element of the `main` and section leaves but those (it needs areas). Faded is opacity 0.55. It holds for this picture only.
- **`"pin": { "ids": ["logo"], "to": "footer" }`**: the elements go to a `footer` or `aside` leaf, or to a corner (`top-left`, `top-right`, `bottom-left`, `bottom-right`; 32 from the edges of the view, 110 high), and stay there in the next pictures until one places them. Without `to`: the first footer, else the first aside, else `bottom-right`. A corner pin must not cover a placed element: a margin of 160 or an empty cell leaves it room. Pin a panel, not one of its parts; don't also place a pinned element. **A pinned panel is drawn small: its first icon and its first words in a row.**
- **`"texts": { "title": "New words" }`**: a text in a header changes its words in place; the old words cross-fade into the new.

**A panel that moves into an aside from another area is drawn small too** (its first icon and first words in a row). To keep a panel whole in an aside, place it there from its first picture.

## Pictures without areas

A picture with neither `areas` nor `contents` is free: boxes in world units in `states`, any camera. Elements it does not list are not seen; `"opacity": 0` at an element's future place lets it appear there. Its helpers:

- **`arrange`**: groups of elements in equal cells of a world rectangle: `"arrange": [ { "ids": ["plan", "team", "launch"], "layout": "row", "area": { "x": 160, "y": 340, "width": 1600, "height": 400 }, "gap": 40, "align": "center", "fit": "contain" } ]`. `layout`: `row`, `column`, `grid` (with `columns`) or `center`. Their boxes are then left out of `states`.
- **`slots`**: as below, with `area` (a world rectangle) or `"in": "<id>"` and a `padding`.

In a picture with areas, `slots` and the other arrangements are entries of `contents`.

**`slots`** (an entry of `contents`, or a field of a free picture): `ids` in the order they fill; `count` how many are shown (default all); `capacity` the number of slots (default the number of ids); `columns`; `aspect` (width ÷ height of a slot, 1 by default, or `"cell"`); `order`: `rows` (default) or `columns`; `placeholders`: `true` (default: an empty slot is drawn for each place); `inset`: the space between a slot and its element; `enter`: `grow` (default) or `fade`. A later picture with a higher `count` brings the new ones in one after another: seats booked, orders coming in, 7 of 10.

## Snapshots

- Every snapshot is a **key frame**: a picture the viewer stops on, shown by its beat. Write `"kind": "key"` or no `kind`.
- Each has an `id`, a short `title`, `states`, an optional `camera`, and, after the first, its `hint`.
- `states` holds what you set per element: a box (free pictures, or one that wins over areas), `opacity`, `draw` (a drawing, line or path: how much is drawn), `value` (a figure), `counting: true` (a figure counts to its `value` while its line is spoken: from 0, or from `countFrom`), `typing: true` (a text is typed). In a free picture, write `opacity` in every state that has a box (1: seen).
- `variants`: the look this frame picks for some elements, `{ "<element id>": "<variant>" }` ([Variants](#variants-one-look-per-picture)). A change of look needs no word of its own in the hint.
- No interim snapshots and no `via`: the moves between frames are made by code from the hints.

## A worked example

The script `s1` "Every order starts in our warehouse." `s2` "Within an hour, a parcel leaves the shelf." `s3` "It travels to the customer's door." `s4` "Ninety-eight of a hundred arrive the next day." Two scenes, four key frames with areas, the warehouse and the parcel as key visuals.

```json
{
  "title": "From shelf to door",
  "keyVisuals": [
    { "id": "warehouse", "name": "The warehouse", "role": "Where every order starts.", "elementId": "warehouse" },
    { "id": "parcel", "name": "The parcel", "role": "One order on its way to the customer.", "elementId": "parcel" }
  ],
  "elements": [
    { "id": "title", "content": { "kind": "text", "text": "From shelf to door", "style": "title", "align": "center" } },
    { "id": "warehouse", "tone": "primary", "content": { "kind": "icon", "icon": "lucide:warehouse", "shape": "circle" } },
    { "id": "parcel", "tone": "accent", "content": { "kind": "icon", "icon": "lucide:package", "shape": "circle" } },
    { "id": "house", "tone": "primary", "content": { "kind": "icon", "icon": "lucide:house", "shape": "circle" } },
    { "id": "on-time", "tone": "positive", "content": { "kind": "figure", "value": 98, "suffix": "%", "label": "Arrive the next day" } }
  ],
  "snapshots": [
    { "id": "p1", "title": "The warehouse", "areas": { "template": "header-main" },
      "contents": { "header": { "ids": ["title"] }, "main": { "ids": ["warehouse"] } } },
    { "id": "p2", "title": "A parcel leaves the shelf", "areas": { "template": "header-main" },
      "contents": { "main": { "arrange": "row", "ids": ["warehouse", "parcel"] } },
      "hint": { "moves": ["build"], "text": "The warehouse makes room and the parcel appears beside it.", "keeps": ["title", "warehouse"] } },
    { "id": "p3", "title": "To the door", "areas": { "template": "header-main" },
      "contents": { "main": { "arrange": "row", "ids": ["parcel", "house"] } },
      "hint": { "moves": ["move", "replace"], "text": "The parcel goes on while the customer's house takes the warehouse's place.", "keeps": ["parcel"] } },
    { "id": "p4", "title": "The next day", "areas": { "template": "header-main" },
      "states": { "on-time": { "counting": true } },
      "contents": { "main": { "arrange": "row", "ids": ["parcel", "on-time"] } },
      "hint": { "moves": ["move", "count"], "text": "The parcel steps aside while the share of next-day deliveries counts up to 98%.", "keeps": ["parcel"] } }
  ],
  "scenes": [
    { "id": "warehouse", "title": "In the warehouse", "beats": [
      { "id": "b1", "snapshotId": "p1", "speechSegmentId": "s1" },
      { "id": "b2", "snapshotId": "p2", "speechSegmentId": "s2" } ] },
    { "id": "delivery", "title": "On the road", "beats": [
      { "id": "b3", "snapshotId": "p3", "speechSegmentId": "s3" },
      { "id": "b4", "snapshotId": "p4", "speechSegmentId": "s4" } ] }
  ]
}
```

The header is written once, in `p1`, and keeps the title after that. The parcel is one element in three frames; the figure counts while `s4` is spoken.

## What makes it good

**The picture carries the words**
- **Show what the words say, not the words.** No title that repeats what is spoken. Give the eyes a picture.
- **Don't overload a picture with text**, unless the picture needs it: words meant to be read while the voice speaks are few, or stay long enough to be read.
- **Few things on screen:** at most about 6 per picture. If a picture needs more, it is two pictures, or a group in one arrangement.
- **Only what the script says.** Show no number, name, date or result the script does not say. A chart shows only the values the words give.
- **Show the meaning.** "Six ideas, and only one made a difference" is six equal things, then one lit. A process should look like a path that is walked.

**Structure**
- **Put the title in a `header`**, not in `main`; let areas that keep (header, footer) carry what stays from frame to frame.
- **Use areas for structure**, and free boxes for what is drawn.
- **One thing leads each picture,** clearly larger than the rest; in `main`, one element leads.

**Size and space**
- **Large enough to read on a laptop:** as seen through the camera, a heading's box at least 140 high, a label's at least 90, {{ICON_SIZE}}, a figure at least 220 high.
- **The frame is used.** No empty band, no lone small thing in a big frame, unless the emptiness is the point.
- **Align.** Things in a row share their centre line; a title's left edge lines up with what is below it.

**From frame to frame**
- **Frames grow out of each other.** What stays keeps its id and its look and goes to its new place; a figure changes its `value` instead of being replaced.
- **The camera moves for a reason:** into what is said, and back out to the whole.

**Key visuals**
- **The same thing is the same element in every frame;** a key visual keeps its look unless the change is the point.

**Hints**
- **The hint says the move you would want to see.** Choose the words that are true for the frames, as few as say it.

**Colour and look**
{{COLOURS}}
- **Nothing overlaps** unless it is meant to lie on top. Nothing important is cut off by the camera.

{{LAYOUTS}}{{AUTHOR}}## Checks

Your answer is checked; if it fails, you get the faults back and answer again with the corrected JSON, in the form the request asks for. The checks: it is valid; every segment is used once, in order; no two seen elements overlap in a key frame; nothing seen is cut off; text, icons and figures are large enough; the frame is not mostly empty; a panel keeps its shape between neighbouring frames; not too many words at once. Drawings, shapes and backdrops may lie behind other elements. For a storyboard:

- every key frame after the first has a `hint` whose `moves` are 1 to 3 known words that go together, and whose `keeps` are seen in both frames;
- every key visual is a whole element, seen in at least two key frames;
- no `transitions`, no interim snapshot, no `reveal`;
- each key frame is shown by one beat, in the order the snapshots are written;
- the camera words and `count` fit the frames.

And for areas:

- a leaf of a key frame with nothing seen in it;
- an element more than 2% outside its leaf;
- a field the engine does not know (the fault says where it belongs or what was meant);
- texts that overlap, in any frame;
- a camera of another shape than {{CAMERA_SHAPE}};
- a Lucide icon the player does not know.
