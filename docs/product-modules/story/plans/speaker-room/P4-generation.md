# P4 — Generation for beside and stacked

Master plan: [master-plan.md](./master-plan.md) · Studio: [P3-studio.md](./P3-studio.md) · Engine: [P1-engine.md](./P1-engine.md) · Status: built, reviewed

## Context

After P3 a story has a shape and a layout per scene, code writes them onto the pictures, and the request names each scene's picture size. The guide still teaches one picture: 1920 × 1080. This phase makes it say what is true for the story at hand, and adds short advice per layout. It also gives timelines a way down, and lets the test runners name a shape and layouts, so that P6 can run its trial.

Rules:

- [ADR-015](../../../../technical-architecture/adr-015-speaker-layouts.md) (layouts), [ADR-010](../../../../technical-architecture/adr-010-key-frames-first.md) (key frames), [ADR-008](../../../../technical-architecture/adr-008-frame-areas.md) (areas), `packages/story-core/AGENTS.md`.
- **A 16:9 story without a speaker sends the same bytes as before.** The golden of P3.0 (`lib/server/__tests__/plain-requests.test.ts`, `plain-requests.txt`) proves it and is never updated here.
- `mixed/v3/core.md` and `key-frames.md` change only by slots. New advice goes into the layout files, never into the core. That includes the timeline's `direction`.
- **No model is called in this phase.** Requests are looked at with the run `prompt`, which is free.
- Spec v2, verb scripts and all stored projects stay as they are.

Paths are relative to `apps/story/src/` unless they start with `mixed/`, `scripts/` (both in `apps/story/`), `packages/`, `apps/` or `docs/`.

**Used from P3:** `StoryLayout`, `StoryShape`, `StoryFormat`, `storyLayoutSchema`, `storyFormatSchema`, `frameOfShape` (`lib/story-format.ts`); `StoryboardRun.layout`; `layoutRequest` (`lib/server/layout-request.ts`); `V3InputArgs.layout`; the option `layout` of `checkV3Answer`. **From P1:** `Staging`, `sameStaging`, `stagingSchema`, `stagingBoxes(staging, frame).viewport` (the size of the picture; null for `speaker`). Read these files first; where a name differs from this plan, the code wins.

## Design

### D1. What is untrue outside 1920 × 1080

| Place | Says today | Becomes |
|---|---|---|
| `core.md`, *Space and camera*, 1st bullet | "The frame is **16:9, 1920 × 1080 units**. …" | slot `{{FRAME}}` |
| the same, 2nd bullet | `height = width × 9 / 16`, "it shows `0 0 1920 1080`", 1920 and 960 wide | slot `{{CAMERA}}` |
| the same, *Cameras with areas* | "(1760 × 920 from 80, 80) … `main` runs from y 230 to 1000 … (four in that main: 410 wide each)" | slot `{{ROOM}}` |
| *Checks* of `core.md` and of `key-frames.md` | "a camera of another shape than 16:9" | slot `{{CAMERA_SHAPE}}` |
| *What makes it good* (both), style parts `business`, `explainer` | "at most about 6 per picture" | stays; each layout section gives its number |
| *Areas* and *What a leaf holds* | 25% asides, `timeline` "on one line", `tree` with 2 to 6, `flow` across | stays; each layout section says what suits |
| Examples (panels 1500 wide, `arrange` in 1600 × 400, a camera 960 × 540) | made for 1920 × 1080 | stays; the intro of the section says so |
| *What makes it good* | "Large enough to read on a laptop", its sizes | stays: the checks' least sizes hold in every layout |
| `key-frames.md`, *Moves* | `zoom-in` needs a smaller camera than before | stays; `changes-key-frames.md` keeps camera words out of a change |

Slots only where a sentence is false as a rule. Where a number is merely advice, the layout section, which stands after it, says which holds.

### D2. Slots

New file `lib/server/guide-layouts.ts`:

```ts
/** The texts of the layout slots of the v3 guides. */
export interface LayoutTexts { frame: string; camera: string; room: string; cameraShape: string; layouts: string }
/** 16:9 without a speaker: the words the guides carried before the slots, byte for byte; `layouts` is ''. */
export const PLAIN_LAYOUT_TEXTS: LayoutTexts;
export type LayoutPart = 'beside' | 'stacked' | 'vertical' | 'changes';
/** The sizes of the pictures drawn in this story, each once, in the order they are first shown; `speaker` scenes draw none. */
export function pictureSizes(layout: StoryLayout): Array<{ width: number; height: number }>;
/** The parts of the section, in the order of the type; [] when none applies. */
export function layoutParts(layout: StoryLayout): LayoutPart[];
/** The slots of a story. Without a layout: PLAIN_LAYOUT_TEXTS, and no file is read. */
export async function readLayoutTexts(layout: StoryLayout | undefined, mode: 'key-frames' | 'animated'): Promise<LayoutTexts>;
```

- `GuideTexts` (`mixed-guide.ts`) gets `layout?: LayoutTexts`. `composeL0Guide` keeps its signature, fills `FRAME`, `CAMERA`, `ROOM`, `CAMERA_SHAPE` and `LAYOUTS` in its one pass, from `parts.layout ?? PLAIN_LAYOUT_TEXTS`. `readGuideParts` does not change: its return type becomes `Required<Omit<GuideTexts, 'layout'>>`. `mixed/l0/core.md` has none of these slots.
- `loadV3Guide(settings: GuideSettings, layout?: StoryLayout)` and `loadKeyFramesGuide(settings: GuideSettings, layout?: StoryLayout)` pass `layout: await readLayoutTexts(layout, 'animated' | 'key-frames')`. `storyboardPrompt(run)` passes `run.layout`, so updates and scene runs get the same guide as their base run. The guide and the block of the request always read the same `run.layout`.
- **Every slot stands inside one line and no plain text holds a line break**, because `core.md` may be checked out with CRLF. `{{FRAME}}`, `{{CAMERA}}` replace the text after `- `. `{{ROOM}}` replaces the sentence from "A rule of thumb at full size:" to "410 wide each).", its last full stop included. `{{CAMERA_SHAPE}}` replaces `16:9` in the line of the checks.
- `{{LAYOUTS}}` stands before the author's slot, in both files: `{{LAYOUTS}}{{AUTHOR}}## Checks`. `overlayGuide` already allows several slots before a heading. When filled it ends with an empty line; the author's own notes come after it and so have the last word.

