# P4 — Building blocks

Master plan: [master-plan.md](./master-plan.md) · Status: in review

## Context

The studio's Review step (step 4) shows a *Key visuals* strip: one card per entry of the model's `keyVisuals`, each a crop of the first frame it is in. In the hiring-steps storyboard (`sb-round-1-hiring-steps`, v3) the five entries are the five copies of one `milestone` card, so the strip shows five crops of frame 1.1 and nothing of the drawings, the heading or the border template. This phase replaces the strip with **building blocks** worked out by code, each drawn alone, and lets the author write a note on a block.

Decided (user, 2026-12-20; [ADR-011](../../../../technical-architecture/adr-011-templates-variants-text-fit.md) decision 5; master plan *Building blocks: from code, or from the model?*). Do not reopen:

- Blocks come from code, from the answer and the project: templates and their copies, elements seen in two or more key frames that are not template copies, drawings and icons. Free and always right.
- The model's `keyVisuals` only give names, roles and an order where the ids match. Nothing depends on them.
- No guide change in this phase (the key-frames guide and `core.md` are not edited; the guide hash stays).
- Notes: a new scope `block` whose target names an element or a template; `key-frames/update.ts` works out the frames a block reaches (every frame any copy is in). Old `key-visual` notes still read and still work.

Rules to follow: root `AGENTS.md` (coding standards, one component per file, 800-line maximum, testing, *Before you finish*), `packages/story-core/AGENTS.md` (pure engine, everything public through `src/index.ts`, no deep imports from consumers).

What earlier phases left (P3, merged as a95800f):

- `Element.template?: TemplateLink` (`{ id, part? }`) on every copy (no `part`) and on every element inside it (`part`), set by `expandTemplates`; kept in stored projects. `templateCopyId(element)` (index export). Nested templates: the innermost wins, the outer relation is `parentId`.
- The templates themselves are not stored in the project.
- **Stored studio projects made before P3 have no links.** The studio draws a version from its stored `v<n>.project.json`; the hiring-steps v1–v3 projects have no `template` on any element. An update assembles the base answer again with today's engine, so its project has the links. Blocks must therefore also read copies from the answer (`use`), or the studio and an update would see different blocks.

What the code does today (read before the steps):

