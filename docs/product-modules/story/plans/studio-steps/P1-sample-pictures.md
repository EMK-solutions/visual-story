# P1 — Sample pictures

Master plan: [master-plan.md](./master-plan.md) · Status: done

## Context

Brief will show real stills of a story: two pictures for *Colours* and one per *Style*, drawn by the player in the chosen theme and font. This phase makes the pictures and the component that draws them. P2.3 puts them on the page; nothing in `/create` changes here.

- Design 5 to 7 of the master plan; AC-SB-001-6 in [storyboard-studio.md](../../storyboard-studio.md).
- Rules: root `AGENTS.md`. The style files a style sample must keep to: `apps/story/mixed/l0/parts/style/*.md`. [Visual standard](../../visual-standard.md), lines 1, 4, 7 and 8. Drawings: [ADR-007](../../../../technical-architecture/adr-007-free-pictures.md), `packages/story-core/src/drawing.ts`.
- From P0: nothing in code.

Tried before writing this file: all fourteen pictures below were assembled and drawn with the real `Stage` in the six themes, in Inter and in JetBrains Mono (the widest font). They assemble without faults, no word is cut, and they are clear at 180 px. An answer has 0.7 to 8 KB and takes 1 to 7 ms to assemble (the first about 15 ms).

## Design

### Where and in what form

| Question | Decision | Why |
|---|---|---|
| Place | `apps/story/src/lib/style-samples/`, plain TypeScript, no React, no Node | Only this app shows them; `story-core`'s index goes to `apps/web` too |
| Form | A written answer: elements and one still, assembled in the browser by `assembleKeyFrames` | The path of a real storyboard, so a sample is something a story can hold; small, readable in a diff, no stored project to keep in step |
| Boxes | Written by hand (a free picture): no areas, templates or helpers | The picture is composed, not laid out |
| Theme | `withThemePreset(project, id)`, then `withFont(project, font)` | As the studio does |
| *Let the model choose* | Drawn in *Midnight* (`DEFAULT_THEME_PRESET`) | A picture needs some colours. P2.3 says beside it that the model picks them |
| Font files | Nothing to load by hand: `project-fonts.ts` is in the root layout, and the browser fetches a font when a picture is drawn in it (a fallback shows for a moment) | The boxes do not depend on the measured width |

```ts
// lib/style-samples/types.ts
import type { Element, ElementState } from '@visual-flow/story-core';
export interface SampleSource {
  /** Unique; the project's id. */
  id: string;
  /** Names the picture on the sheet of samples and is the still's title. */
  title: string;
  elements: readonly Element[];
  /** A box for every element, by id. */
  states: Readonly<Record<string, ElementState>>;
}

// lib/style-samples/shapes.ts: short makers, so that a picture reads as a list
at(x, y, width, height): ElementState                       // opacity 1
rect, circle, ellipse, path, line, group: DrawingNode       // `line`: a path with a stroke, no fill, round caps and joins
fade(id, tone, from, to, direction: 'down' | 'right'): DrawingGradient   // one tone, two opacities
drawing(id, parts, options?: { width?; height?; gradients? }): Element   // 1920 × 1080 by default
words(id, text, style: 'title' | 'caption', options?: { align?; lines?: 2; tone?: 'dark' }): Element
wave(y): string                                             // path data, see "Geometry"

// lib/style-samples/assemble.ts
/** The sample as one key frame; made once per source (a WeakMap). */
export function assembleSample(source: SampleSource): KeyFramesAssembly;
/** Drawn in a theme and font. 'model': the default theme. Throws when the source has no project (the tests keep that from happening). */
export function sampleProject(source: SampleSource, theme: ThemeChoice, font: FontId): Project;

// components/create/StyleSample.tsx
export interface StyleSampleProps {
  sample: SampleSource;
  theme: ThemeChoice;
  font: FontId;
  /** What it shows, in words. Omitted: decoration beside a label (`aria-hidden`). */
  label?: string;
}
```

The answer of a sample: `{ title, keyVisuals: [], elements, snapshots: [{ id: 'still', title, states }], scenes: [one scene, one beat] }`, with one segment `{ id: 's1', text: title }`.

`StyleSample` keeps the project in `useMemo` and draws `<Stage project timeSeconds={0} wholeText />` in the wrapper of `FrameStill` (`storyboard-still overflow-hidden rounded-md [&_.stage-frame]:!w-full`) with `ring-1 ring-slate-200`: a light stage on a white page has no edge otherwise. With `label` it renders `FrameStill`'s `role="img"`; without, `aria-hidden="true"`. It fills the width of its parent; there is no size prop. The sizes to look at are 640, 420 and 180 px.

### Gradients of several stages on one page

`DrawingFace` makes the id of a gradient from the element's id. The same sample in six themes gives six gradients with one id, and the browser paints all six pictures with the first theme's colours. So the id also gets React's `useId()`: `scopedGradientId(`${elementId}-${useId()}`, gradientId)`, in the `<defs>` and in the links. `scopedGradientId` stays as it is.

### Colours that hold in all six themes