Staged texts (a story with a `layout`):

- `frame`: ``The output of this story is **<9:16, 1080 × 1920 | 16:9, 1920 × 1080> units**. **Each picture has its own size**, given per scene in the request under *Layouts*: beside, above or below a speaker it is smaller than the output, and you lay out only that picture. The world is larger than the picture and has no limits.``
- `camera`: ``A snapshot may have a `camera` `{ "x", "y", "width", "height" }` in world units, in the shape of its own picture; without one it shows the picture's size from `0 0`. A camera as wide as the picture shows things at full size; one half as wide shows them twice as large.``
- `room`: ``A rule of thumb at full size: the view less a margin of 80 on every side is split by the grid, 40 between tracks; a title row is 110 high, so under it `main` starts at y 230. <one sentence per size>`` with `In a picture of <w> × <h> that main is <w - 160> × <h - 310>, and <n> cells in a row are <(w - 160 - 40 (n - 1)) / n, rounded> wide each.`, where n is 4 for a width of 1920, else 3. With no size (cannot happen in a run: P3 refuses it) the last sentences are left out.
- `cameraShape`: `its picture's`.

| Picture | `main` under a title | Cells in a row |
|---|---|---|
| 1920 × 1080 | 1760 × 770 | 4 of 410 |
| 1152 × 1080 (beside, 60%) | 992 × 770 | 3 of 304 |
| 1344 × 1080 (beside, 70%) | 1184 × 770 | 3 of 368 |
| 1080 × 960 (stacked, 50%) | 920 × 650 | 3 of 280 |
| 1080 × 1152 (stacked, 60%) | 920 × 842 | 3 of 280 |
| 1080 × 1920 (whole) | 920 × 1610 | 3 of 280 |

### D3. Which sections a story gets

| Part | When |
|---|---|
| `beside` | a scene is `beside` |
| `stacked` | a scene is `stacked` |
| `vertical` | the shape is 9:16 and a scene is `content` or `over`, or the layout lists no scene |
| `changes` | the pictures have two sizes or more (`pictureSizes`); a `speaker` scene does not count, its rules are in the request |

The section is `## The layouts of this story`, an empty line, `intro.md`, then the parts, each after an empty line. `changes` is made of `changes.md` with the bullet of the mode (`changes-key-frames.md` or `changes-animated.md`) as its last bullet, an empty line, and the example of the shape (`changes-16x9.md` or `changes-9x16.md`). Files are read with LF line ends and trimmed. No part applies: `layouts` is `''`.

**Since P5 `over` has its own part** (`over.md`, [P5 D8](./P5-over.md)), and `vertical` no longer goes to it. What follows was true before.

**`over` until P5.** The request already names the place to keep free. In 16:9 such a story gets the staged slots and no section of its own; in 9:16 also `vertical.md`, whose example fills the whole width, so the intro says that a place kept free stays free. Nothing checks the place before P5. Therefore no trial with `over` runs before P5.

**Length and cache.** Measured on the texts of D4, at 4 characters per token:

| Story | Added to the system prompt |
|---|---|
| 16:9, beside | about 730 tokens |
| 9:16, stacked | about 760 |
| 9:16, whole pictures | about 820 |
| 16:9, beside and whole pictures | about 1,420 |
| 9:16, stacked and whole pictures | about 2,120 |

That is at most 14% on a guide of about 15.7 thousand tokens: under USD 0.005 for the first question of a run, and under 0.0003 for each later one, which reads it from the cache. Each set of layouts is a prompt of its own (`guideVersion` hashes the whole text). `{{FRAME}}` stands early in the core, so two stories with different layouts share almost no cached text: about USD 0.03 for the first question of each. Rounds within a run share all of it. Estimates count the real length of the prompt already and need no change.

### D4. The texts

Folder `mixed/v3/layouts/`. Take them word for word. Every example was assembled with the engine as it was after P2 (2026-12-23), with `requirePanelTypes`: no faults in beside 60% and 70%, stacked 50% and 60%, and a whole 9:16 picture; `changes` from beside 60% and 70% to a whole picture and from stacked 50% and 60% to a whole one. The same examples pass `assembleKeyFrames` with hints. The numbers of things were tried the same way with cards of an icon and a name.

**`intro.md`**

````markdown
The request names the layout of each scene and the size of its pictures. What this section says of a layout holds for its pictures, also where the rest of this guide says otherwise. A place that the request keeps free stays free in every layout. The checks' least sizes stay the same: they are measured in the picture as seen, without the speaker.

The examples in the other sections are made for 1920 × 1080: take their form, not their numbers. A `bar` drawn 1500 wide is shown at about two thirds of its size in a picture 1152 or 1080 wide, its words too: draw it 900 wide.
````

**`beside.md`**

````markdown
### Beside a speaker

The picture is a little wider than it is high; the speaker stands next to it, never in it.

- **One to three things under the title, four at most.** One large figure or drawing is a good picture here. So are a leading thing over two facts, and three steps.
- **At most three side by side.** Each is then 300 to 370 wide: draw the panel upright (340 × 570), a large icon (200) over a name on two lines. What needs more words goes one under another.
- **The leading thing stands over the rest**, as in the example. `header-main` and `compare` suit too. Asides, `holy-grail` and four columns do not: their columns are too narrow to read.
- **Diagrams:** a `flow` or `timeline` across has at most three items. For four, draw flat panels (900 × 150, the icon 110) and write `"direction": "down"`. A `tree` has at most three items below `main`, a `cycle` at most four in all, a `hub` at most five in all (four around `main`). For these three, and for the two sides of `compare`, draw panels about as wide as high (320 × 360) with an icon of 160: flat ones may come out too small.
- **A title has room for about 28 letters** at full size; a longer one is drawn smaller.