- `packages/story-core/src/key-frames/read.ts` `readKeyFramesAnswer(answer)`: `v3` is the answer without `keyVisuals` and hints (so it holds `elements` and `templates` as written), `keyVisuals` the entries that read (each `elementId` a top-level element of `elements`).
- `key-frames/sheet.ts` `keyFramesSheet(project, read)`: rows (one per beat, scenes in `story.sceneIds` order) and `keyVisuals` with the frames each is seen in (`opacity > SEEN_OPACITY`, 0.01). Called by `assemble.ts` and by the studio's `sheetOfVersion` (`apps/story/src/components/create/storyboard-view.ts`) with a full `KeyFramesRead`.
- `key-frames/update.ts`: `UPDATE_NOTE_SCOPES` (`story`, `scene`, `frame`, `key-visual`), `fixedInputOf` (a key-visual note frees the frames its element is seen in), `updateRequestFaults`, `keyFramesUpdateRequest` (`notePlace`, `HOW_TO`), `ignoredNotes` (`untouchedNote`). They take `Pick<KeyFramesSheet, 'rows' | 'keyVisuals'>` or a `KeyFramesSide` (`compare.ts`: `{ project, sheet: Pick<KeyFramesSheet, 'rows' | 'keyVisuals'> }`).
- `apps/story/src/lib/storyboard-doc.ts`: `STORYBOARD_NOTE_SCOPES`, `storyboardNoteSchema` (`target` at most 200). `lib/storyboard-notes.ts`: `NotePlace`, `noteId`, `withNote`, `updateRequestOf` (handles in the order story, scene, frame, key-visual). `lib/server/storyboard-update.ts` `planUpdate` (no change needed: it reads the engine).
- `components/create/`: `StoryboardBoard.tsx` draws `KeyVisualsStrip` (cards with `FrameStill` of `keyVisualProject`, a *Note* per key visual with the approved-frame warning), then the sheet (`SceneRows` → `FrameRow`, each `<li data-snapshot-id>`) or the grid (`FrameGrid`, also `<li data-snapshot-id>`). `key-visual-still.ts`: `keyVisualCamera` (the element's box padded by 0.15 of its larger side, to the frame's ratio; null for a child, an unseen or missing element) and `keyVisualProject` (that snapshot's camera set). `UpdateNotesPanel.tsx` names note places; `UpdateBar.tsx` says what an update sends.

### What the hiring-steps storyboard yields

Measured on `../VisualStory-storyboard-studio/apps/story/storyboards/sb-round-1-hiring-steps-24d229/v3.*` (key frames p1–p6 in scene 1 = 1.1–1.6, p7 in scene 2 = 2.1). The stored v3 project has no links; the answer assembled with this worktree's engine gives `milestone` links on `brief`, `recruit`, `call`, `team`, `offer` (parts `number`, `label`) and `step-border` links on `brief-border`, `active-border`. Both ways give the same blocks:

| Group | Block | Frames | From `keyVisuals` |
|---|---|---|---|
| Templates | `template:milestone`, copies brief, recruit, call, team, offer | 1.1–1.6, 2.1 | copy names "Role brief milestone" … "Offer milestone" with their roles; first in the group |
| Templates | `template:step-border`, copies brief-border (1.2), active-border (1.3–1.6) | 1.2–1.6 | none |
| Recurring elements | `element:heading` "The hiring path" | 1.1–1.6 | none |
| Drawings and icons | `element:written-brief` (1.2), `application-sort` (1.3), `phone-conversation` (1.4), `shared-task` (1.5), `offer-timing` (1.6), `duration-line` (2.1), all drawings | one frame each | none |

Not blocks: `timing-heading`, `brief-caption` (texts in one frame), `total-time` (a figure in one frame), `main--area` (the engine's area backdrop, not written), the copies' parts. Nine tiles in place of five crops of frame 1.1.

## Design

### Engine: `key-frames/blocks.ts` (P4.1)

```ts
/** The groups of the Review step, in this order. */
export const BLOCK_GROUPS = ['templates', 'recurring', 'drawings'] as const;
export type BlockGroup = (typeof BLOCK_GROUPS)[number];

/** `template:<name>`, the id of a template's block and the target of a note on it. */
export const templateBlockId = (name: string): string => `template:${name}`;
/** `element:<id>`, the id of an element's block and the target of a note on it. */
export const elementBlockId = (id: string): string => `element:${id}`;

/** The element whose close-up stands for a block, and the key frame of that close-up. */
export interface BlockStill {
  elementId: string;
  snapshotId: string;
}

/** One copy of a template. */
export interface BlockCopy {
  /** The copy's id: the element that wrote `use`, or the element whose link has no `part`. */
  elementId: string;
  /** The name of the key visual whose `elementId` is this copy; else the copy's id. */
  name: string;
  /** The role of that key visual; omitted (no key) without one. */
  role?: string;
  /** Key frames the copy or one of its parts is seen in, in story order. */
  frames: string[];
}

interface BlockBase {
  /** `templateBlockId` or `elementBlockId`. */
  id: string;
  group: BlockGroup;
  /** Shown on its tile (rules below). */
  name: string;
  /** A key visual's role; omitted (no key) without one. Never set on a template block. */
  role?: string;
  /** Key frames any element of the block is seen in, in story order. Never empty. */
  frames: string[];
  /** What a change to it reaches: `frames`, plus the frames of every element that uses one of the block's own icons (`custom:<name>`, drawn once for the story). What a note on it frees. Story order. */
  reaches: string[];
  /** Every element of the block, in `project.story.elements` order: a template's copies and everything inside them (by `parentId`, any depth); an element and everything inside it. */
  elementIds: string[];
  /** Null when no element of the block can be drawn alone (rules below). */
  still: BlockStill | null;
}

export interface TemplateBlock extends BlockBase {
  kind: 'template';
  group: 'templates';
  /** The template's name in the answer's `templates`. */
  templateId: string;
  /** In `project.story.elements` order. */
  copies: BlockCopy[];
}

export interface ElementBlock extends BlockBase {
  kind: 'element';
  group: 'recurring' | 'drawings';
  elementId: string;
  /** `drawing`: a `drawing`, or an icon whose `icon` starts with `custom:` (the model drew it); `icon`: any other icon; `other`: anything else. */
  shows: 'drawing' | 'icon' | 'other';
}

export type BuildingBlock = TemplateBlock | ElementBlock;

/**
 * The building blocks of an assembled storyboard (TT P4, ADR-011 decision 5). `answer`: the storyboard answer as
 * `parseAnswer` gives it (its `elements`, `templates` and `keyVisuals` are read; anything else is ignored; a value that is
 * not an object reads as `{}`). Templates first, then recurring elements, then drawings and icons. Pure and deterministic;
 * never changes its inputs.
 */
export function buildingBlocks(answer: unknown, project: Project): BuildingBlock[];
```

**The rules**, in the order the function applies them (one test each, see P4.1):

1. **Key frames.** `frameIds`: the `snapshotId` of every beat of every scene, scenes in `project.story.sceneIds` order, beats in order, each id once (first seen), only ids of `project.story.snapshots`. "Story order" means this order.
2. **Seen.** An element is seen in a key frame when that snapshot's state of it, or of one of its text versions (`isVersionOf(stateId, elementId)`, `areas/texts.ts`: `heading--text-2` for `heading`), has `opacity > SEEN_OPACITY`. The frames of a set of elements: the key frames where any of them is seen, in story order.
3. **Inside.** The elements inside `x`: every project element whose `parentId` chain reaches `x` (any depth; stop after `elements.length` steps, so a cycle cannot hang).
4. **Key visuals.** Each entry of `answer.keyVisuals` that `keyVisualSchema.safeParse` accepts, in written order; an entry whose `id` or `elementId` an earlier accepted entry has is skipped. An entry that does not parse is skipped. Nothing else is checked here (`read.ts` reports the faults).
5. **Copies.** A project element `e` is a copy of template `T` when `e.template` is `{ id: T }` with no `part`; or, when `e` has no `template` at all (a stored project made before P3), when `answer.elements` holds a top-level record with `id === e.id` and a string `use` (then `T` is that `use`). Elements with a `template` that has a `part` are never copies.
6. **In a template.** An element is in a template when it is a copy, is inside a copy (rule 3), or has any `template` link.
7. **Template blocks.** One per template name with at least one copy. `copies` in project order; a copy's `frames` are the frames of the copy and the elements inside it. `elementIds`: the copies and every element inside them. `frames`: the frames of `elementIds`. A template whose `frames` is empty has no block. `name`: the template name. No `role`.
8. **Written elements.** The top-level records of `answer.elements` (objects with a string `id`) without a `use` key. Elements inside them (written `content.children`, a preset's children) and elements the engine adds (area backdrops `<area>--area`, dividers, diagram lines, text versions) are never written elements.
9. **Element blocks.** For each written element: the project element with that id, when there is one, it has no `parentId` and it is not in a template (rule 6). `elementIds`: it and the elements inside it. `frames`: the frames of `elementIds`. With two or more frames it is a block of group `recurring`; with exactly one frame and `shows` not `other`, of group `drawings`; else no block. So a drawing seen in two frames is a recurring element (its tile says *Drawing*), and a built-in icon seen in one frame is in *Drawings and icons*.
10. **Names of element blocks.** The name of the key visual whose `elementId` is the element; else, for a text (`content.kind === 'text'`), its `text` trimmed (longer than 60 characters: its first 59 and `…`); else the element's id. `role`: that key visual's role.
11. **Reach.** The block's own icons: every string `custom:<name>` found at any depth of the `content` of the block's elements (the pattern `compare.ts` uses, `/^custom:(.+)$/`). `reaches`: the frames of `elementIds` together with every project element whose `content` names one of those icons, in story order.
12. **Still.** A template block: the first copy (in `copies` order) that has no `parentId` and whose own state (not a text version, not a part) is seen in some key frame, with the first such frame. An element block: the element and the first key frame its own state is seen in. Null when there is none (every copy of a nested template is inside another copy).
13. **Order.** Groups in `BLOCK_GROUPS` order. Within a group, by (a) the key-visual rank: the index in rule 4's list of the entry whose `elementId` is the element, or for a template the smallest index among its copies, none ranks after all; then (b) the index of `frames[0]` in `frameIds`; then (c) the index in `project.story.elements` of the element, or of a template's first copy.

`SEEN_OPACITY` moves from `sheet.ts` to `key-frames/types.ts`; `sheet.ts` re-exports it (`export { SEEN_OPACITY } from './types'`), so `compare.ts`, the index and every consumer keep their imports. `blocks.ts` imports from `./types`, never from `./sheet` (no import cycle: `sheet.ts` imports `blocks.ts`).

**The sheet carries the blocks.** `KeyFramesSheet` gains `blocks: BuildingBlock[]` (doc: "The building blocks (`buildingBlocks`), for the studio's Review step and for notes on a block."). `keyFramesSheet(project, read: Pick<KeyFramesRead, 'hints' | 'keyVisuals' | 'v3'>)` sets `blocks: buildingBlocks(read.v3 === null ? null : { ...read.v3, keyVisuals: read.keyVisuals }, project)`. So the studio (`sheetOfVersion`) and an update (`planUpdate`, `checkUpdateAnswer`) read one list. A missing or unreadable answer gives only the template blocks of the project's links.

**Fixture** `packages/story-core/src/fixtures/key-frames-blocks.ts`: `export const KEY_FRAMES_BLOCKS_FIXTURE: KeyFramesFixture` (type from `./key-frames`), a three-step hiring story that assembles with no faults (checked while planning). Doc comment: "A storyboard answer with every kind of building block (TT P4): a card template with three copies (one named by a key visual), a drawing template, a heading in every frame, a drawing and a custom icon in one frame each." Segments `s1`–`s3`: "Every hire goes through three steps.", "It starts when the manager writes the brief.", "It ends with the offer to the best candidate." Scenes: `[{ title: 'Three steps', description: 'The three steps of a hire, then the first and the last up close.', first: 1, last: 3 }]`. The answer:

```json
{
  "title": "Three steps",
  "keyVisuals": [{ "id": "brief-step", "name": "The brief step", "role": "Where every hire starts.", "elementId": "brief" }],
  "templates": {
    "step": { "tone": "primary", "content": { "kind": "panel", "type": "card", "width": 320, "height": 210, "paper": "dark", "children": [
      { "id": "number", "content": { "kind": "text", "text": "{{number}}", "style": "caption", "align": "center" }, "box": { "x": 20, "y": 20, "width": 280, "height": 60 } },
      { "id": "label", "content": { "kind": "text", "text": "{{label}}", "style": "title", "align": "center" }, "box": { "x": 20, "y": 90, "width": 280, "height": 90 } } ] } },
    "ring": { "content": { "kind": "drawing", "width": 320, "height": 210, "parts": [{ "tag": "rect", "attrs": { "x": 4, "y": 4, "width": 312, "height": 202, "rx": 20, "fill": "none", "stroke": "{{stroke}}", "strokeWidth": 8 } }] } }
  },
  "icons": { "star": { "viewBox": "0 0 24 24", "paths": ["M12 3l3 6 6 1-4.5 4 1 6-5.5-3-5.5 3 1-6L3 10l6-1z"], "strokeWidth": 2 } },
  "elements": [
    { "id": "heading", "content": { "kind": "text", "text": "Three steps to a hire", "style": "title", "align": "center" } },
    { "id": "brief", "use": "step", "with": { "number": "01", "label": "Brief" } },
    { "id": "call", "use": "step", "with": { "number": "02", "label": "Call" } },
    { "id": "offer", "use": "step", "with": { "number": "03", "label": "Offer" } },
    { "id": "pen", "content": { "kind": "drawing", "width": 200, "height": 200, "parts": [{ "tag": "path", "attrs": { "d": "M30 170L170 30", "fill": "none", "stroke": "tone:accent", "strokeWidth": 10, "strokeLinecap": "round" } }] } },
    { "id": "brief-ring", "use": "ring", "with": { "stroke": "tone:warning" } },
    { "id": "star", "tone": "accent", "content": { "kind": "icon", "icon": "custom:star", "shape": "circle" } }
  ],
  "snapshots": [
    { "id": "k1", "title": "Three steps", "areas": { "template": "header-main" },
      "contents": { "header": { "ids": ["heading"] }, "main": { "free": { "brief": { "x": 0, "y": 0.1, "width": 0.3, "height": 0.8 }, "call": { "x": 0.35, "y": 0.1, "width": 0.3, "height": 0.8 }, "offer": { "x": 0.7, "y": 0.1, "width": 0.3, "height": 0.8 } } } } },
    { "id": "k2", "title": "The brief", "areas": { "template": ["header", "main", "rail"], "rows": ["auto", "1fr", "30%"] },
      "contents": { "header": { "ids": ["heading"] }, "main": { "arrange": "center", "ids": ["pen"], "size": 0.8 },
        "rail": { "free": { "brief": { "x": 0, "y": 0.1, "width": 0.3, "height": 0.8 }, "call": { "x": 0.35, "y": 0.1, "width": 0.3, "height": 0.8 }, "offer": { "x": 0.7, "y": 0.1, "width": 0.3, "height": 0.8 }, "brief-ring": { "x": 0, "y": 0.1, "width": 0.3, "height": 0.8 } } } },
      "hint": { "moves": ["move", "build"], "text": "The steps slide down, the first gets a ring and a pen appears above them.", "keeps": ["heading", "brief", "call", "offer"] } },
    { "id": "k3", "title": "The offer", "areas": { "template": ["header", "main", "rail"], "rows": ["auto", "1fr", "30%"] },
      "contents": { "header": { "ids": ["heading"] }, "main": { "arrange": "center", "ids": ["star"], "size": 0.6 },
        "rail": { "free": { "brief": { "x": 0, "y": 0.1, "width": 0.3, "height": 0.8 }, "call": { "x": 0.35, "y": 0.1, "width": 0.3, "height": 0.8 }, "offer": { "x": 0.7, "y": 0.1, "width": 0.3, "height": 0.8 } } } },
      "hint": { "moves": ["replace"], "text": "A star takes the place of the pen and the ring goes.", "keeps": ["heading", "brief", "call", "offer"] } }
  ],
  "scenes": [{ "id": "steps", "title": "Three steps", "beats": [
    { "id": "b1", "snapshotId": "k1", "speechSegmentId": "s1" },
    { "id": "b2", "snapshotId": "k2", "speechSegmentId": "s2" },
    { "id": "b3", "snapshotId": "k3", "speechSegmentId": "s3" } ] }]
}
```

Write it in TypeScript the way `fixtures/key-frames.ts` writes its answers (plain data; the small helpers there may be copied). Its blocks, in order: `template:step` (copies brief "The brief step" with its role, call, offer; frames k1–k3; still brief in k1), `template:ring` (copy brief-ring; k2), `element:heading` (recurring, `shows: 'other'`, name "Three steps to a hire", k1–k3), `element:pen` (drawings, `drawing`, k2), `element:star` (drawings, `drawing`, k3).

### The still alone (P4.2)

`apps/story/src/components/create/key-visual-still.ts`:

```ts
export interface CloseUpOptions {
  /** Draw the element alone: in that snapshot every other element is at opacity 0; the element and the elements inside it (by `parentId`, any depth) keep their states. */
  alone?: boolean;
}

/** A copy of the project with that snapshot's `camera` set to `keyVisualCamera` and, with `alone`, only the element drawn; the input is never changed; null as `keyVisualCamera`. */
export function keyVisualProject(project: Project, snapshotId: string, elementId: string, options: CloseUpOptions = {}): Project | null;
```

Without `alone` the result is today's. With it, only the chosen snapshot changes: its `camera` as today, and each state whose id is not the element or inside it is `{ ...state, opacity: 0 }` (states are kept, not removed, so the timeline holds the still). Other snapshots, transitions and elements are untouched. The camera stays `keyVisualCamera` (a top-level element only; a block whose still is null gets no picture).

### Notes on a block (P4.3)

Engine, `key-frames/update.ts`:

- `UPDATE_NOTE_SCOPES = ['story', 'scene', 'frame', 'key-visual', 'block']`. `UpdateNote.target` doc: "Project scene id, snapshot id, key-visual id, or building-block id (`template:<name>`, `element:<id>`); absent for 'story'."
- `type SheetPart = Pick<KeyFramesSheet, 'rows' | 'keyVisuals' | 'blocks'>`. `compare.ts`: `KeyFramesSide.sheet` becomes `Pick<KeyFramesSheet, 'rows' | 'keyVisuals' | 'blocks'>`.
- `fixedInputOf`: the blocks noted (`notesOf(request, 'block')` that are ids of `sheet.blocks`) free every frame of their `reaches`, as a key-visual note frees the frames of its element. A key visual is not fixed when a key-visual note names it **or** its `elementId` is in the `elementIds` of a noted block. An approved frame stays fixed. `FixedInput` keeps its shape (`frames`, `approved`, `keyVisuals`): there are no fixed blocks; a block not noted is held only by the fixed frames it is in.
- `TARGET_WORDS.block = 'building block'`; `isKnownTarget` for `block`: `sheet.blocks.some((block) => block.id === target)`. Fault: `A note names building block "element:nope", which is not in this storyboard.`
- `notePlace` for `block` (labels are `frameLabels`; `in no key frame` when `frames` is empty):
  - template: `building block "template:step" (template "step", copies brief, call, offer; in key frames 1.1, 1.2, 1.3)` (copies by element id);
  - element: `building block "element:parcel" (element "parcel", in key frames 1.2, 2.1, 2.2)`;
  - not in the sheet: `building block "<target>"`.
- `HOW_TO`, a new line right after the key-visual line, exactly: `- A note on a building block changes that element ("element:<id>"), or that template in "templates" ("template:<name>") and so every copy made from it, and so every key frame they are in. A building block seen in a fixed key frame cannot change its look: list such a note in "notApplied" and name the fixed key frame.`
- `untouchedNote` for `block`: none when the block is not in `base.sheet.blocks`, its `reaches` is empty, or some frame of `reaches` is not the same; else `Note N1 on building block "template:step" is not carried out: its key frames came back the same. Carry it out, or list N1 in "notApplied" with the reason.`
- `key-visual` notes keep every behaviour they have.

Studio:

- `lib/storyboard-doc.ts`: `STORYBOARD_NOTE_SCOPES = ['story', 'scene', 'frame', 'key-visual', 'block']`; `export const NOTE_TARGET_LIMIT = 200`, used by `storyboardNoteSchema.target` (`.max(NOTE_TARGET_LIMIT)`); `StoryboardNote.target` doc adds "or building-block id". `STORYBOARD_SCHEMA` does not change (a new scope only widens what reads).
- `lib/storyboard-notes.ts`: `NotePlace = { scope: 'story' } | { scope: 'scene' | 'frame' | 'key-visual' | 'block'; target: string }`; `sheetOrder` gains `block` (rank in `sheet.blocks` by id, a target not there last); `SCOPE_ORDER = ['story', 'scene', 'frame', 'block', 'key-visual']`; the module doc and `updateRequestOf`'s doc say "building blocks (sheet order)" before key visuals.
- `components/create/storyboard-view.ts`:

```ts
export interface BlockCopyView extends BlockCopy {
  frameLabels: string[];
}

export interface BlockView {
  block: BuildingBlock;
  /** `block.frames` as labels ('1.2'). */
  frameLabels: string[];
  /** A template block's copies with their frames as labels; [] for an element block. */
  copies: BlockCopyView[];
  /** The `seconds` of the frame of `block.still`; null without a still. */
  stillSeconds: number | null;
}
```

  `StoryboardView` gains `blocks: BlockView[]` (in `sheet.blocks` order), filled by `storyboardView`.
- `UpdateNotesPanel.tsx` `placeOf`: `block` → `Building block <name>` (the block's `name` from `view.blocks`), else `Building block "<target>"`.
- `UpdateBar.tsx`: `NO_NOTES = 'Write a note on a frame, a scene, a building block or the story first.'`. The *Sends … Stays as it is* line keeps its key visuals.

### The panel (P4.4)

New files in `apps/story/src/components/create/`, one component each:

- `block-links.ts`: `export function scrollToFrame(snapshotId: string, root: ParentNode = document): boolean`: the first element of `root.querySelectorAll<HTMLElement>('[data-snapshot-id]')` whose `dataset.snapshotId === snapshotId` (no CSS selector built from the id) gets `scrollIntoView({ behavior: 'smooth', block: 'center' })`; true when found, false when not.
- `BuildingBlocksPanel.tsx`: `export function BuildingBlocksPanel({ project, view, review }: { project: Project; view: StoryboardView; review?: BoardReview })`. `<section aria-label="Building blocks">` with `<h3>Building blocks</h3>`; with no blocks, `<p>No building blocks in this storyboard.</p>`; else one `<section aria-label={title}>` per group that has blocks, in `BLOCK_GROUPS` order, titles `Templates`, `Recurring elements`, `Drawings and icons`, each with an `<h4>` of the title and a `<ul className="flex gap-3 overflow-x-auto pb-1">` of `BlockTile`. Then `KeyVisualNotes` when `review` is given.
- `BlockTile.tsx`: `export function BlockTile({ project, item, labelOf, review }: { project: Project; item: BlockView; labelOf: ReadonlyMap<string, string>; review?: BoardReview })`, an `<li className="w-48 shrink-0 space-y-1">`:
  1. With `block.still` and `stillSeconds`, `FrameStill` of `keyVisualProject(project, still.snapshotId, still.elementId, { alone: true })` (in `useMemo`), label `Close-up of <name>`; nothing when either is null.
  2. The name (`<p id={nameId}>`, `useId`), the role when there is one.
  3. A template block: `1 copy` / `<n> copies`, then `Used by` and one `<button type="button">` per copy, text = the copy's `name`, disabled when the copy has no frames, click → `scrollToFrame(copy.frames[0])`.
  4. An element block: `Drawing` or `Icon` when `shows` is not `other`; then `In frames` and one `<button type="button">` per frame, text = the label, click → `scrollToFrame(<snapshot id>)`.
  5. With `review` and `block.id.length <= NOTE_TARGET_LIMIT`: `BlockNote`.
- `BlockNote.tsx`: `export function BlockNote({ block, labelOf, review, nameId }: { block: BuildingBlock; labelOf: ReadonlyMap<string, string>; review: BoardReview; nameId: string })`. Today's `KeyVisualNote` with: place `{ scope: 'block', target: block.id }`; NoteBox label `Note on building block <name>`; the warning lists the approved frames of `block.reaches` (same sentence as today: `It is in the approved frame(s) 1.2, so an update cannot change its look. Unapprove them to let it change.`), shown only while the box is open or the note is written.
- `KeyVisualNotes.tsx`: `export function KeyVisualNotes({ view, review }: { view: StoryboardView; review: BoardReview })`. The notes written on key visuals before this phase: for each `view.keyVisuals` entry whose `review.noteText({ scope: 'key-visual', target: id })` is not empty, a line `<name>: “<text>”` and a `Remove note` button (`review.setNote(place, '')`, disabled while locked). Renders nothing when there are none; else `<section aria-label="Older notes on key visuals">`, an `<h4>` of that text and the line "Written on key visuals before building blocks; an update still sends them."
- `StoryboardBoard.tsx`: `<BuildingBlocksPanel project={project} view={view} review={review} />` in place of `KeyVisualsStrip`; its doc comment says "the building blocks". `KeyVisualsStrip.tsx` is deleted.

`labelOf` (snapshot id → label) is built once in `BuildingBlocksPanel` from `view.scenes`.

## Steps

### [x] P4.1 Engine: `buildingBlocks` and the sheet's blocks

- Files:
  - `packages/story-core/src/key-frames/types.ts` (change): `SEEN_OPACITY` moved here, same value and doc.
  - `packages/story-core/src/key-frames/blocks.ts` (create): the Design's types, `BLOCK_GROUPS`, `templateBlockId`, `elementBlockId`, `buildingBlocks`; small private helpers (one per rule; each under 50 lines). Imports: `../types` (types), `../areas/texts` (`isVersionOf`), `./types` (`keyVisualSchema`, `SEEN_OPACITY`, `KeyVisual`).
  - `packages/story-core/src/key-frames/sheet.ts` (change): re-export `SEEN_OPACITY`; `KeyFramesSheet.blocks`; `keyFramesSheet` read type and `blocks` (Design).
  - `packages/story-core/src/fixtures/key-frames-blocks.ts` (create): `KEY_FRAMES_BLOCKS_FIXTURE`.
  - `packages/story-core/src/index.ts` (change): beside the key-frames exports, `export { BLOCK_GROUPS, buildingBlocks, elementBlockId, templateBlockId } from './key-frames/blocks'; export type { BlockCopy, BlockGroup, BlockStill, BuildingBlock, ElementBlock, TemplateBlock } from './key-frames/blocks'; export { KEY_FRAMES_BLOCKS_FIXTURE } from './fixtures/key-frames-blocks';`.
  - `apps/story/src/lib/server/storyboard-round-report.ts` (change): `sheetOf` returns `{ ...read.data, blocks: [] }` (round sheets are stored without blocks; the report does not use them); its doc says so.
  - `apps/story/src/lib/server/__tests__/storyboard-round.test.ts` (change): the `KeyFramesSheet` literal (about line 226) gets `blocks: []`.
- Tests: `packages/story-core/src/__tests__/key-frames-blocks.test.ts` (create). `steps` = `KEY_FRAMES_BLOCKS_FIXTURE` assembled with `assembleKeyFrames(answer, segments, 'blocks')`; mutated projects are new objects.
  1. The fixture's blocks: ids in order `template:step`, `template:ring`, `element:heading`, `element:pen`, `element:star`; groups `templates`, `templates`, `recurring`, `drawings`, `drawings`.
  2. `template:step` in full (`toEqual`): `kind: 'template'`, `templateId: 'step'`, `name: 'step'`, no `role` key, `frames` and `reaches` `['k1', 'k2', 'k3']`, `elementIds` `['brief', 'brief--number', 'brief--label', 'call', 'call--number', 'call--label', 'offer', 'offer--number', 'offer--label']`, `copies` `[{ elementId: 'brief', name: 'The brief step', role: 'Where every hire starts.', frames: [k1, k2, k3] }, { elementId: 'call', name: 'call', frames: … }, { elementId: 'offer', name: 'offer', frames: … }]`, `still` `{ elementId: 'brief', snapshotId: 'k1' }`.
  3. `template:ring`: copies `[brief-ring]`, frames `['k2']`, still `{ brief-ring, k2 }`.
  4. `element:heading`: `shows: 'other'`, name `Three steps to a hire`, frames k1–k3, `elementIds: ['heading']`, still `{ heading, k1 }`. `element:pen`: `shows: 'drawing'`, frames `['k2']`. `element:star`: `shows: 'drawing'` (custom icon), frames and reaches `['k3']`.
  5. A project made before P3: every `template` key removed from the project's elements gives the same `template:step` and `template:ring` blocks (the copies read from the answer's `use`).
  6. A nested copy: the project with an added element `{ id: 'brief--badge', parentId: 'brief', template: { id: 'chip' }, content: { kind: 'text', text: 'New', style: 'caption' } }` and a state of it in k1 (relative box, opacity 1): a block `template:chip` with copies `[brief--badge]`, frames `['k1']`, `still: null`; `template:step`'s `elementIds` include `brief--badge`.
  7. Reach of a custom icon: the project with an added element `star-2` (`{ kind: 'icon', icon: 'custom:star' }`) seen in k1 (not written in the answer): `element:star` keeps `frames: ['k3']` and has `reaches: ['k1', 'k3']`; there is no block `element:star-2`.
  8. Text versions: the answer with `texts: { heading: 'The offer' }` on k3 (the assembly reports a keeps fault; the project is still made and holds `heading--text-2`): `element:heading` frames stay `['k1', 'k2', 'k3']`.
  9. Engine elements: the answer with `show: { main: { fill: 'neutral', strength: 0.09 } }` in k1's `areas`: the project holds `main--area` and no block lists it in `elementIds`.
  10. A drawing seen in two frames: `pen`'s k2 state copied into k3's states: `element:pen` is in group `recurring` with `shows: 'drawing'`.
  11. Seen means above 0.01: `star`'s state in k3 at opacity 0.01 → no `element:star` block.
  12. The parcel fixture: `element:warehouse` ("The warehouse", its role), `element:parcel` ("The parcel"), `element:title` ("From shelf to door"), all `recurring`; then `element:house` in `drawings` with `shows: 'icon'`; no block for `on-time` (a figure in one frame).
  13. The shops fixture: recurring `element:shop-old`, `element:shop-station` (both named by key visuals, in their order), then `element:shop-market` (name `shop-market`); the labels (texts in one frame) are no blocks.
  14. Key visuals: an entry that does not parse is skipped, a second entry with the same `elementId` is skipped (the first names the block), an entry naming an element that is no block changes nothing.
  15. Long text names: a heading of 80 characters gets its first 59 and `…`.
  16. An answer that is not an object (`null`, `'x'`): only the template blocks of the project's links (`template:step`, `template:ring`), unchanged.
  17. An element written in the answer but missing from the project gives no block and no error.
  18. Deterministic and pure: two calls are equal; `JSON.stringify` of the answer and the project are the same before and after.
  19. The sheet: `assembleKeyFrames(steps).sheet.blocks` equals `buildingBlocks(KEY_FRAMES_BLOCKS_FIXTURE.answer, project)`.
  - `packages/story-core/src/__tests__/key-frames-fixtures.test.ts` (change): `KEY_FRAMES_BLOCKS_FIXTURE` assembles with no faults and has a block in each group.
- Docs: `packages/story-core/AGENTS.md`, the `key-frames/` row: `blocks.ts` (`buildingBlocks`: templates and their copies, recurring elements, drawings and icons, from the answer and the project; names and order from `keyVisuals`; `KeyFramesSheet.blocks`), `SEEN_OPACITY` now in `types.ts`, fixture `fixtures/key-frames-blocks.ts` (`KEY_FRAMES_BLOCKS_FIXTURE`).
- Acceptance: `pnpm check` green. `key-frames-blocks.test.ts` passes all cases; `storyboard-view.test.ts` *rebuilds the sheet of the assembly from the answer text* still passes (both sheets carry equal blocks). By hand: the throwaway script of *What the hiring-steps storyboard yields* (`tsx`, outside the repo, importing this worktree's `src/index.ts`) prints the table's blocks for `v3.answer.json` with both the stored `v3.project.json` and the answer assembled again.
- Parallel: no

### [x] P4.2 A close-up of one element alone

- Files: `apps/story/src/components/create/key-visual-still.ts` (change): `CloseUpOptions`, `keyVisualProject(project, snapshotId, elementId, options = {})` (Design). The file's top comment: "A close-up of a key visual or a building block: a camera on the element's box, and with `alone` only the element drawn. Pure."
- Tests: `apps/story/src/components/create/__tests__/key-visual-still.test.ts` (change), new `describe('keyVisualProject alone')`:
  1. Parcel, `parcel` in p2, `{ alone: true }`: in p2 every state but `parcel` has opacity 0, `parcel`'s state is the input's, the camera equals `keyVisualCamera(project, 'p2', 'parcel')`; p1, p3, p4 are equal to the input's.
  2. A copy with parts (`KEY_FRAMES_BLOCKS_FIXTURE` assembled), `brief` in k1: `brief`, `brief--number`, `brief--label` keep their states; `call`, `call--label`, `heading` are at opacity 0.
  3. Without options and with `{ alone: false }`: the result equals today's (only the camera set).
  4. The input is not changed (`JSON.stringify` before and after).
  5. Null cases of today hold with `alone` (unknown snapshot, a child element, an unseen element).
- Docs: none (P4.4 documents the panel).
- Acceptance: `pnpm --filter @visual-flow/story test` and `typecheck` green; existing `keyVisualCamera` tests unchanged.
- Parallel: yes (after P4.1; touches no file of P4.3)

### [x] P4.3 Notes on a block

- Files:
  - `packages/story-core/src/key-frames/update.ts` (change): scope, `SheetPart`, `fixedInputOf`, `TARGET_WORDS`, `isKnownTarget`, `notePlace`, `HOW_TO`, `untouchedNote` (Design). The module comment mentions notes on building blocks.
  - `packages/story-core/src/key-frames/compare.ts` (change): `KeyFramesSide.sheet` picks `blocks` too.
  - `apps/story/src/lib/storyboard-doc.ts`, `apps/story/src/lib/storyboard-notes.ts`, `apps/story/src/components/create/storyboard-view.ts`, `UpdateNotesPanel.tsx`, `UpdateBar.tsx` (change): as in the Design.
- Tests:
  - `packages/story-core/src/__tests__/key-frames-update.test.ts` (change): the expected request text gains the new `HOW_TO` line. New cases, on parcel (`BASE`) and on the blocks fixture assembled as a side:
    1. `fixedInputOf`, block `element:parcel` noted: `{ frames: ['p1'], approved: [], keyVisuals: ['warehouse'] }`; with p2 approved: frames `['p1', 'p2']`, approved `['p2']`.
    2. `fixedInputOf` on the blocks fixture: `template:ring` noted frees k2 only (`frames: ['k1', 'k3']`, `keyVisuals: ['brief-step']`); `template:step` noted frees all (`frames: []`) and drops `brief-step` from `keyVisuals`.
    3. `updateRequestFaults`: `block` target `element:nope` → `A note names building block "element:nope", which is not in this storyboard.`; a known block → no fault.
    4. `keyFramesUpdateRequest`: a note on `template:step` gives the line `- N1 · building block "template:step" (template "step", copies brief, call, offer; in key frames 1.1, 1.2, 1.3): Change it.`; on `element:parcel`, `- N1 · building block "element:parcel" (element "parcel", in key frames 1.2, 2.1, 2.2): Change it.`
    5. `ignoredNotes`: a block note whose `reaches` all came back the same (another frame changed) gives `Note N1 on building block "element:parcel" is not carried out: its key frames came back the same. Carry it out, or list N1 in "notApplied" with the reason.`; when one of its frames changed, none; when listed in `notApplied`, none.
    6. The existing key-visual cases pass unchanged (old notes still work).
  - `packages/story-core/src/__tests__/key-frames-compare.test.ts` (change): the `KeyFramesSide` literal (about line 114) gets `blocks: []`; nothing else.
  - `apps/story/src/lib/__tests__/storyboard-doc.test.ts`: a note with scope `block` and target `template:step` parses; one with scope `widget` does not; a target of 201 characters does not.
  - `apps/story/src/lib/__tests__/storyboard-notes.test.ts`: `noteId('v1', { scope: 'block', target: 'element:parcel' })` starts `n-v1-block-` and matches the note id rule; `withNote` adds and removes a block note; `updateRequestOf` orders story, scene, frame, block (sheet order, a target not in the sheet last), key-visual.
  - `apps/story/src/components/create/__tests__/storyboard-view.test.ts`: parcel `view.blocks` ids `['element:warehouse', 'element:parcel', 'element:title', 'element:house']`, `element:parcel` `frameLabels` `['1.2', '2.1', '2.2']`, `copies` `[]`, `stillSeconds` equal to frame 1.2's `seconds`; the blocks fixture's `template:step` copies with `frameLabels` `['1.1', '1.2', '1.3']`; for a missing answer `sheet.blocks` is `[]` on parcel.
  - `apps/story/src/components/create/__tests__/update-notes-panel.test.ts`: a block note reads `Building block The parcel: “…”`; a block not in the view `Building block "element:gone": “…”`.
  - `apps/story/src/components/create/__tests__/update-run.test.ts`: the no-notes sentence is the new one.
  - `apps/story/src/lib/server/__tests__/storyboard-update.test.ts`: `planUpdate` with the doc's notes replaced by one block note on `element:parcel` of v1 and no approvals: `plan.fixed` is `{ frames: ['p1'], approved: [], keyVisuals: ['warehouse'] }`, `updateText(plan)` contains `building block "element:parcel" (element "parcel", in key frames 1.2, 2.1, 2.2)`; a block note on `element:nope` is refused with status 400 and the fault above.
- Docs: `docs/product-modules/story/storyboard-studio.md`: the notes paragraph (a note is on the story, a scene, a key frame or a **building block** of a version; older notes on key visuals still read and are sent), the *Update* paragraph (the place of a block note in the request; what is fixed: a key frame may change when a note is on a building block that reaches it; a key visual is not fixed when a block note reaches its element), the update bar's no-notes sentence.
- Acceptance: `pnpm check` green. The parcel update fixture and every existing update, compare and route test pass unchanged but for the request text line and the no-notes sentence.
- Parallel: yes (after P4.1; touches no file of P4.2)

### [x] P4.4 The building-blocks panel replaces the key-visuals strip

- Files: `apps/story/src/components/create/block-links.ts`, `BuildingBlocksPanel.tsx`, `BlockTile.tsx`, `BlockNote.tsx`, `KeyVisualNotes.tsx` (create); `StoryboardBoard.tsx` (change); `KeyVisualsStrip.tsx` (delete). As in the Design.
- Tests:
  - `apps/story/src/components/create/__tests__/block-links.test.ts` (create, jsdom): `scrollToFrame('p2')` with two `<li data-snapshot-id>` in the document calls `scrollIntoView({ behavior: 'smooth', block: 'center' })` on the `p2` one only and returns true; an id not on the page returns false; an id with a quote (`a"b`) is found without a selector error. Stub `HTMLElement.prototype.scrollIntoView` with `vi.fn()` and restore it.
  - `apps/story/src/components/create/__tests__/building-blocks.test.ts` (create, jsdom; `ResizeObserver` stubbed as in `review-notes.test.ts`): the blocks fixture assembled, `view = storyboardView(project, sheetOfVersion(project, JSON.stringify(answer)))`, rendered with `BuildingBlocksPanel` and a harness review (`useState` notes and approvals with `withNote` / `withApproval`, as `review-notes.test.ts`), plus `<li data-snapshot-id>` for k1–k3 in the document.
    1. Region *Building blocks* holds regions *Templates* (tiles `step`, `ring`), *Recurring elements* (`Three steps to a hire`), *Drawings and icons* (`pen`, `star`), in that order; each tile has a close-up `Close-up of <name>`.
    2. The `step` tile says `3 copies` and has buttons `The brief step`, `call`, `offer` under *Used by*; clicking `call` scrolls k1.
    3. The `Three steps to a hire` tile has buttons `1.1`, `1.2`, `1.3`; clicking `1.2` scrolls k2. The `pen` tile says `Drawing`.
    4. *Note* on the `step` tile opens `Note on building block step`; typing `Larger` stores a note `{ scope: 'block', target: 'template:step', versionId: 'v1', text: 'Larger' }`; the button is described by the tile's name.
    5. With k2 approved, the open note box of `ring` warns `It is in the approved frame(s) 1.2, so an update cannot change its look. Unapprove them to let it change.`; the `star` tile does not.
    6. Without a review: no *Note* buttons, no older-notes section.
    7. A tile whose block id is over 200 characters has no *Note* (a view with one `template:<201 x>` block made in the test).
    8. Older notes: with a key-visual note on `brief-step` (`Green`), the section *Older notes on key visuals* lists `The brief step: “Green”`; *Remove note* removes it and the section goes.
    9. A view with no blocks says `No building blocks in this storyboard.`
  - `apps/story/src/components/create/__tests__/review-notes.test.ts` (change): the parcel's key-visual card cases become building-block cases: `parcelCard` is the tile `The parcel` in region *Building blocks*; the note label is `Note on building block The parcel` and the stored note `{ scope: 'block', target: 'element:parcel' }`; the approved-frame warning cases are kept with the block (`The warehouse` tile has no warning); *describes each Approve and Note button* keeps its block case; the case *keeps an existing key-visual note open* becomes: an existing key-visual note on `parcel` is listed under *Older notes on key visuals* and *Remove note* removes it.
- Preview (before the commit): copy `C:/EMK-Dev/VisualStory-storyboard-studio/apps/story/storyboards/sb-round-1-hiring-steps-24d229/` into `apps/story/storyboards/` of this worktree (git-ignored), start `story-3011` from `.claude/launch.json` and open `http://localhost:3011/create?id=sb-round-1-hiring-steps-24d229&step=4`. Check v3 and v1: the nine tiles of the table in *What the hiring-steps storyboard yields* in their groups and order; each close-up shows the element alone (the `milestone` card "01 Role brief", the warning-coloured ring, the heading, each drawing); *Used by* and *In frames* scroll to the frame in *Sheet* and in *Grid*; a note on `milestone` and a frame approval show the warning; the parcel storyboard (any storyboard of the fixtures in `apps/story/storyboards/`, or a new one) still shows its notes. Take one screenshot of the panel for the PR and show it to the lead before committing. Remove nothing from `apps/story/storyboards/` afterwards (it is ignored).
- Docs:
  - `docs/product-modules/story/storyboard-studio.md`: the vocabulary table gains **Building block** ("A thing the storyboard is built from, worked out by code: a template with its copies, an element in two or more key frames, a drawing or an icon. The Review step shows each alone; a note on it changes it in every frame it reaches"); the key-visual row says key visuals now only name and order building blocks; the step-4 sketch shows `Building blocks: [milestone ×5] [step-border ×2] [heading] [drawings…]`; the *Built in P4 and P5* paragraph and the notes paragraph describe the panel (three groups, close-ups alone, *Used by* / *In frames* links, a note per block with the approved-frame warning, older key-visual notes listed with *Remove note*); "above its key visuals" becomes "above its building blocks"; FR-SB-005 reads "Storyboard sheet, grid, building blocks, rough play"; AC-SB-005-1 names the building block and the tests `review-notes.test.ts`, `building-blocks.test.ts`; the *Code* table lists the new files.
  - `AGENTS.md` feature map, the storyboard-studio row: `KeyVisualsStrip` replaced by `BuildingBlocksPanel`, `BlockTile`, `BlockNote`, `KeyVisualNotes`, `block-links.ts`; `packages/story-core/src/key-frames/blocks.ts`, `fixtures/key-frames-blocks.ts`; tests `key-frames-blocks.test.ts`, `building-blocks.test.ts`, `block-links.test.ts`. The element-library row (plan TT) gains "building blocks in the storyboard review (`key-frames/blocks.ts`, TT P4)".
- Acceptance: `pnpm check` green; no file imports `KeyVisualsStrip`; the preview checks above hold and the screenshot is shown.
- Parallel: no (after P4.2 and P4.3)

## Risks and edge cases

- **Stored projects without links.** Template blocks read copies from the answer's `use` when an element has no link, so stored pre-P3 projects and reassembled ones give the same ids. Two cases differ, both rare: a nested template's copies (links only, so absent from a pre-P3 project: no `template:chip` tile there), and a template whose root uses another template (`use: big` in the answer, link `small` after P3): a note on `template:big` written on a pre-P3 version is refused by an update as not in the storyboard. The refusal says so; the author writes the note again.
- **One group per block.** A drawing or an icon seen in two or more frames is a recurring element (its tile says *Drawing* or *Icon*). Chosen so a group says how far a note reaches, not what a block is.
- **Icons.** A built-in icon seen in one frame is a block (*Icon*); a custom icon counts as a drawing. A custom icon is drawn once for the story, so a note on an element that uses it reaches every element that uses it (`reaches`), and the tile's *In frames* shows only the element's own frames.
- **Alone stills.** Other elements are hidden, area backdrops too: a text the model coloured for a light backdrop may read poorly on the stage in its close-up (since P1 the model chooses colours; nothing is remapped). A dimmed element keeps its dimmed opacity in its first frame. A block whose copies are all inside other copies has no close-up.
- **Many blocks.** Every tile draws a `Stage`; a storyboard with many drawings draws many stills (each group scrolls sideways). Not limited in this phase.
- **Long template names.** Element ids are at most 120 characters (`read.ts`); template names have no limit, so a block id may pass the note target limit (200): that tile has no *Note*.
- **The model hears "building block" only in an update request.** The request explains it ("that element", "that template in templates"); the guide is not changed, as decided. Whether models follow such notes is for the optional test round (P6).
- **No fixed blocks.** A block nobody noted is held only by the fixed frames it is in, as any element is today; an update may change it in frames that are not fixed.
- **Merging with P1** (`fix/story-drawing-ink`, in review): P1 touches `Stage.tsx`, `DrawingFace.tsx`, `free/design-faults.ts`, guides and `index.ts`. This phase touches `index.ts` only near the key-frames exports; keep both sides if git flags a hunk.

## Deviations from the master plan

1. **P4.3 and P4.4 swapped.** The master plan has the panel (P4.3) before notes on a block (P4.4). The panel's *Note* writes a note of scope `block`, which must exist in the engine, the doc schema and `NotePlace` first, or the panel does not typecheck. Here P4.3 is the notes (engine, doc, notes lib, the update panel and bar, the view's blocks) and P4.4 the panel with its preview. Same content.
2. **Block ids are prefixed.** The master plan says a block note names "an element or template id". Template names and element ids are separate namespaces (a template `step` and an element `step` can both exist), so the target is `template:<name>` or `element:<id>`.
3. **The sheet carries the blocks** (`KeyFramesSheet.blocks`), so the studio and an update read one list. Not named in the master plan; two small type follow-ups come with it (`sheetOf` of the round report, one test literal).
4. **Interpretations, flagged:** drawings or icons seen in two or more frames go to *Recurring elements* (one group per block); "icons (custom = drawing)" is read as: a custom icon is shown as a drawing and a built-in icon is shown as an icon, both one block per element; old key-visual notes are listed on the panel with *Remove note* (the UI no longer writes them) and are still sent by an update. `FixedInput` keeps its shape: a block note frees frames and key visuals, there are no fixed blocks.

5. **Found in the preview and kept:** `scrollToFrame` uses `behavior: 'auto'` (smooth did not move the page in the app's browser; an instant jump is fine for users). `KEY_VISUAL_MAX_ZOOM = 4` in `key-visual-still.ts`: without it a 20 px element got a camera of about 26 px (about 74 times zoom) and filled its tile with one blurred element; the clamp keeps some surroundings.
6. **Type follow-ups:** `KeyFramesSide.sheet` in `compare.ts` picks `blocks` from P4.1 (not P4.3), because `planUpdate` did not typecheck without it; `review-step.test.ts` was updated for the panel.
7. **`reachElementIds`** (review round 1): a block carries the elements behind `reaches` (its own and those that use its `custom:` icons), so a note on it also frees their key visuals.

## Review

### Round 1

No blocking findings.
- Nits fixed: a second component (`Links`) in `BlockTile.tsx` moved to `BlockLinks.tsx`; `withInside` in `key-visual-still.ts` replaced by the exported `insideOf` of `key-frames/blocks.ts`; `SEEN_OPACITY` imported from the engine instead of a local copy.
- Plan gap fixed: a note on a block freed the frames of every element using the block's own `custom:` icon (`reaches`) but freed key visuals only through `elementIds`; an element such as `star-2` named by a key visual stayed fixed and the update was refused. `fixedInputOf` now uses `reachElementIds`; tested in `key-frames-update.test.ts`.
- Noted, no change: commit becb25f does not build on its own (squash hides it).
- Fix commit: `fix(story): review findings of building blocks (TT P4.fix)`.
