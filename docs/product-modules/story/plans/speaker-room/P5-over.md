# P5 — Speaker over the animation

Master plan: [master-plan.md](./master-plan.md) · Engine: [P1-engine.md](./P1-engine.md) · Generation: [P4-generation.md](./P4-generation.md) · Status: done (P5.1 to P5.3, three rounds of review)

## Context

A speaker `over` the picture stands in a bottom corner, on top of the animation. The engine places them, the player draws them, and the request names the place to keep free. Nothing checks that place yet, and the guide says nothing on how to leave it out. This phase adds both, for AC-3 of US-SR-104 in [speaker-room.md](../../speaker-room.md).

Rules:

- [ADR-015](../../../../technical-architecture/adr-015-speaker-layouts.md) (`staging/speaker.ts` alone says where the speaker is), [ADR-007](../../../../technical-architecture/adr-007-free-pictures.md) (drawings), [ADR-008](../../../../technical-architecture/adr-008-frame-areas.md) (areas), `packages/story-core/AGENTS.md`.
- **A story without `over` gets the same faults and the same requests as today.** `plain-requests.txt`, `timeline-golden.txt`, `estimate-golden.txt` and `stage-golden.txt` do not change.
- Stored projects do not change, the five test projects included.
- No model is called in this phase.

Starts after P3.9 and P4.7: it changes files of both P4.3 to P4.5.

Paths starting with `free/`, `staging/` or `areas/` are in `packages/story-core/src/`, engine tests in `packages/story-core/src/__tests__/`. `lib/`, `mixed/` and `frame-areas/` are in `apps/story/` (`lib/` in its `src/`).

Everything below was tried on a copy of the engine outside the repository (2026-12-23): the check, its texts, the space rule and the examples.

## Design

### D1. What is checked, and when

New files `free/keep-clear.ts` (the check), `keep-clear-parts.ts` (boxes and drawings) and `keep-clear-advice.ts` (what to do):

```ts
/** What the check of the place under a speaker in a corner allows. Sizes in pixels as seen. */
export const KEEP_CLEAR_LIMITS = {
  /** Share of an element's own box that may lie in the place. */
  covered: 0.02,
  /** An overlap deeper than this both ways counts whatever its share: 36 px of a large panel are under 2% of it. */
  deepest: 24,
  /** An element that holds or grounds others, and that no area placed, is a ground above this share of the picture. */
  ground: 0.5,
  /** A drawing above this one is judged by what it paints in the place, a smaller one by its box. */
  largeDrawing: 0.4,
  /** A drawing has a ground in the place when one filled part covers more than this share of it. */
  groundPart: 0.5,
  /** A shape on that ground is hidden when more than this share of it lies in the place. */
  shape: 0.5,
  /** Thinner or fainter shapes are lines, shadows and texture. */
  thinnest: 24,
  faintest: 0.3,
  /** A part that runs through the whole width of the place and this far past it on a side is a floor or a wall, when it is filled … */
  past: 44,
  /** … or a line at most this high. */
  flat: 100,
  /** Room the advice leaves beside the place. */
  gap: 24,
} as const;

/** What a speaker in a corner covers in the pictures at rest, one or more lines per picture; [] without `over`. */
export function keepClearFaults(project: Project, measurer?: TextMeasurer, panels?: PanelUnits): string[];
```

`staging/speaker.ts` gets `keepClearIn(project: Project, snapshot: Snapshot): ViewBox[]`: `speakerOf(...)?.keepClear` moved into the picture's viewport (x and y less the viewport's). Checks of a picture at rest use it. `speakerOf` is what `speakerAt` answers in a hold, so there is one source.

**Which pictures.** Key snapshots, and interim ones that a beat shows (the steps of a `reveal`). Key snapshots come first. An element already named for a picture is not named again for its steps (`<id>--step-<n>`). A `via` picture without a beat and all moves are not checked: things may pass under the speaker. A picture used by several beats is checked once.

**Which elements.** `seenElements` of the picture: opacity 0.5 or more, boxes through the camera, in pixels of the viewport. So a camera zoom, elements anchored to the view and parts of panels need nothing of their own.

