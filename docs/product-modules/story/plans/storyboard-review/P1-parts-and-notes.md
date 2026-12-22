# P1 — Parts and notes

Master plan: [master-plan.md](./master-plan.md) · Status: in review

## Context

The data under the review page, with no change to what the author sees: which parts a frame has, notes that name a part, a request that tells the model the part, and *Check* for a part that came back the same. P2 and P3 build the page on it.

- Decisions: [ADR-012](../../../../technical-architecture/adr-012-notes-on-parts-of-a-frame.md) (1 to 5). Spec: [storyboard-review.md](../../storyboard-review.md), sections 3, 4 and 6.
- Rules: root `AGENTS.md` (strict TypeScript, no mutation, files under 800 lines, functions under 50), `packages/story-core/AGENTS.md` (pure functions, no React, DOM or Node; public things go through `src/index.ts`; `apps/story` never imports deep paths).
- Not changed: `fixedInputOf`, `ignoredNotes`, `untouchedNote`, the shape of the model's answer, the React components, the agent route.

Paths below: `core/` is `packages/story-core/src/`, `app/` is `apps/story/src/`.

What the stored projects show (all versions of the six storyboards of round 1):

- Every top-level element that is in no area is a **backdrop the engine drew** (`main--area`, `done--area-2`). Elements of the model hang directly under the frame only in pictures without `areas` (fixture `shops`).
- Two elements can have exactly the same box: `active-border` over the card `brief`, `portal-half-overlay` over `customer-portal`. A click rule that only knows nesting could never reach the lower one.
- A text whose words change between frames is stored as `<id>--text-2`. The model never wrote that id. `Snapshot.areas[].ids` holds the numbered id.

## Design

### Types (`core/key-frames/parts.ts`, all exported from `core/index.ts`)

```ts
export const FRAME_PART_KINDS = ['area', 'element'] as const;
export type FramePartKind = (typeof FRAME_PART_KINDS)[number];
/** An area by its name, an element by its id in the project. */
export interface FramePartRef { kind: FramePartKind; id: string }
/** Where a note was written: a key frame, and a part of it. The type of a note's `on`. */
export interface NoteOrigin { frameId: string; part?: FramePartRef }
export interface FramePart extends FramePartRef {
  /** For people. */
  name: string;
  /** Shares (0 to 1) of what the camera shows, cut at its edges. */
  box: { x: number; y: number; width: number; height: number };
  children: FramePart[];
}
export type FramePartsSide = { project: Project; sheet: Pick<KeyFramesSheet, 'keyVisuals'> };

export function frameParts(side: FramePartsSide, frameId: string): FramePart[];
export function partPath(parts: readonly FramePart[], ref: FramePartRef): FramePart[];
export function outerPart(parts: readonly FramePart[], ref: FramePartRef): FramePart | null;
export function partsAt(parts: readonly FramePart[], point: { x: number; y: number }): FramePart[];
export function clickedPart(parts: readonly FramePart[], point: { x: number; y: number }, selected: FramePartRef | null): FramePart | null;
export function isSamePart(a: FramePartRef | null, b: FramePartRef | null): boolean;
export function partInAnswer(project: Project, part: FramePartRef): string;
```

### The tree (`frameParts`)

`[]` for a frame that is not in the project. Otherwise:

1. World boxes: `resolveWorldStates(elements, snapshot.states)`. In the view: `toView(state, cameraOrFrame(project.frame, snapshot.camera))` (`core/anchor.ts`, `core/camera.ts`), then cut to 0..1 on both axes.
2. An element is a part when its opacity in the world is above `SEEN_OPACITY`, its cut box has a width and a height, and it is none of these:
   - drawn by the engine: a backdrop (`isBackdropId`, only at the top level: an element with a parent or a template copy's part named `area` is the model's), a divider (`isDividerId`), a placeholder of slots (`isPlaceholderId`);
   - a stroke (`isStrokeContent`: connector, path): it has no box. A note about a line is written on its area;
   - inside a map whose `tilt` in this still is above 0 (any depth, `insideOf`): a tilted map is one part.