| Tone | What it is in the themes | So use it for |
|---|---|---|
| `positive` | always green | leaves, hills, "good" |
| `negative` | always red | tomatoes, a roof, "bad", heat |
| `warning` | always yellow to orange | sun, lamp, pumpkin, "take care" |
| `neutral` | always grey, low contrast on dark stages | rock, stone, metal, large quiet shapes; not thin lines of 4 px or small icons without a fill |
| `primary` | blue, teal or **orange** (Sunset) | sky, sea, a body or a large block; in an Explainer never "cold" or "water" |
| `accent` | amber, violet, teal, aqua, yellow or magenta | the one thing that matters; never an object with a colour of its own (coffee, skin) |

- **Look-alikes:** `accent` and `warning` in Midnight, `accent` and `positive` in Slate and Ocean, `accent` and `negative` in Sunset. Where two of them touch, `tone:light` or `tone:neutral` goes between them.
- **Shades** are the same shape again in `tone:dark` at 0.12 to 0.25 or `tone:light` at 0.25 to 0.5. Not in Business: its style says no shading.
- **On the bare stage** never `tone:light` alone (gone on light stages) or `tone:dark` alone (gone on dark ones).
- **Sky:** a gradient of `tone:primary` from 0 to about 0.35, so that the stage shows at the top, where the title stands.
- **Words** are never inside a drawing. On the stage: a `text` element (the player picks light or dark ink). On the light card: a top-level `text` with `tone: 'dark'`. On a tone: a `chip` or the `label` of a `shape`, whose ink the player picks; a `text` there would be dark on blue in light themes.
- **Room for fonts:** a line in JetBrains Mono is 0.6 × font size per letter; the font size is 0.52 × the box height (two lines: 0.35 ×).
- A drawing is cut at its own box: nothing may stick out of it.

### The pictures

Each picture: one thing leads, a title of two to six words, all else readable or clearly secondary at 180 px. The exact shapes are under *Geometry*. They are the tested start: the implementer may improve them within the rules above and the *Keep* column.

**Colours**, three pairs. In each, the first picture is a scene with all six tones and the open stage, the second has the light card and words on tones.

| Pair | Picture 1 | Picture 2 | Carries | Keep, avoid |
|---|---|---|---|---|
| **A · Garden** (recommended) | `garden-june`, *The garden in June*: hills and a raised bed with tomatoes and two large flowers, a greenhouse, a watering can, the sun top right | `garden-pick`, *What is ready to pick?*: a card with three rows (vegetable, name, status chip), at the right *12 kg* over three bars | tomatoes and *Too dry* negative; plants and *Ripe now* positive; sun, pumpkin and *Next week* warning; can and greenhouse primary; flowers, the figure and June accent; bed neutral | The status chips are the meaning of the tones in one glance. Keep the can off the frame's edge; no faces, no insects |
| **B · Sea** | `sea-harbour`, *A day by the sea*: striped lighthouse on a rock with its beam, a sailing boat in the middle, sun behind a green island | `sea-flags`, *Which flag is up today?*: three beach flags and a lifebuoy over the water, the card below names them: *Swim*, *Take care*, *Stay out*, *Help* | sea primary; sails and lifebuoy accent; rock and poles neutral; stripes and red flag negative; island and green flag positive; sun, lamp and yellow flag warning | The scene with the most depth, and the flags mean what the tones mean. Each word stands under its flag; the ring's grey outline keeps it whole on light stages |
| **C · Hike** | `hike-lake`, *Up to the summit*: a mountain with snow and a flag, forest, lake, a dotted trail to the top | `hike-plan`, *How hard is the way up?*: a height profile on the card in three parts with chips *Easy walk*, *Steep path*, *Rock climb* | forest and easy positive; sun and steep warning; flag and climb negative; mountain neutral; lake and profile line primary; trail and summit accent | The trail lies on a light band, or it is lost on the green in Slate and Ocean. In Sunset the lake is orange: the weak point of this pair |

**Business presentation** (flat, even, no gradients, no shades, at most about six things, alike things alike):

| Picture | Composition | Tones | Attractive because, avoid |
|---|---|---|---|
| `biz-steps`, *Three steps to launch* (recommended) | Three blocks of one width rise from left to right, a round icon over each; the last block and its rocket are the largest | *Learn* and *Build* neutral, *Launch* primary, rocket accent | One diagonal leads the eye to one result. Same corners, same gaps (31 px); no arrows, no stars |
| `biz-hub`, *One plan, four teams* | A large round target in the middle, four equal round icons at its corners, even lines, names outside | hub primary, lines and teams neutral, one team accent | Symmetry and one clear size contrast. Lines end under the circles; no boxes around names |
| `biz-one-place`, *Five tools become one* | Left, five small equal tiles; a plain arrow; right, one large panel with a tidy window | tiles and arrow neutral, panel primary, title bar accent, window light | Before and after without words. The five tiles read as one group; no words in the window, no logos |

**Explainer** (one object, drawn large, cut open; rounded and flat; few labels):