```json
{ "templates": { "cause": { "tone": "{{tone}}", "content": { "kind": "panel", "type": "card", "width": 480, "height": 300, "paper": "dark", "children": [
    { "id": "icon", "content": { "kind": "icon", "icon": "{{icon}}", "shape": "rounded" }, "box": { "x": 170, "y": 30, "width": 140, "height": 140 } },
    { "id": "name", "content": { "kind": "text", "text": "{{name}}", "style": "title", "align": "center" }, "box": { "x": 20, "y": 190, "width": 440, "height": 86 } } ] } } },
  "elements": [
    { "id": "title", "content": { "kind": "text", "text": "Where orders wait", "style": "title", "align": "left" } },
    { "id": "wait", "tone": "accent", "look": { "surface": "none" }, "content": { "kind": "figure", "value": 2, "suffix": " days", "label": "for a credit check" } },
    { "id": "papers", "use": "cause", "with": { "name": "Papers missing", "icon": "lucide:file-question-mark", "tone": "warning" } },
    { "id": "person", "use": "cause", "with": { "name": "One person", "icon": "lucide:user", "tone": "neutral" } } ],
  "snapshots": [
    { "id": "p2", "title": "Two days", "areas": { "template": ["header", "main", "causes"], "rows": ["auto", "3fr", "2fr"] },
      "contents": { "header": { "ids": ["title"] }, "main": { "ids": ["wait"] }, "causes": { "arrange": "row", "ids": ["papers", "person"] } } } ] }
```
````

**`stacked.md`**

````markdown
### Above or below a speaker

The picture is small: about as wide as it is high, seen on a phone, with the speaker over or under it. Its `main` has about half the room of a wide picture.

- **One to three things under the title**, in at most two parts: a drawing or a figure with a short list beside it, one large figure, or before and after.
- **A figure beside a list needs a column of 40%**, as in the example, and a short value (`4 h`, `12 %`, `2 days`). A longer one stands alone, across the whole width.
- **At most two under one another beside a picture, three across the whole width.** Side by side at most three, each with a name of one short word.
- **Two rows of areas: the header and one more.** `header-main`, `compare` and the grid of the example suit. A footer, an aside or a third row takes height that the content needs.
- **Diagrams:** a `flow` or `timeline` has at most three items; write `"direction": "down"` and draw flat panels (700 × 230) with an icon of 140. Three of them may be shown at 80% of their size, so an icon under 121 comes out too small. A `tree` has at most three items below `main`, a `cycle` at most four. For both, and for the two sides of `compare`, draw panels about as wide as high (320 × 360) with an icon of 160: flat ones come out too small. Leave out `hub` and `in-out`.
- **A name of two or three words stands on two lines** in a box twice as high, so its letters stay large. A title has room for about 26 letters.

```json
{ "templates": { "stop": { "tone": "{{tone}}", "content": { "kind": "panel", "type": "card", "width": 700, "height": 230, "paper": "dark", "children": [
    { "id": "icon", "content": { "kind": "icon", "icon": "{{icon}}", "shape": "rounded" }, "box": { "x": 40, "y": 45, "width": 140, "height": 140 } },
    { "id": "name", "content": { "kind": "text", "text": "{{name}}", "style": "title", "align": "left", "lines": 2, "lineHeight": "tight" }, "box": { "x": 212, "y": 30, "width": 460, "height": 170 } } ] } } },
  "elements": [
    { "id": "title", "content": { "kind": "text", "text": "Where orders wait", "style": "title", "align": "left" } },
    { "id": "parcel", "tone": "accent", "content": { "kind": "icon", "icon": "lucide:package", "shape": "circle" } },
    { "id": "check", "use": "stop", "with": { "name": "Credit check", "icon": "lucide:hourglass", "tone": "warning" } },
    { "id": "pack", "use": "stop", "with": { "name": "Pick and pack", "icon": "lucide:package-check", "tone": "primary" } } ],
  "snapshots": [
    { "id": "p2", "title": "Two stops", "areas": { "template": ["header header", "picture main"], "columns": ["40%", "1fr"] },
      "contents": { "header": { "ids": ["title"] }, "picture": { "ids": ["parcel"] }, "main": { "arrange": "column", "ids": ["check", "pack"] } } } ] }
```
````

**`vertical.md`**

````markdown
### A whole tall picture

The picture is narrow and very high, seen on a phone, and read from top to bottom.

- **Build it downwards:** the title, the leading thing, then what belongs to it, each across the whole width. Three to five things under the title.
- **At most two side by side**, and never as the only thing under the title: a `row` in a `main` this high stretches its cards into tall strips. Give a row an area of its own (`"rows": ["auto", "30%", "1fr"]`) and put something under it.
- **Use the whole height.** One thing alone is a large drawing or figure with its two or three facts under it.
- `header-main` with a column, and grids of one column, suit. `columns`, `header-columns`, `compare` and asides do not, unless their columns hold tall drawings, such as two bars.
- **Diagrams go down:** a `flow` or `timeline` with `"direction": "down"`, on flat panels (700 × 230, the icon 140): four or five items, or three with a picture above them. A `tree` has at most three items below `main`, a `cycle` at most five. For both, and for the two sides of a `compare`, draw panels about as wide as high (320 × 360) with an icon of 160, not flat ones. Leave out `in-out`.
- **Larger words than on a wide screen:** a name of two or three words on two lines, in a box 170 to 220 high as seen. A title has room for about 26 letters.

