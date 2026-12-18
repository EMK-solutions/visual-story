# P4 — Layout in the browser

Master plan: [master-plan.md](./master-plan.md) · Status: in progress

## Context

P4 makes the player lay stories with areas out **in the browser**, with the browser measurer of P3, so what is drawn uses real text sizes. After P4:

- the player's *Frame areas* stories (the twelve hand-written v3 answers) and the gallery's v3 versions (the hand versions and the ten model drafts, in the *Play* view) are assembled again in the browser from their spec v3 answer with `assembleFreeStory(answer, segments, id, { measurer, font })`, once the project font's faces are loaded;
- a switch under the stage, *Layout: Stored | Measured here*, picks the stored layout (made on the server with the estimate) or the one made here; the stage, the storyline strip, the key-frame rail and the inspector all draw the chosen one;
- a **drift check** in the inspector (*How this frame was made* → *Text fit*) compares each drawn text with its box on the current key frame (overflow, slack), for the stored and the measured layout;
- a check page `/lab/drift` runs the drift check on every key still of the twelve stories in both layouts and prints a Markdown report; its numbers go into this file (P4.5).

Decision record: [ADR-009](../../../../technical-architecture/adr-009-text-measure-and-fonts.md) (point 2: browser first; consequence: "the player can show both, and a drift check lists texts whose box and drawn size differ"). Module doc: [text-and-fonts.md](../../text-and-fonts.md).

Rules to follow (link, not copy):

- [root AGENTS.md](../../../../../AGENTS.md): coding standards (no `any`, immutable updates, files under 800 lines, functions under 50, no `console.log`), security (validate input with Zod at the route), testing, git, *Before you finish*;
- [packages/story-core/AGENTS.md](../../../../../packages/story-core/AGENTS.md): P4 does not change story-core;
- `apps/story`: the `@/` alias for `src/`; tests are `src/**/*.test.ts` (Vitest, `environment: 'node'`, no `.tsx` test files: render with `createElement`; `renderToStaticMarkup` in node, `render`/`renderHook` from `@testing-library/react` under `// @vitest-environment jsdom`). `user-event` is not installed: use `fireEvent`. Hooks and client components start with `'use client'`. `story-viewer-font.test.ts` is the pattern for viewer tests (stub `ResizeObserver`), `use-text-measurer.test.ts` for a fake `FontSet`, `canvas-measurer.test.ts` for `vi.stubGlobal('OffscreenCanvas', …)`.

What earlier phases left:

- P1: the stage draws in `fontStack(fontOf(project.theme))`; the inspector's font picker (`FontPicker`, state `fontId` in `StoryViewer`, session only) redraws in another catalogue font through `withFont`.
- P2: `assembleFreeStory(answer, segments, id, { measurer, font })` measures layout and checks with `measurer` in `font`; `font` also sets `theme.font` (palette kept). Composites (stats, cards, groups, lists), styled-text sizes and diagrams stay on the estimate until P5.
- P3: `useTextMeasurer(fontId, sample, { fonts })` returns `estimateMeasurer` (that very object) on the server, on the first client render and until the faces of every weight the stage draws are loaded for the characters of `sample`; then a canvas measurer whose identity changes only after another load settles. Accuracy (Chromium 156): Inter, all styles, max 0.715% (the bold weight 750 is the widest gap: canvas wider than the DOM), mean 0.018%; no wrap mismatch. `lineWidth` rounds up, so a measured box is never narrower than the drawn words by more than that error.

What the stored projects are (checked 2026-12-18):

- **The twelve hand stories**: `apps/story/frame-areas/<id>.project.json` (imported by `frame-area-demos.ts`, shown by `DEMO_STORIES[id]` in the player) is exactly `assembleFreeStory(answer, freeSegments(words), id)` with the estimate (`frame-areas.test.ts`: "compiles … to the project file the player shows"; "assembles the same project with the estimate passed in"). The answers are `frame-areas/<id>.answer.json`, 2.9 to 54 KB each (about 150 KB together); `compileFrameAreaStory` in `lib/server/frame-areas.ts` reads them.
- **The ten drafts**: `frame-areas/drafts/<id>.<sol|opus>.answer.json`; their projects are gallery versions (`gallery/<pattern>/v3-<key>-<model>.project.json`, story id `v3-story`), equal to `checkV3Answer(text, segments, 'v3-story', …)` = `assembleFreeStory` plus icon faults (`v3-story.test.ts`, N9). They are not in the player; the gallery shows them. `GET /api/gallery/version` already answers `source: { kind: 'v3', answer }` for every `v3-…` version (`versionSource` → `v3AnswerPath`), hand or draft.
- **Segments and id are in the stored project**: `assembleFreeProject` writes `speech.segments` as exactly `{ id, text }` of the segments passed in, and `story.id` as the id passed in; nothing else of the assembly depends on the words. No v3 project has a `voice`, a `theme`, or a segment `durationSeconds`. So the browser needs only the answer.

A measurement made while planning (Node, a fake measurer 0.5 × the font size per character against the estimate): text boxes change only in three stories (`fa-launch-review` 9 of 19 texts over its key snapshots, `fa-genetics` 4 of 16, `fa-keep-goal` 4 of 15), all of them the names of compact panels (`<panel>--name`); the other nine keep every text box, because areas size most text boxes from the area, not from the words. Assembly took 3 to 25 ms per story (planning board the slowest). So P4's main value is the drift check: it lists the texts the box does not fit, in both layouts, for P6 (overflow policy) to act on.

## Design

### D1. How the answer reaches the browser

- **Player** (the twelve hand stories): a route `GET /api/frame-areas?id=<fa-id>` answers `{ answer }`, the parsed `frame-areas/<id>.answer.json`, read through a new `readFrameAreaAnswer(id)` in `lib/server/frame-areas.ts` (also used by `compileFrameAreaStory`). One story per request, when it is selected: 3 to 54 KB. Not bundled: the answers would add about 150 KB to every page that imports `frame-area-demos.ts` (player, lab, measure page), and the words files are Markdown. Not `devOnly()`: the player at `/` uses it as it uses `/api/use-cases/v2/[id]`; it reads only the twelve fixed files (the id is checked against `FRAME_AREA_IDS` with Zod, so no path comes from the request).
- **Gallery** (hand versions and drafts): no change on the server. `VersionBlock`'s *Play* view passes `source.answer` to the viewer when `source.kind === 'v3'`.
- **Segments and id** come from the stored project (Context), so neither route sends them.
- **Which stories qualify**: a viewer given an answer whose stored project has no `voice` and no segment with `durationSeconds` (`layoutSourceOf`, D2). Mixed-mode answers (`source.kind === 'mixed'`) are never passed: they are not assembled by `assembleFreeStory`.

```ts
// apps/story/src/lib/server/frame-areas.ts (added)
/** The parsed `frame-areas/<id>.answer.json`. Rejects when the file is missing or not JSON. */
export async function readFrameAreaAnswer(id: FrameAreaId, root?: string): Promise<unknown>;

// apps/story/src/components/frame-area-demos.ts (added)
export const isFrameAreaId = (id: string): id is FrameAreaId => (FRAME_AREA_IDS as readonly string[]).includes(id);

// apps/story/src/app/api/frame-areas/route.ts
/** GET `?id=<fa-id>`: `{ answer }`, the hand-written v3 answer of a Frame areas story; 404 `{ error }` for another id; 500 `{ error }` when it cannot be read. */
export async function GET(request: NextRequest): Promise<NextResponse>;

// apps/story/src/components/use-frame-area-answer.ts
'use client';
export type FrameAreaAnswer = { status: 'none' } | { status: 'loading' } | { status: 'ready'; answer: unknown } | { status: 'failed' };
/** The v3 answer of a Frame areas story from `/api/frame-areas`; `none` for null or another id (no request). */
export function useFrameAreaAnswer(id: string | null): FrameAreaAnswer;
```

Route details: `const query = z.object({ id: z.enum(FRAME_AREA_IDS) })`; `query.safeParse({ id: request.nextUrl.searchParams.get('id') })`; failure → 404 `{ error: 'No such frame-area story' }`; `readFrameAreaAnswer` rejects → 500 `{ error: 'The answer could not be read.' }`; else 200 `{ answer }`.

Hook details: state `{ id: string | null; answer: FrameAreaAnswer }`, initially `{ id: null, answer: { status: 'none' } }`. Effect on `[id]`: when `id` is null or not `isFrameAreaId(id)`, `setHeld({ id, answer: none })` and stop; else `setHeld({ id, answer: loading })`, ``fetch(`/api/frame-areas?id=${encodeURIComponent(id)}`)``; a response that is not `ok`, a body without an `answer` key, or a rejection → `failed`; else `ready`. A `live` flag set false in the cleanup drops answers of an earlier id. The hook returns `held.id === id ? held.answer : (id !== null && isFrameAreaId(id) ? { status: 'loading' } : { status: 'none' })`, so a new id never shows the previous story's answer for one render.

### D2. The measured layout (pure: `apps/story/src/lib/measure/measured-layout.ts`)

