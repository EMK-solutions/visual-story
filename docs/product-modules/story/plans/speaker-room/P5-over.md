# P5 — Speaker over the animation

Master plan: [master-plan.md](./master-plan.md) · Engine: [P1-engine.md](./P1-engine.md) · Generation: [P4-generation.md](./P4-generation.md) · Status: todo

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

New file `free/keep-clear.ts`:

```ts
/** What the check of the place under a speaker in a corner allows. Sizes in pixels as seen. */
export const KEEP_CLEAR_LIMITS = {
  /** Share of an element's own box that may lie in the place. */
  covered: 0.02,
  /** An overlap deeper than this both ways counts whatever its share: 36 px of a large panel are under 2% of it. */
  deepest: 24,
  /** An element that holds or grounds others is a ground above this share of the picture … */
  ground: 0.5,
  /** … and a drawing above this one. */
  groundDrawing: 0.4,
  /** A shape in a ground drawing is hidden when more than this share of it lies in the place. */
  shape: 0.5,
  /** Thinner or fainter shapes are lines, shadows and texture. */
  thinnest: 24,
  faintest: 0.3,
  /** Room the advice leaves beside the place. */
  gap: 24,
} as const;

/** What a speaker in a corner covers in the pictures at rest, one or more lines per picture; [] without `over`. */
export function keepClearFaults(project: Project, measurer?: TextMeasurer): string[];
```

`staging/speaker.ts` gets `keepClearIn(project: Project, snapshot: Snapshot): ViewBox[]`: `speakerOf(...)?.keepClear` moved into the picture's viewport (x and y less the viewport's). Checks of a picture at rest use it. `speakerOf` is what `speakerAt` answers in a hold, so there is one source.

**Which pictures.** Key snapshots, and interim ones that a beat shows (the steps of a `reveal`). Key snapshots come first. An element already named for a picture is not named again for its steps (`<id>--step-<n>`). A `via` picture without a beat and all moves are not checked: things may pass under the speaker. A picture used by several beats is checked once.

**Which elements.** `seenElements` of the picture: opacity 0.5 or more, boxes through the camera, in pixels of the viewport. So a camera zoom, elements anchored to the view and parts of panels need nothing of their own.

| Element | Rule |
|---|---|
| Text of one line, not a `body` | Its words, not its box: the width `oneLineNeed` gives (at most the box), placed by `align`. A right-aligned source line passes under nobody although its box spans the picture |
| Other text, icon, figure, stat, list and every kind not named here | Content: its box |
| Drawing | Its drawn box: the box less the empty strips where the shapes differ. **Ground** when that is more than 40% of the picture, else content |
| Panel or card (`group`, `plate`, `card`), `shape`, `lane`, `map`, `map-region` | **Ground** when its box is more than half of the picture or reaches from edge to edge (within 1 px) across or down; else content. A drawing that reaches from edge to edge is a ground too |
| Backdrop or divider of an area (`isBackdropId` without a parent, `isDividerId`) | Never |
| Connector, path | Never: `seenElements` has no strokes. The two ends of a connector are elements and are checked |

- **Content is at fault** when more than 2% of it lies in the place, or the overlap is deeper than 24 px both ways.
- **A ground passes**; what stands on it is checked on its own. **A ground drawing** also has the rule of D2.
- A covered part of a covered panel is not named: only the outermost element is.
- Placeholders of a slots leaf (`<name>--slot-<n>`) are named once, as `<name>`.
- Maps: no guide teaches them in free answers. The same rule holds, without the tilt of a map. Not tested.

### D2. Drawings

A drawing is one element, so its box says nothing on what is lost under the speaker. `drawing-paint.ts` gives a box per part (`itemsOf`, `boxOf`), which is only ever too large. For a ground drawing the place must hold:

1. **no words**: a `text` part whose letters box lies in it by more than 2%;
2. **no shape that is mostly hidden**: a painted part of which more than half lies in the place, itself smaller than the place, at least 24 px both ways as seen, and at least 0.3 opaque.

Large parts (floor, wall, sheet, the lines of a grid in one path) pass, and so do parts whose place cannot be told (`boxOf` gives `EVERYWHERE`, as for a `transform`).