| Picture | Composition | Tones | Attractive because, avoid |
|---|---|---|---|
| `exp-flask`, *Why the tea stays hot* (recommended) | A tall flask, its right half cut open: outer wall, gap, inner wall, tea; three labels at the right on lines | outer wall primary, gap the stage, inner wall neutral, tea warning, cap accent | The cut shows the reason. Every line starts on its part; label *Steel wall* points at the outer wall |
| `exp-torch`, *How a torch makes light* | A torch lies across the frame, cut open: two batteries, wire, bulb, and a wide beam to the right | body primary, batteries positive, wire and rim neutral, bulb and beam warning, switch accent | The beam gives the picture its light. The switch touches the body; the beam ends inside the drawing |
| `exp-sunhouse`, *The sun heats the shower* | A house in section: sun, panel on the roof, pipe, tank, shower | sun warning, roof and walls neutral, panel primary, all that is hot negative, shower head accent | Follow the heat from the sun to the shower. Nothing is "cold blue": it would be orange in Sunset |

**Editorial and Data story**, from `mockups/project/Sample.dc.html`, not chosen again:

- `style-editorial`: small line, *Five of eight. / Done.* very large at the left, a short accent rule. The spaces inside *Five of eight.* are no-break spaces (U+00A0), so the line breaks after it in every font.
- `style-data`: *5/8* large, *October items done*, three bars on one scale. One change from the mockup: *In progress* is neutral, not accent, because `data-story.md` lights one value per picture.

### The sheet of samples

`/lab/samples` (a development page, not in the top bar, like `/lab/measure`): every sample in all six themes, one row per sample, themes as columns.

- `?group=colours|styles|spares`, `?theme=<id>` (one column), `?font=<font id>`, `?size=640|420|180`. Defaults: all, all, `inter`, 420. An unknown value counts as not given.
- Each cell is a `StyleSample` in a box of that width, with `data-sample="<id>"` and `data-theme="<id>"`; the row's heading is the sample's title and id. No other controls.

It stays after the choice, with the chosen six: it is how a new theme, font or change of the stage is checked.

## Steps

### [x] P1.1 The format, two styles, the component and the sheet

- Files (in `apps/story/src/`):
  - `lib/style-samples/types.ts`, `shapes.ts`, `assemble.ts` (create): as designed
  - `lib/style-samples/editorial.ts`, `data-story.ts` (create): `EDITORIAL_SAMPLE`, `DATA_STORY_SAMPLE`
  - `lib/style-samples/index.ts` (create): re-exports the types, `assembleSample`, `sampleProject`; `SAMPLE_GROUPS: readonly { id: SampleGroupId; title: string; samples: readonly SampleSource[] }[]`, with the group `other` (*Editorial and Data story*) only
  - `components/DrawingFace.tsx` (change): gradient ids with `useId()`, and the sentence about ids in its comment
  - `components/create/StyleSample.tsx` (create)
  - `app/lab/samples/page.tsx`, `components/lab/samples/SampleSheet.tsx`, `sheet-params.ts` (create): `parseSheetParams(params)`
- Tests:
  - `lib/style-samples/__tests__/style-samples.test.ts` (node), over all samples of `SAMPLE_GROUPS`, so later pictures are checked without a change:
    - ids are unique; every element has a state and every state an element; every box lies inside 1920 × 1080
    - `assembleSample` gives a project and no faults; the answer assembled with `{ theme, font }` gives no faults in each of the six themes, in `inter` and `jetbrains-mono`; `drawingContrast` gives no faults and no warnings in any theme
    - no hex colour anywhere: no string in `elements` matches `/#[0-9a-f]{3,8}\b/i`
    - no `text` node in any drawing, at any depth
    - `parseProject` takes the project of each sample
    - `assembleSample` returns the same object twice; `sampleProject` never changes it, sets palette, background and font, and draws `model` as `midnight`
  - `components/create/__tests__/style-sample.test.ts` (jsdom, `ResizeObserver` stubbed as in `all-frames.test.ts`): the stage has the theme's background and the font's family; another theme and font change them; with `label` an image with that name, without it hidden from the accessibility tree
  - `components/__tests__/drawing-face.test.ts`: the exact-id assertions become "the fill links to the id of the gradient in the same picture"; new: the same element id drawn twice with two palettes gives two gradients with different ids, and each fill links to its own
  - `components/lab/samples/__tests__/sheet-params.test.ts`: defaults, each value, unknown values, a list instead of a string
- Docs: in P1.4
- Acceptance: `pnpm --filter @visual-flow/story test` and `typecheck` pass. By eye on `/lab/samples`: both pictures match the mockup's design in six themes; in `?font=jetbrains-mono` nothing ends in "…"; an existing story with a drawing in the player looks as before
- Commit: `feat(story): sample pictures drawn by the player, Editorial and Data story (SS P1.1)`
- Parallel: no

### [x] P1.2 Candidates for Colours

- Files: `lib/style-samples/candidates/garden.ts`, `sea.ts`, `hike.ts` (create), two samples each; `index.ts` (change): the group `colours` with the six
- Tests: `style-samples.test.ts`: `tonesOf(source)` in the test folder collects the tones of a sample (of elements, except of drawings and texts, and `toneOfColour` of every fill, stroke and gradient stop in drawings); each pair together has all six `COLOUR_TONES`, one `plate` (the light card), and a title on the stage in both pictures
- Acceptance: tests pass. By eye at 640 and 180 px in all six themes, against *Colours that hold* and *Keep, avoid*: nothing disappears on its background, look-alikes do not touch, the subject is clear without the title. Improve the shapes until that is so: proportions, overlaps, even distances, curves without corners. Look at a screenshot of each picture alone, not only at the sheet
- Commit: `feat(story): three pairs of colour samples to choose from (SS P1.2)`
- Parallel: no