```ts
import type { FontId, FreeSegment, Project, TextMeasurer } from '@visual-flow/story-core';

/** What the browser lays out again: the answer, and the segments and id the stored project was assembled with. */
export interface LayoutSource {
  answer: unknown;
  segments: FreeSegment[];
  id: string;
}

/** Text boxes that differ between two layouts of one story, over its key snapshots. `ids`: `<snapshotId>/<elementId>`, in snapshot then element order. */
export interface TextBoxChanges {
  texts: number;
  changed: number;
  ids: string[];
}

export type MeasuredLayout =
  /** No answer: nothing to lay out here. */
  | { status: 'none' }
  /** The font's faces are loading: the estimate would only repeat the stored layout. */
  | { status: 'waiting'; font: FontId }
  /** Laid out here; `faults` are the checks of `assembleFreeStory`, shown, never blocking. */
  | { status: 'ready'; font: FontId; project: Project; faults: string[]; boxes: TextBoxChanges; ms: number }
  /** The answer did not assemble here; the stored layout is drawn. */
  | { status: 'failed'; font: FontId; faults: string[]; ms: number };

/** Least change of a text box's x, y, width or height (design px) that counts as changed. */
export const BOX_CHANGE = 0.5;

/** The source of a stored project and its answer; null without an answer, or when the project has a voice or timed segments (the assembly would not recreate them). */
export function layoutSourceOf(stored: Project, answer: unknown): LayoutSource | null;
/** Every string value inside `value` (arrays and object values, depth first, not keys), joined by one space: the sample whose scripts the font must load. */
export function answerText(value: unknown): string;
/** Text and lane boxes of `before`'s key snapshots compared with the same snapshot of `after` (world boxes). */
export function textBoxChanges(before: Project, after: Project): TextBoxChanges;
/** `assembleFreeStory(source.answer, source.segments, source.id, { measurer, font })`, timed, its text boxes compared with `stored`; a throw is a failed layout. */
export function assembleMeasured(source: LayoutSource, stored: Project, measurer: TextMeasurer, font: FontId): Exclude<MeasuredLayout, { status: 'none' | 'waiting' }>;
```

Details:

- `layoutSourceOf`: `answer === undefined || answer === null` → null; `stored.voice !== undefined` → null; `stored.speech.segments.some((segment) => segment.durationSeconds !== undefined)` → null; else `{ answer, segments: stored.speech.segments.map(({ id, text }) => ({ id, text })), id: stored.story.id }`.
- `answerText`: a string → itself; an array → its items; a plain object → its values (`Object.values`, insertion order); numbers, booleans, null → nothing. Non-empty parts joined by `' '`.
- `textBoxChanges`: the texts are the elements of `before.story.elements` whose `content.kind` is `text` or `lane`. For each snapshot of `before` in order with `(kind ?? 'key') === 'key'`: `a = resolveWorldStates(before.story.elements, snapshot.states)`; the snapshot of `after` with the same id (none: every text of `a` counts as changed); `b = resolveWorldStates(after.story.elements, other.states)`. Each text element with a state in `a` counts once in `texts`; it is changed when `b` has no state for it or any of `x`, `y`, `width`, `height` differs by `>= BOX_CHANGE`.
- `assembleMeasured`: `started = performance.now()`; `try { result = assembleFreeStory(…) } catch (error) { return { status: 'failed', font, faults: [`The layout could not be made here: ${error instanceof Error ? error.message : String(error)}`], ms } }`; `ms = performance.now() - started` (assembly only); `result.project === null` → `{ status: 'failed', font, faults: result.faults, ms }`; else `{ status: 'ready', font, project: result.project, faults: result.faults, boxes: textBoxChanges(stored, result.project), ms }`.
- Guarantee reused: with `estimateMeasurer` and `'inter'`, `assembleMeasured` of every hand story and every draft gives its stored project plus `theme: { palette: {}, font: 'inter' }`, no faults, `boxes.changed` 0 (tested, P4.1).

### D3. The hook (`apps/story/src/lib/measure/use-measured-project.ts`)

```ts
'use client';
/**
 * The stored project laid out again here, in `font`, with the browser measurer: `none` without a source, `waiting`
 * on the server, on the first render and until the faces are loaded, then the assembly, once per measurer, source and
 * font (memoised). It never assembles with the estimate: that is the stored layout already.
 */
export function useMeasuredProject(stored: Project, source: LayoutSource | null, font: FontId, options?: TextMeasurerOptions): MeasuredLayout;
```

1. `sample = useMemo(() => (source === null ? '' : answerText(source.answer)), [source])`.
2. `measurer = useTextMeasurer(font, sample, source === null ? { fonts: null } : options)`: without a source no font is checked or loaded.
3. `return useMemo(() => source === null ? NONE : measurer === estimateMeasurer ? { status: 'waiting', font } : assembleMeasured(source, stored, measurer, font), [stored, source, measurer, font])`, `NONE` a frozen `{ status: 'none' }`.

So the assembly runs in the render after the faces load (and again after a font change in the picker, or a later load), never on the server and never on the first client render: the server markup and the first client render both draw the stored project (no hydration mismatch). Cost: one `assembleFreeStory` per change, 3 to 25 ms in Node (Context); P4.5 records the browser's.

### D4. The viewer: shown layout and switch

```ts
// apps/story/src/components/use-layout-choice.ts
'use client';
export type LayoutChoice = 'stored' | 'measured';
export interface LayoutState {
  /** An answer can be laid out here: the switch is shown. */
  hasSource: boolean;
  /** What the viewer asked for; `measured` by default, for this viewer only. */
  choice: LayoutChoice;
  /** What is drawn: `measured` only when chosen and ready. */
  shown: LayoutChoice;
  measured: MeasuredLayout;
  /** The project of the shown layout, before the voice and font choices. */
  base: Project;
  /** The project a choice would draw now. */
  baseFor(choice: LayoutChoice): Project;
  setChoice(choice: LayoutChoice): void;
}
export function useLayoutChoice(project: Project, answer: unknown, font: FontId): LayoutState;
```

`source = useMemo(() => layoutSourceOf(project, answer), [project, answer])`; `measured = useMeasuredProject(project, source, font)`; `[choice, setChoice] = useState<LayoutChoice>('measured')`; `baseFor(next) = next === 'measured' && measured.status === 'ready' ? measured.project : project`; `shown = baseFor(choice) === project ? 'stored' : 'measured'`; `base = baseFor(choice)`; `hasSource = source !== null`.

`StoryViewer` (change):

- new prop `layoutAnswer?: unknown`: "The spec v3 answer the stored project was assembled from: the story is laid out again here with the browser measurer, and a switch picks the layout."
- `shownFont: FontId = fontId ?? fontOf(project.theme).id`; `const layout = useLayoutChoice(project, layoutAnswer, shownFont)`;
- `played = useMemo(() => withFont(isOnVoice ? layout.base : withoutVoice(layout.base), fontId), [layout.base, isOnVoice, fontId])`. Everything that reads `played` (stage, captions, strip, outline, rail, inspector) follows the shown layout. `fontChoice`, `useMapOutlines`, menus and `directedMove` keep reading `project` (the v3 stories have no menus; maps are the same in both).
- `changeLayout(next)`: when `next !== layout.choice`, `other = storylineOutline(isOnVoice ? layout.baseFor(next) : withoutVoice(layout.baseFor(next)))`; `pauseAt(timeInOther(outline, other, timeSeconds, playAll))`; `layout.setChoice(next)`. (Beat ids are the same in both layouts, so the viewer stays on the same picture.) When `measured` becomes ready by itself, the time is kept.
- In `ViewerControls`' children, after the sound switch: `{layout.hasSource ? <LayoutSwitch choice={layout.choice} measured={layout.measured} onChange={changeLayout} /> : null}`.
- The choice is state of the viewer: a new story (the viewer is keyed per project) starts on *Measured here* again; nothing is saved.

```ts
// apps/story/src/components/LayoutSwitch.tsx
export interface LayoutSwitchProps {
  choice: LayoutChoice;
  /** Never `none` here (the switch is shown only with a source). */
  measured: MeasuredLayout;
  onChange: (choice: LayoutChoice) => void;
}
export function LayoutSwitch(props: LayoutSwitchProps): JSX.Element;
```

Markup: `<div className="flex flex-wrap items-center gap-2 text-sm">`, holding:

1. `<div role="group" aria-label="Layout" data-shown={shown} className="flex rounded-md bg-white p-0.5">` with a `<span className="px-2 text-slate-500">Layout</span>` and two buttons as in `TimingSwitch` (same classes): `Stored` (value `stored`) and `Measured here` (value `measured`). `aria-pressed` = `pressed === value`, `pressed = measured.status === 'failed' ? 'stored' : choice`. `Measured here` is `disabled` when `measured.status === 'failed'`. `shown` = `choice === 'measured' && measured.status === 'ready' ? 'measured' : 'stored'`.
2. `<span data-testid="layout-status" className="text-slate-600">` with, by `measured.status` (`label = FONT_CATALOGUE[measured.font].label`):
   - `waiting`: `Measuring in ${label}…`
   - `ready`: `Measured here in ${label}: ${changed} of ${texts} text boxes differ, ${ms.toFixed(1)} ms` and, when `faults.length > 0`, `, ${n} ${n === 1 ? 'check' : 'checks'}`
   - `failed`: `Not laid out here (${n} ${n === 1 ? 'fault' : 'faults'}); stored shown`
3. When `measured.status` is `ready` or `failed` and has faults: `<details data-testid="layout-faults"><summary className="cursor-pointer">Checks of the layout made here</summary><ul className="ml-4 list-disc">` one `<li>` per fault `</ul></details>`.

Callers:

- `Player`: `answer = useFrameAreaAnswer(current.version === 'v1' ? fixtureId : null)`; `v3Answer = answer.status === 'ready' ? answer.answer : undefined`; the frames' source becomes `current.version === 'v2' ? <as today> : v3Answer !== undefined ? { kind: 'v3', answer: v3Answer } : isSpecCase(fixtureId) ? <as today> : null` (the inspector now names the areas of the Frame areas stories, as the gallery does); `useMemo` deps get `v3Answer`; `<StoryViewer … layoutAnswer={v3Answer} />`.
- `VersionBlock`'s `Played`: `<StoryViewer project={project} frames={frames} layoutAnswer={source?.kind === 'v3' ? source.answer : undefined} />`.
- `LabStage`, `KeyStills`, `StillLightbox`, `JudgeStill`, `/review/frames`: unchanged (stored layout).

### D5. The drift check

**What is compared.** For each text drawn on the current key frame (an element whose content is `text`, any style, or `lane`), the words as the browser drew them against the room its box gives them, in design pixels:

- **room**: the content box of the text's parent (the `article` of the element, or a lane's inset `div`): `clientWidth − paddingLeft − paddingRight`, `clientHeight − paddingTop − paddingBottom` (layout pixels are design pixels: the stage's `scale` and the camera are transforms);
- **words**: the client rects of a `Range` over the text's span (one or more per line), divided by the drawn scale (`article.getBoundingClientRect().width / article.offsetWidth`), relative to the room's top left; grouped into lines;
- **clipped**: what the browser hides: `max(span.scrollWidth − span.clientWidth, article.scrollWidth − article.clientWidth, 0)` and the same for heights (layout pixels; P1's D7 rule), which catches a one-line title cut with "…" even where the rects are cut too.

*Changed in P5.4* ([P5-composites.md](./P5-composites.md), *Preview notes*): scroll overflow of the span, or of an element up to its article, counts only on an axis where that element's computed `overflow-x` / `overflow-y` clips (not `visible`); where nothing clips, a text overflows by how far its drawn lines reach past the article's own box (border box), no longer past the room. The tolerance stays 1 px. The rule below is P4's.

**Finding the text.** `SlotFace` marks the outer span of each text with `data-text-kind`: `statement`, `title`, `caption`, `body` or `lane` (the kind it draws; a bare list point drawn as a caption is `caption`). The reader takes, under the viewer's main stage, every `article[data-element-id]` that holds a `[data-text-kind]`, whose computed `opacity` is above 0.01 and whose rect meets the stage frame's rect. Shape labels, chips, stats and card parts are not read (not on the measurer until P5).

```ts
// apps/story/src/lib/measure/drift.ts (pure)
export type DriftKind = 'statement' | 'title' | 'caption' | 'body' | 'lane';
export interface TextRect { left: number; top: number; width: number; height: number }
export interface DrawnText {
  elementId: string;
  kind: DriftKind;
  /** The words as drawn, white space collapsed. */
  text: string;
  /** The element's box (the unrounded computed width and height of its article), design px. */
  box: { width: number; height: number };
  /** The room the words have, design px. */
  room: { width: number; height: number };
  /** The rects of the words, design px, relative to the room's top left. */
  rects: readonly TextRect[];
  /** CSS line height of the words, design px. */
  lineHeight: number;
  /** What the browser clips (scroll minus client), design px. */
  clipped: { x: number; y: number };
}
export interface DrawnLine { left: number; right: number; top: number; bottom: number }
export interface TextDrift {
  elementId: string;
  kind: DriftKind;
  text: string;
  box: { width: number; height: number };
  room: { width: number; height: number };
  lines: number;
  /** The widest line. */
  wordsWidth: number;
  /** From the top of the first line to the bottom of the last. */
  wordsHeight: number;
  /** How far the words reach past the room, both sides together, or what is clipped, whichever is larger. */
  overflowX: number;
  overflowY: number;
  /** Room left beside the widest line; 0 when it overflows. */
  slack: number;
  fit: 'overflow' | 'fits';
}
export interface DriftSummary { texts: number; overflowing: number; maxOverflow: number; meanSlack: number }

/** Overflow up to this (design px) still fits: sub-pixel layout and the canvas error (P3: under 1%). */
export const DRIFT_TOLERANCE = 1;

/** Rects grouped into drawn lines: rects with width or height 0 are left out; a rect joins the line whose vertical middle is within half `lineHeight` of its own; each line spans its rects. Lines top to bottom. */
export function drawnLines(rects: readonly TextRect[], lineHeight: number): DrawnLine[];
export function textDrift(drawn: DrawnText): TextDrift;
/** `texts`, how many overflow, the largest `max(overflowX, overflowY)`, the mean slack of those that fit (0 when none). */
export function driftSummary(drifts: readonly TextDrift[]): DriftSummary;
/** Overflowing first (largest `max(overflowX, overflowY)` first), then the rest by slack, largest first; ties keep their order. */
export function sortDrifts(drifts: readonly TextDrift[]): TextDrift[];
```

`textDrift` (P4's rule; the spill is measured against the article's box since P5.4, see above): `lines = drawnLines(rects, lineHeight)`; `wordsWidth = max(right − left)` (0 without lines); `wordsHeight = last.bottom − first.top` (0 without lines); `spillX = max(0, −min(left)) + max(0, max(right) − room.width)`; `spillY = max(0, −first.top) + max(0, last.bottom − room.height)` (both 0 without lines); `overflowX = max(spillX, clipped.x)`, `overflowY = max(spillY, clipped.y)`; `slack = max(0, room.width − wordsWidth)` when `overflowX <= DRIFT_TOLERANCE`, else 0; `fit = max(overflowX, overflowY) > DRIFT_TOLERANCE ? 'overflow' : 'fits'`. Values are not rounded.

```ts
// apps/story/src/lib/measure/drift-dom.ts (browser only; not unit-tested for numbers: jsdom has no layout)
/** Every text drawn on the stage under `root` (D5 *Finding the text*), read as `DrawnText`. An article with `offsetWidth` or `offsetHeight` 0 is left out. */
export function readDrawnTexts(root: ParentNode): DrawnText[];
/** `document.fonts.ready` when there is a font set, then two animation frames (each: `requestAnimationFrame` or 50 ms, whichever first, as P3's `dom-measure.ts`). */
export function afterPaint(): Promise<void>;
/** `afterPaint()`, then `readDrawnTexts(root).map(textDrift)`. */
export function checkTextFit(root: ParentNode): Promise<TextDrift[]>;
```

`readDrawnTexts` per article: `span = article.querySelector('[data-text-kind]')`; `parent = span.parentElement`; x and y scales apart (`rect.width / offsetWidth`, `rect.height / offsetHeight`; changed in P4.fix, which also reads the box and the room from the unrounded computed sizes); `origin` = `parent.getBoundingClientRect()` plus its left and top padding times `scale`; rects = `range.getClientRects()` (a `Range` with `selectNodeContents(span)`) mapped to `{ left: (r.left − origin.left) / scale, top: (r.top − origin.top) / scale, width: r.width / scale, height: r.height / scale }`; `lineHeight` = `parseFloat(getComputedStyle(span).lineHeight)`, or `fontSize × 1.2` when that is `NaN` (`normal`); `text` = `collapseSpaces(span.textContent ?? '')` (from `canvas-measurer.ts`); `kind` from `span.dataset.textKind` (another value: the article is left out).

**Where it runs.** In the inspector, on demand: a button *Check text fit* reads the main stage of this viewer (`StoryViewer` wraps `<Stage>` in `<div ref={stageRoot} className="contents" data-testid="viewer-stage">`, so the rail's small stages are never read). It is enabled while the story is paused. Results are kept per layout, key frame and font, so after switching the layout and checking again the inspector shows both.

```ts
// apps/story/src/components/use-text-fit.ts
'use client';
export interface TextFitAt { layout: LayoutChoice; snapshotId: string | null; font: FontId }
export interface TextFitState {
  /** The last check of this key frame in the shown layout and font; null: not checked. */
  current: readonly TextDrift[] | null;
  /** The last check of this key frame in the other layout, same font; null: none. */
  other: readonly TextDrift[] | null;
  isChecking: boolean;
  error: string | null;
  check: () => void;
}
export function useTextFit(root: RefObject<HTMLElement | null>, at: TextFitAt, read?: (root: ParentNode) => Promise<TextDrift[]>): TextFitState;
```

Key `` `${layout}|${snapshotId}|${font}` ``; results in a state `Record<string, readonly TextDrift[]>`. `check()`: nothing when `root.current` or `at.snapshotId` is null, or while checking; else `isChecking` true, `error` null, `read(root.current)` (default `checkTextFit`); on resolve the result is stored under the key of the moment `check` was called; on reject `error` = the message; either way `isChecking` false. A ref set false on unmount stops state updates after it.

```ts
// apps/story/src/components/TextFitPart.tsx
export interface TextFitView extends TextFitState {
  layout: LayoutChoice;
  /** A measured layout exists, so both layouts are listed. */
  hasMeasured: boolean;
  /** Paused: the check may run. */
  canCheck: boolean;
}
export function TextFitPart(props: TextFitView): JSX.Element;
```

Markup: `<section data-testid="text-fit" className="text-slate-700">`: a line `<span className="font-medium">Text fit:</span>` and a button `Check text fit` (`Checking…` while checking; disabled when `!canCheck || isChecking`); `error` in a `<p role="alert">`; then one summary line per layout (`data-testid="text-fit-summary"`), the shown one first, the other only when `hasMeasured`: `${name}: ${texts} texts, ${overflowing} overflow (max ${maxOverflow.toFixed(1)} px), mean slack ${meanSlack.toFixed(1)} px`, or `${name}: not checked yet`, with `name` `Stored` or `Measured here`. Then, when `current` is not null and not empty, a `<table data-testid="text-fit-table">` of `sortDrifts(current)`: columns *Element*, *Kind*, *Words / room (px)* (`${wordsWidth.toFixed(1)} / ${room.width.toFixed(1)}`), *Overflow (px)* (`+${overflowX.toFixed(1)} → / +${overflowY.toFixed(1)} ↓` when `fit` is `overflow`, else empty), *Slack (px)* (`slack.toFixed(1)`), *Text* (first 40 characters, `…` after when longer). Overflow rows get `className="text-red-700"`.

`FrameInspector` gets `fit?: TextFitView` and renders `{fit ? <TextFitPart {...fit} /> : null}` after `AreasPart`. `StoryViewer` passes `fit={{ ...useTextFit(stageRoot, { layout: layout.shown, snapshotId: keyStops[currentKey]?.snapshotId ?? null, font: shownFont }), layout: layout.shown, hasMeasured: layout.hasSource, canCheck: !playing }}` (the hook is called at the top of `StoryViewer`, its value spread here).

The check is not hidden in production builds: it lives in the inspector, itself a developer's view, and only reads the page.

### D6. The drift check page (`/lab/drift`)

A dev page like `/lab/measure`: not in the site bar. For the twelve hand stories, one at a time, it draws every key still in the stored and the measured layout, runs the drift check on each, and prints a Markdown report.

```ts
// apps/story/src/lib/key-stills.ts (pure; KeyStills uses it too)
import type { Still } from '@/components/lab/gallery/StillLightbox';
/** The key snapshots of a story as stills: `${scene}.${frame} ${title}`, at their stop time. */
export function keyStillsOf(project: Project): Still[];

// apps/story/src/components/lab/drift/drift-report.ts (pure)
export interface StillDrift { label: string; stored: readonly TextDrift[]; measured: readonly TextDrift[] | null }
export interface StoryDrift {
  id: FrameAreaId;
  label: string;
  /** What the browser assembly gave; `none`: the answer could not be loaded. */
  layout: 'ready' | 'failed' | 'none';
  ms: number | null;
  checks: number;
  boxes: TextBoxChanges | null;
  stills: readonly StillDrift[];
}
/** The drift of all stills of a story, per layout; `measured` null when no still has a measured check. */
export function storySummary(story: StoryDrift): { stored: DriftSummary; measured: DriftSummary | null };
export function markdownDriftReport(font: FontId, stories: readonly StoryDrift[]): string;
```

`keyStillsOf` is the body of `KeyStills`' `useMemo` today (`storylineOutline(project).scenes.flatMap(…keySnapshotGroups…)`), moved.

`storySummary`: `driftSummary` over the drifts of every still (stored; measured over the stills whose `measured` is not null).

Report format (numbers: px and ms with one decimal; `—` for a missing value):

```
Font: <label>

| Story | Stills | Texts | Boxes changed | Assembly ms | Checks | Stored: overflow | Stored: max px | Measured: overflow | Measured: max px | Stored: mean slack | Measured: mean slack |
|---|---|---|---|---|---|---|---|---|---|---|---|
| <label> | <stills> | <stored texts> | <changed> of <texts> | <ms> | <checks> | … |
| All | <sum> | <sum> | <sum> of <sum> | <max> | <sum> | <sum> | <max> | <sum> | <max> | <mean over all fitting texts> | <same> |

### Overflowing texts

| Story | Still | Layout | Element | Kind | Overflow px (→ / ↓) | Text |
|---|---|---|---|---|---|---|
(every overflowing text, story order, still order, stored before measured; `none` when there is none)
```

Components (`apps/story/src/components/lab/drift/`):

- `DriftCheck.tsx` (`'use client'`): state `font` (`'inter'`), `run: { queue: FrameAreaId[]; stories: StoryDrift[] } | null`, `error`. Controls: a select *Font* (the twelve, `FONT_IDS` order, labels) and a button *Run* (`run = { queue: [...FRAME_AREA_IDS], stories: [] }`, disabled while a queue is not empty). `<p data-testid="drift-status">`: `Checking <label of the story>…`, `Done`, `Error: <message>` or `Not run yet`. Once a run has stories: `<pre data-testid="drift-report">{markdownDriftReport(font, run.stories)}</pre>`. Below, the head of the queue: `<DriftStory key={head} id={head} font={font} onDone={…} onError={…} />`; `onDone` takes the head off the queue and adds its `StoryDrift`; `onError` sets `error` and empties the queue.
- `DriftStory.tsx` (`'use client'`): `stored = frameAreaStory(id)` (memo); `answer = useFrameAreaAnswer(id)`; `source = layoutSourceOf(stored, answer.status === 'ready' ? answer.answer : undefined)` (memo); `measured = useMeasuredProject(stored, source, font)`; `stills = keyStillsOf(stored)`. It draws, in a `div` ref, per still `i` two `<div data-still={i} data-layout="stored|measured" className="storyboard-still w-[640px] [&_.stage-frame]:!w-full">` with `<Stage project={withFont(<that layout's project>, font)} timeSeconds={still.time} wholeText />` (the measured one only when `measured.status === 'ready'`). When settled (`answer.status` is `ready`, `failed` or `none`, and `measured.status` is not `waiting`), an effect runs once: `afterPaint()`, then per still `readDrawnTexts` of each wrapper `.map(textDrift)`, and calls `onDone({ id, label: FRAME_AREA_STORIES[id].label, layout: measured.status === 'ready' || measured.status === 'failed' ? measured.status : 'none', ms, checks: faults length (0 for none), boxes, stills })`; a throw calls `onError`.
- `apps/story/src/app/lab/drift/page.tsx`: `export default function DriftRoute()` returning `<DriftCheck />`, doc comment: "Text drift: every key still of the twelve v3 reference stories drawn in the stored and the measured layout, each drawn text compared with its box (TM P4)."

## Steps

### [x] P4.1 The answer in the browser, and the measured layout

- Files:
  - `apps/story/src/lib/server/frame-areas.ts` (change): `readFrameAreaAnswer(id, root = process.cwd())` (D1); `compileFrameAreaStory` reads its answer through it. Nothing else changes.
  - `apps/story/src/components/frame-area-demos.ts` (change): export `isFrameAreaId` (D1).
  - `apps/story/src/app/api/frame-areas/route.ts` (create): `GET` (D1).
  - `apps/story/src/components/use-frame-area-answer.ts` (create): D1's hook. Under 60 lines.
  - `apps/story/src/lib/measure/measured-layout.ts` (create): D2, with `assembleMeasured(source, stored, measurer, font)`. Under 120 lines.
  - `apps/story/src/lib/measure/use-measured-project.ts` (create): D3. Under 50 lines.
- Tests:
  - `apps/story/src/lib/server/__tests__/frame-areas.test.ts` (change): `readFrameAreaAnswer('fa-agenda')` equals `JSON.parse` of the file; rejects for a `root` without the file (a temp dir from `os.tmpdir()`). Every other case passes unchanged.
  - `apps/story/src/app/api/frame-areas/__tests__/route.test.ts` (create, node; `GET(new NextRequest('http://localhost/api/frame-areas?id=…'))`): `fa-agenda` → 200 and `answer` equal to the file; `fa-nope` → 404 `{ error: 'No such frame-area story' }`; no `id` → 404; `../fa-agenda` → 404; read failure → 500 `{ error: 'The answer could not be read.' }` (`vi.mock('@/lib/server/frame-areas', async (original) => ({ ...(await original()), readFrameAreaAnswer: vi.fn() }))` with `mockRejectedValueOnce`, in its own `describe` with `vi.mocked(...).mockImplementation` back to the real one, or in a second test file `route-failure.test.ts` if the mock cannot be scoped).
  - `apps/story/src/components/__tests__/use-frame-area-answer.test.ts` (create, jsdom, `vi.stubGlobal('fetch', …)`): `null` and `kl5-14-bullets-agenda` → `none`, `fetch` not called; `fa-agenda` → `loading` on the first render, `fetch` called once with `/api/frame-areas?id=fa-agenda`, then `ready` with the body's `answer`; a 404 response → `failed`; a body without `answer` → `failed`; a rejected fetch → `failed`; `rerender` from `fa-agenda` (ready) to `fa-org-chart` → `loading` in that very render (not the agenda's answer), and a late response for `fa-agenda` resolved after the change does not replace the org chart's.
  - `apps/story/src/lib/measure/__tests__/measured-layout.test.ts` (create, node):
    - `layoutSourceOf(frameAreaStory('fa-agenda'), answer)` → segments equal to `project.speech.segments` (only `id` and `text`), `id` `'fa-agenda'`, `answer` the same object (`toBe`); `undefined` and `null` answers → null; `voiceDemo('voice-clean-read')` with any answer → null; a project whose first segment has `durationSeconds: 2` → null;
    - `answerText({ a: 'x', b: [1, 'y', { c: 'z' }], d: null, e: true })` → `'x y z'`; keys are not included (`{ Ж: 'a' }` → `'a'`); `answerText('w')` → `'w'`; `answerText(null)` → `''`;
    - `textBoxChanges(p, p)` → `changed` 0, `texts` > 0 (fa-launch-review); a copy with one text's `width` + 0.4 in one key snapshot → 0; + 0.5 → 1 and `ids` `['<snapshot>/<element>']`; a non-text element moved by 10 → 0; an interim snapshot changed → 0; a key snapshot missing in `after` → all its texts changed;
    - with a fake measurer (`id: 'fake'`; `lineWidth = Math.ceil(collapsed.length * style.size * 0.5 + style.room)`, `collapsed` = text with white space collapsed and trimmed; `wrap = wrapText(text, style, maxWidth, (line) => line.length * style.size * 0.5, maxLines)`): `fa-launch-review` → `ready`, `boxes.changed` ≥ 1 and `boxes.ids` contains `p2/audience--name`; `fa-agenda` → `boxes.changed` 0; `project.theme.font` `'lora'` when assembled in Lora;
    - failed: answer `{}` → `failed`, `faults` equal to `assembleFreeStory({}, …).faults` (not empty), `ms` ≥ 0; a measurer whose `lineWidth` throws `Error('boom')` → `failed`, `faults` `['The layout could not be made here: boom']`.
  - `apps/story/src/lib/measure/__tests__/measured-layout-stored.test.ts` (create, node): the browser path reproduces every stored project. For each of `FRAME_AREA_IDS`: `assembleMeasured(layoutSourceOf(frameAreaStory(id), await readFrameAreaAnswer(id)), frameAreaStory(id), estimateMeasurer, 'inter')` → `ready`, `faults` `[]`, `boxes.changed` 0, and `JSON.parse(JSON.stringify(project))` equal to `{ ...raw, theme: { ...(raw.theme ?? { palette: {} }), font: 'inter' } }` with `raw = FRAME_AREA_PROJECTS[id]`. For the ten drafts (the list and file lookup of `v3-story.test.ts`: `v3Words(id).galleryDir`, `v3-<key>-…<model>.project.json`): the same with `raw` the gallery project and the answer read from `frame-areas/drafts/<id>.<key>.answer.json`.
  - `apps/story/src/lib/measure/__tests__/use-measured-project.test.ts` (create, jsdom): a fake `FontSet` as in `use-text-measurer.test.ts`; `vi.stubGlobal('OffscreenCanvas', class { getContext() { return context } })` with `context = { font: '', measureText(text) { return { width: text.length * px(this.font) * 0.5 } } }` (`px` reads `(\d+(?:\.\d+)?)px` from the font string); `vi.unstubAllGlobals()` after each:
    - source null → `{ status: 'none' }`, the fake's `check` and `load` never called;
    - every face loaded: the first render's result is `waiting` (record each render), the last `ready` with a project; a `rerender` with the same props returns the same object (`toBe`);
    - faces loading: `waiting` with `font` `'inter'` until the test resolves the loads (inside `act`), then `ready`;
    - `font` changed to `'lora'` (loaded): `ready` with `project.theme.font` `'lora'`, a new object.
  - `apps/story/src/lib/measure/__tests__/use-measured-project-ssr.test.ts` (create, node): a component rendering `useMeasuredProject(stored, source, 'inter', { fonts: <check always true> }).status` → `renderToStaticMarkup` contains `waiting`; the fake's `check` and `load` were not called.
- Docs:
  - `docs/product-modules/story/text-and-fonts.md`: a section *Layout in the browser* after *The browser measurer*: the answer reaches the browser through `/api/frame-areas` (player) or the gallery's version answer (gallery); segments and id come from the stored project; `layoutSourceOf` (which stories qualify), `assembleMeasured` (timed, a throw is a failed layout, faults shown, never blocking), `useMeasuredProject` (never on the server or the first render, never with the estimate; once per measurer, source and font); the guarantee: with the estimate it gives the stored project. *Code* table: rows for `measured-layout.ts`, `use-measured-project.ts`, `use-frame-area-answer.ts`, `app/api/frame-areas/route.ts`; Tests row: the new files.
  - `AGENTS.md` feature map row *Story text and fonts*: code `apps/story/src/lib/measure/measured-layout.ts`, `use-measured-project.ts` (layout in the browser), `apps/story/src/app/api/frame-areas/` (the hand answers), `components/use-frame-area-answer.ts`; tests the new files.
- Acceptance: `pnpm check` passes; the new tests pass; `frame-areas.test.ts`, `v3-story.test.ts` and every story-core test pass unchanged; `git diff --stat packages/` is empty. By hand: none (P4.2 has the preview).
- Commit: `feat(story): stories with areas laid out in the browser (TM P4.1)`
- Parallel: no

### [x] P4.2 The viewer draws the measured layout, with a switch

- Files:
  - `apps/story/src/components/use-layout-choice.ts` (create): D4. Under 60 lines.
  - `apps/story/src/components/LayoutSwitch.tsx` (create): D4. Under 90 lines.
  - `apps/story/src/components/StoryViewer.tsx` (change): D4 (`layoutAnswer`, `shownFont`, `useLayoutChoice`, `played` from `layout.base`, `changeLayout`, the switch). Stays under 330 lines.
  - `apps/story/src/components/Player.tsx` (change): D4 *Callers*.
  - `apps/story/src/components/lab/gallery/VersionBlock.tsx` (change): D4 *Callers*, one line.
- Tests:
  - `apps/story/src/components/__tests__/layout-switch.test.ts` (create, node, `renderToStaticMarkup`): `waiting` in Inter → status `Measuring in Inter…`, `Measured here` pressed, `data-shown="stored"`; `ready` (`boxes` 4 of 19, `ms` 3.14, no faults) → `Measured here in Inter: 4 of 19 text boxes differ, 3.1 ms`, `data-shown="measured"`, no `layout-faults`; the same with two faults → status ends `, 2 checks` and `layout-faults` lists both; one fault → `, 1 check`; choice `stored` while ready → `Stored` pressed, `data-shown="stored"`; `failed` with one fault → `Not laid out here (1 fault); stored shown`, `Measured here` disabled, `Stored` pressed.
  - `apps/story/src/components/__tests__/story-viewer-layout.test.ts` (create, jsdom; stubs: `ResizeObserver` as in `story-viewer-font.test.ts`, `OffscreenCanvas` with the fake context of P4.1, and `Object.defineProperty(document, 'fonts', { configurable: true, value: <check always true, load resolving> })`, removed in `afterEach`). Project `frameAreaStory('fa-launch-review')`, answer read with `readFile` from `frame-areas/fa-launch-review.answer.json`, `frames: { origins: new Map() }`. `width(id)` = `style.width` of `article[data-element-id="<id>"]` in the first `stage` (the main one):
    - without `layoutAnswer`: no `Layout` group;
    - with it: `Measured here` pressed, `data-shown="measured"`, status starts `Measured here in Inter:`; after clicking the second key frame of the rail (`getAllByRole('listitem')[1]`), `width('audience--name')` differs from the same in a viewer without `layoutAnswer` at the same key frame;
    - click `Stored` → `data-shown="stored"`, `width('audience--name')` equals the stored one, the rail's second item still has `aria-current="true"` (the time stayed on that frame); click `Measured here` → the measured width again;
    - `document.fonts.check` returning false and `load` pending: `data-shown="stored"`, status `Measuring in Inter…`; after resolving the loads (`act`): `measured`;
    - answer `{}`: status `Not laid out here (…)`, `Measured here` disabled, the stored widths;
    - font picker set to `lora`: status `Measured here in Lora:` once loaded.
  - `apps/story/src/components/__tests__/story-viewer-font.test.ts`, `story-viewer-voice.test.ts`, `story-viewer-captions.test.ts`: pass unchanged.
- Docs:
  - `docs/product-modules/story/text-and-fonts.md`: *Layout in the browser*: the switch (*Stored* / *Measured here*, measured by default once ready and the stored layout before; the status line; the checks; a failed layout keeps the stored one; for this viewer only; what follows it: stage, strip, rail, inspector; where it is: the player's Frame areas stories and the gallery's v3 versions in *Play*; not the gallery's stills, the judge's stills or `/review/frames`). *Measurers* table, Browser row, *Used by*: "the player's Frame areas stories and the gallery's v3 versions (*Play*), laid out in the browser (`assembleFreeStory(…, { measurer, font })`); the drift check". *Code* table: `use-layout-choice.ts`, `LayoutSwitch.tsx`; *Font picker* paragraph: a story laid out here is laid out again in the chosen font.
  - `docs/product-modules/story/storyline-playback.md`: a short section *Layout switch* after *Timing from a voice* (two sentences and a link to text-and-fonts.md *Layout in the browser*); its *Code* table's Player row gets `LayoutSwitch.tsx`, `use-layout-choice.ts`.
  - `AGENTS.md` feature map row *Story text and fonts*: code `LayoutSwitch.tsx`, `use-layout-choice.ts` (stored or measured layout); tests `layout-switch.test.ts`, `story-viewer-layout.test.ts`.
- Acceptance: `pnpm check` passes; the new tests pass; no other test changes. Preview before the commit (dev server of this worktree on port 3011: `.claude/launch.json` config `story-3011`, or `pnpm --filter @visual-flow/story exec next dev --port 3011` from `C:\EMK-Dev\VisualStory-text-measure` in the background; a 404 on `/api/frame-areas?id=fa-agenda` means the server is not this worktree's): http://localhost:3011/ → *Frame areas* → *Launch review, v3 by hand*: the switch shows *Measured here* with the status line; switching to *Stored* and back keeps the key frame and changes the boxes of the panel names (frame 2); the rail follows; the font picker set to Lora re-measures (status names Lora). Then `/lab/gallery`, a pattern with a `v3-sol` or `v3-opus` version, *Play*: the switch is there. No console errors from the page. Record the status line of *Monthly planning board* (its ms) in *Preview notes*. Stop the server.
- Commit: `feat(story): stored or measured layout in the player (TM P4.2)`
- Parallel: no

### [x] P4.3 Drift check in the inspector

- Files:
  - `apps/story/src/components/SlotFace.tsx` (change): `data-text-kind` on the outer span of the title/caption branch (`kind`), the body branch (`body`), the statement branch (`statement`) and the lane title's span (`lane`). Nothing else.
  - `apps/story/src/lib/measure/drift.ts` (create): D5 pure part. Under 130 lines.
  - `apps/story/src/lib/measure/drift-dom.ts` (create): D5 DOM part. Under 110 lines.
  - `apps/story/src/components/use-text-fit.ts` (create): D5. Under 70 lines.
  - `apps/story/src/components/TextFitPart.tsx` (create): D5. Under 120 lines.
  - `apps/story/src/components/FrameInspector.tsx` (change): `fit?: TextFitView` (doc comment: "When given, the text fit of this frame: each drawn text against its box"), rendered after `AreasPart`.
  - `apps/story/src/components/StoryViewer.tsx` (change): the `stageRoot` wrapper, `useTextFit`, `fit` passed to `FrameInspector` (D5).
- Tests:
  - `apps/story/src/components/__tests__/slot-face-text.test.ts` (change): `data-text-kind` is `statement` for a text without style, `title`, `caption`, `body` for those styles, `lane` on the span of a lane's title; a shape label has none.
  - `apps/story/src/lib/measure/__tests__/drift.test.ts` (create, node):
    - `drawnLines`: rects at tops 0 and 40 (height 36, `lineHeight` 40) → two lines; two overlapping rects on one line (a marker and its words: 0..20 and 18..300) → one line 0..300; a rect of width 0 is left out; `[]` → `[]`;
    - `textDrift`, room 400 × 60, `lineHeight` 40, `clipped` 0: words 0..300 → `overflowX` 0, `slack` 100, `fits`, `lines` 1, `wordsWidth` 300; words 0..430 → `overflowX` 30, `slack` 0, `overflow`; words −10..410 → `overflowX` 20; a line with bottom 70 → `overflowY` 10, `overflow`; words 0..300 with `clipped.x` 12 → `overflowX` 12, `overflow`; words 0..400.8 → `overflowX` 0.8 (not rounded), `fits`, `slack` 0 (0.8 is within the tolerance, so slack is `max(0, 400 − 400.8)` = 0); no rects → `lines` 0, `wordsWidth` 0, `slack` 400, `fits`;
    - `driftSummary`: three drifts (one overflow of 12, two fit with slack 10 and 30) → `{ texts: 3, overflowing: 1, maxOverflow: 12, meanSlack: 20 }`; `[]` → all 0;
    - `sortDrifts`: overflow 5, fits slack 10, overflow 12, fits slack 30 → overflow 12, overflow 5, slack 30, slack 10; equal keys keep their order.
  - `apps/story/src/components/__tests__/use-text-fit.test.ts` (create, jsdom, `renderHook`, a `read` fake returning promises the test resolves): `check` with a null root or null `snapshotId` → `read` not called; `check` → `isChecking` true, after resolve `current` the drifts and `isChecking` false; `rerender` with `layout: 'measured'` → `current` null, `other` the stored drifts; `check` again and resolve → both set; a rejection → `error` its message, `isChecking` false; a check resolved after `at.snapshotId` changed is stored under the old key (going back shows it); unmount before resolve → no error.
  - `apps/story/src/components/__tests__/text-fit-part.test.ts` (create, node, `renderToStaticMarkup`): not checked → `Stored: not checked yet`, the button enabled; `canCheck` false → disabled; `isChecking` → `Checking…`, disabled; `current` with one overflowing text (`overflowX` 12, `overflowY` 0) and one that fits (`slack` 40) → summary `Stored: 2 texts, 1 overflow (max 12.0 px), mean slack 40.0 px`, the table has two rows, the overflow row first with `+12.0 → / +0.0 ↓` and `text-red-700`; `hasMeasured` with `layout: 'measured'` and `other` → two summaries, `Measured here: …` first then `Stored: …`; `hasMeasured` false → one summary; `error` → `role="alert"`; a text of 60 characters shows its first 40 and `…`.
  - `apps/story/src/components/__tests__/story-viewer-layout.test.ts` (change): with `frames`, the inspector holds `text-fit` with the button *Check text fit*; clicking it (paused) ends with a summary line starting `Measured here: ` (jsdom has no layout: `0 texts`; use `findByText` or `waitFor`); while playing (after *Play*) the button is disabled.
- Docs:
  - `docs/product-modules/story/text-and-fonts.md`: a section *Drift check* under *Layout in the browser*: what it compares (room, words, clipped; tolerance 1 px), how texts are found (`data-text-kind` in `SlotFace`; texts and lane titles only until P5), where it is (*How this frame was made* → *Text fit*, on demand while paused; results per layout, key frame and font). *Code* table: `drift.ts`, `drift-dom.ts`, `use-text-fit.ts`, `TextFitPart.tsx`; Tests row: the new files.
  - `AGENTS.md` feature map row *Story text and fonts*: code `apps/story/src/lib/measure/drift.ts`, `drift-dom.ts` (drift check), `components/TextFitPart.tsx`, `use-text-fit.ts`; tests the new files.
- Acceptance: `pnpm check` passes; the new tests pass; `slot-face-text.test.ts` and the stage tests pass. Preview before the commit (dev server as in P4.2): *Frame areas* → *Launch review*, paused on frame 2, inspector open → *Check text fit* lists the texts with their numbers; switch to *Stored*, check again: both summaries show; the numbers of a title look right against the stage (a title cut with "…" shows an overflow). No console errors. Stop the server.
- Commit: `feat(story): drift check of drawn texts against their boxes (TM P4.3)`
- Parallel: no

### [x] P4.4 The drift check page

- Files:
  - `apps/story/src/lib/key-stills.ts` (create): `keyStillsOf` (D6).
  - `apps/story/src/components/lab/gallery/KeyStills.tsx` (change): its `useMemo` calls `keyStillsOf(project)`. Nothing else.
  - `apps/story/src/components/lab/drift/drift-report.ts` (create): D6 pure part. Under 150 lines.
  - `apps/story/src/components/lab/drift/DriftStory.tsx` (create): D6. Under 130 lines.
  - `apps/story/src/components/lab/drift/DriftCheck.tsx` (create): D6. Under 120 lines.
  - `apps/story/src/app/lab/drift/page.tsx` (create): D6.
- Tests:
  - `apps/story/src/lib/__tests__/key-stills.test.ts` (create, node): `keyStillsOf(frameAreaStory('fa-launch-review'))` → four stills, labels `1.1 …` to `1.4 …` with the snapshots' titles, times ascending and equal to `stopTime` of the outline's key groups; ids unique.
  - `apps/story/src/components/lab/drift/__tests__/drift-report.test.ts` (create, node): `storySummary` over two stills (stored overflow in one; measured null in both → `measured` null; measured in one → summary over that one); `markdownDriftReport('inter', [two stories])`: starts `Font: Inter`, one table row per story and an `All` row (sums, max of max, mean slack over all fitting texts), `4 of 19` in *Boxes changed*, `—` for a story with `layout: 'none'` (ms, checks, measured columns), the overflowing texts listed story by story with `stored` before `measured` and `+12.0 / +0.0`, `none` when no text overflows.
  - `apps/story/src/components/lab/drift/__tests__/drift-check.test.ts` (create, node, `renderToStaticMarkup(createElement(DriftCheck))`): `Not run yet`; a font select with twelve options; a *Run* button; no `drift-report`; does not throw in node.
  - `apps/story/src/components/lab/gallery/__tests__/`: pass unchanged.
- Docs:
  - `docs/product-modules/story/text-and-fonts.md`, *Drift check*: the page `/lab/drift` (not in the site bar): every key still of the twelve stories in both layouts, the report's columns; how to run it (as `/lab/measure`). Results: "see P4-client-layout.md *Drift results*" until P4.5. *Code* table: `apps/story/src/app/lab/drift/`, `apps/story/src/components/lab/drift/`, `apps/story/src/lib/key-stills.ts`; Tests row: the new files.
  - `AGENTS.md` feature map row: code `apps/story/src/app/lab/drift/`, `apps/story/src/components/lab/drift/` (drift check page); tests the new files.
- Acceptance: `pnpm check` passes; the new tests pass. Preview before the commit (dev server as in P4.2): http://localhost:3011/lab/drift loads, *Run* goes through the twelve stories and ends with `Done` and a report. Numbers are not recorded in this step. Stop the server.
- Commit: `feat(story): drift check page for the measured layout (TM P4.4)`
- Parallel: no

### [x] P4.5 Run the drift check and record it

- Files:
  - `docs/product-modules/story/plans/text-measure/P4-client-layout.md` (this file, change): fill *Drift results* and *Preview notes*.
  - `docs/product-modules/story/text-and-fonts.md` (change): under *Drift check*, one paragraph with the result (date, browser; texts, boxes changed, overflowing texts stored and measured, the slowest assembly) and the link to *Drift results*. US-TF-002 stays `InProgress` with the note "P4: layout in the browser and the drift check; done with P5 (composites)"; the *Measurers* table's Browser row status "`InProgress` (P3: the measurer; P4: layout and drift check; P5: composites)".
- Method: dev server as in P4.2, built-in browser with the pane visible.
  1. http://localhost:3011/lab/drift, font Inter, *Run*; read `[data-testid="drift-report"]` (page text).
  2. The same with font Lora (a serif, other widths).
  3. In the player: *Monthly planning board, v3 by hand*: read the status line (`ms`) after the font has loaded; reload and read it once more.
  4. Compare with P1's *Cut-offs under Inter* (no header or title cut in the Frame areas stories then): every overflow the stored layout shows now is listed with its cause in one line (the area is too narrow for the words, a compact name, a two-line title, a lane title).
  5. Stop the server.
- Record in *Drift results*: the date and browser (`navigator.userAgent`); step 1's whole report; step 2's summary rows; step 3's times; step 4's list. No verdict rule blocks: P4 changes no layout rule. Two findings go to the lead as **plan items** (not fixed in P4): an overflow in the measured layout of a header or title (input for P6's policy), and an assembly slower than 50 ms (input for P7's target).
- Tests: none (docs only).
- Acceptance: *Drift results* and *Preview notes* are filled; `pnpm check` passes.
- Commit: `docs(story): drift of the measured layout (TM P4.5)`
- Parallel: no

## Drift results

These numbers were taken before P4.fix. The counts still hold (17 of 335 boxes changed, the same three overflows), but measured compact names are now 8% wider than their words, so the measured slack columns and the P4.3 preview note's `audience--name` widths are lower than they would be now, and the Genetics check is gone.

Run 2026-12-18, built-in browser, `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Claude/19.39161.1 Chrome/156.0.8078.129 Safari/537.36 MSIX`; dev server of this worktree (`next dev --port 3011` in `apps/story`).

**1. Inter** (the whole report of `/lab/drift`):

Font: Inter

| Story | Stills | Texts | Boxes changed | Assembly ms | Checks | Stored: overflow | Stored: max px | Measured: overflow | Measured: max px | Stored: mean slack | Measured: mean slack |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Agenda | 1 | 7 | 0 of 7 | 14.2 | 0 | 0 | 0.0 | 0 | 0.0 | 533.0 | 533.0 |
| Quarterly results | 4 | 5 | 0 of 5 | 5.8 | 0 | 0 | 0.0 | 0 | 0.0 | 1360.1 | 1360.1 |
| Now, next, later | 3 | 23 | 0 of 23 | 11.4 | 0 | 0 | 0.0 | 0 | 0.0 | 387.0 | 387.0 |
| Four-corner assessment | 1 | 9 | 0 of 9 | 4.5 | 0 | 0 | 0.0 | 0 | 0.0 | 477.8 | 477.8 |
| Old way and new way | 2 | 15 | 0 of 15 | 5.3 | 0 | 0 | 0.0 | 0 | 0.0 | 443.9 | 443.9 |
| Monthly planning board | 12 | 133 | 0 of 144 | 27.8 | 0 | 0 | 0.0 | 0 | 0.0 | 283.3 | 283.3 |
| Food bank history | 2 | 12 | 0 of 12 | 7.6 | 0 | 0 | 0.0 | 0 | 0.0 | 439.3 | 439.3 |
| Org chart | 2 | 14 | 0 of 14 | 6.6 | 0 | 0 | 0.0 | 0 | 0.0 | 325.4 | 325.4 |
| Zoom into Genetics | 3 | 16 | 4 of 16 | 14.1 | 1 | 0 | 0.0 | 0 | 0.0 | 382.2 | 378.1 |
| Launch review | 4 | 19 | 9 of 19 | 3.9 | 0 | 3 | 2.0 | 3 | 2.0 | 404.4 | 396.9 |
| Goal stays visible | 5 | 15 | 4 of 15 | 5.5 | 0 | 0 | 0.0 | 0 | 0.0 | 391.3 | 368.0 |
| A place with a route | 11 | 48 | 0 of 56 | 23.4 | 0 | 0 | 0.0 | 0 | 0.0 | 726.9 | 726.9 |
| All | 50 | 316 | 17 of 335 | 27.8 | 1 | 3 | 2.0 | 3 | 2.0 | 419.3 | 417.6 |

### Overflowing texts

| Story | Still | Layout | Element | Kind | Overflow px (→ / ↓) | Text |
|---|---|---|---|---|---|---|
| Launch review | 2.1 Audience | stored | audience-note--words | title | +0.0 / +2.0 | Team leads who present the same update every week |
| Launch review | 2.1 Audience | measured | audience-note--words | title | +0.0 / +2.0 | Team leads who present the same update every week |
| Launch review | 3.1 Message | stored | message-note--words | title | +0.0 / +2.0 | The change, the date, and what the team does next |
| Launch review | 3.1 Message | measured | message-note--words | title | +0.0 / +2.0 | The change, the date, and what the team does next |
| Launch review | 4.1 Ask | stored | ask-note--words | title | +0.0 / +2.0 | One action per person, and the date it is due |
| Launch review | 4.1 Ask | measured | ask-note--words | title | +0.0 / +2.0 | One action per person, and the date it is due |

**2. Lora** (the other eight stories have no overflow, 0 changed boxes and 0 checks, as in Inter; the rows that differ, and *All*; the overflowing texts are the same three, now **+0.0 / +5.0** in both layouts):

| Story | Stills | Texts | Boxes changed | Assembly ms | Checks | Stored: overflow | Stored: max px | Measured: overflow | Measured: max px | Stored: mean slack | Measured: mean slack |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Zoom into Genetics | 3 | 16 | 4 of 16 | 8.2 | 1 | 0 | 0.0 | 0 | 0.0 | 385.6 | 380.2 |
| Launch review | 4 | 19 | 9 of 19 | 3.4 | 0 | 3 | 5.0 | 3 | 5.0 | 416.2 | 400.7 |
| Goal stays visible | 5 | 15 | 4 of 15 | 4.5 | 0 | 0 | 0.0 | 0 | 0.0 | 407.8 | 379.1 |
| Monthly planning board | 12 | 133 | 0 of 144 | 22.3 | 0 | 0 | 0.0 | 0 | 0.0 | 288.6 | 288.6 |
| All | 50 | 316 | 17 of 335 | 22.3 | 1 | 3 | 5.0 | 3 | 5.0 | 426.0 | 423.5 |

**3. Assembly times in the player** (*Monthly planning board, v3 by hand*, Inter, dev server): first load 32.0 ms; after a reload 106.7 ms (cold); then three more selections 74.4, 87.7 and 96.1 ms. On `/lab/drift` the same story takes 27.8 ms (Inter) and 22.3 ms (Lora), and every other story takes 3.4 to 23.4 ms. The player runs the assembly while it also draws the stage, the rail and the inspector, in a development build, so its times are about 3 times those of the drift page. Over 50 ms: only this story in the player (*A place with a route* in the gallery: 38.2 ms, P4.2).

**4. Against P1's cut-offs** (*Cut-offs under Inter*: no header or title cut in the Frame areas stories):

- No title or header is cut with "…" in either layout, so the horizontal cut-off list stays empty.
- The three overflows are all the two-line note titles of *Launch review* (`audience-note--words`, `message-note--words`, `ask-note--words`, frames 2 to 4): the title is `text-wrap: balance` in a box of two line heights, and the glyphs of the second line reach 2 px (Inter) or 5 px (Lora) below it (the span's `scrollHeight` 162 against `clientHeight` 160). Cause: a two-line title. They are the same in the stored and the measured layout (the note's box comes from the area, not from the words), and P1's check, which looks for "…", does not see them.
- No lane title, no compact name and no too narrow area overflows. The map labels of *A place with a route* are not listed as overflow.
- *Zoom into Genetics*, the one check of the measured assembly: `Picture "A closer look": text cut off with "…": "evolution--name" (157) (the width it needs at its height). …`. It was **new** (the stored layout has no checks: `measured-layout-stored.test.ts`, `faults` `[]` for all twelve with the estimate) and **false**, as the P4 review found: nothing was clipped in the browser (the drift check: Genetics, 0 overflow, both layouts, both fonts). Two causes in story-core, not the camera's scale: (1) the compact look measured its label with the rule `{ slack: 1.08 }`, so its 8% room was the estimate's slack, which a real measurer ignores (`room` 0): with the canvas measurer the name's box was exactly its words; (2) the cut-off check measured the same words at the height seen through the camera and rounded up there, while the layout had rounded at the box's own height before the camera scaled it, and it compared with no tolerance (box 156.99999999999997 px as seen, needed 157). At a camera scale below 1 this flagged about 60% of compact names. Fixed in P4.fix (product owner's decision): the compact look measures the words (`{ slack: 1 }`) and gives them the 8% with every measurer, and the check lets a text be up to `CUT_TOLERANCE` = 1 px wider than its box as seen; the estimate's numbers are unchanged. With a measurer of Inter's average width (0.507 em per character) *Zoom into Genetics* now assembles without a check (`measured-layout-stored.test.ts`). The compact names are still the only texts whose boxes differ between the layouts.

## Preview notes

<!-- P4.2 to P4.5 -->

**P4.2** (2026-12-18, built-in browser (Chromium), dev server of this worktree on port 3011):

- Player, *Frame areas* → *Launch review, v3 by hand*: the switch shows *Measured here* pressed, `data-shown="measured"`, status `Measured here in Inter: 9 of 19 text boxes differ, 21.3 ms`. On frame 2 (*Audience*) `audience--name` is 253.7 px wide measured, 265.2 px stored; *Stored* and back to *Measured here* keep `Frame: Audience` and the rail's second item current. The inspector names the areas (`areas: own grid`). Font picker → Lora: `Measured here in Lora: 9 of 19 text boxes differ, 6.8 ms`.
- Player, *Monthly planning board, v3 by hand*: `Measured here in Inter: 0 of 144 text boxes differ, 44.6 ms` (first assembly after the page loaded; no checks).
- Gallery, *A place with a route* → *v3, Opus 5.5 (agent)* → *Play*: the switch is there, `Measured here in Inter: 0 of 32 text boxes differ, 38.2 ms`; on key frame 4 (*One order*) *Stored* keeps the frame and the rail item.
- No console errors on either page.

**P4.3** (2026-12-18, built-in browser (Chromium), dev server of this worktree on port 3011, `next dev` from `apps/story`):

- Player, *Frame areas* → *Launch review, v3 by hand*, paused on frame 2 (*Audience*), inspector open, *Check text fit*: `Measured here: 5 texts, 1 overflow (max 2.0 px), mean slack 339.0 px`; the table lists `audience-note--words`, `title`, `audience--name` (253.0 / 254.0 px, slack 1.0), `ask--name`, `message--name`. *Stored*, check again: both summaries show, `Stored: 5 texts, 1 overflow (max 2.0 px), mean slack 349.0 px` first, then the measured line; stored `audience--name` is 252.5 / 265.0 px (slack 12.5): the measured layout gives the compact names their exact width.
- All four key frames, both layouts: frame 1 has 4 texts and no overflow; frames 2 to 4 each list one overflow of +0.0 → / +2.0 ↓, the two-line note title (`<panel>-note--words`, `text-wrap: balance`, line height 80.2 px): its span's `scrollHeight` is 162 against `clientHeight` 160, the glyphs reach 2 px below the two line boxes. The same in both layouts (the note's box does not depend on the words). Input for P4.5's list and P6's policy, not a fault of the check.
- A title cut with "…": no title is cut in this story, so the `title` article on frame 1 was narrowed to 200 px in the page for one check (restored after): `title title 406.3 / 200.0 +206.3 → / +0.0 ↓`, red. The ellipsis cut is reported.
- The *Measured here* button's disabled look (P4.2 fix) is covered by `layout-switch.test.ts`; no story in the player fails to assemble, so it was not seen in the browser.
- No console errors.
- `tilted-stage.test.ts`: the two markup hashes of flat maps changed with the new `data-text-kind` attributes only (the old hashes hold with the attribute stripped); updated with a comment, as P1.2 did.

**P4.5** (2026-12-18, built-in browser (Chromium 156), dev server of this worktree on port 3011): `/lab/drift` ran through the twelve stories in Inter and in Lora, status `Done`, about 60 s each; the numbers are in *Drift results*. In the player, *Zoom into Genetics, v3 by hand*: `Measured here in Inter: 4 of 16 text boxes differ, 17.3 ms, 1 check` and the check text under the switch; *Monthly planning board*: 32.0 ms, then 106.7 ms after a reload. Server stopped, tab closed.

## Risks and edge cases

- **Most boxes do not depend on the words.** Areas size text boxes from the area (Context), so the measured layout changes few boxes (compact names) and the drift check will mostly list the same overflows in both layouts. That is expected: P6 decides what an overflowing text does; P4 only shows where.
- **The route in production.** `/api/frame-areas` reads `frame-areas/*.answer.json` from `process.cwd()`. A deployment that does not ship those files answers 500, and the viewer keeps the stored layout (the switch is not shown while the answer is missing). The story app is a developer's tool today.
- **Assembly on the main thread.** It runs in a render, once per font load or font change (3 to 25 ms in Node). A long story could stall a frame; P4.5 records the browser's time, and P7 (live edits) sets the 50 ms target. Moving it to a worker is not in this plan.
- **Composites stay on the estimate** until P5: stats, cards, groups, lists, styled-text sizes and diagrams inside a story laid out here keep the estimate's sizes; the drift check reads texts and lane titles only.
- **Faults of a browser assembly.** The checks run with the canvas measurer, so a check that measures (the cut-off fault, a lane's title) can differ from the server's. They are shown under the switch and never stop playback; a layout that does not assemble keeps the stored one.
- **Text that changes the box's height (two-line titles, body, statements).** The drift check measures the drawn lines (`text-wrap: balance` included), so it covers what P3's check left to P4.3.
- **One browser.** The preview runs in Chromium. Another browser lays the story out with its own canvas widths, so its measured layout can differ by the P3 error; the switch shows the stored one beside it.
- **Fonts not loaded.** The viewer draws the stored layout until the faces for the answer's characters are loaded (D3); the drift check waits for `document.fonts.ready`. A text drawn in a fallback font (a script the font lacks) is measured in that fallback by both the DOM and the canvas.
- **Mid-move reads.** The check button is disabled while playing; a key frame reached by the rail or the arrows is a still. Typed texts are drawn whole on a still (`wholeText`).
- **Elements in the view layer, map labels with halos, plates.** Map labels draw outside their boxes on purpose (`overflow: visible`); they show as overflow. The v3 stories with maps (`fa-place-route`) will list them; P4.5 names them so they are not taken for faults.

## Deviations from the master plan

All seven approved by the product owner on 2026-12-18.

1. **P4.1 is split**: P4.1 brings the answer to the browser and lays it out (route, hooks, pure functions, no UI); P4.2 makes the viewer draw it, together with the switch (master P4.2). Each is one commit and one implementer run.
2. **Two steps are added**: P4.4 builds a check page `/lab/drift` (every key still of the twelve stories in both layouts, a Markdown report) and P4.5 runs it and records the numbers, as P3 split its check. Recording how many boxes changed and how drift compares, over about fifty key frames in two layouts, is not reliable by clicking through the inspector.
3. **The drafts are in the gallery, not the player.** The player's *Frame areas* section lists only the hand stories; the ten drafts are gallery versions. They get the measured layout and the switch in the gallery's *Play* view, from the answer the version route already sends (`source.kind === 'v3'`). The gallery's stills, the judge's stills and `/review/frames` stay on the stored layout.
4. **Only the answer is served.** The segments and the id an answer was assembled with are in its stored project (`speech.segments`, `story.id`), so `/api/frame-areas` answers `{ answer }` and the gallery route is not changed.
5. **The player's inspector names the areas of the Frame areas stories**: with the answer loaded, the player passes `{ kind: 'v3', answer }` to `frameOrigins`, as the gallery does (it said "source unknown" before).
6. **`SlotFace` marks its text spans** (`data-text-kind`), so the drift check finds the drawn words of each element.
7. **The drift check is not limited to development builds**: it sits in the inspector, itself a developer's view, and only reads the page.

## Review

<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

**Round 1** (2026-12-18): 1 blocking, 1 plan, 6 nits; all fixed in P4.fix (`fix(story): P4 review findings (TM P4.fix)`).

- **Plan, fixed now by the product owner's decision (story-core):** false "text cut off" faults for compact names with a real measurer (*Zoom into Genetics*, `evolution--name`): the compact look's 8% room was the estimate's `slack`, dropped by a real measurer, and the cut-off check rounded in the seen space with no tolerance. Fix: `compactSize` measures with `{ slack: 1 }` and multiplies by `TEXT_ROOM` itself, with every measurer (documented on `EstimateRule` in `measure.ts`: `slack` is the estimate's own allowance; room for every measurer is `room` or a factor the caller applies); `designFaults` calls a text cut only when it needs more than its box as seen + `CUT_TOLERANCE` (1 px). Estimate numbers unchanged (all story-core tests and `measured-layout-stored.test.ts` pass as before). Tests: `measured-room.test.ts` (a compact name's box ≥ words × 1.08 with a real-like measurer; no cut at seen scales 0.5, 0.8, 1, 2 for a box sized to the words, a box narrowed by hand still reported), and Genetics with a canvas measurer of 0.507 em per character assembles without faults. This deviates from the Context's "P4 does not change story-core".
- **Blocking:** `DriftStory` read a map story's stills while they still showed "Loading the map…" (0 texts). It now waits until the map outlines of the stored and the measured project are loaded, and reports an error when one cannot be loaded (`drift-settle.ts`, `drift-settle.test.ts`).
- **Nit:** `useTextFit` drops a result (or an error) when the layout, key frame or font changed before the read resolved (latest key in a ref); the old test that kept it under its first key frame is replaced.
- **Nit:** the *Check text fit* button is enabled only when paused on a still (`isStill`) and the stage is not waiting for a map.
- **Nit:** `drift-dom.ts` scales x and y apart and reads unrounded sizes (computed width and height, by `box-sizing`) for the box and the room; `drift-dom.test.ts` (jsdom, stubbed boxes).
- **Nit:** the unmount test of `useTextFit` could not fail: the hook now aborts the `AbortSignal` it passes to `read` on unmount, and the test asserts it.
- **Nit:** the inspector lists the measured layout's summary only when it was made (not after it failed), so "Measured here: not checked yet" no longer stays forever.

Fix commit: `dd19bb3`. Re-review of `9740fcc..dd19bb3`: no blocking finding; the estimate's layout is the same bit for bit (1.6 million `compactSize` calls), and projects and faults of 71 answers and 133 stored projects are identical to `dev` under the estimate. Four nits, handled by the lead:
- `CUT_TOLERANCE` applied to the estimate too: now only to a real measurer, and no longer exported (fixed).
- The `compact.ts` comment, the `DrawnText.box` and `readDrawnTexts` docs, and D5 named the old sizes (fixed).
- The drift results predate P4.fix: labelled above (fixed by a note, not a re-run).
- A map that failed once on `/lab/drift` is not retried until the page reloads, because the failure is read before the story asks for its maps again. Left open: a dev page, a reload clears it.