Tried on all stored 16:9 stories with the corner laid over them: 59 different drawings larger than half the picture, two corners each, 118 cases.

| Rule for shapes | Cases with a fault | What it finds |
|---|---|---|
| any part over 2% | 55 | mostly walls, sheets and floors |
| over 25% | 32 | window panes, trees at the edge |
| **over 50%** | **22** | points of a chart, faces, animals, tools, marks on a track; few false ones (a shadow) |

9 of the 118 had words there: axis labels, names, values. The floor of `speaker-over-camera` passes at every camera.

40% for drawings, not half as for the others: the two floor plans among the hand-written stories fill 45 and 48% of the picture.

### D3. The texts

One line per picture for its content; one more per ground drawing. `<side>` is `left` or `right`. All numbers are rounded.

**Content:**

```
Picture "<title or id>": the speaker in the bottom <side> corner covers "<id>" (<share>% of it), … . The place x <x0> to <x1> and y <y0> to <y1> of what is seen stays free.<advice>
```

At most five elements, then ` and <n> more`; a share below 1% reads 1%.

**Advice**, the sentences that apply, in this order, each with a space before it:

| When | Text |
|---|---|
| a covered element, or the panel it lies on, is in an area; or it is a slots leaf | `Give that corner an empty cell, ".", so that every area, a footer too, ends beside it or above it, such as <grid>.` |
| the picture has areas, and a covered element is in none (a corner pin, a box by hand) | `"<id>", …: pin to a top corner, or write a box <beside> or above y <top>.` |
| the picture has no areas | `Write their boxes <beside> or above y <top> (world units), or aim the camera so that they stand there.` |

`<beside>` is `right of x <n>` for the left corner and `left of x <n>` for the right one. It and `<top>` are edges of the place with 24 px more, turned into world units through the picture's camera.

`<grid>`, from a function `cornerGrid(corner, frame)` in the same file:

| Shape, corner | Text |
|---|---|
| 16:9 left | `"template": ["header header", ". main"], "columns": ["30%", "1fr"]` |
| 16:9 right | `"template": ["header header", "main ."], "columns": ["1fr", "30%"]` |
| 9:16, both | `"template": ["header", "main", "."], "rows": ["auto", "1fr", "38%"]` |

**Ground drawing:**

```
Picture "<title or id>": the speaker in the bottom <side> corner covers the words "<a>", "<b>" and <n> shapes of the drawing "<id>". Draw only its ground there (floor, wall, sky): in the drawing's units the place is x <x0> to <x1> and y <y0> to <y1>.
```

Either half alone when only it applies (`1 shape` for one); at most three words, then ` and <n> more`.

In `allFreeFaults` the lines stand right after `pictureFaults`, so the cap of 30 never hides them behind sizes: moving a thing changes its size anyway.

### D4. Empty and small pictures

In `spaceFaults` (`free/design-faults.ts`), with the boxes of `keepClearIn`. Without them the arithmetic stays as it is.