```json
{ "templates": { "stop": { "tone": "{{tone}}", "content": { "kind": "panel", "type": "card", "width": 700, "height": 230, "paper": "dark", "children": [
    { "id": "icon", "content": { "kind": "icon", "icon": "{{icon}}", "shape": "rounded" }, "box": { "x": 40, "y": 45, "width": 140, "height": 140 } },
    { "id": "name", "content": { "kind": "text", "text": "{{name}}", "style": "title", "align": "left", "lines": 2, "lineHeight": "tight" }, "box": { "x": 212, "y": 30, "width": 460, "height": 170 } } ] } } },
  "elements": [
    { "id": "title", "content": { "kind": "text", "text": "From order to cash", "style": "title", "align": "left" } },
    { "id": "parcel", "tone": "accent", "content": { "kind": "icon", "icon": "lucide:package", "shape": "circle" } },
    { "id": "check", "use": "stop", "with": { "name": "Credit check", "icon": "lucide:hourglass", "tone": "warning" } },
    { "id": "pack", "use": "stop", "with": { "name": "Pick and pack", "icon": "lucide:package-check", "tone": "primary" } },
    { "id": "pay", "use": "stop", "with": { "name": "Customer pays", "icon": "lucide:banknote", "tone": "positive" } } ],
  "snapshots": [
    { "id": "p2", "title": "Three stops", "areas": { "template": ["header", "picture", "main"], "rows": ["auto", "28%", "1fr"] },
      "contents": { "header": { "ids": ["title"] }, "picture": { "ids": ["parcel"] }, "main": { "diagram": "flow", "direction": "down", "ids": ["check", "pack", "pay"], "size": "large" } } } ] }
```
````

**`changes.md`**

````markdown
### When the layout changes

Between two scenes with different layouts, code moves the speaker and gives the picture its new size, in the same move as your elements.

- **Lay out each picture for its own size.** Don't carry a picture over and scale it: four steps across a whole wide picture are two or three things beside a speaker.
- **One or two things go on**, so the viewer can follow: the title in its header (new words with `texts`) and the leading thing, which goes to its new place in the same shape. The rest leaves, and new things come.
- **Little beside a speaker, more in a whole picture:** the message where the speaker is seen, the steps, the chart or the comparison where the picture is large.
- **A change of layout is no camera move.** Things keep their size on screen while the picture gets wider or narrower, so write no `camera` there, or one of the new picture's shape at the same scale.
````

**`changes-key-frames.md`**

````markdown
- **The hint into the new layout says what your elements do** (`move`, `build`, `count`, `morph`, `replace`), never `zoom-in`, `zoom-out` or `pan`. A title that gets new words with `texts` does not count as kept: leave it out of `keeps`.
````

**`changes-animated.md`**

````markdown
- **Give the move into the new layout 1.2 s or more:** speaker and picture move together with your elements.
````

**`changes-16x9.md`**

````markdown
Here a figure leads beside a speaker (`p1`); in the whole picture after it (`p2`) it steps aside for three steps:

```json
{ "templates": { "step": { "tone": "primary", "content": { "kind": "panel", "type": "card", "width": 400, "height": 480, "paper": "dark", "children": [
    { "id": "icon", "content": { "kind": "icon", "icon": "{{icon}}", "shape": "rounded" }, "box": { "x": 110, "y": 50, "width": 180, "height": 180 } },
    { "id": "name", "content": { "kind": "text", "text": "{{name}}", "style": "title", "align": "center", "lines": 2, "lineHeight": "tight" }, "box": { "x": 16, "y": 260, "width": 368, "height": 180 } } ] } } },
  "elements": [
    { "id": "title", "content": { "kind": "text", "text": "Time to an answer", "style": "title", "align": "left" } },
    { "id": "hours", "tone": "primary", "look": { "surface": "none" }, "content": { "kind": "figure", "value": 4, "suffix": " h", "label": "to a first answer" } },
    { "id": "sort", "use": "step", "with": { "name": "Sorted by topic", "icon": "lucide:layers" } },
    { "id": "team", "use": "step", "with": { "name": "Right team", "icon": "lucide:users" } },
    { "id": "draft", "use": "step", "with": { "name": "Ready draft", "icon": "lucide:file-text" } } ],
  "snapshots": [
    { "id": "p1", "title": "Four hours", "areas": { "template": "header-main" },
      "contents": { "header": { "ids": ["title"] }, "main": { "ids": ["hours"] } } },
    { "id": "p2", "title": "How it runs now", "areas": { "template": ["header header", "total main"], "columns": ["25%", "1fr"] },
      "contents": { "total": { "ids": ["hours"] }, "main": { "arrange": "row", "ids": ["sort", "team", "draft"] } }, "texts": { "title": "How it runs now" } } ] }
```
````

**`changes-9x16.md`**

````markdown
Here a figure leads above a speaker (`p1`); in the whole tall picture after it (`p2`) it steps up for three steps under it:

```json
{ "templates": { "step": { "tone": "primary", "content": { "kind": "panel", "type": "card", "width": 700, "height": 230, "paper": "dark", "children": [
    { "id": "icon", "content": { "kind": "icon", "icon": "{{icon}}", "shape": "rounded" }, "box": { "x": 40, "y": 45, "width": 140, "height": 140 } },
    { "id": "name", "content": { "kind": "text", "text": "{{name}}", "style": "title", "align": "left", "lines": 2, "lineHeight": "tight" }, "box": { "x": 212, "y": 30, "width": 460, "height": 170 } } ] } } },
  "elements": [
    { "id": "title", "content": { "kind": "text", "text": "Time to an answer", "style": "title", "align": "left" } },
    { "id": "hours", "tone": "primary", "look": { "surface": "none" }, "content": { "kind": "figure", "value": 4, "suffix": " h", "label": "to a first answer" } },
    { "id": "sort", "use": "step", "with": { "name": "Sorted by topic", "icon": "lucide:layers" } },
    { "id": "team", "use": "step", "with": { "name": "Right team", "icon": "lucide:users" } },
    { "id": "draft", "use": "step", "with": { "name": "Ready draft", "icon": "lucide:file-text" } } ],
  "snapshots": [
    { "id": "p1", "title": "Four hours", "areas": { "template": "header-main" },
      "contents": { "header": { "ids": ["title"] }, "main": { "ids": ["hours"] } } },
    { "id": "p2", "title": "How it runs now", "areas": { "template": ["header", "total", "main"], "rows": ["auto", "25%", "1fr"] },
      "contents": { "total": { "ids": ["hours"] }, "main": { "diagram": "flow", "direction": "down", "ids": ["sort", "team", "draft"], "size": "large" } }, "texts": { "title": "How it runs now" } } ] }
```
````