### [x] P1.3 Candidates for Business presentation and Explainer

- Files: `lib/style-samples/candidates/business.ts`, `explainer.ts` (create), three samples each; `index.ts` (change): the groups `business` and `explainer`
- Tests: `style-samples.test.ts`: no gradient and no `tone:dark` in the drawings of the business samples (flat, no shades); at most 12 elements in a style sample
- Acceptance: as P1.2, and each picture read against its style file line by line
- Commit: `feat(story): samples of Business and Explainer to choose from (SS P1.3)`
- Parallel: no

### [x] P1.C Checkpoint: the product owner chooses (the lead, no commit)

- Run `pnpm check`, start the app from the worktree, and save one picture per group from `/lab/samples?size=640&group=<group>` with the columns *Midnight* and *Daylight* (two shots with `theme=midnight` and `theme=daylight`, or a crop). Put them on a page *Sample pictures* of the mockup canvas, each candidate with its title and the recommendation, and one row that shows the recommended pair in all six themes.
- Ask for: one pair for Colours, one picture for Business, one for Explainer, and what to change. A mix of two pairs is possible as long as both pictures together show the six tones; the subjects should match.
- One more round is planned: changes go into the candidate files, with a commit `feat(story): sample pictures, second round (SS P1.C)`. P2.1 and P2.2 go on in the meantime.

### [x] P1.4 The chosen pictures

- Files:
  - `lib/style-samples/`: the chosen files move up beside `editorial.ts`; `candidates/` and the pictures not chosen are deleted
  - `lib/style-samples/index.ts` (change): what P2.3 uses, `export const COLOUR_SAMPLES: readonly [SampleSource, SampleSource]` and `export const STYLE_SAMPLES: Readonly<Record<StylePresetId, SampleSource>>`; `SAMPLE_GROUPS` is made from them (`colours`, `styles`), and `SampleGroupId` follows
- Tests: `style-samples.test.ts`: the pair rule of P1.2 on `COLOUR_SAMPLES`; a sample for every `STYLE_IDS`; the rules of P1.3 on `business`; the sheet's groups in `sheet-params.test.ts`
- Docs:
  - `docs/product-modules/story/storyboard-studio.md`: under Step 1 a short part *Sample pictures* (what they are, where the sources are, the colour table above in short, `/lab/samples`); a row in the code table; AC-SB-001-6 with its test, the page still open (P2)
  - `docs/product-modules/story/vocabulary-and-theme.md`, *Colours of a drawing*: gradient ids are unique per picture on the page
  - Root `AGENTS.md`, Feature map, row *Story storyboard studio*: `lib/style-samples/`, `StyleSample`, `app/lab/samples/` and the tests
- Acceptance: `pnpm check` passes. By eye: all six in six themes at 640, 420 and 180 px; in Inter, Lora, Montserrat and JetBrains Mono no word is cut. Speed: `/lab/samples?group=colours&size=180` (12 stages, what an open *Colours* section shows) in a Performance recording: the longest task that draws them is under 200 ms in the development build. If it is longer, write the number into *Risks* and tell the lead before P2.3; stored pictures are the fallback
- Commit: `feat(story): the chosen sample pictures (SS P1.4)`
- Parallel: no

## Geometry

The tested start of each picture. Units are design pixels of the 1920 × 1080 frame. `id [x y width height] kind tone fields` is one element and its box; the lines under a `drawing` are its parts in drawn order, in the drawing's own units.

- `rect x y width height rN` (N: corner radius), `circle x y rN`, `ellipse x y rx ry`, `path <data>`; after the colon the fill, `@` its opacity, or `stroke <tone> <width>`, `dash` the dashes. A stroke has round caps and joins, except the two rings of the lifebuoy (butt caps).
- `wave Y` is `M0 Y q60 -26 120 0`, then `t120 0` fifteen times, then `V1080 H0 Z`.
- `text tone="dark"` is the content's `tone`; a tone word after the kind is the element's `tone`.

#### `sea-harbour`

```text
scene [0 0 1920 1080] drawing 1920x1080
  gradient sky (top to bottom): 0 tone:primary @0 -> 1 tone:primary @0.38
  gradient beam (left to right): 0 tone:warning @0.6 -> 1 tone:warning @0
  rect 0 0 1920 760: gradient sky
  circle 1330 560 r210: tone:warning @0.22
  circle 1330 560 r140: tone:warning
  path M1920 640 q-160 -120 -330 -70 q-150 -80 -300 30 q-120 10 -190 110 H1920 Z: tone:positive
  path M1920 690 q-200 -60 -420 -10 q-200 -10 -330 60 H1920 Z: tone:dark @0.18
  wave 720: tone:primary
  wave 800: tone:dark @0.14
  wave 880: tone:dark @0.16
  path M1180 800 h300 M1230 850 h190 M1270 900 h110: stroke tone:warning 14 @0.75
  group translate(650 770)
    path M0 0 h330 l-62 92 h-216 z: tone:light
    path M14 22 h302 l-14 20 h-274 z: tone:accent
    rect 148 -350 14 352: tone:neutral
    path M176 -340 q190 170 170 310 h-170 z: tone:accent
    path M134 -300 q-130 150 -128 270 h128 z: tone:light
  wave 862: tone:primary
  wave 900: tone:dark @0.16
  path M0 1080 V800 q90 -60 190 -40 q110 -50 240 20 q100 40 130 140 q90 40 120 160 Z: tone:neutral
  path M0 1080 V910 q140 -40 280 10 q160 30 230 160 Z: tone:dark @0.22
  path M172 780 L212 360 H328 L368 780 Z: tone:light
  path M203.4 455 H336.6 L346.5 560 H193.4 Z: tone:negative
  path M183.8 660 H356.2 L364 745 H175.3 Z: tone:negative
  path M270 360 H328 L368 780 H270 Z: tone:dark @0.12
  rect 196 336 148 26 r8: tone:neutral
  rect 222 256 96 82 r6: tone:warning
  path M206 258 q64 -84 128 0 z: tone:negative
  path M322 262 L820 170 V400 L322 330 Z: gradient beam
title [880 90 940 170] text text="A day by the sea" style="title" align="right"
```