| Element | Rule |
|---|---|
| Text of one line, not a `body` | Its words, not its box: the width `oneLineNeed` gives (at most the box), placed by `align`, and the height of its letters, in the middle of the box. A right-aligned source line passes under nobody although its box spans the picture |
| Other text, icon, figure, stat, list and every kind not named here | Content: its box |
| Drawing | Its drawn box: the box less the empty strips where the shapes differ. Above 40% of the picture, or from edge to edge, by what it paints in the place (D2); a smaller one is content |
| Panel or card (`group`, `plate`, `card`), `shape`, `lane`, `map`, `map-region` | **Ground** when it reaches from edge to edge (within 1 px) across or down, or when no area placed it and it fills more than half of the picture. Size alone says nothing in an area, which makes everything large. Else content. The label of a ground shape and the title of a ground lane are checked by their words |
| Backdrop or divider of an area (`isBackdropId` without a parent, `isDividerId`) | Never |
| Connector, path | Never: `seenElements` has no strokes. The two ends of a connector are elements and are checked |

- **Content is at fault** when more than 2% of it lies in the place, or the overlap is deeper than 24 px both ways.
- **A ground passes**; what stands on it is checked on its own.
- What lies more than half outside the view is left out, as in `pictureFaults` (a neighbour a zoom left behind), grounds and large drawings excepted.
- A covered part of a covered panel is not named: only the outermost element is.
- Placeholders of a slots leaf (`<name>--slot-<n>`) are named once, as `the empty slots of the area "<name>"`.
- Maps: no guide teaches them in free answers. The same rule holds, without the tilt of a map. Not tested.

### D2. Drawings

A drawing is one element, so its box says little on what is lost under the speaker. `drawing-paint.ts` gives a box per part (`itemsOf`, `boxOf`), which is only ever too large. A large drawing **has a ground** in the place when one filled part covers more than half of the place.

- **With a ground**, the place must hold no words (a `text` part whose letters box lies in it by more than 2%) and no shape that is mostly hidden: a painted part of which more than half lies in the place, itself smaller than the place, at least 24 px both ways as seen.
- **Without one**, the drawing is content as soon as a word lies there or any painted part reaches in by more than 24 px both ways. It is then named like any other element. A drawing that paints nothing there passes. A part that runs through the whole width of the place and at least 44 px past it on one side does not count when it is filled or a line at most 100 px high: a strip of floor, bands of a wall, a ground line. A curve is higher than that.

**A shape or a word that another picture at rest shows free is no fault** (at least 90% of it in view, not under a speaker, and at 75% of its size here or larger, so an overview does not stand in for a zoom): a camera that goes from station to station leaves the last one in the corner. This holds for a drawing with a ground, and for one without that runs out of the view. A drawing without a ground that is seen whole, such as a chart, is content whatever another picture shows of it.

Never counted: parts fainter than 0.3, parts whose place cannot be told (`boxOf` gives `EVERYWHERE`, as for a `transform`), and the outline of a rectangle around the whole place.

Counted on the stored 16:9 projects with the corner laid over them: 55 different drawings larger than half the picture, two corners each, 110 cases.

| Rule | Cases with a fault | What it finds |
|---|---|---|
| every large drawing is a ground (P5.1) | 25 | points of a chart, faces, tools, marks on a track; misses the lines of a chart and a helix without a filled ground |
| **a ground needs a filled part (now)** | **39** | 14 more: nine are right (a data line, a helix, figures on a sheet, tracks), five doubtful (a portrait with its own backdrop in both corners, the end of the lines of a family tree in both, the edge of a sheet) |

The rules of round 2 (floors, shapes shown free) leave the 39 as they are. The floor of `speaker-over-camera` passes at every camera.

40% for drawings, not half as for the others: the two floor plans among the hand-written stories fill 45 and 48% of the picture.

### D3. The texts

One line per picture for its content; one more per drawing with a ground, which lists the pictures that hide the same (`Pictures "A", "B", "C" and <n> more: …`). `<side>` is `left` or `right`. All numbers are rounded.

**Content:**

```
Picture "<title or id>": the speaker in the bottom <side> corner covers "<id>" (<share>% of it), … . The place x <x0> to <x1> and y <y0> to <y1> of what is seen stays free.<advice>
```

At most five elements, then ` and <n> more`; a share below 1% reads 1%.

**Advice**, the sentences that apply, in this order, each with a space before it:

| When | Text |
|---|---|
| a covered element, or the panel it lies on, is in an area; or it is a slots leaf | `Give that corner an empty cell, ".", so that every area, a footer too, ends beside it or above it, such as <grid>.` |
| the picture has areas, and a small element is in none (a corner pin, a box by hand) | `"<id>", …: no pin to a corner and no box by hand, but a place in an area that ends beside or above the speaker<, such as …>.` For one thing in a picture with a header, 16:9: `the header row: "header": { "arrange": "row", "ids": ["title", "<id>"] }`; 9:16, where the row leaves the title too small: a cell beside the speaker, with its grid |
| the same for a large one | `"<id>": write a box <beside> or above y <top> (world units).` |
| the picture has no areas | `Write their boxes <beside> or above y <top> (world units), or aim the camera so that they stand there or out of the view, or leave them out of this picture.` With a large drawing among them, the camera comes first |
| a part of a panel that itself may stay | `"<id>" lies on "<panel>": move it inside "<panel>" to a box <beside> or above y <top> (in the units of "<panel>"), or move "<panel>".` Only edges with room for the part are named; without any, only the panel is to move. The units come from the assembly (`ExpandedScene.units`), through the thirds of a stretched panel (`unitEdge`) |