3. An area is a part when its cut box has a width and a height, also when it holds nothing.
4. Where an element hangs: walk from the element itself outwards through `parentId`. At each step, first ask "is this id listed in an area's `ids`?" → that area. Then, for an ancestor, "is it a part?" → that element. When the walk ends, directly under the frame (a root).
5. Order: roots are the level-1 areas in stored order, then the elements directly under the frame in story order. Children of an area: the areas whose `parent` it is, in stored order, then its elements in the order of `ids`, then any other in story order. Children of an element: story order.

Names, cut to 60 characters with "…" by `shortWords`, line breaks as spaces:

| Part | Name |
|---|---|
| Area | Its name in words: `aside-l` → "Aside l" |
| Element of a key visual | The key visual's `name` (when that element is a text, also for a new wording of it, `isVersionOf(id, visual.elementId)`; a child `brief--text-2` of a card `brief` keeps its own name) |
| Drawing with a letter in its words | The words of its `text` parts, in groups too, joined with a space in drawn order: "Customer portal" |
| Other element with words of its own | `kindTitle(content)`, unless the kind is `icon` (that gives the icon's file name) or `drawing` (always "Drawing") |
| Element that holds others | The words of the first seen text inside it (story order) with style `title`; else of the first seen text or drawing with a letter in its words (`/\p{L}/u`), so a card is "Role brief", not "01" |
| Anything else | The last part of its id in words: `customer-portal--label` → "Label", `brief-ring` → "Brief ring" |

### In and out

- `partPath`: from the root to the part itself; `[]` when it is not in the tree. For the path above the note.
- `outerPart`: the part one level out, `null` at a root (the frame itself is then selected). For *Esc*.
- `partsAt`: what a click can reach at a point, in the order repeated clicks reach it. Elements under the point only, areas left out: at each level (the elements of all areas and the roots count as one level) the **smallest box first**, each followed at once by its own children under the point, by the same rule. Boxes of the same size (width × height rounded to 1/10 000 of the view): one with children first, then the one later in `story.elements` (keep the index while building the tree, or sort by position in the tree when only the tree is at hand: later wins). When no element is under the point: the innermost area under it, alone. `[]` outside every part. The point counts as inside on the box's edge.
- `clickedPart`: `reach = partsAt(...)`. Nothing there → `null`. `selected` not in `reach` → the first. In it → the next one, and the last one stays selected. So a click selects the card, a second click the text in it, and a further click what lies under the card. Hover shows the same answer.

P3 uses `children` for going in by keyboard; nothing more is needed here.

### Words for the model (`partInAnswer`)

Only ids the model wrote (one exception, finding 5 of the review: a part inside a copy inside a copy names the inner copy by its engine-made id). First, a numbered text is replaced by its base: the text element `e` with `e.id !== id && isVersionOf(id, e.id)`; an element of another kind is no base. Then the first rule that fits:

| Part | In the request |
|---|---|
| Area | `area "rail"` |
| Inside a template copy (`element.template.part` is set) | `part "label" of element "brief" (template "step")`, copy id from `templateCopyId` |
| A template copy inside another copy: `element.template` without `part`, and its id starts with `<id of an ancestor>--` | `part "tag" of element "brief"` |
| Any other template copy (`element.template` without `part`) | `element "brief" (a copy of the template "step")` |
| Child whose id starts with `<id of an ancestor>--` (made by a panel preset) | `part "title" of element "head"`, the nearest such ancestor |
| Other child | `element "x" inside element "card"` |
| Any other element, or an id not in the project | `element "parcel"` |

### A note's place in the request

`UpdateNote` gets `on?: NoteOrigin`. The place is today's text plus:

| Scope | `on` | Added |
|---|---|---|
| `frame` | with a part | `, on part "label" of element "brief" (template "step")` |
| `frame` | without a part | nothing |
| `scene`, `story` | with a part | `, written on element "brief" (a copy of the template "step") in key frame "k2" (1.2), as an example` |
| `scene`, `story` | without a part | `, written on key frame "k2" (1.2), as an example` |

Lines added at the end of *How to carry out the notes*, each only when a note needs it:

- a frame note with a part: `- "on …" after a key frame names the part the note is about. Change that part, and the rest of the key frame only as far as the change needs, such as room for a larger part. To change the look of an element in this key frame only, let this key frame pick a variant.`
- a scene or story note with `on`: `- "as an example" names where the author wrote the note: it is about everything like it in the key frames the note is on, not about that one alone.`

### *Check*

`partIsSame(before, after, frameId, part, options)` in `core/key-frames/part-change.ts`. True only when all of these hold; false when the part is not in the frame before.

1. The part is in the tree of the frame after: an area by name, an element by `matchedElementId` (the engine may have renumbered a text).
2. Its box in the view is the same within `BOX_TOLERANCE` design pixels (shares × `designWidth` / `designHeight`). This also sees a camera that moved and a card that grew with the text in it.
3. For an area: the areas inside it have the same names and boxes.
4. Its elements are the same by the rules of `frameDifferences`: `elementsAlike` on the ids of both sides. The ids of an element part: itself and `insideOf`, seen or not. The ids of an area part, for the area and the areas inside it: `ids` with everything inside them, their backdrops (`isBackdropId` with the area's name before `--area`), the dividers of their grids (`isDividerId` with the area's name before `--divider-`; a line of the view's own grid, `view--divider-<n>`, counts for the nearest level-1 areas on its two sides), placeholders and paths whose centre is in the area, and connectors whose `fromId` or `toId` is among those ids.
5. Those elements show as strongly as before: the same world opacity (`resolveWorldStates`) within `STATE_TOLERANCE`. An element without a match after has opacity 0 there; its old id is never used, it can belong to another backdrop. A text in a card that was dimmed keeps its own state when the card is no longer dimmed.

An element laid over the part, or a neighbour that moved, leaves the part the same. *Check* then says so, which is true and no fault (ADR-012, decision 5).

`notesToCheck` in `update.ts` gives the handles of the notes with a part that came back the same. Left out: notes in `notApplied` (also partly, also the ones code added), and notes whose `on.frameId` is in `fixed.frames` (a scene note written on an approved frame: that frame had to stay).

### The document

- `StoryboardNote.on?: NoteOrigin`. Rules of the schema: only on scopes `story`, `scene`, `frame`; on a `frame` note `on.frameId` is the `target`.
- `VersionUpdate.toCheck?: string[]`: ids of notes sent. Written only when there are some.
- P3 writes `on` on every note written on a frame, also without a part. A note written on a scene's title has none.

## Commands while working

- Engine tests: `pnpm --filter @visual-flow/story-core exec vitest run src/__tests__/key-frames-parts.test.ts` (any file names after `run`)
- App tests: `pnpm --filter @visual-flow/story exec vitest run src/lib/__tests__/storyboard-notes.test.ts`
- Types: `pnpm --filter @visual-flow/story-core typecheck`, `pnpm --filter @visual-flow/story typecheck` (the app reads the engine's source; no build)
- Before each commit: the named tests, both typechecks, and all key-frames and storyboard tests: `vitest run key-frames` in story-core, `vitest run storyboard components/create` in story. `pnpm check` at the end of the phase

## Steps

### [x] P1.1 The parts of a frame

- Files:
  - `core/key-frames/parts.ts` (create): everything under *Types*, *The tree*, *In and out*, *Words for the model*. Under about 300 lines; the tree, the names and the clicks as separate small functions
  - `core/areas/drawn.ts` (change): export `isBackdropId(id: string): boolean`, `/--area(?:-\d+)?$/`
  - `core/areas/checks.ts` (change): export `isPlaceholderId(id: string): boolean` from its `PLACEHOLDER_ID`, and use it there
  - `core/key-frames/blocks.ts` (change): take the cutting at 60 characters out of `elementName` as an exported `shortWords(words: string): string` (trim, white space as one space, cut with "…") and use it in both files
  - `core/index.ts` (change): export the types and functions, beside the other key-frames lines
- Tests: `core/__tests__/key-frames-parts.test.ts` (create). Assembled fixtures where they fit, small inline `Project`s for the rest (pattern: `timeline.test.ts`)
  - `KEY_FRAMES_BLOCKS_FIXTURE`, `k2`: areas Header, Main, Rail; Rail holds `brief`, `call`, `offer`, `brief-ring`; each card holds its number and label. Names: "The brief step" (key visual), "Call", "Brief ring", "Pen", "Three steps to a hire", "01"
  - `shops`, `p2` (no areas, a close camera): exactly `shop-old`, `old-label`, `old-detail`, directly under the frame; the box of `shop-old` is close to x 0.3958, y 0.2037, width 0.2083, height 0.3704; the other shops are outside the view, the station's words are unseen
  - every seen element that is no stroke and not the engine's is in the tree exactly once, for every frame of `parcel`, `shops`, blocks and variants
  - inline: an area inside an area; an empty leaf is a part; a backdrop, a divider, a placeholder and a connector are not; a box half outside the camera is cut; a group at opacity 0 hides its children; a child of an unseen group, seen on its own (`detached`), hangs in the area of the group; an unknown frame gives `[]`
  - inline: a map with a region and a marker: with `tilt` above 0 one part without children, flat with them
  - a card whose only text is "01" gets the words of its id; a name over 60 characters is cut
  - `partPath`, `outerPart`: area → card → text and back out; `null` at a root; a part that is not there
  - `partsAt`, `clickedPart` on `k2` at the middle of the label of `brief`: `brief`, `brief--label`, `brief-ring` in this order (the ring has the card's box), and the last stays selected; on an empty place of the rail the area; the same place with another card selected starts again at the first; a point in the margin gives `null`; a small element on a large one is reached first; two equal boxes without children: the later one first
  - `partInAnswer`: one case per row of the table, and a numbered text gives its base id
- Docs: `packages/story-core/AGENTS.md`, row `key-frames/`: `parts.ts` in one clause
- Acceptance: tests and typecheck pass. By hand, with a script in the scratchpad that is not committed (`npx tsx`, importing `core/index.ts` by a `file:///` path; `sheet: { keyVisuals: [] }` will do) on the stored projects in `apps/story/storyboards/`:
  - `sb-round-1-hiring-steps-24d229`, `v3.project.json`, `p2`: 21 parts (3 areas, 8 elements in them, 10 texts in the cards); `p1`: 18, without `main--area`
  - `sb-round-1-monthly-planning-board-c4ba1a`, `v3.project.json`, `p4`: 28 parts (4 areas, 16 elements in them, 8 inside cards)
  - the same version, `p3`: a click in the middle of `customer-portal` selects the card, not `portal-half-overlay`; the overlay is reached by clicking on
- Commit: `feat(story): the parts of a key frame (SR P1.1)`
- Parallel: no

### [x] P1.2 Several notes per place, each with where it was written

- Files:
  - `app/lib/storyboard-doc.ts` (change): `on?: NoteOrigin` in `StoryboardNote`, with its comment; the strict schema of `on` (`frameId` 1 to `FIXED_ID_LIMIT`; `part.kind` from `FRAME_PART_KINDS`; `part.id` 1 to `NOTE_TARGET_LIMIT`); a `superRefine` on `storyboardNoteSchema` with the two rules of *The document*; export `MAX_NOTES` and `MAX_UPDATE_ITEMS`
  - `app/lib/storyboard-notes.ts` (change), beside what is there:

    ```ts
    /** How far a note can reach: what *Applies to* offers. */
    export type NoteReach = { scope: 'story' } | { scope: 'scene' | 'frame'; target: string };
    export interface NewNote { id: string; versionId: string; reach: NoteReach; on?: NoteOrigin; text: string }

    /** `n-<uuid>`. */
    export function newNoteId(random?: () => string): string;
    /** Adds at the end; the same array when the text is blank. */
    export function addNote(notes: readonly StoryboardNote[], note: NewNote, now: Date): StoryboardNote[];
    /** New text, new reach, or both, with a new `at`; id, place in the list and `on` kept. Blank text removes the note. The same array for an unknown id or when nothing changes. */
    export function changeNote(notes: readonly StoryboardNote[], id: string, change: { text?: string; reach?: NoteReach }, now: Date): StoryboardNote[];
    /** The same array for an unknown id. */
    export function removeNote(notes: readonly StoryboardNote[], id: string): StoryboardNote[];
    /** The notes of a version that reach a key frame, each list in stored order; block and key-visual notes are not among them. */
    export function notesReaching(notes: readonly StoryboardNote[], versionId: string, frame: { frameId: string; sceneId: string }): { frame: StoryboardNote[]; scene: StoryboardNote[]; story: StoryboardNote[] };
    /** Why no more notes can be added on this version, in words for the author; null when one can. */
    export function noteLimit(notes: readonly StoryboardNote[], versionId: string): string | null;
    ```

    - `newNoteId`: default `globalThis.crypto.randomUUID()`, as `newSceneId` in `storyboard-scenes.ts`
    - `changeNote` to the reach `frame` with a `target` that is not `on.frameId` (or without `on`): `on` becomes `{ frameId: target }`, so the document always passes its schema. To `story`, `target` goes
    - `noteLimit`: first the version (200): `Version v3 has 200 notes, the most one update can take. Update the storyboard or delete a note first.`; then the document (2000): `This storyboard has 2000 notes in all its versions, the most it can keep. Delete some first.`
    - `isAt` matches only notes without `on`, so `withNote` and `noteAt` (block notes, the test-round runner, today's note boxes) never overwrite a note on a part. Nothing else about them changes
    - the comment at the top of the file: several notes per place; one per place only through `withNote`
  - `app/lib/server/storyboard-update.ts` (change): `planUpdate` refuses more than `MAX_UPDATE_ITEMS` notes with 400, right after the check for no notes: `Version v1 has 201 notes; one update takes at most 200. Delete some first.` Today such an update would fail when its version is kept, after the paid run
- Tests:
  - `app/lib/__tests__/storyboard-doc.test.ts`: a document and an update record without `on` read and come back equal; `on` with and without a part reads, in the notes and in an update record; refused: an unknown key in `on` or `part`, an unknown kind, an empty id, `on` on a `block` or `key-visual` note, a frame note whose `on.frameId` is another frame
  - `app/lib/__tests__/storyboard-notes.test.ts`: `newNoteId` matches the id rule and differs each time; two notes on one part, both kept, in order; blank text adds nothing; `changeNote`: text; frame → scene → story → frame keeps `on`; to another frame sets it; blank text removes; unknown id and the same values give the same array; `removeNote`; `notesReaching`: own, scene and story notes, not those of another frame, scene or version, not block notes; `noteLimit` at 199, 200 and 2000; inputs are never changed; every result passes `storyboardEditSchema`'s `notes`; `withNote` on a frame leaves a note with `on` on that frame as it is and adds its own
  - `app/lib/server/__tests__/storyboard-update.test.ts`: 201 notes are refused, 200 are planned
- Docs: `docs/product-modules/story/storyboard-studio.md`, *Notes* in the document's list: "one note per place and version" becomes several per place, with `on`, one per building block
- Acceptance: tests and typechecks pass, `storyboard-round.test.ts` and `components/create/__tests__/` unchanged and green
- Commit: `feat(story): several notes per place, with where they were written (SR P1.2)`
- Parallel: no

### [x] P1.3 The request names the part

- Files:
  - `core/key-frames/update.ts` (change): `on?: NoteOrigin` in `UpdateNote`; today's `notePlace` becomes `reachPlace`, and `notePlace` adds the words of *A note's place in the request*; the two lines at the end of `HOW_TO`, built from the request; new

    ```ts
    /** Notes whose `on` names a key frame or a part that the storyboard does not have; [] when none. */
    export function noteOriginFaults(base: KeyFramesSide, request: UpdateRequest): string[];
    ```

    `A note was written on key frame "p9", which is not in this storyboard.` · `A note was written on element "x" in key frame "p3", which is not seen there. Select the part again or delete the note.` (the part by `partInAnswer`)
  - `core/index.ts` (change): export `noteOriginFaults`
  - `app/lib/storyboard-notes.ts` (change): `updateRequestOf` passes `on`. The order stays: by scope and sheet, notes of one place in stored order
  - `app/lib/server/storyboard-update.ts` (change): `planUpdate` refuses the first fault of `updateRequestFaults`, then of `noteOriginFaults`, as today with 400
- Tests:
  - `core/__tests__/key-frames-update.test.ts`: the test of the whole request stays as it is (no `on`: word for word today's); each row of the place table, with `KEY_FRAMES_BLOCKS_FIXTURE`; a part of a template copy, an area; a note on a numbered text names the base id; each extra line only when a note needs it, both at the end of the list; two notes on one frame both appear, in order; `noteOriginFaults`: unknown frame, unknown part, a part seen only in another frame, none for a good one
  - `app/lib/__tests__/storyboard-notes.test.ts`: `updateRequestOf` carries `on` and keeps the stored order of three notes on one frame; no `on` key without one
  - `app/lib/server/__tests__/storyboard-update.test.ts`: `updateText` of a plan with a note on a part holds its place; a part that is not there is refused; `fixed` is the same with and without `on`
- Docs: `storyboard-studio.md`, *Update* (the route): the place names the part, or the example
- Acceptance: tests and typechecks pass; the diff of `key-frames-update.test.ts` changes no existing expectation
- Commit: `feat(story): the update request names the part of a note (SR P1.3)`
- Parallel: no

### [x] P1.4 *Check*: the part came back the same

- Files:
  - `core/key-frames/compare.ts` (change), two exports on what is there (`keyedIds`, `elementDifferences`):

    ```ts
    /** The id an element of a key frame has after, matched as `frameDifferences` matches; null when it is not in that still. */
    export function matchedElementId(before: KeyFramesSide, after: KeyFramesSide, frameId: string, id: string): string | null;
    /** Whether the named elements of a key frame differ in nothing `frameDifferences` sees; `ids`: theirs before and after. */
    export function elementsAlike(before: KeyFramesSide, after: KeyFramesSide, frameId: string, ids: { was: readonly string[]; is: readonly string[] }, options?: CompareOptions): boolean;
    ```
  - `core/key-frames/part-change.ts` (create): `partIsSame(before: KeyFramesSide, after: KeyFramesSide, frameId: string, part: FramePartRef, options?: CompareOptions): boolean`, as under *Check*
  - `core/key-frames/update.ts` (change): `notesToCheck(base: KeyFramesSide, after: KeyFramesSide, sent: { request: UpdateRequest; fixed: FixedInput; notApplied: readonly string[] }, options?: CompareOptions): string[]`, handles in note order; `notApplied`: the handles listed or added by code
  - `core/index.ts` (change): export `partIsSame`, `notesToCheck`
  - `app/lib/storyboard-doc.ts` (change): `toCheck?: string[]` in `VersionUpdate` ("notes whose part came back the same, though the model did not list them"); in the schema an optional list of at most `MAX_UPDATE_ITEMS` ids, each one of the notes sent and none in `notApplied`
  - `app/lib/server/storyboard-update.ts` (change): `readUpdate` works out the handles, with the `options` of its comparison and both the model's entries and `ignored.handles`; `UpdateResult` gets `toCheck: string[]` (handles); `newUpdateVersionOf` writes `update.toCheck` with note ids, and no key when there are none. No new fault and no new round
- Tests:
  - `core/__tests__/key-frames-part-change.test.ts` (create), on the blocks fixture unless named:
    - an unchanged frame: every part of `frameParts` is the same
    - `pen` smaller in `k2`: the part `pen` and the area `main` are not, `brief--label` and `rail` are
    - a neighbour moved: another box for `call` in the rail: `brief` and its label are the same, `call` and `rail` are not
    - a part removed (`brief-ring` out of `k2`): not the same, for it and for `rail`; an area that is gone: not the same
    - a tone, a picked variant (variants fixture) and a new child each change the card
    - a ring added over a card leaves the card the same
    - a text in a card that grew: not the same, though its share of the card is
    - `shops`, `p2`, the camera moved: `shop-old` is not the same
    - a backdrop with another fill, and the lines of a `flow` diagram from `arrows` to `line`, each change the area
    - two wordings of a heading (`texts`, as in `key-frames-compare.test.ts`), then the first one goes: the heading of the later frame gets another number and is the same
  - `core/__tests__/key-frames-update.test.ts`, `notesToCheck`: one of two notes on `k2` ignored → only its handle; listed, partly listed or added by code → none; a scene note whose example stayed while another frame changed → its handle; the same with the example frame approved → none; notes without a part → none
  - `app/lib/server/__tests__/storyboard-update.test.ts`: an answer that carries out one of two notes on `p3` is kept without a fault, and its version has `toCheck` with the other's id; the version of the fixture has no `toCheck` key (the existing `toEqual` stays)
  - `app/lib/__tests__/storyboard-doc.test.ts`: a record without `toCheck` reads; with a sent note reads; refused with an unknown id and with one that is also in `notApplied`
- Docs: `storyboard-studio.md`, *Versions* in the document's list and the end of *Update* (the route), one sentence each; `packages/story-core/AGENTS.md`, row `key-frames/`: `part-change.ts`, `notesToCheck`, `noteOriginFaults`
- Acceptance: tests and typechecks pass, then `pnpm check`; nothing in step 4 looks different. By hand, with a script in the scratchpad: `partIsSame` between v2 and v3 of hiring-steps, `p2`: true for `heading` and the area `header`; false for `brief` (a variant replaced the border laid over it), `written-brief` (another width) and the area `rail` (`active-border` is gone). Both sides from the stored projects, `sheet: { rows: [], keyVisuals: [], blocks: [] }`
- Commit: `feat(story): tell the author when a noted part came back the same (SR P1.4)`
- Parallel: no

## Risks and edge cases

- **Old answers with today's engine.** `planUpdate` assembles the base version again, while the page selects on the stored project. When the engine has changed since and a part is no longer there, the update is refused before any model call, and the author is told to select again.
- **Lines cannot be selected.** They have no box in the project. The area holds them, for selecting and for *Check*.
- **A border laid over a card** carries out "add a border" and still gives *Check*, because the card itself is the same. The guide already asks for a variant instead, and the request now says so too.
- **`withNote` and notes that can be moved.** P3 must not call `withNote` for frame, scene or story notes once such notes can be moved: its ids come from the place, and a moved note keeps its id, so two notes could get one id. Use `addNote` with `newNoteId`.
- **Older checkouts** cannot open a document with `on` or `toCheck`: work on the worktree's own copy.

## Deviations from the master plan

None in scope. Additions the steps need:

- Clicking on after the innermost part reaches what lies under it (P1.1). The spec only says "one level in"; two elements with the same box occur in the stored storyboards.
- `planUpdate` refuses more than 200 notes before the paid run (P1.2).
- The request tells the model to use a variant for a look in one frame only (P1.3).

## Review
<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

### Round 1 (66ec874..266a5ac)

Fixed in the commit `fix(story): findings of the parts-and-notes review (SR P1.fix)`, except finding 4.

1. **Blocking, fixed.** A child such as `call--text-2` of a card `call` was taken for a text the engine numbered: the request named the whole card, and the texts of a key visual's card got the key visual's name. Only a text is now a base (`partInAnswer`, `elementName`).
2. **Blocking, fixed.** A part of a card that was dimmed and is not any more counted as the same, so its note got *Check* although it was carried out. `partIsSame` now also compares the opacity in the world, for an area that of everything in it.
3. **Nit, fixed.** The *Check* of an area did not see its dividers, placeholders, paths, or a connector to another area.
4. **Nit, not fixed, left for a separate change.** A heading that goes from a numbered id (`heading--text-2`) back to its first id never gets *Check*, because `matchKey` in `compare.ts` matches the first wording only by id. The same older cause makes `fixedFrameFaults` refuse a fixed frame there, which costs a paid resend.
5. **Nit, fixed.** A template used inside a template was named by an id the model did not write (`element "brief--tag" (a copy of …)`); it is now `part "tag" of element "brief"`. Still open: a part inside that inner copy reads `part "word" of element "brief--tag" (template "badge")`.
6. **Nit, fixed.** The status line of this file.

### Round 2 (81327871)

Fixed in the commit `fix(story): Check of an area whose backdrop is renumbered (SR P1.fix2)`.

- **B1, blocking, fixed.** The opacity check of round 1 looked up a backdrop that had no match by its old id. After renumbering that id belongs to another backdrop, so an unchanged area counted as changed and its note got no *Check* (planning-board v1, area `done`, p2 to p11). No match is now opacity 0.
- **N1, nit, fixed.** A divider of the view's own grid belonged to no area. It now counts for the level-1 areas on its two sides.
- **N2, nit, not fixed, left with finding 4.** Two numbered children of one card with the same words and look share one match key (`matchKey` in `compare.ts`), so such a part is not the same even against itself. Only a *Check* is missing; the cause is older than this plan.