#### `garden-june`

```text
scene [0 0 1920 1080] drawing 1920x1080
  gradient sky (top to bottom): 0 tone:primary @0 -> 1 tone:primary @0.3
  rect 0 0 1920 820: gradient sky
  circle 1560 300 r130: tone:warning
  circle 1560 300 r190: tone:warning @0.2
  path M0 700 q300 -170 700 -60 q420 -150 820 -20 q240 -60 400 20 V1080 H0 Z: tone:positive @0.45
  path M0 820 q500 -90 1000 -30 q500 -70 920 10 V1080 H0 Z: tone:positive
  group translate(1090 420)
    path M0 420 V170 L210 20 L420 170 V420 Z: tone:primary @0.45
    path M0 170 L210 20 L420 170 Z: tone:light @0.28
    path M0 420 V170 L210 20 L420 170 V420 M140 420 V70 M280 420 V70 M0 170 H420 M0 296 H420: stroke tone:light 12
  group translate(190 850)
    path M0 0 V-300: stroke tone:positive 16
    path M0 -60 q-90 -10 -110 -90 q90 0 110 90 M0 -120 q90 -10 110 -90 q-90 0 -110 90: tone:positive
    circle -50 -200 r44: tone:negative
    circle 52 -262 r44: tone:negative
    circle 8 -330 r40: tone:negative
    circle -62 -214 r12: tone:light @0.5
    circle 40 -276 r12: tone:light @0.5
  the same group again at translate(380 850)
  the same group again at translate(570 850)
  group translate(800 850)
    path M0 0 V-330: stroke tone:positive 16
    path M0 -90 q90 -10 110 -90 q-90 0 -110 90: tone:positive
    8 x ellipse 0 -74 26 50: tone:accent, translate(0 -350) rotate(0), then rotated by 45 degrees each
    circle 0 -350 r44: tone:neutral
  the same group again at translate(990 850)
  rect 90 830 1010 170 r18: tone:neutral
  rect 90 830 1010 40 r18: tone:dark @0.25
  path M110 920 H1080: stroke tone:dark 6 @0.25
  group translate(1525 720)
    path M250 60 q120 -40 110 110 l-20 60: stroke tone:primary 26
    path M30 60 H270 L290 280 q0 20 -20 20 H30 q-20 0 -20 -20 Z: tone:primary
    path M20 220 L-110 60: stroke tone:primary 34
    path M-160 70 l70 -60 l24 30 l-70 60 z: tone:primary
    path M150 60 H270 L290 280 q0 20 -20 20 H150 z: tone:dark @0.15
title [110 80 1200 170] text text="The garden in June" style="title"
```

#### `garden-pick`

```text
title [110 70 1500 150] text text="What is ready to pick?" style="title"
card [110 270 1090 710] plate  look {"corners":40}
veg [150 295 180 660] drawing 180x660
  group translate(90 110)
    circle 0 0 r70: tone:negative
    path M0 -44 l-46 -34 l34 0 l12 -26 l12 26 l34 0 z: tone:positive
    circle -24 -14 r14: tone:light @0.5
  group translate(90 330)
    ellipse -38 4 44 62: tone:warning
    ellipse 38 4 44 62: tone:warning
    ellipse 0 4 46 68: tone:warning
    ellipse 0 4 46 68: tone:dark @0.12
    path M0 -60 q0 -26 22 -34: stroke tone:positive 16
  group translate(90 550)
    ellipse -34 10 46 58: tone:positive
    ellipse 34 10 46 58: tone:positive
    ellipse 0 -6 52 66: tone:positive
    ellipse 0 -6 52 66: tone:light @0.25
    path M0 -44 V54 M0 0 l-24 -20 M0 20 l24 -22: stroke tone:light 8
n0 [370 340 420 130] text text="Tomatoes" style="title" tone="dark"
n1 [370 560 420 130] text text="Pumpkins" style="title" tone="dark"
n2 [370 780 420 130] text text="Lettuce" style="title" tone="dark"
c0 [800 350 350 110] chip positive text="Ripe now" sizedBy="box"
c1 [800 570 350 110] chip warning text="Next week" sizedBy="box"
c2 [800 790 350 110] chip negative text="Too dry" sizedBy="box"
kg [1290 250 520 280] stat accent value=12 suffix=" kg" label="Picked in June" sizedBy="box" look {"surface":"none"}
b0 [1330 850 120 130] shape neutral shape="rounded" look {"shadow":"none","corners":18}
b1 [1490 750 120 230] shape primary shape="rounded" look {"shadow":"none","corners":18}
b2 [1650 580 120 400] shape accent shape="rounded" look {"shadow":"none","corners":18}
```