### D5. The block of the request

The guide says how to work in a layout; the block says which scene has which, with its numbers. `layoutRequest` of P3 changes in two places, for all modes:

- The sentence `Where this section differs from sizes or camera shapes given before, this section holds.` goes: with the slots nothing given before differs.
- The line `A key frame belongs to one scene. Where the layout changes, the next key frame is laid out for its own size; code moves the speaker.` becomes `A key frame belongs to one scene.` (`A picture belongs to one scene.` for an animated draft). The rest stands in `changes.md`.

The lines per scene, the place to keep free and the lines about a `speaker` scene stay. They are facts of the scene, or rules that no guide file has.

### D6. A timeline that goes down

`{ "diagram": "timeline", "direction": "down", "ids": [ … ] }`: stops one under another on one middle line, joined by the plain line a timeline has. It takes the geometry of a `flow` that goes down: one stack, 50 to 72 between stops, every stop at one scale.

- `areas/diagram.ts` only. `bodyOf` gives `{ layout: 'sequence', direction: 'down', items: ids, size }` for it; `across` and no direction stay `{ layout: 'timeline' }`. `verbs/geometry/timeline.ts` is not touched, so spec v2 still refuses a direction.
- Room for labels: they are parts of a stop, as in every diagram. The line runs in the gap between two stops, so it crosses no label.
- Lines: `diagramLines` does not change. Default `line`; `arrows` and `none` as before.
- Counts: 2 to 7, checked before the geometry, because `sequence` has no upper limit. Faults, after `<where>: contents.<leaf>: `: `a timeline needs at least 2 stops, not 1` and `8 items do not fit in a timeline: at most 7 stops. Use a grid, or fewer stops`, as today across.
- When the stops do not fit, the geometry's message says `in a sequence` and `fewer steps`; for a timeline these read `in a timeline` and `fewer stops`. One small function in `diagram.ts` does it.
- Schema: `if (diagram !== 'flow' && diagram !== 'timeline' && entry.direction !== undefined)` gives `only a flow or a timeline has a "direction".`

Org charts get no new form. The sections limit a `tree` to three below `main`.

### D7. Faults that suit a narrow or tall picture

No new limit. The checks already measure in the picture as seen and say "the place the animation has". Two kinds of faults advise what is hard to do there, so a model could repeat them over its rounds. In `free/design-faults.ts` they get one more sentence, **only when the viewport is less than 1920 wide**; a story of today never sees it.

| Fault | Added at its end |
|---|---|
| labels in panels too small, panels too small for their icons | ` This picture is only <width> wide: stand fewer panels side by side, or one under another.` |
| the bottom or the top of the picture is empty, when the viewport is more than 1.5 times as high as wide | ` In a tall picture, stand things one under another and give each a row of its own; a flow or a timeline goes down with "direction": "down".` |

Left as they are: a text cut off (its advice is about the box), the empty band of beside and stacked (their pictures are close to a square, so "make them larger" is right), and the number of things (no check counts them).

### D8. Layouts in runs without a storyboard

`/api/storyboard-agent` (with `segments`) and `/api/v3-agent` take `layout?: StoryLayout` (`storyLayoutSchema`).

- New in `lib/story-format.ts`: `layoutFitsSegments(layout: StoryLayout, count: number): boolean`: no scenes, or scenes that take the segments 1 to `count` in order without a gap. Otherwise 400: `The layouts must take the segments in order, from the first to the last.`
- Every scene `speaker`: 400 with P3's refusal text, from the same constant.
- A layout without scenes means `content` everywhere. In 16:9 that is no layout: the route passes it through `storyLayout`, so a plain request stays plain. In 9:16 without scenes the run gets one range over all segments.
- With a `storyboardId`, `layout` is refused like the other settings; the message of `shapeError` ends "send no scenes, style, guide, font or layout."
- `v3-agent` uses it in all its modes: `loadV3Guide(guide, layout)`, the block at the end of the user message (`\n\n` + `layoutRequest(layout, scenes, 'animated')`), `checkV3Answer` with `layout`.

`mixed-run --format v3` (also with `--mode key-frames`) gets two flags:

```
--shape 16:9|9:16           default 16:9
--layout <word>[,<word>…]   one word for the whole story, or one per scene
```

Words: `content`, `speaker`, `beside-left`, `beside-right`, `stacked-top`, `stacked-bottom`, `over-left`, `over-right`, and `-70` after a `beside` or `-60` after a `stacked` word. In `lib/server/v3-run.ts`:

```ts
/** Throws `Unknown layout "<word>": …` with the list of words. */
export function stagingOfWord(word: string): Staging;
/** The layout of a run; undefined without flags, and for 16:9 with content everywhere. Throws when words and scenes do not match in number, or a layout does not fit the shape. */
export function runLayout(flags: { shape?: string; layout?: string }, words: Pick<V3Words, 'segments' | 'scenes'>): StoryLayout | undefined;
/** `9x16-stacked-bottom+content`: the shape and each layout once, for a file name. */
export function layoutKey(layout: StoryLayout): string;
/** Was the stored prompt written for this layout? Both absent is the plain story. */
export function samePromptLayout(meta: { layout?: unknown }, layout: StoryLayout | undefined): boolean;
```

- The run file and `prompt.json` keep `layout`. `v3RunFileName` takes an optional `layoutKey`, placed before the time. `--answers` stops when the layout of `prompt.json` is not the run's, as it does for the mode.
- A run with a layout writes no draft answer, and `--gallery` with one is an error before any request: both places hold one plain version per model.

### D9. The test round with layouts

`lib/server/storyboard-round.ts`, brief schema. A brief of today reads as before.