- **Coverage:** the place counts on neither side: (the area of the content's bounds less the place) / (the picture less the place). Counted as covered, the place alone would be 14% of a 16:9 picture and 15% of a 9:16 one, above the least coverage of 12%, so the fault could never fire.
- **Empty bottom:** in 9:16 the place counts as used, because beside it only half of the width is left. In 16:9, 1,200 of 1,760 px are left beside the speaker, so **a picture with nothing beside them is still at fault**. Rule: the bottom counts as used when the content reaches below the top of the place, or when the widest room beside the place is under 60% of the picture's width. The text with a place: `<name>: the bottom <n>% of <place> is empty beside the speaker. Move things down or make them larger.` (then the sentence for tall pictures of P4, which cannot apply here).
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
| Grid of the guide | columns `30% 1fr`, rows `auto 28% 1fr` | columns `1fr 1fr`, rows `auto 1fr 38%` |
| Room beside or above the speaker | x 636 to 1840, y 230 to 1000: 1204 × 770 | x 80 to 1000, y 230 to 1162: 920 × 932 |
| Extra cell | above: 516 × 235, ends at y 465 | beside: 440 × 638, starts at x 560 |
| Distance to the speaker | 50 beside, 29 above | 62 above, 26 beside |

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

The speaker stands over a bottom corner of your picture. It is a whole picture that also shows beside, above and around them: lay it out in full, but leave that corner out.

- **Nothing that matters lies under the speaker:** no words, no panel, icon or figure, no item of a diagram. The checks name what does. Only a ground may run on under them: the floor or wall of a drawing that fills the picture, the backdrop of an area.
- **Leave the corner out with an empty cell, `.`**, as in the example. An area is a rectangle, so it cannot bend around the corner: `header-main`, `compare`, `columns` and the other named templates reach into it. Write a grid of your own in every picture here.
- **Fill the rest.** What stands beside the speaker reaches down as far as they do. The cell above or beside them holds one small thing: a figure, a drawing, an icon.
- **No footer under them:** end it beside the speaker or leave it out. Pin only to `top-left` or `top-right`, and write that `to`: without it a pin may go to a bottom corner.
- **The corner stays where it is while the camera moves.** An empty cell goes with the camera. In a free picture, aim the camera so that the thing you go to stands beside or above the speaker, not in the middle.
- **A drawing that fills the picture** has only its ground in that corner: no labels there, no furniture, no people.
- **In a move, things may pass under the speaker.** Only a picture at rest is checked.
````

**`over-16x9.md`**

````markdown
The room beside the speaker is about 1200 × 770 under a title: three panels side by side (340 × 570), four slim ones (280 × 420), or two or three flat ones (700 × 230) one under another. A `flow` or `timeline` across has three or four items, a `tree` at most three below `main`, a `cycle` at most four in all, a `hub` at most five in all. Here the speaker is in the bottom left corner; for the right one, mirror the rows and the columns (`"main lead"`, `"main ."`, `["1fr", "30%"]`):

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
    { "id": "p2", "title": "Two days", "areas": { "template": ["header header", "lead main", ". main"], "columns": ["30%", "1fr"], "rows": ["auto", "28%", "1fr"] },
      "contents": { "header": { "ids": ["title"] }, "lead": { "ids": ["days"] }, "main": { "diagram": "flow", "ids": ["check", "pack", "ship"], "size": "large" } } } ] }
```
````

**`over-9x16.md`**

````markdown
The room above the speaker is about 920 × 930 under a title, as wide as it is high: two to four flat panels (700 × 230) one under another, two tall things side by side, or one large drawing. Beside the speaker is a cell 440 wide and 640 high for one thing: a figure, a drawing, an icon. With nothing for it, leave the whole row empty (`["header", "main", "."]`). Here the speaker is in the bottom right corner; for the left one write `". total"`:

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

### [ ] P5.3 Look at the corner, and docs
- Files: `docs/product-modules/story/speaker-room.md` (AC-3 of US-SR-104 ticked; what is checked and what may lie under the speaker, in three sentences), `docs/product-modules/story/generation-input.md` only if it lists the parts, the feature map in `AGENTS.md` (`free/keep-clear.ts`, the three files, `keep-clear.test.ts`), the comment of `OVER_SLOT` (sizes checked against the grids of the guide, D6), `P4-generation.md` D3 (one line: `over` has its own part since P5).
- Tests: none new.
- Acceptance, with `pnpm dev:story`:
  - `speaker-split-corner`, `speaker-over-camera` and `speaker-vertical` in step mode: nothing that matters touches the speaker in any key picture.
  - The two examples of D8 as hand-written answers, opened as in P3.10, in both corners. Look at the distances: the cell above the speaker (29 px) and the cell beside them in 9:16 (26 px) are the closest. If one looks cramped, change the track of the guide, not the slot; a changed slot needs the product owner.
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

## Review

To do after P5.3, by `phase-reviewer` (opus). Look closely at: no `over`, no difference in faults; one source for the place (`speakerOf`); numbers of the free advice through a camera; the import order of `staging/speaker.ts` and `free/design-faults.ts` (no cycle); every number in the three texts has a test.