#### `hike-lake`

```text
scene [0 0 1920 1080] drawing 1920x1080
  gradient sky (top to bottom): 0 tone:primary @0 -> 1 tone:primary @0.32
  rect 0 0 1920 800: gradient sky
  circle 430 420 r120: tone:warning
  path M420 800 L900 330 L1130 560 L1300 400 L1760 800 Z: tone:neutral @0.55
  path M700 820 L1250 170 L1860 820 Z: tone:neutral
  path M1250 170 L1860 820 H1330 L1200 560 L1300 420 Z: tone:dark @0.22
  path M1250 170 L1096 352 L1160 400 L1220 350 L1290 420 L1350 360 L1428 360 Z: tone:light
  path M1250 170 V70: stroke tone:light 12
  path M1256 72 L1370 106 L1256 142 Z: tone:negative
  path M0 760 q500 -90 960 -10 q520 -80 960 0 V1080 H0 Z: tone:positive
  group translate(120 760) scale(1)
    rect -12 0 24 50: tone:neutral
    path M0 -210 L80 -60 H-80 Z M0 -140 L100 10 H-100 Z: tone:positive
    path M0 -210 L80 -60 H0 Z M0 -140 L100 10 H0 Z: tone:dark @0.25
  the same group again at translate(260 790) scale(1.25)
  the same group again at translate(1640 780) scale(1.2)
  the same group again at translate(1790 760) scale(1)
  the same group again at translate(1500 770) scale(0.8)
  the same group again at translate(420 775) scale(0.9)
  path M560 1080 q-60 -190 330 -210 q470 -20 520 90 q30 70 -40 120 Z: tone:primary
  path M820 940 h260 M900 990 h330: stroke tone:light 10 @0.5
  path M420 1040 Q470 850 760 800 T1010 660 T1130 480 T1230 250: stroke tone:light 34
  path M420 1040 Q470 850 760 800 T1010 660 T1130 480 T1230 250: stroke tone:accent 16 dash 4 34
  circle 420 1040 r26: tone:accent
title [110 80 900 170] text text="Up to the summit" style="title"
```

#### `sea-flags`

```text
scene [0 0 1920 1080] drawing 1920x1080
  group translate(185 300)
    rect 0 0 18 430 r9: tone:neutral
    circle 9 -4 r17: tone:neutral
    path M18 26 q80 -44 160 0 t160 0 v176 q-80 44 -160 0 t-160 0 z: tone:positive
    path M178 26 q80 44 160 0 v176 q-80 44 -160 0 z: tone:dark @0.12
  the same group again at translate(615 300), the flag tone:warning
  the same group again at translate(1045 300), the flag tone:negative
  group translate(1620 600) rotate(-22)
    circle 0 0 r120: stroke tone:light 64
    circle 0 0 r120: stroke tone:accent 64 dash 94.25 94.25
    circle 0 0 r154: stroke tone:neutral 5
    circle 0 0 r86: stroke tone:neutral 5
  wave 690: tone:primary
  wave 760: tone:dark @0.14
title [110 70 1500 150] text text="Which flag is up today?" style="title"
card [110 810 1700 190] plate  look {"corners":36}
w0 [160 845 400 120] text text="Swim" style="title" align="center" tone="dark"
w1 [560 845 480 120] text text="Take care" style="title" align="center" tone="dark"
w2 [1030 845 440 120] text text="Stay out" style="title" align="center" tone="dark"
w3 [1470 845 300 120] text text="Help" style="title" align="center" tone="dark"
```

#### `hike-plan`

```text
title [110 70 1500 150] text text="How hard is the way up?" style="title"
card [110 270 1700 710] plate  look {"corners":40}
profile [150 290 1620 560] drawing 1620x560
  path M40 540 V490 C240 470 370 440 560 390 V540 Z: tone:positive
  path M560 540 V390 C740 340 890 260 1080 230 V540 Z: tone:warning
  path M1080 540 V230 C1240 200 1370 90 1580 60 V540 Z: tone:negative
  path M40 490 C240 470 370 440 560 390 C740 340 890 260 1080 230 C1240 200 1370 90 1580 60: stroke tone:primary 14
  circle 40 490 r24: tone:primary
  circle 1580 60 r34: tone:accent
  path M40 540 H1580: stroke tone:neutral 8
c0 [230 860 440 96] chip positive text="Easy walk" sizedBy="box"
c1 [750 860 440 96] chip warning text="Steep path" sizedBy="box"
c2 [1260 860 440 96] chip negative text="Rock climb" sizedBy="box"
```

#### `biz-steps`

```text
title [110 80 1150 150] text text="Three steps to launch" style="title"
b0 [110 790 546 180] shape neutral shape="rounded" label="Learn" look {"corners":36,"shadow":"none"}
i0 [303 600 160 160] icon neutral icon="lucide:search" shape="circle"
b1 [687 640 546 330] shape neutral shape="rounded" label="Build" look {"corners":36,"shadow":"none"}
i1 [880 450 160 160] icon neutral icon="lucide:wrench" shape="circle"
b2 [1264 440 546 530] shape primary shape="rounded" label="Launch" look {"corners":36,"shadow":"none"}
i2 [1397 110 280 280] icon accent icon="lucide:rocket" shape="circle"
```