| Field | Rule |
|---|---|
| `name?: string` | the start of the storyboards' names; default `SB round 1` |
| story `key?: string` | same pattern as `id`; default the `id`. Unique instead of `id`, so one script can run several times. Names the folder, the state and the ledger entries |
| story `format?: StoryFormat` | default `DEFAULT_STORY_FORMAT` |
| scene split `staging?: Staging` | left out: as the story |
| story `steps?: RoundStep[]` | default all; kept in the order of `ROUND_STEPS`; `judge-animated` needs `animated`, `update` and `judge-key-frames` need `key-frames` |
| `frameNote?`, `keyVisualNote?` | both needed when the steps have `update`, else optional |

`createStoryboard` writes `format` into the settings and `staging` onto the scenes (by position). A story without a frame note has `frameNoteSegment: 0` in its state. The runner goes through the steps of each story, not through `ROUND_STEPS`; the summary shows a step left out as it shows one not run. Reserves, cap and guard change only as the review says (P1 and N1).

New brief `scripts/briefs/speaker-room-trial.json`, for P6: cap 3, model and judge as in round 1, `name` `Speaker room trial`, steps `key-frames` unless said.

| Key, in this order | Script | Shape and layouts per scene |
|---|---|---|
| `hiring-beside` | `hiring-steps` | 16:9, `beside` left |
| `warehouse-stacked` | `weekly-warehouse-status` | 9:16, `stacked` bottom |
| `warehouse-beside` | `weekly-warehouse-status` | 16:9, `beside` right |
| `hiring-stacked` | `hiring-steps` | 9:16, `stacked` bottom |
| `hiring-over` | `hiring-steps` | 16:9, `over` bottom left |
| `warehouse-over` | `weekly-warehouse-status` | 9:16, `over` bottom right |
| `hiring-change`, also `animated` | `hiring-steps` | 16:9: `beside` left, `content`, `beside` left |
| `warehouse-change`, also `animated` | `weekly-warehouse-status` | 9:16: `stacked` bottom, `content`, `stacked` bottom |

Scenes of `hiring-steps`: "Every hire" from paragraph 1, "Five steps" from 2, "How long it takes" from 7. Scenes of `weekly-warehouse-status`: as in round 1 (1, 4, 6). The stories with a draft stand last, so the drafts meet the guard only after most storyboards. A storyboard and a draft both reserve 0.60: each runs while at most 2.40 of the 3 is spent. At the highest cost expected (0.25 a storyboard, 0.20 a draft) all ten steps run, for 2.40.

**Expected cost of these runs:** USD 1.5 to 2.4, under the cap of 3. From the tokens of stored runs at the prices of today (input 2, cached 0.10, output 10 per million): a storyboard of 6 or 7 segments with three answers cost 0.16 to 0.21, a draft 0.06 (one answer) to 0.16 (three). Counted here: eight storyboards 1.3 to 1.7, two drafts 0.1 to 0.5, and up to 0.3 because the guide has grown and each set of layouts starts without a cache. If it goes well in one or two answers, it is less. No judge is in it; judging all eight storyboards would add up to 0.96 of reserve and does not fit the cap safely.

## Steps

Commits: `feat(story): … (RS P4.n)`. In order; P4 starts after P3 is done. Every step ends with a green `pnpm check` and unchanged `plain-requests.txt`, `timeline-golden.txt`, `estimate-golden.txt` and `stage-golden.txt`.

### [x] P4.1 Engine: a timeline that goes down
- Files: `packages/story-core/src/areas/diagram.ts` (D6), `areas/schema.ts` (the fault), `areas/types.ts` (comment of `direction`: "flow and timeline").
- Tests, `packages/story-core/src/__tests__/areas-diagrams.test.ts`:
  - The row for a timeline with a direction goes; a `tree` with one gives the new text.
  - Down: boxes in the order of `ids`, one middle line, no overlap, all inside the leaf, for 2, 4 and 7 stops in a 1080 × 1920 view and 3 in 1080 × 960; stops of unequal width too.
  - The lines are those of the same timeline across: ids, `none` arrow; `"lines": "arrows"` and `"none"`.
  - `"direction": "across"` gives the same boxes as no direction.
  - 1 and 8 stops give the two faults of D6 word for word; seven high stops in a low leaf give a fault with `in a timeline` and `fewer stops`, without `sequence` or `steps`.
  - A `reveal` brings each line with the second of its stops.
- Docs: `docs/product-modules/story/frame-areas/terms.md` (table of diagrams), `frame-areas/README.md` (the paragraph *Diagrams*).
- Acceptance: spec v2 tests of `timeline` unchanged.
- Parallel: yes (with P4.2)

### [x] P4.2 Slots for frame, camera and layouts
- Files: `lib/server/guide-layouts.ts` (create, D2; `readLayoutTexts` gives `layouts: ''` for now, `layoutParts` comes in P4.3), `mixed-guide.ts`, `v3-guide.ts`, `key-frames-guide.ts`, `storyboard-run.ts` (`storyboardPrompt`), `mixed/v3/core.md`, `mixed/v3/key-frames.md` (slots only).
- Tests:
  - `plain-requests.test.ts` unchanged and green.
  - `guide-layouts.test.ts` (create): `pictureSizes` for each layout and share, one size once, none for `speaker`; the staged texts word for word for beside 60% with whole pictures in 16:9 and for stacked 50% in 9:16; every row of the table in D2; no plain text holds a line break; the staged texts hold no `16:9` for a 9:16 story.
  - `v3-guide.test.ts`, `key-frames-guide.test.ts`: each of the five slots stands once in the composed source; no slot is left with and without a layout; without a layout, and with `undefined`, the text is the same.
  - `mixed-guide.test.ts`: `composeL0Guide` without `layout` uses the plain texts; the l0 guide is unchanged.
  - `storyboard-run.test.ts`: the prompt of a run with a layout has the staged frame, and another `version` than the plain one.
- Docs: none; P4.4 writes them.
- Acceptance: `git diff` of the two guides shows only the slots of D1 and D2.
- Parallel: yes (with P4.1)