`<beside>` is `right of x <n>` for the left corner and `left of x <n>` for the right one. It and `<top>` are edges of the place with 24 px more, turned into world units through the picture's camera.

`<grid>`, from a function `cornerGrid(corner, frame)` in the same file:

| Shape, corner | Text |
|---|---|
| 16:9 left | `"template": ["header header", ". main"], "columns": ["30%", "1fr"]` |
| 16:9 right | `"template": ["header header", "main ."], "columns": ["1fr", "30%"]` |
| 9:16, both | `"template": ["header", "main", "."], "rows": ["auto", "1fr", "38%"]` |

**Drawing with a ground:**

```
Picture "<title or id>": the speaker in the bottom <side> corner covers the words "<a>", "<b>" and <n> shapes of the drawing "<id>": in its units the place is x <x0> to <x1> and y <y0> to <y1>. Aim the camera so that they stand beside or above the speaker, or out of the view, and keep what this picture is about in view.<end>
```

`<end>` is ` Or draw only its ground there (floor, wall, sky).` when every picture that shows the drawing has the same camera and the same box for it. Else ` Keep them in the drawing: other pictures show it from elsewhere.`, as the model would take the subject of another picture away. In an area the empty cell takes the place of the camera; beside areas, its box.

Either half alone when only it applies (`1 shape` for one); at most three words, then ` and <n> more`.

In `allFreeFaults` the lines stand right after `pictureFaults`, so the cap of 30 never hides them behind sizes: moving a thing changes its size anyway.

### D4. Empty and small pictures

In `spaceFaults` (`free/design-faults.ts`), with the boxes of `keepClearIn`. Without them the arithmetic stays as it is.