#### `biz-hub`

```text
lines [0 0 1920 1080] drawing 1920x1080
  path M960 620 L500 430 M960 620 L500 850 M960 620 L1420 430 M960 620 L1420 850: stroke tone:neutral 12
title [360 70 1200 150] text text="One plan, four teams" style="title" align="center"
hub [730 390 460 460] icon primary icon="lucide:target" shape="circle"
i0 [400 330 200 200] icon neutral icon="lucide:pen-tool" shape="circle"
i1 [400 750 200 200] icon accent icon="lucide:code" shape="circle"
i2 [1320 330 200 200] icon neutral icon="lucide:megaphone" shape="circle"
i3 [1320 750 200 200] icon neutral icon="lucide:headphones" shape="circle"
t0 [60 370 310 120] text text="Design" style="title" align="right"
t1 [60 790 310 120] text text="Build" style="title" align="right"
t2 [1550 370 320 120] text text="Sales" style="title" align="left"
t3 [1550 790 320 120] text text="Support" style="title" align="left"
```

#### `biz-one-place`

```text
title [110 70 1500 150] text text="Five tools become one" style="title"
arrow [590 540 270 185] drawing 380x260
  path M0 70 H230 V0 L380 130 L230 260 V190 H0 Z: tone:neutral
i0 [110 320 190 190] icon neutral icon="lucide:mail" shape="rounded"
i1 [330 320 190 190] icon neutral icon="lucide:calendar" shape="rounded"
i2 [110 540 190 190] icon neutral icon="lucide:folder" shape="rounded"
i3 [330 540 190 190] icon neutral icon="lucide:message-circle" shape="rounded"
i4 [220 760 190 190] icon neutral icon="lucide:table" shape="rounded"
one [910 290 900 690] drawing 900x690
  rect 0 0 900 690 r56: tone:primary
  rect 90 90 720 510 r32: tone:light
  path M90 200 V122 q0 -32 32 -32 H778 q32 0 32 32 V200 Z: tone:accent
  circle 140 145 r14: tone:light
  circle 184 145 r14: tone:light
  circle 228 145 r14: tone:light
  rect 135 245 190 310 r18: tone:neutral @0.3
  rect 365 245 400 86 r18: tone:primary
  rect 365 357 400 86 r18: tone:neutral @0.3
  rect 365 469 260 86 r18: tone:neutral @0.3
```

#### `exp-flask`

```text
title [110 390 720 300] text text="Why the tea stays hot" style="title" lines=2
flask [740 60 751 960] drawing 720x920
  path M150 190 H450 q50 40 50 120 V840 q0 50 -50 50 H150 q-50 0 -50 -50 V310 q0 -80 50 -120 Z: tone:primary
  path M300 232 H434 q26 32 26 90 V826 q0 26 -26 26 H300 Z: tone:stage
  path M300 262 H398 q18 24 18 76 V790 q0 24 -24 24 H300 Z: tone:neutral
  path M300 380 H386 V764 q0 14 -14 14 H300 Z: tone:warning
  path M300 296 H380 q6 20 6 50 V380 H300 Z: tone:light
  path M300 200 V888: stroke tone:dark 6 @0.25
  rect 180 30 240 150 r30: tone:accent
  rect 300 30 120 150 r30: tone:dark @0.15
  rect 160 166 280 40 r20: tone:neutral
  path M140 330 q10 -60 40 -80 V820 h-20 q-20 0 -20 -20 Z: tone:light @0.25
  path M342 470 H700: stroke tone:neutral 8
  circle 342 470 r15: tone:light
  path M438 620 H700: stroke tone:neutral 8
  circle 438 620 r15: tone:neutral
  path M480 770 H700: stroke tone:neutral 8
  circle 480 770 r15: tone:light
l0 [1490 495 400 110] text text="Hot tea" style="title"
l1 [1490 652 400 110] text text="Empty gap" style="title"
l2 [1490 808 400 110] text text="Steel wall" style="title"
```

#### `exp-torch`

```text
title [110 60 1500 150] text text="How a torch makes light" style="title"
torch [110 260 1700 700] drawing 1700x700
  gradient beam (left to right): 0 tone:warning @0.75 -> 1 tone:warning @0
  path M1130 170 L1700 0 V700 L1130 530 Z: gradient beam
  path M60 190 H830 L1010 90 H1100 q30 0 30 30 V580 q0 30 -30 30 H1010 L830 510 H60 q-40 0 -40 -40 V230 q0 -40 40 -40 Z: tone:primary
  path M80 250 H846 L1024 160 H1070 V540 H1024 L846 450 H80 Z: tone:light
  path M900 265 L1070 178 V522 L900 435 Z: tone:neutral @0.45
  group translate(100 280)
    rect 0 0 320 140 r20: tone:positive
    rect 0 0 90 140 r20: tone:dark @0.3
    rect 320 45 24 50 r8: tone:neutral
    path M190 70 h64 M222 38 v64: stroke tone:light 12
  the same group again at translate(450 280)
  path M800 350 H920: stroke tone:neutral 16
  circle 975 350 r66: tone:warning
  rect 900 318 46 64 r10: tone:neutral
  rect 430 150 150 48 r20: tone:accent
  rect 1130 90 34 520 r12: tone:neutral
l0 [440 290 350 110] text text="Switch" style="title" align="center"
l1 [300 890 500 110] text text="Batteries" style="title" align="center"
l2 [980 890 300 110] text text="Bulb" style="title" align="center"
```