### [x] P4.3 Advice for beside, stacked and a tall picture
- Files: `mixed/v3/layouts/intro.md`, `beside.md`, `stacked.md`, `vertical.md` (create, D4), `.gitattributes` (`apps/story/mixed/v3/layouts/*.md text eol=lf`), `lib/server/guide-layouts.ts` (`LayoutPart`, `layoutParts` without `changes`, the section of D3).
- Tests:
  - `guide-layouts.test.ts`: the parts of every row of D3, also a 9:16 layout without scenes, `over` in both shapes, `speaker` beside another layout; the order; the section stands before the author's notes, and they before the checks, in both guides.
  - `layout-examples.test.ts` (create, in `lib/server/__tests__/`): the example of each file is read from the file and made a whole answer; no faults from `assembleFreeStory` and from `assembleKeyFrames` with `requirePanelTypes`, in the sizes D4 names. Its fields, templates and diagrams are known, every panel has a `type`, every icon is known (`isKnownIcon`).
  - The same file: the numbers the texts promise. With cards of an icon and a name: three side by side in beside and stacked; a timeline of four down in beside on 900 × 150; three down in stacked on 700 × 230; four and five down in a tall picture; a tree with three below `main` in all.
  - The files do not hold the words that `v3-guide.test.ts` keeps out of the guide (`walkthrough`, `"lit"`, `nav-main`, `"nav"`, `compact`).
- Docs: none.
- Acceptance: read both composed guides of a beside and a stacked story from start to end once: no sentence of the core contradicts the section without the intro saying which holds.
- Parallel: no

### [x] P4.4 Changes of layout, and the block of the request
- Files: `mixed/v3/layouts/changes.md`, `changes-key-frames.md`, `changes-animated.md`, `changes-16x9.md`, `changes-9x16.md` (create, D4), `lib/server/guide-layouts.ts` (`changes`), `lib/server/layout-request.ts` (D5).
- Tests:
  - `guide-layouts.test.ts`: `changes` for two sizes; not for beside left and right with one share, not for `content` and `over` in one shape, not for `speaker` with one other layout; the bullet by mode, the example by shape.
  - `layout-examples.test.ts`: both examples from each share to a whole picture, in both assemblies, with a hint of `move` and `build` for key frames.
  - `layout-request.test.ts`: the block word for word after D5, both modes.
- Docs: `docs/product-modules/story/storyboard-studio.md`, *The storyboard answer*: what the guide says per layout, what the request says, the table of D3.
- Acceptance: with `pnpm dev:story` and the run `prompt`, look at the requests of a story in each of the five kinds of layouts and of one with a change.
- Parallel: no

### [x] P4.5 Faults for narrow and tall pictures
- Files: `packages/story-core/src/free/design-faults.ts` (D7: the viewport goes to `sizeFaults`, `sizeLines` and `spaceFaults`).
- Tests: `packages/story-core/src/__tests__/staging-checks.test.ts`: the first sentence word for word in beside, stacked and a whole 9:16 picture; the second word for word in a whole 9:16 picture, for an empty bottom and an empty top, and not in beside or stacked, also not at 60% (1080 × 1152). `free-design-faults.test.ts` and `panel-faults.test.ts` unchanged: a 1920 wide picture has the texts of today, also with a closer camera.
- Docs: none.
- Acceptance: as above.
- Parallel: yes (with P4.6)

### [x] P4.6 Layouts in the routes and in `mixed-run`
- Files: `lib/story-format.ts` (`layoutFitsSegments`), `app/api/storyboard-agent/body.ts` and `route.ts`, `app/api/v3-agent/route.ts`, `lib/server/v3-run.ts`, `scripts/v3-run.ts`, the usage text of `scripts/mixed-run.ts` (D8).
- Tests:
  - `story-format.test.ts`: `layoutFitsSegments` with no scenes, all, a gap, a short end, one too many.
  - Both route tests, run `prompt`: the block and the staged guide; a plain layout gives the request of a run without one; the refusals of D8. Run `answers`: a 9:16 answer gives a project 1080 × 1920 with its stagings.
  - `v3-run.test.ts`: every word and an unknown one; one word for all scenes, one per scene, the wrong number; a story without scenes; `beside` in 9:16; the file name with and without a layout; `samePromptLayout`.
- Docs: the header of `scripts/v3-run.ts`; `storyboard-studio.md`, the row *Runner*.
- Acceptance: `mixed-run fa-agenda --format v3 --mode key-frames --shape 9:16 --layout stacked-bottom --prompt <a folder outside the repository>` writes a prompt with the block and the section.
- Parallel: yes (with P4.5)

### [x] P4.7 Layouts in the test round, and the brief of the trial
- Files: `lib/server/storyboard-round.ts`, `scripts/storyboard-round.ts` (D9), `scripts/briefs/speaker-room-trial.json` (create).
- Tests, `storyboard-round.test.ts`:
  - The brief of round 1 reads as before, with all steps and `key` equal to `id`.
  - One script under two keys reads; one key twice is refused; `update` without notes, a step without the one it needs, `beside` in a 9:16 scene are refused.
  - The brief of the trial reads: eight keys in the order of D9, its scenes keep the words of the scripts, ten steps in all.
- Docs: `storyboard-studio.md`, the row *Test round*; the feature map in `AGENTS.md` (`lib/server/guide-layouts.ts`, `mixed/v3/layouts/`, the new tests and brief); `packages/story-core/AGENTS.md` only if it names the directions of diagrams.
- Acceptance: `storyboard-round --dry-run --brief scripts/briefs/speaker-room-trial.json` on a dev server ends without an error and without a paid call, and its `prompts.json` files show the right layouts. Delete the eight storyboards it made. The paid run belongs to P6, after P5.
- Parallel: no

## Risks and edge cases