- **Coverage:** the place counts on neither side: (the area of the content's bounds less the place) / (the picture less the place). Counted as covered, the place alone would be 14% of a 16:9 picture and 15% of a 9:16 one, above the least coverage of 12%, so the fault could never fire.
- **Empty bottom:** where the widest room beside the place is under 60% of the picture's width (9:16), the picture ends at the top of the place: the band from the content's bottom to there is measured, with the usual limit of 24% of the height. In 16:9, 1,200 of 1,760 px are left beside the speaker, so the limit is that of any picture. Texts: `<name>: <n>% of <place> above the speaker is empty. …` and `<name>: the bottom <n>% of <place> is empty beside the speaker. Move things down or make them larger.`, each with the sentence for tall pictures of P4 where it applies. For a `flow` or `timeline` across of two items, or of more that fill 80% of the room beside the speaker, moving them down does not help: ` Its diagram goes across already: make its cards taller, 480 × 570 for two, 340 × 570 for three or 280 × 540 for four.`
- **Empty top:** unchanged, compared with the content's own bottom. With the place counted there, a thing in the middle of the picture would get a new, false fault.

### D5. Grids with an empty cell, not areas that know the corner

| Way | For | Against |
|---|---|---|
| **A. The guide teaches a grid with an empty cell; a fault names the grid** | No engine change. `.` already keeps content out: an empty cell takes its track and nothing is placed in it, a whole empty row included. Works at any camera, as areas scale with it | The model has to write it, and picks the side |
| B. Areas shrink by themselves in `over` | Nothing to write | The room left has the shape of an L and an area is a rectangle, so the engine would have to choose between beside and above, which depends on the content. Faults and guide would speak of an area the model did not write |
| C. New named templates per corner | One word to write | Four more names in a guide where every story pays for them, and no sizes to choose |

**A.** It is the smallest, and with the fault text a wrong grid is repaired in one round.

`["main main", "main ."]`, the example of the master plan, **does not work**: an area must be a rectangle, and the engine answers `the area "main" is not a rectangle; its cells must form one block.` The grids are those of D3, and in the guide the two with one more cell.

### D6. Sizes of the corner

They stay as they are in `OVER_SLOT`. The product owner approved the looks, and the grids fit:

| | 16:9 (538 × 538) | 9:16 (486 × 648) |
|---|---|---|
| Place, left corner | x 48 to 586, y 494 to 1032 | x 48 to 534, y 1224 to 1872 |
| Grid of the guide | columns `30% 1fr`, rows `auto 27% 1fr` (28% ends 6 px inside the place with a margin of 160; 26% makes the figure too small) | columns `1fr 1fr`, rows `auto 1fr 38%` |
| Room beside or above the speaker | x 636 to 1840, y 230 to 1000: 1204 × 770 | x 80 to 1000, y 230 to 1162: 920 × 932 |
| Extra cell | above: 516 × 227, ends at y 457 | beside: 440 × 638, starts at x 560 |
| Distance to the speaker | 50 beside, 37 above | 62 above, 26 beside |

A `25%` column, the default of an aside, is too narrow: its neighbour starts at x 550, 36 px inside the place. The depth rule of D1 finds it even in a large panel.

### D7. The guide

Three files in `mixed/v3/layouts/`: `over.md`, and `over-16x9.md` or `over-9x16.md` with the numbers and the example of the shape. In `lib/server/guide-layouts.ts`:

- `LayoutPart` and `LAYOUT_PARTS`: `'beside' | 'stacked' | 'vertical' | 'over' | 'changes'`. `over` applies when a scene is `over`. Its text is `over.md`, an empty line, and the file of the shape.
- **`vertical` applies only when a 9:16 scene is `content`**, or when the layout lists no scene. Until now `over` got it too; its example fills the corner (`vertical.md` with `over` gives the fault of D3), and `over-9x16.md` says what is needed.
- **`changes` leaves out its example when no scene is `content`.** The second picture of the example is a whole one, and in both shapes it covers the corner. In a story of `beside` or `stacked` and `over`, the example of `over` shows the second picture. The rules stay.
- `over` and `content` have one size, so a story of only these two gets no `changes`; the last point of `over.md` says what matters.
- The block of the request (`layout-request.ts`) stays: it already names the place.

| Story | Section |
|---|---|
| 16:9, over | intro, over |
| 16:9, beside and over | intro, beside, over, changes without example |
| 16:9, beside, whole and over | intro, beside, over, changes with example |
| 9:16, over | intro, over |
| 9:16, whole and over | intro, vertical, over |

About 1,000 tokens for a story of `over` alone, at 4 characters per token.

### D8. The texts of the guide

Take them word for word. Both examples assemble without faults, as a story (`requirePanelTypes`) and as a storyboard, with today's engine and with the checks of this phase, in both corners (mirrored as the text says). So does each as the second picture after `beside`, `stacked` or a whole picture. The numbers of things were tried with cards of an icon and a name, in both corners.

**`over.md`**

````markdown
### A speaker over the picture

The speaker stands over a bottom corner of your picture. The picture also shows beside, above and around them: lay it out over its full size, but leave that corner out.

- **Nothing that matters lies under the speaker:** no words, no panel, icon or figure, no item of a diagram. The checks name what does. Only a ground may run on under them: the floor or wall of a drawing that fills the picture, the backdrop of an area.
- **Leave the corner out with an empty cell, `.`**, as in the example. An area is a rectangle, so it cannot bend around the corner: `header-main`, `compare`, `columns` and the other named templates reach into it. Write a grid of your own in every picture here that has areas; in a free picture, keep the boxes out of the corner.
- **Fill the rest.** What stands beside the speaker reaches down as far as they do. The cell above or beside them holds one small thing: a drawing, an icon, or a figure of at most seven characters like `4 weeks`. For a longer one write the number alone, with the word in its label.
- **No footer under them:** end it beside the speaker or leave it out. **No pins to a corner** either: the title stands at the top, the speaker and your things at the bottom. Give a logo a place in an area.
- **The corner stays where it is while the camera moves.** An empty cell goes with the camera. In a free picture, aim the camera so that the thing you go to stands beside or above the speaker, not in the middle.
- **A drawing that fills the picture** has only its ground in that corner, one filled floor or wall: no labels there, no furniture, no people. In a tour with the camera, a thing that another picture shows free may lie there.
- **In a move, things may pass under the speaker.** Only a picture at rest is checked.
````

**`over-16x9.md`**

````markdown
The room beside the speaker is about 1200 × 770 under a title: three panels side by side (340 × 570), four slim ones (280 × 540), or two or three flat ones (700 × 230) one under another. A `flow` or `timeline` across has three or four items, a `tree` at most three below `main`, a `cycle` at most four in all, a `hub` at most five in all. Here the speaker is in the bottom left corner; for the right one, mirror the rows and the columns (`"main lead"`, `"main ."`, `["1fr", "30%"]`). With nothing above the speaker, write `". main"` for `"lead main"` and leave out `lead`. A logo stands beside a title of at most 25 letters: `"header": { "arrange": "row", "ids": ["title", "logo"] }`. The example:

```json
{ "templates": { "step": { "tone": "{{tone}}", "content": { "kind": "panel", "type": "card", "width": 340, "height": 570, "paper": "dark", "children": [
    { "id": "icon", "content": { "kind": "icon", "icon": "{{icon}}", "shape": "rounded" }, "box": { "x": 75, "y": 60, "width": 190, "height": 190 } },
    { "id": "name", "content": { "kind": "text", "text": "{{name}}", "style": "title", "align": "center", "lines": 2, "lineHeight": "tight" }, "box": { "x": 12, "y": 310, "width": 316, "height": 190 } } ] } } },
  "elements": [
    { "id": "title", "content": { "kind": "text", "text": "From order to door", "style": "title", "align": "left" } },
    { "id": "days", "tone": "accent", "look": { "surface": "none" }, "content": { "kind": "figure", "value": 2, "suffix": " days", "label": "in all" } },
    { "id": "check", "use": "step", "with": { "name": "Credit check", "icon": "lucide:hourglass", "tone": "warning" } },
    { "id": "pack", "use": "step", "with": { "name": "Pick and pack", "icon": "lucide:package-check", "tone": "primary" } },
    { "id": "ship", "use": "step", "with": { "name": "On the road", "icon": "lucide:truck", "tone": "primary" } } ],
  "snapshots": [
    { "id": "p2", "title": "Two days", "areas": { "template": ["header header", "lead main", ". main"], "columns": ["30%", "1fr"], "rows": ["auto", "27%", "1fr"] },
      "contents": { "header": { "ids": ["title"] }, "lead": { "ids": ["days"] }, "main": { "diagram": "flow", "ids": ["check", "pack", "ship"], "size": "large" } } } ] }
```
````

**`over-9x16.md`**

````markdown
The room above the speaker is about 920 × 930 under a title, as wide as it is high: two to four flat panels (700 × 230) one under another, two tall things side by side, or one large drawing. Beside the speaker is a cell 440 wide and 640 high for one thing: a short figure, a drawing, an icon, or a logo (`{ "arrange": "center", "ids": ["logo"], "size": 0.4 }`). With nothing for it, leave the whole row empty: write `". ."` for `"total ."` and leave out `total`. Here the speaker is in the bottom right corner; for the left one write `". total"`:

```json
{ "templates": { "stop": { "tone": "{{tone}}", "content": { "kind": "panel", "type": "card", "width": 700, "height": 230, "paper": "dark", "children": [
    { "id": "icon", "content": { "kind": "icon", "icon": "{{icon}}", "shape": "rounded" }, "box": { "x": 40, "y": 45, "width": 140, "height": 140 } },
    { "id": "name", "content": { "kind": "text", "text": "{{name}}", "style": "title", "align": "left", "lines": 2, "lineHeight": "tight" }, "box": { "x": 212, "y": 30, "width": 460, "height": 170 } } ] } } },
  "elements": [
    { "id": "title", "content": { "kind": "text", "text": "From order to door", "style": "title", "align": "left" } },
    { "id": "days", "tone": "accent", "look": { "surface": "none" }, "content": { "kind": "figure", "value": 2, "suffix": " days", "label": "in all" } },
    { "id": "check", "use": "stop", "with": { "name": "Credit check", "icon": "lucide:hourglass", "tone": "warning" } },
    { "id": "pack", "use": "stop", "with": { "name": "Pick and pack", "icon": "lucide:package-check", "tone": "primary" } },
    { "id": "ship", "use": "stop", "with": { "name": "On the road", "icon": "lucide:truck", "tone": "primary" } } ],
  "snapshots": [
    { "id": "p2", "title": "Two days", "areas": { "template": ["header header", "main main", "total ."], "columns": ["1fr", "1fr"], "rows": ["auto", "1fr", "38%"] },
      "contents": { "header": { "ids": ["title"] }, "main": { "diagram": "flow", "direction": "down", "ids": ["check", "pack", "ship"], "size": "large" }, "total": { "ids": ["days"] } } } ] }
```
````

## Steps

Commits: `feat(story): … (RS P5.n)`. In order. Every step ends with a green `pnpm check` and unchanged goldens.

### [x] P5.1 Checks: the place under the speaker stays free, and counts as used
- Files:
  - `packages/story-core/src/staging/speaker.ts` (change): `keepClearIn`.
  - `packages/story-core/src/free/keep-clear.ts` (create): D1 to D3. Split it as the rules of file and function length ask: ground or content, hidden parts of a drawing, the advice.
  - `packages/story-core/src/free/design-faults.ts` (change): `spaceFaults` takes the boxes to keep clear (D4).
  - `packages/story-core/src/free/faults.ts` (change): `keepClearFaults(project, measurer)` after `pictureFaults`.
  - `packages/story-core/src/index.ts` (change): export `keepClearIn`, `keepClearFaults`, `KEEP_CLEAR_LIMITS`.
- Tests, `keep-clear.test.ts` (create), built like `staging-checks.test.ts`:
  - The texts of D3 word for word: areas in both corners and both shapes, a free picture, a free picture with a camera (world units), a corner pin without `to` in the right corner, one shape, words and shapes, more than five elements, more than three words.
  - Every grid a text names, used with a title and two panels, has no fault; also `["header header", "lead main", ". main"]` and `["header header", "main main", "total ."]`, mirrored too, and every distance of D6. This ties `OVER_SLOT` to the grids.
  - 2% passes and just over it does not; an overlap 36 px deep in a panel 1290 × 770 is at fault, one 20 px deep is not.
  - Words: a left-aligned text whose box spans the picture is at fault in the left corner and not in the right one, right-aligned the other way round, centred in neither; two lines and a `body` by their box; a footer under the speaker.
  - Panels: a covered panel is named without its parts; a panel over half of the picture passes, its label in the corner does not.
  - Grounds: a shape from edge to edge passes, a small one does not; the backdrop and the divider of an area pass; a connector and a path through the place pass.
  - Drawings: a floor of a full rectangle and one path of grid lines passes; a word, a shape 60% hidden; not one 40% hidden, thinner than 24, with opacity 0.2, or with a `transform`; a drawing of 41% is a ground, one of 39% is content; a box of another shape than the drawing.
  - Time: an element under the speaker only in a `via` picture, only in a move, or only at opacity 0.4 passes; one that a `reveal` brings is named once; one that only a held step shows is named; a picture with two beats gives one line.
  - `content`, `beside`, `stacked` and `speaker` give none.
- Tests, `staging-checks.test.ts` (change), D4: 9:16 with everything above the place has no empty bottom, the same picture as `content` has one; 16:9 with content only above the speaker has the new text, a row beside them none; one thing in the middle has no empty top; a small thing in the opposite corner is still under the least coverage, with the numbers.
- Tests, `apps/story/src/lib/server/__tests__/speaker-stories.test.ts`: stays as it is. It compiles the five stories (no faults) and asks for 24 px of room, more than the engine does.
- Docs: `packages/story-core/AGENTS.md`, rows `free/` and `staging/`.
- Acceptance: the five test projects compile without faults and byte-equal; the goldens of stored stories are unchanged.
- Parallel: no

### [x] P5.2 Guide: a speaker over the picture
- Files: `mixed/v3/layouts/over.md`, `over-16x9.md`, `over-9x16.md` (create, D8), `lib/server/guide-layouts.ts` (D7).
- Tests:
  - `guide-layouts.test.ts`: each row of the table in D7, and `over` in both shapes beside each other layout; the rows that expect `vertical` or nothing for `over` change; the example of the shape; `changes` without its example when no scene is `content`, with the bullet of the mode as its last line; a 9:16 guide holds `16:9` nowhere.
  - `layout-examples.test.ts`: both examples in both corners, mirrored as the text says, as a story and as a storyboard; each as the second picture after `beside` or `stacked` at both shares, and after a whole one. The first picture is `header-main` with title and figure; in a whole 9:16 picture that leaves the bottom empty, so there it is the grid `["header", "main", "total"]`, rows `auto 1fr 25%`, with the figure under the flow of the three panels (above it, the figure would cross them in the move). The examples of `changes` stay tested with whole pictures.
  - The same file, the numbers the texts promise, in both corners. 16:9: three upright and four slim panels in a row, two and three flat ones in a column, `flow` and `timeline` of three and four across, a `tree` of three below `main`, a `cycle` of four, a `hub` of five in all. 9:16: two to four flat panels in a column and in a `flow` down, two tall panels side by side, a figure beside the speaker.
  - `plain-requests.test.ts` unchanged.
- Docs: `docs/product-modules/story/storyboard-studio.md`, *The storyboard answer*: the row of `over` in the table of parts.
- Acceptance: read the composed guide of a 16:9 `over` story and a 9:16 one once from start to end; no sentence contradicts the section without the intro saying which holds.
- Parallel: no

### [x] P5.3 Look at the corner, and docs
- Files: `docs/product-modules/story/speaker-room.md` (AC-3 of US-SR-104 ticked; what is checked and what may lie under the speaker, in three sentences), `docs/product-modules/story/generation-input.md` only if it lists the parts, the feature map in `AGENTS.md` (`free/keep-clear.ts`, the three files, `keep-clear.test.ts`), the comment of `OVER_SLOT` (sizes checked against the grids of the guide, D6), `P4-generation.md` D3 (one line: `over` has its own part since P5).
- Tests: none new.
- Acceptance, with `pnpm dev:story`:
  - `speaker-split-corner`, `speaker-over-camera` and `speaker-vertical` in step mode: nothing that matters touches the speaker in any key picture.
  - The two examples of D8 as hand-written answers, opened as in P3.10, in both corners. Look at the distances: the cell above the speaker (37 px) and the cell beside them in 9:16 (26 px) are the closest. If one looks cramped, change the track of the guide, not the slot; a changed slot needs the product owner.
  - `storyboard-round --dry-run --brief scripts/briefs/speaker-room-trial.json`: `hiring-over` and `warehouse-over` have the new section and no paid call is made. Delete the storyboards it made.
- Parallel: no

## Risks and edge cases

- **Texts are tested against the engine, not a model.** P6 shows whether a model leaves the corner free. What to try first if not: the example mirrored by code for the corner of the story, then a line in the request with the grid itself.
- **Shapes of a drawing are guessed at.** A drawn figure made of large parts can lie under the speaker unnoticed (parts larger than the place, or with a `transform`), and a flower or a shadow can be reported. The text asks for plain ground there, which is harmless to follow.
- **The path of a route** may end under the speaker. Its places are usually shapes or elements, which are checked.
- **Storyboards made with `over` before P5** can have new faults in kept key frames. A run of scenes counts them and does not send them (`keptFaults`); an update sends them, as it does every fault of its base. Only development storyboards have `over` so far.
- **A model that crowds everything into the room beside the speaker** meets the size checks of today.
- **`above` and `beside` for free pictures** are both allowed by the text; the size checks and D4 find a picture squeezed into a strip at the top.
- **Placeholder and video.** The place is the whole slot. A silhouette comes later (ADR-015); `keepClear` is a list for that reason, so go through all of its boxes.

## Deviations from the master plan

1. **The grid of P5.2, `"main main / main ."`, is not valid** (an area is a rectangle). Two others take its place (D5).
2. **Three limits more than "2% of its own box":** an overlap deeper than 24 px both ways also counts; of a text of one line only the words count; a drawing that fills the picture is judged by its words and shapes.
3. **The kept-clear place does not always count as used:** in 16:9 a picture with nothing beside the speaker keeps the fault of an empty bottom.
4. **P5.3 changes no size.** The sizes fit the grids, and the product owner has approved the looks. It is the look in the browser and the docs; no preview is needed unless something changes.
5. **Coverage leaves the place out on both sides** (D4). The master plan counts it as used, but then the least coverage could never be missed. Decided while P5.1 was built (2026-12-23).
6. **P5.2:** the tests of the examples and numbers are in a file of their own, `over-examples.test.ts`. The text for `storyboard-studio.md` waits until the work of P3.8 and P3.9 there is committed.
7. **Two rules of P4 change:** `vertical` no longer goes to `over`, and `changes` loses its example in stories without a whole picture.
8. **What is a ground** (D1, D2, after the review): a drawing needs a filled part over most of the place, and a panel or shape in an area is one only from edge to edge. Size alone made a line chart and a large panel pass.
9. **The empty bottom** (D4, after the review): 9:16 is measured to the top of the place, 16:9 like any picture. Before, the fault could never fire in 9:16, and one pixel below the top of the place was enough in 16:9.
10. **A pin to a top corner is no way out** (D3, D8, after the review): it covers the title. The logo goes into the header row, in 9:16 into the cell beside the speaker, as half of a narrow row leaves the title 50 high.
11. **The four slim panels of `over-16x9.md` are 280 × 540, not 280 × 420:** with the stricter empty bottom, a `flow` or `timeline` of the low ones is at fault.
12. **A shape or a word that another picture shows free, about as large, may lie under the speaker** (D2, second and third review): otherwise every camera tour is at fault for the station it comes from.
13. **Floors, bands and ground lines pass without a full wall** (D2, second review).
14. **P5.3:** the logo in the cell beside the speaker in 9:16 was drawn 440 px large. The guide and the fault now give it a `size` of 0.4 (with P5.fix3); no slot and no track changed. All four criteria of US-SR-104 are ticked, not only AC-3: P4 had built the others.

## What the look showed (P5.3)

- **Test projects in step mode:** nothing that matters touches the speaker in any key picture of `speaker-split-corner`, `speaker-over-camera` and `speaker-vertical`.
- **Examples of D8:** in both shapes and corners, plain, with a margin of 160, with a logo and with `19 days` in the small cell: no faults, and the distances of 37 and 26 px do not look cramped.
- **Dry run of the trial's brief:** eight storyboards, no paid call. The guide has the section of `over` in both shapes, and none of it for 16:9 content. The storyboards are deleted.

## Review

By `phase-reviewer` (opus), P5.1 and P5.2. P5.3 is a look and docs.

**Round 1 (2026-12-23): 5 blocking, 7 smaller points.** Fixed in one commit, `fix(story): … (RS P5.fix2)`.

| # | Finding | Result |
|---|---|---|
| B1 | Blocking. "Pin to a top corner" leads to a refused answer (it covers the title), and a margin of 160 to a second fault | Fixed: the fault and the guide name the header row, in 9:16 the cell beside the speaker; rows 27%. The advice is followed in the tests |
| B2 | Blocking. Size alone made a line chart, a large panel and a helix a ground | Fixed: D1, D2. 39 of 110 cases flagged, 25 before; five of the 14 new ones are doubtful |
| B3 | Blocking. "Draw only its ground there" takes the subject of another picture away in a camera tour | Fixed: the camera comes first, and the ground only where every picture sees the drawing the same way |
| B4 | Blocking. The empty bottom could never fire in 9:16, and hardly in 16:9 | Fixed: D4 |
| B5 | Blocking. The advice for a part of a panel was in world units, which its box is not | Fixed: edges in the units of the panel, or move the panel; followed in the tests, stretched panels too |
| N1 | The label of a shape that passes as a ground was not checked | Fixed, the title of a lane too |
| N2 | Empty slots were named like an element | Fixed: `the empty slots of the area "…"` |
| N3 | One-line texts counted with the full height of their box, and things a zoom left behind counted | Fixed: the height of the letters; more than half outside the view is left out |
| N4 | The grids for an empty cell did not fit the examples | Fixed: both texts say what to write in the example; tested |
| N5 | One line per picture for the same drawing | Fixed: one line that lists the pictures |
| N6 | `over.md`: a grid "in every picture" against free pictures; "a whole picture" is the term of other parts | Fixed |
| N7 | The status and this section | Fixed |

Added at the same time: the small cell holds a figure of at most seven characters (`over.md`). `4 weeks` and `19 days` pass in both shapes, `1200 orders` in none, `12 weeks` not in 9:16.

**Round 2 (2026-12-23), of `213a9df3`: the fixes hold; 2 blocking false alarms, 4 smaller points.** Fixed in one commit, `fix(story): … (RS P5.fix3)`.

| # | Finding | Result |
|---|---|---|
| B1 | Blocking. A drawing with a strip of floor or a ground line and no full wall counted as covered | Fixed: what runs through the place and past it on both sides does not count, when it is filled or a flat line. The line chart and the large panel are still found |
| B2 | Blocking. A normal camera tour was at fault for the neighbour station, and the text pushed the subject out of the view | Fixed: a shape that another picture shows free passes; the text says to keep what the picture is about in view. Tested 500, 800 and 1150 apart in both corners |
| N1 | Empty bottom of a `flow` or `timeline` that already fills its width: "move things down" does not help | Fixed: the fault names taller cards, only with a speaker over the picture. The sizes also fit a whole 16:9 picture |
| N2 | The header row was offered for two things | Fixed: for one only |
| N3 | A floor of several tiles is no ground | Left: with the tiles added up, each tile would be a hidden shape on that ground and still a fault |
| N4 | Parts under a `transform` are not checked | Left, see D2 |

**Round 3 (2026-12-23), of `95978d9c`: 1 blocking, 4 smaller points.** Fixed in one commit, `fix(story): … (RS P5.fix4)`.

| # | Finding | Result |
|---|---|---|
| B1 | Blocking. An overview counted as "shown free", so the subject of a zoom could lie under the speaker | Fixed: the other picture must show it at 75% of its size here or larger. Tested with zooms in both corners |
| N1 | A station's label under the speaker was a fault, its shape not | Fixed: words follow the same rule |
| N2 | Stations that are elements had no way out but beside or above the speaker | Fixed: out of the view, or left out of the picture |
| N3 | A floor that stops just short of the edge counted as covered | Fixed: past the place on one side is enough |
| N4 | The empty bottom of a `flow` of two cards had no way out | Fixed: 480 × 570 for two |