#### `exp-sunhouse`

```text
title [110 50 1500 150] text text="The sun heats the shower" style="title"
house [230 190 1375 880] drawing 1500x960
  circle 170 170 r110: tone:warning
  path M300 250 L470 330 M270 320 L420 420: stroke tone:warning 14 dash 2 34
  path M420 480 H1340 V930 H420 Z: tone:neutral @0.35
  path M330 500 L880 130 L1430 500 q10 30 -30 30 H360 q-40 0 -30 -30 Z: tone:neutral
  path M420 420 L800 164 L850 238 L470 494 Z: tone:primary
  path M515 356 L565 430 M610 292 L660 366 M705 228 L755 302: stroke tone:light 8
  path M560 440 V720 H640: stroke tone:negative 22
  path M830 640 H960 V600 H1130 V640: stroke tone:negative 22
  rect 630 590 200 290 r40: tone:light
  path M630 740 V630 q0 -40 40 -40 H790 q40 0 40 40 V740 Z: tone:negative
  path M1060 640 h140 l20 40 h-180 z: tone:accent
  path M1070 720 v130 M1130 720 v160 M1190 720 v130: stroke tone:negative 14 dash 30 26
  rect 380 910 1000 34 r17: tone:neutral
```

#### `style-editorial`

```text
k [110 170 900 90] text text="October in one line" style="caption"
s [110 290 1700 560] text text="Five\u00a0of\u00a0eight. Done." style="title" lines=2
rule [110 900 211 14] shape accent shape="rect" look {"corners":0,"shadow":"none"}
```

#### `style-data`

```text
n [110 210 720 560] text text="5/8" style="title"
k [110 790 720 100] text text="October items done" style="caption"
t0 [950 220 600 90] text text="Done" style="caption"
v0 [1610 220 200 90] text text="5" style="title" align="right"
b0 [950 315 860 70] shape positive shape="rect" look {"corners":12,"shadow":"none"}
t1 [950 445 600 90] text text="In progress" style="caption"
v1 [1610 445 200 90] text text="1" style="title" align="right"
b1 [950 540 172 70] shape neutral shape="rect" look {"corners":12,"shadow":"none"}
t2 [950 670 600 90] text text="Not started" style="caption"
v2 [1610 670 200 90] text text="2" style="title" align="right"
b2 [950 765 344 70] shape neutral shape="rect" look {"corners":12,"shadow":"none"}
```

## Risks and edge cases

- **White words on light tones.** The player writes white on every tone whose brightness is under a fixed limit. On `positive` and `accent` in Slate, `positive` in Forest and `accent` in Midnight that is only 2.0 to 2.5 : 1. The samples show what a story gets, so they do not hide it; a better rule for the ink of chips and icons is a change to all stories and not part of this plan. No test here asks for 3 : 1 on chips.
- **The light card** is drawn in the player's own near-white, not in the theme's `surface`. Samples keep it, for the same reason.
- **`useId`** changes the ids in the markup of all drawings. Only `drawing-face.test.ts` names them; `scopedGradientId` is used nowhere else in the apps.
- **A change to `assembleKeyFrames` or its checks** can give a sample a fault: the tests name the picture and the fault.
- **A chosen Explainer or Business picture** should not repeat the subject of the chosen colour pair. None of the candidates does.

## Deviations from the master plan

For the lead to confirm; none changes the scope.

1. **Steps.** P1.2 is two implementer steps (P1.2 Colours, P1.3 Business and Explainer) and the choice is a checkpoint of the lead (P1.C); the master plan's P1.3 is P1.4. Twelve pictures are too much for one run.
2. **`StyleSample.tsx` comes in P1.1**, not at the end: the candidates are judged with it.
3. **Three candidates each** (the plan said two or three), and Editorial and Data story are done in P1.1.
4. **`DrawingFace` changes** (unique gradient ids). Without it, samples in several themes on one page all show the first theme's gradients.
5. **Data story:** *In progress* is grey instead of the mockup's accent, because the style's instructions light one value per picture.
6. **`/lab/samples` stays** after the choice, with the six chosen pictures and three spare ones.
7. **The choice (2026-12-22).** None of the three pairs for Colours was liked ("too cartoonish"), so P1.2 and P1.3 were drawn as drafts on the canvas and not committed. Round 2 gave: `words-and-tones.ts` and `money-flow.ts` for Colours (one of them shows how words look), `business.ts` (a dashboard) for Business presentation, `explainer.ts` (the tea flask). Kept in reserve, on `/lab/samples` only: `spares/day-rings.ts`, `big-number.ts`, `launch-plan.ts`.
8. **Words may stand in a drawing** when they lie on a coloured tile (`business.ts`): a test holds the light words to a contrast of 3 on the tile in every theme (`drawingContrast` skips words on a shape).

## Review
<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->