- **The texts are tested against the engine, not against a model.** Whether a model follows them shows in P6; P6.2 has room for changes.
- **Cards of an icon and a name** were used for the numbers. A card with a line of small text needs more room, so fewer fit.
- **Two voices.** The core still says "about 6 things" and shows wide examples. The intro settles it in one sentence. If P6 shows crowded pictures, the next step is a slot for that line.
- **An old version updated after P4** gets today's guide for its own layout, as updates always do.
- **The own style text of an author** may name 16:9. It stays as written.
- **A guide edited in the core later**: a new sentence with `1920` or `16:9` would be wrong for a staged story. `guide-layouts.test.ts` checks that the staged guide of a 9:16 story, with the default style, has `16:9` nowhere.
- P3 is still being built. If its names or the text of the block end up different, follow the code and note it here.

## Deviations from the master plan

1. **Seven steps in another order.** The timeline (P4.4 there) is P4.1, because the guide teaches it. P4.1 and P4.2 there are P4.2 and P4.3; P4.3 is P4.4; P4.5 is P4.6 and P4.7.
2. **Slots cover only what is false** (frame, camera, the rule of thumb, the check of the camera's shape) and one for the section. They are filled in `composeL0Guide` as planned, from a new file `guide-layouts.ts`.
3. **More files than named:** an intro, and `changes` in five small files, because hints and transitions, and wide and tall stories, need different words and examples.
4. **Added: P4.5**, one more sentence in two kinds of faults, only for pictures that are not 1920 wide.
5. **Added: an inline `layout` in both routes.** The runners cannot name layouts without it.
6. **Added: the brief of the trial**, checked by a free dry run. P6 may change it.
7. **Numbers in the texts of D4 changed in P4.3**, each checked with the engine: the shape of the pictures and the room of `main` (true at both shares), the width of a cell beside a speaker, 26 letters for a title 920 wide (28 only fit beside), and the size of the icon on each panel. Three panels of 700 × 230 going down in a picture of 1080 × 960 are shown at 80%, so an icon written 110 comes out at 88, under the 96 of the checks.
8. **Two more texts changed in P4.4.** `changes-key-frames.md` says that a title with new words is not in `keeps`: the checks refuse it there, and the advice before it asks for exactly that title. And the size line of `key-frames.md` got a slot, `{{ICON_SIZE}}`: it asked for icons of at least 120, but those on the panels of D4 show at 110 to 112. A story without a layout keeps the old words.
9. **`over` has no advice until P5**, so its two trial runs must wait for P5. The plan already has them in P6.

## Review

By `phase-reviewer` (opus). To look at closely: `plain-requests.txt` unchanged in the whole phase; CRLF and LF checkouts give the same guide text; no contradiction between core, section and block for each kind of layout; spec v2 timelines unchanged; one source (`run.layout`) for guide and block in updates and scene runs.

**Round 1 (2026-12-23): 1 blocking, 12 smaller points.** Fixed in two commits `fix(story): … (RS P4.fix)`; N4 has its own.

| # | Finding | Result |
|---|---|---|
| B1 | Blocking. `stacked.md`: a figure in the example's column of 35% is under the 180 of the checks (`4 h`, `12 %`, `2 days`) | Fixed: the column is 40%, and the text says a figure there needs it and a short value. Tested at both shares; `19 days` is too long also at 40% |
| P1 | The USD 3 held for one round folder, not for the whole trial | Fixed: `storyboard-round --dry-run --spent <usd>` writes what was spent before as the first ledger entry. A storyboard reserves 0.60, not 0.30 |
| N1 | A killed run did not count its call | Fixed: the entry is written as `reserved` before the call and replaced after |
| N2 | `beside.md`: "a `hub` at most five" could mean five around `main` | Fixed: five in all, four around `main` |
| N3 | `cycle` and `compare` had no panel; flat ones are too small there | Fixed in `beside.md`, `stacked.md` and `vertical.md`: 320 × 360, the icon 160. Tested, also that flat ones fail (at a share of 70% beside a speaker they pass) |
| N4 | `design-faults.ts`: when the advice for tall pictures is given | Fixed in a commit of its own, `5484e1e0` |
| N5 | `changes.md`: "leave the camera as it is" could carry over a camera of the old shape | Fixed: write none, or one of the new shape at the same scale |
| N6 | An inline layout could give one scene of the author two layouts; the request named only the first | Fixed: 400 |
| N7 | Without scenes of the author, the request spoke of "Scene 1" | Fixed: "Segments 1 to 6: …" |
| N8 | A wrong `layout` was answered with "Send 1 to 80 segments" | Fixed in both routes: `Wrong "layout": …` with the reason |
| N9 | A `share` on a scene of a brief was read and ignored | Fixed: refused |
| N10 | `mixed-run` ignored `--shape` and `--layout` without `--format v3`, and found a wrong list of layouts in the middle of a set | Fixed: both stop before the first request |
| N11 | The status of this file | Fixed |

**Round 2 (2026-12-23): 1 blocking, 3 smaller points.** Fixed in one commit, `fix(story): … (RS P4.fix2)`.

| # | Finding | Result |
|---|---|---|
| B1 | Blocking. `stacked.md`: `3 hours`, `4 weeks`, `1 week` and `5 steps` are under the 180 at 40% beside a list, `2 days` too with a long label; a longer figure alone across the width can leave the bottom empty | Fixed: beside a list a short value without a word and a label of at most 18 letters (one of 20 came out at 162 to 179); a longer one in one `column` with one or two flat panels under it (two rows of equal height are too low for two panels at 50%). Tested at both shares |
| B1 | The same promise in the other texts | `beside.md` changed: alone only with a short value, `250 orders` leaves the bottom empty at 60%. `vertical.md` is true (two or three facts under a figure), now tested. `over.md` is not changed: its cell holds usual figures (`4 weeks`, `19 days`), but not `1200 orders`, and in 9:16 not `12 weeks` |
| N1 | `storyboard-round` ignored an unknown flag and `--spent=1.9` | Fixed: both are refused, in `mixed-run` too (`parseFlags` in `run-http.ts`) |
| N2 | The help of `--spent` said the total of all summaries | Fixed: the total of the last round's summary, which includes the rounds before; after a killed run, make its summary first |
| N3 | `vertical.md`: the grids that suit left out the `compare` on panels of 320 × 360 | Fixed: named as the second exception |
