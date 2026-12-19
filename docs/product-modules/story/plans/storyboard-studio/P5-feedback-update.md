# P5 — Feedback, update and versions

Master plan: [master-plan.md](./master-plan.md) · Status: in progress

## Context

P5 makes step 4 of `/create` a place to steer the storyboard: the author approves key frames and writes notes on a key frame, a scene, a key visual and the whole story; *Update storyboard* sends the notes with the approved frames and the untouched key visuals as **fixed input**; code refuses an answer that changes what is fixed; the notes the model did not carry out are named; every update is a new version, and versions can be **compared** and **restored**.

What it must follow:
- Product doc [storyboard-studio.md](../../storyboard-studio.md): Step 4 wireframe and bullets, *Why this flow* 4 ("Change only what is named … approved work is locked") and 5, US-SB-005 (AC-SB-005-1 to -4), FR-SB-006.
- [ADR-010](../../../../technical-architecture/adr-010-key-frames-first.md) Decision 4 (fixed input: "same ids, same boxes in those frames", code refuses an answer that changes them) and the consequence "spec v2's `revise-spec.ts` is the model for its request and for `notApplied`".
- Master plan decisions: "key visuals"; storyboards are files behind `/api/storyboards`; **the autosave PUT never carries `currentVersionId`**; *Restore* has its own route `POST /api/storyboards/[id]/restore` (built in P1, UI here); merges are automatic.
- Rules: root `AGENTS.md` (strict TS, no `any`, immutable updates, one component per file, files ≤ 800 lines, functions < 50 lines, Zod at boundaries, API errors `{ error }` with fixed sentences and no internals, tests in `__tests__/`, `user-event`); `packages/story-core/AGENTS.md` (pure, deterministic, no Node or DOM, no clocks, everything public through `src/index.ts`, a fixture a consumer uses is exported and tested). `apps/story` component conventions as in P2/P4: Tailwind slate classes, `'use client'`, no shadcn; component tests are `.test.ts` with `createElement`, `// @vitest-environment jsdom`, `fakeApi` (`components/create/__tests__/fake-api.ts`), `cleanup` in `afterEach`, no jest-dom; tests that render `Stage` or `StoryViewer` stub `ResizeObserver`. **Never call a real model in tests or in the preview.**

What earlier phases left (verified in this worktree at dfe1798):
- P1: `lib/storyboard-doc.ts`: `StoryboardDoc` with `notes: StoryboardNote[]` (`{ id, scope, target?, versionId?, text, at }`, `STORYBOARD_NOTE_SCOPES` = story, scene, frame, key-visual; private `noteSchema`, `MAX_NOTES` 500, text ≤ 2000), `versions`, `currentVersionId`; `StoryboardEdit` = name, settings, scenes, notes; `VERSION_MODES` includes `update` with `basedOn` (refined: only and always for an update); `restoreRequestSchema`. **No approvals.** Store `lib/server/storyboards.ts`: `updateStoryboard` (takes the edit's four fields), `restoreVersion`, `addVersion` (validates the project, `basedOn` must be an earlier version), `readVersion`. Routes `PUT /api/storyboards/[id]`, `POST …/restore` (`{ doc }`; 400 `The version is not valid.`, 404 `No such storyboard.` / `No such version.`, 500 `The version could not be restored.`), `POST …/versions`.
- P3: story-core `key-frames/` (`readKeyFramesAnswer`, `keyFrameFaults`, `assembleKeyFrames` → `{ project, sheet, faults }`, `keyFramesSheet` with rows `{ snapshotId, sceneId, title, segmentIds, hint }` and key visuals with `frames`, `withRoughTiming`), fixtures `KEY_FRAMES_FIXTURES.parcel` (areas pictures, frames `p1`–`p4`, key visuals `warehouse`, `parcel`) and `.shops` (free pictures with cameras). `apps/story`: `lib/server/key-frames-story.ts` (`checkKeyFramesAnswer`), `agent-rounds.ts` (`chatRounds`, `answerRounds`, `MAX_ROUNDS` 3, `Checked`, `Built`, `Rounds`), `storyboard-run.ts` (`runFromDoc`, `storyboardPrompt`, `checkStoryboardAnswer`, `newVersionOf`), `POST /api/storyboard-agent` (modes `key-frames`, `animated`; runs `model`, `prompt`, `answers`; a version is kept when a round built a project).
- P4: step 4 = `ReviewStep` (owns the sheet/grid and rough-play state, `BoardControls` in `VersionBar`'s children) → `StoryboardBoard` → `KeyVisualsStrip`, `SceneRows` → `FrameRow`, `FrameGrid`; `storyboard-view.ts` (`storyboardView`, `sheetOfVersion`, `FrameView` with `label` `1.2`), `use-storyboard-version.ts`, `use-create-run.ts` (`CreateRun`, `start(mode)`, `onKept(doc, versionId)`), `create-outcome.ts`, `CreateProgress`, `studio-api.ts` (`createVersion`, `readVersion`, `createResponseSchema`), `use-storyboard.ts` (`adopt`, `hasUnsaved`, `flush`, `change`), `StudioWorkspace` (holds `viewedVersionId`, the run, `onKept`), `LimitedField` (counter and paste note). The P4 review said notes per frame can be passed down `StoryboardBoard → SceneRows → FrameRow`, Compare fits as two boards with one toggle, Restore can sit in `VersionBar`.
- Patterns reused: spec v2's revision (`verbs/revision-request.ts`: notes by place, "keep exactly as they are", `notApplied` with `partly`; `verbs/revise-spec.ts`: faults back in the same chat, `NOTHING_CHANGED`; `spec-draft.ts` `notAppliedReplySchema`), the lab's review (`components/lab/review.ts`: one entry per frame, approved **or** sent back with a note; `revision.ts`: approvals carried to the revised storyboard only where the picture came back the same), `mixed-agent`'s `revise` (the earlier answer as the assistant's turn, the notes as the next user turn).

## Design

### Decisions this phase takes

1. **Notes and approvals belong to a version.** Every note and approval the studio writes carries the `versionId` of the version shown when it was written, and its `target` is an id **of that version**: a frame is a snapshot id, a scene is the project's scene id (`project.story.sceneIds`, what the sheet groups by), a key visual is its `keyVisuals` id. Step 4 shows only the notes and approvals of the shown version. So nothing has to move when versions change:
   - a **new version from *Create*** starts with no notes and no approvals (its ids may repeat `p1`… but the pictures are new);
   - a **new version from *Update*** starts with no notes, and with the approvals of its base version **on the frames that were fixed** (they came back the same, checked by code), re-stamped with the new version id. The server writes them in the same `addVersion` that keeps the version (so the runner and any API caller get them too); the studio adds them to its local edit in `onKept`;
   - the **base version keeps its notes** (they are the history of what was asked); the update version records the notes it was sent and which were not applied (`version.update`, below);
   - ***Restore*** changes only which version is current. Notes and approvals stay with their versions; viewing a restored version shows its own.
   P1's remark "notes on a scene that disappears point to no scene (P5 shows them as orphaned)" no longer applies: a note never points into another version.
2. **One note per place and version.** Its id is made from the place (`noteId`), so writing again replaces the text. A frame is **approved or has a note, never both**: *Approve* is disabled while the frame has a note; the note button is hidden while it is approved. Blank text (after trim) removes the note. No confirm dialog anywhere in P5 (the browser pane cancels `confirm()`).
3. **What is fixed in an update** ("Change only what is named"): a key frame **may change** when a note is on it, on its scene, on a key visual seen in it (in the base sheet), or when there is a story note. Every other key frame is fixed, and an **approved key frame is always fixed**, whatever note would free it. A **key visual is fixed** unless a key-visual note names it (a story note names none). This is spec v2's rule ("scenes without notes: keep exactly"), one level finer.
4. **"The same" for a fixed key frame** is checked on the assembled projects (after `assembleKeyFrames`, before the theme), so pictures with areas and free pictures are judged alike, by their resolved boxes. The base side is the base version's answer **assembled again now** with the run's segments and font, not its stored project, so an engine change between the two versions is never blamed on the model. A fixed frame is the same when:
   - it is still a key frame of the answer (same snapshot id) and covers the same segment ids (sheet row);
   - the same elements are seen in it (opacity > `SEEN_OPACITY` 0.01);
   - each seen element's state is the same: `x`, `y`, `width`, `height` within `BOX_TOLERANCE` = 0.5 design px (a child with `parentId` whose state is not `detached`: within `FRACTION_TOLERANCE` = 0.0005, its box being fractions of its parent's), every other numeric field within `STATE_TOLERANCE` = 0.001, every other field equal, a field on one side only = different;
   - each seen element's record (`story.elements`: content, tone, look, fit, parentId, anchor; `focusSnapshotId` ignored) is equal by stable JSON (keys sorted), because one element looks the same in every frame;
   - its camera is the same within `BOX_TOLERANCE` (no camera = the whole frame `0, 0, designWidth, designHeight`).
   The hint into a fixed frame may change (the frame before it may have changed). A fixed key visual is the same when the answer still has it with the same id, name, role and `elementId`, and that element's record is equal. ADR-010's "same ids, same boxes" is this rule; the element record and the segments are added because a text or a colour can change inside the same box.
5. **How the model is told, and what happens on a fault.** The update is one chat: system = the key-frames guide of the doc's current settings; user = the script request (`keyFramesRequest`, as for a create); **assistant = the base version's answer** (its stored text, re-serialised without `notApplied`); user = the update request (notes by handle `N1`…, the fixed key frames and key visuals by id and label, the rules, the `notApplied` field). Faults go back in the same chat (`retryNote`), at most three answers, as every agent route. **Code never puts fixed frames back** into an answer: an element's record is shared by every frame, so a frame pasted back can contradict the changed frames around it, and the result would be a picture nobody checked. An answer with a **fixed-input fault never counts as built**: after three answers that all break the fixed input, **nothing is kept** (P3 keeps a project with faults; an update may not, or AC-SB-005-2 would break). Other faults (stills, hints, a note neither carried out nor listed) are sent back too but do not stop a version from being kept, as in P3.
6. **`notApplied`** is a top-level field of the update answer: `[{ "note": "N2", "partly": false, "reason": "…" }]`, `[]` when every note was carried out (left out = `[]`). Code checks what it can: a handle that is no note, a note listed twice, a frame note whose frame came back the same and is not listed, a scene note whose scene's frames all came back the same, a key-visual note whose key visual and frames came back the same, and an answer where nothing changed with nothing listed. The kept version stores the entries by note id; step 4 shows, on the update version, every note it was sent with **Applied**, **Not applied: <reason>** or **Partly applied: <reason>**, and the frames and key visuals that stayed fixed.
7. **An update keeps the words.** It runs only when the doc's speech segments equal the base version's (`input.script.segments`); otherwise the route answers 400 and the studio disables the button with the reason. Adding or editing scenes during creation is out of scope (roadmap). The doc's **current settings** (style, pace, theme, font, model) are used, as for a create.
8. **An animated draft is not updated** (out of scope, recommended): its answer has transitions and interim pictures, so the fixed-input check and the request of this phase do not fit it; the next plan (animating approved scenes) is where motion is steered. Step 4 shows no notes or *Update* on an animated version, only the line `Notes and updates are for storyboards. Make a new animated draft in step 3.`
9. ***Compare*** shows the **shown version** (right, "after") beside another **storyboard or update** version (left, "before"; default: the shown version's `basedOn`, else the newest earlier storyboard/update version, else the newest other one), frames matched by snapshot id, each row marked **Changed**, **Same**, **New** or **Gone** with what changed, computed by the same `compareKeyFrames` as the fixed-input check, on the two **stored** projects. The compare view is read-only.
10. ***Restore*** sits in `VersionBar` when the shown version is not the current one, with **no confirm**: nothing is lost (the other version stays and can be restored back). It calls the P1 route; the answer's document is adopted; step 4 then shows the current (restored) version.
11. **No cost estimate for an update** in P5 (none measured); the bar says what is sent. P6's "one update with notes" measures it.

### Document changes (`apps/story/src/lib/storyboard-doc.ts`)

```ts
export const NOTE_TEXT_LIMIT = 2000;          // the literal 2000 of noteSchema
const MAX_NOTES = 2000;                       // was 500: notes accumulate over versions
const MAX_APPROVALS = 4000;
/** Run modes of `/api/storyboard-agent`: the two create actions and *Update storyboard*. */
export const AGENT_MODES = ['key-frames', 'animated', 'update'] as const;
export type AgentMode = (typeof AGENT_MODES)[number];

export interface StoryboardApproval {
  versionId: string;
  /** A key frame (snapshot id) of that version. */
  frameId: string;
  at: string;
}
export interface VersionNotApplied { noteId: string; partly: boolean; reason: string }
/** What an update was sent and what came of it (only on a version of mode 'update'). */
export interface VersionUpdate {
  /** The notes sent, as they were on the base version, in the order of their handles N1, N2, …. */
  notes: StoryboardNote[];
  /** What was fixed: key frames (approved ones also in `approved`) and key visuals, by id. */
  fixed: { frames: string[]; approved: string[]; keyVisuals: string[] };
  notApplied: VersionNotApplied[];
}
// StoryboardVersion gains `update?: VersionUpdate`; NewVersion gains `update?: VersionUpdate`.
// StoryboardDoc gains `approvals: StoryboardApproval[]`; StoryboardEdit = Pick<…, 'name' | 'settings' | 'scenes' | 'notes' | 'approvals'>.
export const storyboardNoteSchema;          // the former private noteSchema, exported
export const storyboardApprovalSchema;      // strictObject { versionId: VERSION_ID, frameId: string 1..120, at: iso }
```

Schema rules: `approvals` in the doc schema is `z.array(storyboardApprovalSchema).max(MAX_APPROVALS).default([])` (documents written before P5 have none) and refined unique per (`versionId`, `frameId`); in `storyboardEditSchema` it is **required** (the studio always sends it). `update` (both version schemas): `strictObject({ notes: z.array(storyboardNoteSchema).max(200), fixed: strictObject({ frames, approved, keyVisuals: z.array(z.string().min(1).max(120)).max(200) }), notApplied: z.array(strictObject({ noteId, partly: boolean, reason: string 1..300 })).max(200) })`, optional, refined: only a version of mode `update` has it; every `notApplied.noteId` is the id of one of its `notes`. `newStoryboard` adds `approvals: []`. `STORYBOARD_MODES` and `StoryboardMode` stay as they are (create actions only; estimates keep using them).

### Notes and approvals (`apps/story/src/lib/storyboard-notes.ts`, client-safe, pure)

```ts
export type NotePlace = { scope: 'story' } | { scope: 'scene' | 'frame' | 'key-visual'; target: string };
/** `n-<versionId>-<scope>-<FNV-1a 32 of target, base 36>`; 'story' has no target part. Matches the note id rule. */
export function noteId(versionId: string, place: NotePlace): string;
export function notesOf(notes: readonly StoryboardNote[], versionId: string): StoryboardNote[];
export function noteAt(notes: readonly StoryboardNote[], versionId: string, place: NotePlace): StoryboardNote | undefined;
/** Sets one place's note on one version: replaces text and `at` (id kept), adds it at the end, or removes it when the text is blank after trim. Text stored as typed. Never changes the input. */
export function withNote(notes: readonly StoryboardNote[], versionId: string, place: NotePlace, text: string, now: Date): StoryboardNote[];
export function approvalsOf(approvals: readonly StoryboardApproval[], versionId: string): StoryboardApproval[];
export function isApproved(approvals: readonly StoryboardApproval[], versionId: string, frameId: string): boolean;
/** Adds (once) or removes one approval; the same array when nothing changes. */
export function withApproval(approvals: readonly StoryboardApproval[], versionId: string, frameId: string, approved: boolean, now: Date): StoryboardApproval[];
/** The approvals of `basedOn` on `fixedFrames`, copied for `versionId` with `at` = now (for `addVersion`). */
export function carriedApprovals(approvals: readonly StoryboardApproval[], basedOn: string, versionId: string, fixedFrames: readonly string[], now: Date): StoryboardApproval[];
/** The local list plus the server's approvals of `versionId` that it lacks; the same array when none (for `onKept`). */
export function withApprovalsOf(local: readonly StoryboardApproval[], server: readonly StoryboardApproval[], versionId: string): StoryboardApproval[];
/** The doc's speech segments (`storyboardPlan(scenes).segments`) differ from `version.input.script.segments`. */
export function wordsChanged(scenes: readonly StoryboardScene[], version: StoryboardVersion): boolean;
```

P5.4 adds to the same file (it needs the engine types of P5.3):

```ts
/** The base version's notes with non-blank text as the engine's request: handles N1… in the order story, scenes (sheet order), frames (sheet order), key visuals (sheet order); a target not in the sheet last in its scope. `noteIds[i]` is the doc note id of handle N(i+1). Approved: the version's approvals, in sheet order. */
export function updateRequestOf(notes: readonly StoryboardNote[], approvals: readonly StoryboardApproval[], versionId: string, sheet: KeyFramesSheet): { request: UpdateRequest; noteIds: string[] };
```

### The engine (`packages/story-core/src/key-frames/compare.ts`, `update.ts`)

`compare.ts`:

```ts
export const BOX_TOLERANCE = 0.5;
export const FRACTION_TOLERANCE = 0.0005;
export const STATE_TOLERANCE = 0.001;
/** One side of a comparison: an assembled storyboard (unthemed or both themed alike). */
export interface KeyFramesSide { project: Project; sheet: Pick<KeyFramesSheet, 'rows' | 'keyVisuals'> }
export type ChangeKind = 'same' | 'changed' | 'new' | 'gone';
export type FrameDifference =
  | { kind: 'missing' }
  | { kind: 'segments'; before: string[]; after: string[] }
  | { kind: 'camera' }
  | { kind: 'shown'; elementId: string }    // seen now, not before
  | { kind: 'hidden'; elementId: string }   // seen before, not now
  | { kind: 'state'; elementId: string }    // place, size or another state field
  | { kind: 'element'; elementId: string }; // its record: content, tone, look, …
export interface FrameChange { frameId: string; change: ChangeKind; differences: FrameDifference[] }
export interface KeyVisualChange { id: string; change: ChangeKind }
export interface KeyFramesComparison { frames: FrameChange[]; keyVisuals: KeyVisualChange[] }
export interface FixedInput { frames: string[]; approved: string[]; keyVisuals: string[] }

/** `1.2` per snapshot id: scene number in row order of first appearance, frame number in its scene, both from 1. */
export function frameLabels(sheet: Pick<KeyFramesSheet, 'rows'>): Map<string, string>;
/** [] when the frame is the same (Decision 4); `[{ kind: 'missing' }]` when `after` has no row for it. Order: segments, camera, then per element id (sorted) shown, hidden, state, element. */
export function frameDifferences(before: KeyFramesSide, after: KeyFramesSide, frameId: string): FrameDifference[];
/** Frames: `after`'s rows in order (same, changed or new), then `before`'s rows that are gone, in their order. Key visuals: `after`'s in order (same, changed, new), then gone ones. */
export function compareKeyFrames(before: KeyFramesSide, after: KeyFramesSide): KeyFramesComparison;
/** The faults of an answer that changed fixed input, in words for the model (texts below); [] when it kept it. */
export function fixedFrameFaults(before: KeyFramesSide, after: KeyFramesSide, fixed: FixedInput): string[];
```

`SEEN_OPACITY` (0.01) is exported from `sheet.ts` and used by both. Fault texts of `fixedFrameFaults` (`<why>` = `approved` when the id is in `fixed.approved`, else `no note is about it`; `<label>` from `frameLabels(before.sheet)`):
- `Key frame "<id>" (<label>) is fixed (<why>) but is missing. Return it exactly as it was.`
- `Key frame "<id>" (<label>) is fixed (<why>) but changed: <parts joined by "; ">. Return it exactly as it was.` with parts: segments `it covers <after ids joined by ", "> instead of <before ids>`; camera `its camera moved`; shown `"<el>" is new in it`; hidden `"<el>" is no longer in it`; state `"<el>" has another place or size`; element `"<el>" looks different (an element looks the same in every key frame: change its look only when it is in no fixed key frame)`.
- `Key visual "<id>" is fixed (no note names it) but is missing. Keep it in "keyVisuals" with the same element.`
- `Key visual "<id>" is fixed (no note names it) but changed: <its name, role or element changed | its element "<el>" looks different>. Return it as it was.`

`update.ts`:

```ts
export const UPDATE_NOTE_SCOPES = ['story', 'scene', 'frame', 'key-visual'] as const;
export type UpdateNoteScope = (typeof UPDATE_NOTE_SCOPES)[number];
export interface UpdateNote {
  /** 'N1', 'N2', … */
  handle: string;
  scope: UpdateNoteScope;
  /** Project scene id, snapshot id or key-visual id; absent for 'story'. */
  target?: string;
  text: string;
}
export interface UpdateRequest { notes: readonly UpdateNote[]; /** Approved key frames, by snapshot id. */ approved: readonly string[] }
export interface NotAppliedNote { note: string; partly: boolean; reason: string }
export const notAppliedEntrySchema;   // z.object({ note: /^N[1-9][0-9]{0,2}$/, partly: boolean nullish → false, reason: trimmed 1..300 })

/** Decision 3. Frames in sheet order; approved = request.approved that are rows; key visuals in sheet order. */
export function fixedInputOf(sheet: Pick<KeyFramesSheet, 'rows' | 'keyVisuals'>, request: UpdateRequest): FixedInput;
/** Why the request cannot be sent (texts below); [] when it can. */
export function updateRequestFaults(sheet: Pick<KeyFramesSheet, 'rows' | 'keyVisuals'>, request: UpdateRequest): string[];
/** The user turn after the base answer (text below). */
export function keyFramesUpdateRequest(base: KeyFramesSide, request: UpdateRequest, fixed: FixedInput): string;
/** The answer without `notApplied`, its entries, and the faults of the field. Never changes the input; a value that is not an object comes back as it is with no entries. */
export function splitUpdateAnswer(answer: unknown, request: UpdateRequest): { answer: unknown; notApplied: NotAppliedNote[]; faults: string[] };
/** Notes neither carried out nor listed, and "nothing changed" (Decision 6). */
export function updateNoteFaults(base: KeyFramesSide, comparison: KeyFramesComparison, request: UpdateRequest, notApplied: readonly NotAppliedNote[]): string[];
```

`updateRequestFaults` texts: `There are no notes to update from.`; `A note names scene "<t>", which is not in this storyboard.` (same for `key frame`, `key visual`); `Key frame "<id>" is approved but is not in this storyboard.`; `Key frame "<id>" is approved and has a note: remove one of the two.`

`splitUpdateAnswer` faults: not an array → `"notApplied" is a list of { "note": "N1", "partly": false, "reason": "…" }, [] when every note was carried out.`; an entry that fails the schema → the same sentence once; `"notApplied" names "<h>", which is no note.`; `"notApplied" names "<h>" twice.`

`updateNoteFaults` (none of these when nothing changed and `notApplied` is empty: then only `Nothing changed. Carry out each note, or list it in "notApplied" with the reason.`; "changed" = some frame changed, new or gone, or some key visual not same):
- frame note, frame `same`, not listed: `Note <h> on key frame "<id>" (<label>) is not carried out: the frame came back the same. Carry it out, or list <h> in "notApplied" with the reason.`
- scene note, every base frame of the scene `same` and no new frame in it (new frames belong to the scene of their row), not listed: `Note <h> on scene <n> is not carried out: …` (same ending).
- key-visual note, key visual `same` and every base frame it is seen in `same`, not listed: `Note <h> on key visual "<id>" is not carried out: …`.

`keyFramesUpdateRequest` text (exact lines; note text trimmed, inner line breaks as spaces; scene `<n>` and titles from `base.project.story`, labels from `frameLabels`):

```
Update the storyboard of your answer above. Carry out each note below and change nothing the notes do not ask for.

Notes of the author:
- N1 · the whole story: <text>
- N2 · scene 2 "On the road" (key frames 2.1, 2.2): <text>
- N3 · key frame "p3" (2.1 "To the door"): <text>
- N4 · key visual "parcel" (The parcel, element "parcel", in key frames 1.2, 2.1, 2.2): <text>

Fixed: return these exactly as in your answer above.
- Key frames: p1 (1.1, approved), p2 (1.2). Same id, the same elements in the same places and sizes, the same contents and looks, the same camera, the same segments. Their hints may change when the key frame before them changed.
- Key visuals: warehouse. Same id, name, role and element, and the element looks the same.

How to carry out the notes:
- A note on a key frame changes that frame; it may add a key frame next to it, or remove it. The segments of a removed key frame go to a key frame next to it that is not fixed.
- A note on a scene may change the key frames of that scene that are not fixed. A note on the whole story may change every key frame that is not fixed.
- A note on a key visual changes its element, and so every key frame it is in. An element looks the same in every key frame, so an element seen in a fixed key frame cannot change its look: list such a note in "notApplied" and name the fixed key frame.
- Keep the ids of the key frames, elements and key visuals you keep; a new key frame gets a new id.
- The words are the author's: every segment stays, exactly once, in order, in its scene.
- Never make a different change in place of the one asked. When a note, or a part of it, cannot be carried out, leave that part as it is and list the note in "notApplied" with a short reason the author can act on; "partly": true when the rest of the note was carried out.

Answer with the whole storyboard as JSON, in the same shape as before, with one more field:
"notApplied": [{ "note": "N2", "partly": false, "reason": "…" }]
Use [] when every note was carried out.
```

With nothing fixed of a kind: `- Key frames: none.` / `- Key visuals: none.`; approved frames say `(<label>, approved)`, the others `(<label>)`.

Fixture (`fixtures/key-frames.ts`, added): `KEY_FRAMES_UPDATE_FIXTURE: KeyFramesUpdateFixture = { base: PARCEL, request, answer }` with `request = { notes: [{ handle: 'N1', scope: 'frame', target: 'p3', text: 'Show a truck instead of the house.' }, { handle: 'N2', scope: 'key-visual', target: 'parcel', text: 'Make the parcel green.' }], approved: ['p1', 'p2'] }` and `answer` = the parcel answer with element `house` replaced by `icon('truck', 'truck', 'primary')`, `p3.contents = row(['parcel', 'truck'])`, p3's hint text `The parcel goes on while a truck takes the warehouse's place.`, and `notApplied: [{ note: 'N2', partly: false, reason: 'The parcel is in the approved key frame 1.2, so its colour stays as it is.' }]`. Fixed for it: frames `p1`, `p2` (both approved), key visuals `warehouse`.

### The route's `update` mode (`apps/story/src/lib/server/storyboard-update.ts`, the route)

`POST /api/storyboard-agent` body: `mode: z.enum(AGENT_MODES)` and `basedOn: z.string().regex(VERSION_ID).optional()`. Shape rules (`shapeError`, added): `update` → `Send the storyboardId and the version to update ("basedOn").` when either is missing; `basedOn` with another mode → `Only an update takes "basedOn".`; inline settings or segments with `update` fall under the existing rules (a `storyboardId` excludes them). `GET` lists `modes: AGENT_MODES`.

```ts
export interface UpdatePlan {
  /** From `runFromDoc(doc, 'key-frames')`, model override applied by the route. */
  run: StoryboardRun;
  basedOn: string;
  /** The base answer assembled again now (unthemed) and its text without `notApplied` (`JSON.stringify` of the parsed answer). */
  base: KeyFramesSide & { answerText: string };
  /** The doc notes sent, in handle order; `request.notes[i]` is `notes[i]`. */
  notes: StoryboardNote[];
  request: UpdateRequest;
  fixed: FixedInput;
}
export type PlanResult = { ok: true; plan: UpdatePlan } | { ok: false; status: 400 | 404; error: string };
export interface UpdateResult extends StoryboardResult { notApplied: NotAppliedNote[] }
/** Pure. `base`: what `readVersion` gave, null when none. */
export function planUpdate(doc: StoryboardDoc, run: StoryboardRun, basedOn: string, base: { version: StoryboardVersion; answer: string | null } | null): PlanResult;
/** [system, user (script request), assistant (base.answerText), user (keyFramesUpdateRequest)]. */
export function updateMessages(plan: UpdatePlan, prompt: StoryboardPrompt): ChatMessage[];
/** { guideVersion, system, user: `${prompt.user}\n\n--- assistant: the answer of ${basedOn} ---\n${answerText}\n\n--- user ---\n${update text}` }. */
export function updatePromptRecord(plan: UpdatePlan, prompt: StoryboardPrompt): PromptRecord;
/** parseAnswer → splitUpdateAnswer → answerSceneFaults (stops) → checkKeyFramesValue → fixedFrameFaults (any → value null) → updateNoteFaults; value themed with `withThemePreset(project, run.theme)`. */
export function checkUpdateAnswer(plan: UpdatePlan, answer: string): Checked<UpdateResult>;
export interface UpdateVersionArgs extends Omit<NewVersionArgs, 'built' | 'run'> { plan: UpdatePlan; built: Built<UpdateResult> }
/** mode 'update', basedOn, `v3Input` as `newVersionOf` (format 'key-frames') plus `note` `Update of <v>: <n> note(s); fixed: <k> key frame(s), <m> key visual(s).`, the built answer and project, `updatePromptRecord`, `update: { notes, fixed, notApplied by note id }`. */
export function newUpdateVersionOf(args: UpdateVersionArgs): NewVersion;
```

`planUpdate` answers, in this order: base null → 404 `No such version.`; base mode `animated` → 400 `Only a storyboard can be updated; version <v> is an animated draft.`; `run.segments` ≠ `base.version.input.script.segments` → 400 `The words changed since version <v>. An update keeps the words of the version it starts from: create a new storyboard in step 3.`; base answer null, not JSON, or `assembleKeyFrames` gives no project (its `notApplied` split off first) → 400 `Version <v> can no longer be read as a storyboard, so it cannot be updated.`; `updateRequestOf(...).request` has no notes → 400 `Version <v> has no notes: write a note first.`; other `updateRequestFaults` → 400 with the first.

`lib/server/key-frames-story.ts` gains `checkKeyFramesValue(answer: unknown, segments, id, options)` (everything `checkKeyFramesAnswer` does after `parseAnswer`); `checkKeyFramesAnswer` calls it. `lib/server/agent-rounds.ts` gains `chatRoundsFrom(chat, messages: readonly ChatMessage[], check)`; `chatRounds(chat, system, user, check)` becomes `chatRoundsFrom(chat, [system, user], check)`.

Route flow for `update` (one function `runUpdate(data)` plus helpers, each < 50 lines): read the doc (500 `The storyboard could not be read.`, 404 `No such storyboard.`), `runFromDoc(doc, 'key-frames')` (400), model override as today, `readVersion(id, basedOn)` (throws → 500 `The storyboard could not be read.`), `planUpdate` (its status and error), `storyboardPrompt(run)` (500 `The guide could not be loaded.`); run `prompt` → `{ ok, mode: 'update', system, user, update: <update text>, guideVersion }`; run `answers` → `answerRounds(answers, check)`; run `model` → `chatRoundsFrom(chat, updateMessages(...), check)` with `ANSWER_SCHEMAS['key-frames']`. Saving as today (`addVersion`; 404, 409, 500 sentences unchanged) with `newUpdateVersionOf`. The response is the create response with `mode: 'update'` and three more fields: `basedOn`, `fixed`, `notApplied` (`VersionNotApplied[]` of the built round, `[]` when none). An update that built nothing answers 200 with `saved: null`, as a create.

Store (`addVersion`): for a version with `mode: 'update'` and an `update` record, the next document also gets `carriedApprovals(doc.approvals, basedOn, newId, update.fixed.frames, now)` appended. `updateStoryboard` takes the edit's five fields.

### The studio (`components/create/`)

```ts
// review-actions.ts (types only)
export interface ReviewActions {
  /** All notes and approvals of the doc (local edit). */
  notes: readonly StoryboardNote[];
  approvals: readonly StoryboardApproval[];
  /** The doc's scenes: an update needs the words of its base version. */
  scenes: readonly StoryboardScene[];
  setNote(versionId: string, place: NotePlace, text: string): void;
  setApproved(versionId: string, frameId: string, approved: boolean): void;
  /** The create/update run of the workspace. */
  run: CreateRun;
  /** Makes a version current; throws the route's sentence. */
  restore(versionId: string): Promise<void>;
}
// board-review.ts
export interface BoardReview {
  noteText(place: NotePlace): string;
  isApproved(frameId: string): boolean;
  setNote(place: NotePlace, text: string): void;
  setApproved(frameId: string, approved: boolean): void;
  /** A run is under way: notes and approvals are read-only. */
  isLocked: boolean;
}
export function boardReview(actions: ReviewActions, versionId: string): BoardReview;
```

- `ReviewStepProps` gains `actions?: ReviewActions` (absent: step 4 is view-only, as in P4; the P4 tests stay as they are). `StudioWorkspace` builds it: `setNote` → `change((edit) => ({ ...edit, notes: withNote(edit.notes, …, new Date()) }))`, `setApproved` likewise with `withApproval`, `restore` → `restoreStoryboardVersion(doc.id, versionId)`, `adopt(answer)`, `setViewedVersionId(null)`.
- `StoryboardBoard`, `SceneRows`, `FrameRow`, `KeyVisualsStrip`, `FrameGrid` take an optional `review?: BoardReview` (absent: as in P4).
- `CreateRun` gains `update(basedOn: string): Promise<void>` (same flow as `start`: flush, refuse when unsaved, ask with `updateVersion`, `onKept`); `CreateRunState.mode` and `CreateOutcome.mode` become `AgentMode`; `CreateOutcome` gains `notApplied: number`. `studio-api.ts`: `updateVersion(id, basedOn)` posts exactly `{ mode: 'update', storyboardId: id, basedOn }`; `CreateResponse` gains `basedOn?: string`, `notApplied: VersionNotApplied[]` (`.default([])`), `mode: AgentMode`; `restoreStoryboardVersion(id, versionId): Promise<StoryboardDoc>` posts `{ versionId }` to `/api/storyboards/<id>/restore` (rejected fetch → `No connection to the app.`; route errors through `json`; a body that is no doc → `The storyboard could not be read.`).
- `StudioWorkspace.onKept(server, versionId)`: `adopt(server)`; then when `withApprovalsOf(edit.approvals, server.approvals, versionId)` adds any, `change` with it; then `setViewedVersionId(versionId)` and, on step 3, `go(4)` (as today).
- `useStoryboard.adopt` (and so `onSaved`) ignores a server document whose `updatedAt` is earlier than the local document's (`Date.parse`), so a late answer cannot undo a newer one (a restore, a kept version).

UI texts (exact):

| Where | What |
|---|---|
| `FrameReview` (under the hint in `FrameRow`) | `<button aria-pressed>Approve</button>`; approved: a badge `✓ Approved` and the button stays (pressed; pressing again unapproves). With a note: *Approve* disabled and the line `Remove the note to approve this frame.` `<button aria-expanded>Note</button>` (hidden while approved) opens `NoteBox` labelled `Note on frame <label>`; with text the box is open; `Remove note` clears it. |
| `SceneRows` | after each scene's list, `NoteBox` labelled `Note on scene <n> · <title>` (`sceneLabel`), always shown. |
| `KeyVisualsStrip` card | `<button aria-expanded>Note</button>` → `NoteBox` labelled `Note on key visual <name>`; when the key visual is seen in approved frames of this version and the card has a note or its note box is open (product owner, 2026-12-19, review round 2): `It is in the approved frame(s) <labels>, so an update cannot change its look. Unapprove them to let it change.` |
| below the sheet | `NoteBox` labelled `Note on the story`, then `UpdateBar`. |
| `FrameGrid` | per frame `✓` with `aria-label="Approved"` and `✎` with `aria-label="Has a note"`; no controls. |
| `NoteBox` | `LimitedField` kind `textarea`, `limit={NOTE_TEXT_LIMIT}`, `rows={2}`, `label` as above, placeholder `What should change?`; disabled while `isLocked`. |
| `UpdateBar` (`<section aria-label="Update">`) | primary button `Update storyboard`; line `Sends <n> note(s) on <v>. Stays as it is: frames <labels> · key visuals <names>` (`none` when empty; from `fixedInputOf(sheet, request)`); disabled with a reason line: no notes → `Write a note on a frame, a scene, a key visual or the story first.`; words changed → `The words changed since this version, and an update keeps them. Make a new storyboard in step 3.`; a run under way → no line. Beside it a disabled `Animate` with `(next plan)`. |
| `UpdateNotesPanel` (update versions, above the board) | `<section aria-label="Notes of this update">`, heading `Update of <basedOn>`, line `<n> note(s) sent · <k> not applied`, per note `<place>: “<text>”` and its state `Applied` / `Not applied: <reason>` / `Partly applied: <reason>`; then `Stayed as they were: frames <labels> · key visuals <names>`. Places: `The story`, `Scene <n> · <title>`, `Frame <label> <title>`, `Key visual <name>`, each from the update version's view when the id is in it, else `Scene "<id>"`, `Frame "<id>" (not in this version)`, `Key visual "<id>"`. No `update` record: `No record of the notes of this update.` |
| `CreateProgress` | asking: `The model writes the whole updated storyboard at once · …`; result: after `Kept as version …`, when `notApplied > 0`: `<k> note(s) not applied: see the notes of this update.` |
| `VersionBar` | option text of an update `<id> · Update of <basedOn> · <date>`; when the shown version is not current: `<button>Restore this version</button>` (`Restoring…` and disabled while it runs; an error as `role="alert"` under the bar). |
| `BoardControls` | `<button aria-pressed>Compare</button>` before *Rough play*, disabled when there is no other storyboard/update version; while comparing only *Compare* shows. |
| `CompareView` (`<section aria-label="Compare">`) | `<select aria-label="Compare with">` (candidates newest first, option text as `VersionBar`'s), the heads `<left id> · <label>` and `<right id> · <label> (shown)`, the summary, the key-visual lines, `<ol aria-label="Compared key frames">` of `CompareRow`s. |
| `CompareRow` (`<li data-snapshot-id data-change>`) | left still (`FrameStill` label `Before: Frame <label> <title>`) or `Not in <left id>`; right still (`After: …`) or `Not in <right id>`; the label and title, the mark `Changed` / `Same` / `New` / `Gone`, the difference lines. |
| animated version in step 4 | `Notes and updates are for storyboards. Make a new animated draft in step 3.` |

Compare in words (`storyboard-compare.ts`, pure):

```ts
export interface CompareSide { version: StoryboardVersion; project: Project; answer: string | null }
export interface CompareRow { frameId: string; label: string; title: string; change: ChangeKind; left: FrameView | null; right: FrameView | null; lines: string[] }
export interface VersionComparison { rows: CompareRow[]; summary: string; keyVisualLines: string[] }
/** Sides through `sheetOfVersion` and `storyboardView`; `compareKeyFrames`; rows as its frames (label/title from the right view, from the left one for a gone frame). */
export function compareVersions(left: CompareSide, right: CompareSide): VersionComparison;
/** Storyboard and update versions other than `shownId`, newest first. */
export function compareCandidates(versions: readonly StoryboardVersion[], shownId: string): StoryboardVersion[];
/** Decision 9; null when there is no candidate. */
export function defaultCompareWith(versions: readonly StoryboardVersion[], shown: StoryboardVersion): string | null;
/** state `<name> moved or changed size`, shown `<name> is new here`, hidden `<name> is gone`, element `<name> looks different`, camera `The view changed`, segments `Covers other words`, missing `Gone`; `<name>`: the key visual's name when the element is one (`The parcel`), else the element id in quotes (`"truck"`). */
export function differenceText(difference: FrameDifference, names: ReadonlyMap<string, string>): string;
/** `<k> of <n> key frames changed` (+ ` · <m> new`, ` · <g> gone`); `No key frame changed` when none of the three. */
export function compareSummary(comparison: KeyFramesComparison): string;
```

Key-visual lines: `<name> changed`, `<name> is new`, `<name> is gone` (name from the side that has it); none for `same`.

## Steps

### [x] P5.1 Notes and approvals in the document

- Files:
  - `apps/story/src/lib/storyboard-doc.ts` (change): Design § Document changes (`NOTE_TEXT_LIMIT`, `MAX_NOTES` 2000, `MAX_APPROVALS`, `AGENT_MODES`, `AgentMode`, `StoryboardApproval`, `VersionNotApplied`, `VersionUpdate`, `storyboardNoteSchema`, `storyboardApprovalSchema`, `approvals` in the doc and the edit, `update` on both version schemas, `newStoryboard` with `approvals: []`).
  - `apps/story/src/lib/storyboard-notes.ts` (create): Design § Notes and approvals, all but `updateRequestOf`.
  - `apps/story/src/lib/server/storyboards.ts` (change): `updateStoryboard` takes `approvals` too; `addVersion` keeps `update` and appends `carriedApprovals` for an update (Design § The route's `update` mode, last paragraph).
  - `apps/story/src/components/create/autosave.ts` (change): `editOf` picks `approvals` too.
  - `apps/story/src/app/api/storyboards/[id]/route.ts` (change): the PUT's doc comment names approvals; no other change.
- Tests:
  - `apps/story/src/lib/__tests__/storyboard-doc.test.ts` (extend): a P4-era document without `approvals` parses with `approvals: []`; an edit without `approvals` is refused; two approvals of the same version and frame are refused; an approval with `versionId` `x1` is refused; a version of mode `storyboard` with `update` is refused; an update whose `notApplied.noteId` is not one of its notes is refused; an update without `update` passes; 2000 notes pass, 2001 do not; `AGENT_MODES` is `['key-frames', 'animated', 'update']`.
  - `apps/story/src/lib/__tests__/storyboard-notes.test.ts` (create): `noteId` is the same for the same place and version, differs for another version, scope or target, and matches `/^[a-z0-9-]{1,64}$/` for a target of 120 characters with capitals and `_`; `withNote` adds a note with that id, `versionId`, `scope`, `target` (none for story) and `at`; writing again replaces text and `at` and keeps the id and position; blank text (`'  '`) removes it; another version's note at the same place is untouched; the input deep-equals a copy taken before; `notesOf` keeps stored order; `withApproval` adds once (a second add returns the same array), removes, and leaves other versions; `carriedApprovals` copies only the base's approvals on fixed frames, with the new version id and `at`; `withApprovalsOf` adds the server's approvals of the new version that the local list lacks and returns the same array when there are none; `wordsChanged` false for the parcel scenes against a version whose `input.script.segments` are the four parcel texts, true after one word of scene 2 changes.
  - `apps/story/src/lib/server/__tests__/storyboards.test.ts` (extend): `updateStoryboard` stores `approvals` and still never touches `versions` or `currentVersionId`; `addVersion` of an update with `update.fixed.frames ['p1','p2']` on a doc whose v1 approvals are `p1`, `p3` appends one approval `{ versionId: 'v2', frameId: 'p1' }` and keeps v1's; a `storyboard` version carries nothing; the `update` record reads back equal through `readVersion`.
  - `apps/story/src/app/api/storyboards/__tests__/routes.test.ts` (extend): PUT with `approvals` → 200 and the store got them; PUT without `approvals` → 400 `The storyboard is not valid.`.
  - `apps/story/src/components/create/__tests__/autosave.test.ts` (extend): `editOf` of a doc returns exactly the five fields.
  - Existing tests that build an edit or a doc by hand gain `approvals: []` where the schema needs it; no other change to them.
- Docs: `docs/product-modules/story/storyboard-studio.md`, *The storyboard document*: notes and approvals belong to a version (a note on the story, a scene, a frame or a key visual of that version; an approval on a key frame of it); an update starts with the approvals of the frames that stayed fixed; the API table: PUT replaces name, settings, scenes, notes **and approvals**.
- Acceptance: `pnpm --filter @visual-flow/story test` and `typecheck` pass; the P1–P4 tests pass (with `approvals: []` added where a literal needs it). A storyboard folder written before P5 still opens on `/create` (by hand, any old `apps/story/storyboards/*` or the P4.6 seed).
- Parallel: no (P5.3 may run beside it, see P5.3)

### [x] P5.2 Notes and approvals in step 4

- Files:
  - `apps/story/src/components/create/review-actions.ts`, `board-review.ts` (create): Design § The studio.
  - `apps/story/src/components/create/NoteBox.tsx`, `FrameReview.tsx` (create): the table's rows.
  - `apps/story/src/components/create/FrameRow.tsx`, `SceneRows.tsx`, `KeyVisualsStrip.tsx`, `FrameGrid.tsx`, `StoryboardBoard.tsx` (change): optional `review?: BoardReview` passed down; the controls of the table when it is there; `StoryboardBoard` also renders the story `NoteBox` below the sheet (not below the grid).
  - `apps/story/src/components/create/ReviewStep.tsx` (change): optional `actions`; `boardReview(actions, version.id)` for a `storyboard` or `update` version with a project; the animated line; `isLocked` while `actions.run.state.kind` is `saving` or `asking`.
  - `apps/story/src/components/create/StudioWorkspace.tsx` (change): builds `actions` with all four members as the Design says (`setNote`, `setApproved`, `run`, `restore`); the *Restore* button that calls `restore` comes in P5.5.
  - `apps/story/src/components/create/studio-api.ts` (change): `restoreStoryboardVersion` (Design), so `restore` is real from this step on.
- Tests:
  - `components/create/__tests__/parcel-versions.ts` (create, test helper): `PARCEL_ANSWER` (fixture answer as text), `PARCEL_PROJECT` (assembled, through JSON), `parcelDoc(over?)`: `storedDoc` with the parcel scenes and a `storyboard` v1 made by GPT-6.2 Sol, current `v1`; P5.5 adds the update side.
  - `components/create/__tests__/review-notes.test.ts` (create; `ReviewStep` with a harness holding `notes` and `approvals` in state and a fake `run` idle; parcel v1; `ResizeObserver` stubbed): *Note* on frame 1.2 opens `Note on frame 1.2`; typing `Bigger parcel` sets one note `{ scope: 'frame', target: 'p2', versionId: 'v1' }`; *Approve* is disabled with `Remove the note to approve this frame.`; *Remove note* deletes it and *Approve* is enabled; *Approve* on 1.1 sets `aria-pressed="true"`, shows `✓ Approved`, hides its *Note* button; pressing again unapproves; the scene box `Note on scene 2 · On the road` writes a `scene` note with target `delivery`; the key visual *The parcel* note writes `key-visual` `parcel`; with 1.2 approved its card says `It is in the approved frame(s) 1.2, so an update cannot change its look. Unapprove them to let it change.`; `Note on the story` writes a `story` note without target; notes of `v2` in the harness are not shown on v1; with the run `asking` every note box and button is disabled; *Grid* shows `Approved` and `Has a note` marks and no controls; a paste of 2 100 characters into a note keeps 2 000 and shows the cut note (`LimitedField`); with *Rough play* on, typing a space in a note leaves the player's `Play` button as it was; without `actions` the P4 view has no *Approve*, *Note* or note boxes; an `animated` version shows the animated line.
  - `components/create/__tests__/studio-api.test.ts` (extend): `restoreStoryboardVersion` posts exactly `{ versionId: 'v1' }` to `/api/storyboards/<id>/restore`, parses `{ doc }`, throws `No such version.` on 404 and `No connection to the app.` on a rejected fetch.
  - `components/create/__tests__/storyboard-studio.test.ts` (extend): at step 4 with `fakeApi` (doc GET, version GET, PUT echo), approving 1.1 and writing a frame note sends, after 800 ms, one PUT whose body has `approvals` `[{ versionId: 'v1', frameId: 'p1', … }]` and the note, and no `currentVersionId`.
- Docs: `docs/product-modules/story/storyboard-studio.md`, Step 4: approve a frame or write a note on it (never both), a note per scene, per key visual (with the approved-frame warning) and for the story; notes are kept with the version they were written on.
- Acceptance: `pnpm --filter @visual-flow/story test` and `typecheck` pass; P4's `review-step.test.ts` passes unchanged. By hand (P5.7 walks it): notes and approvals survive a reload.
- Parallel: no

### [x] P5.3 The update in the engine: compare, fixed input, request, `notApplied`

- Files:
  - `packages/story-core/src/key-frames/compare.ts` (create): Design § The engine, `compare.ts`.
  - `packages/story-core/src/key-frames/update.ts` (create): Design § The engine, `update.ts`.
  - `packages/story-core/src/key-frames/sheet.ts` (change): export `SEEN_OPACITY`.
  - `packages/story-core/src/fixtures/key-frames.ts` (change): `KeyFramesUpdateFixture` (`{ base: KeyFramesFixture; request: UpdateRequest; answer: Record<string, unknown> }`) and `KEY_FRAMES_UPDATE_FIXTURE` (Design).
  - `packages/story-core/src/index.ts` (change): export everything of `compare.ts` and `update.ts` named in the Design, `SEEN_OPACITY`, the fixture and its type.
- Tests (`packages/story-core/src/__tests__/`):
  - `key-frames-compare.test.ts`: sides from `assembleKeyFrames` of the fixtures; the parcel against itself → every frame `same`, every key visual `same`, `fixedFrameFaults` `[]` with all frames fixed; `frameLabels` gives `p1` `1.1` … `p4` `2.2`; shops: `old-label`'s box in p2 moved by 0.3 → `same`, by 2 → `state` `old-label`; `old-label` opacity 0 in p2 → `hidden`; a new element seen in p2 → `shown`; p2's camera moved by 1 → `camera`; the `shop-old` tone changed → `element` `shop-old` in every frame where it is seen (p1 to p4); a child element's fraction moved by 0.0003 → same, by 0.002 → `state` (a hand-made project with a `group` and a child is enough); a hand-edited `after.sheet` row with segment ids `['s2','s3']` for `p2` → `segments`; p4 left out of the parcel answer (its snapshot, its beat and the `on-time` element removed, `s4` given to p3's beat through `moreSegmentIds`) → p4 `gone`, listed after the others, p3 `changed` (segments); a row `p5` appended to a copy of the after sheet's rows → `new`; the update fixture against the parcel → p3 `changed` with `shown` `truck` and `hidden` `house`, p1, p2, p4 `same`, key visuals `same`; `fixedFrameFaults` texts: missing, changed with two parts joined by `; `, `(approved)` against `(no note is about it)`, key visual missing, key visual changed; `focusSnapshotId` set on an element only after → `same`.
  - `key-frames-update.test.ts`: `fixedInputOf` for the fixture's request → frames `['p1','p2']`, approved `['p1','p2']`, key visuals `['warehouse']`; no notes → all frames and key visuals fixed; a story note → only approved frames fixed, key visuals all fixed; a scene note on `delivery` → `p1`, `p2` fixed; a frame note on approved `p1` → `updateRequestFaults` `Key frame "p1" is approved and has a note: remove one of the two.`; unknown frame, scene and key visual targets and an unknown approved frame → their sentences; no notes → `There are no notes to update from.`; `keyFramesUpdateRequest` for the fixture's request equals the Design's text with the fixture's notes (lines `- N1 · key frame "p3" (2.1 "To the door"): Show a truck instead of the house.`, `- N2 · key visual "parcel" (The parcel, element "parcel", in key frames 1.2, 2.1, 2.2): Make the parcel green.`, `- Key frames: p1 (1.1, approved), p2 (1.2, approved). …`, `- Key visuals: warehouse. …`), and `none.` lines when nothing is fixed; a note text with a line break comes out on one line; `splitUpdateAnswer` takes `notApplied` off (the input deep-equals a copy), reads `partly: null` as false, accepts a missing field as `[]`, and faults a string, an entry without reason, `N9`, and `N2` twice; `updateNoteFaults`: the fixture → `[]`; the parcel answer itself with the fixture's request and `[]` → only the "Nothing changed" fault; with N2 listed but N1 not and p3 the same → the N1 fault only; a scene note whose frames all came back the same → its fault; a key-visual note whose key visual changed → no fault; the fixture's answer assembles without faults (`assembleKeyFrames(...).faults` `[]` after `splitUpdateAnswer`).
  - `key-frames-fixtures.test.ts` (extend): `KEY_FRAMES_UPDATE_FIXTURE` is exported from the package index and its answer passes the update checks as above.
- Docs: `packages/story-core/AGENTS.md`, `key-frames/` row: `compare.ts` (`compareKeyFrames`, `frameDifferences`, `fixedFrameFaults`, `frameLabels`, the tolerances) and `update.ts` (`fixedInputOf`, `updateRequestFaults`, `keyFramesUpdateRequest`, `splitUpdateAnswer`, `updateNoteFaults`), the update fixture. `docs/technical-architecture/adr-010-key-frames-first.md`, Decision 4: one paragraph "Built in SB P5" with Decisions 3 to 6 of this phase file in short (what may change, what "the same" means with the tolerances, base assembled again, faults back to the model and never put back, nothing kept when the fixed input is broken).
- Acceptance: `pnpm --filter @visual-flow/story-core test`, `typecheck` and `lint` pass. No file outside `packages/story-core/` and the two docs changes.
- Parallel: yes (with P5.1 and P5.2: disjoint files; P5.4 needs P5.1 and P5.3)

### [x] P5.4 The route's `update` mode

- Files:
  - `apps/story/src/lib/storyboard-notes.ts` (change): `updateRequestOf` (Design).
  - `apps/story/src/lib/server/agent-rounds.ts` (change): `chatRoundsFrom`; `chatRounds` through it.
  - `apps/story/src/lib/server/key-frames-story.ts` (change): `checkKeyFramesValue`; `checkKeyFramesAnswer` through it.
  - `apps/story/src/lib/server/storyboard-update.ts` (create): Design § The route's `update` mode.
  - `apps/story/src/app/api/storyboard-agent/route.ts` (change): `AGENT_MODES`, `basedOn`, the shape rules, `runUpdate`, the response fields, `GET` modes. Keep the file under 400 lines; move helpers into `storyboard-update.ts` when it would pass that.
- Tests:
  - `apps/story/src/lib/server/__tests__/agent-rounds.test.ts` (extend): `chatRoundsFrom` sends the given messages first, then after a faulty answer the answer and `retryNote`; `chatRounds` still sends `[system, user]`.
  - `apps/story/src/lib/server/__tests__/key-frames-story.test.ts` (extend): `checkKeyFramesValue(parcel.answer, …)` equals `checkKeyFramesAnswer(JSON.stringify(parcel.answer), …)`.
  - `apps/story/src/lib/__tests__/storyboard-notes.test.ts` (extend): `updateRequestOf` orders a key-visual note, a frame note on p3, a story note and a scene note as story N1, scene N2, frame N3, key visual N4 with `noteIds` in the same order; leaves out blank notes and other versions' notes; approved in sheet order; a frame target not in the sheet comes last among the frame notes.
  - `apps/story/src/lib/server/__tests__/storyboard-update.test.ts` (create): a doc with the parcel scenes, v1 = the parcel answer, notes N1/N2 of the fixture on v1, approvals `p1`, `p2` → plan with `fixed` `{ frames: ['p1','p2'], approved: ['p1','p2'], keyVisuals: ['warehouse'] }` and `request.notes` handles N1, N2; each `planUpdate` refusal with its exact status and sentence (no version, animated base, words changed, base not JSON, no notes, approved and noted frame); `updateMessages` is `[system, user, assistant, user]` with the assistant text the base answer without `notApplied` and the last the update request; `checkUpdateAnswer` of the fixture answer → value with a project in the doc's theme, `notApplied` `[{ note: 'N2', … }]`, faults `[]`; an answer that turns the parcel green (`tone: 'positive'`) and lists nothing → value null and faults with `Key frame "p2" (1.2) is fixed (approved) but changed: "parcel" looks different …`; an answer that is the base again → value kept (no fixed fault) with the "Nothing changed" fault; `newUpdateVersionOf` → mode `update`, `basedOn: 'v1'`, `input.format` `key-frames`, `input.note` `Update of v1: 2 notes; fixed: 2 key frames, 1 key visual.`, `update.notApplied` `[{ noteId: <N2's doc id>, partly: false, reason }]`, `update.notes` the two doc notes.
  - `apps/story/src/app/api/storyboard-agent/__tests__/update.test.ts` (create; store and models mocked as in `route.test.ts`, `readVersion` added to the store mock): run `answers` with the fixture answer → 200, `mode: 'update'`, `basedOn: 'v1'`, `fixed`, `notApplied` by note id, `addVersion` called once with mode `update`, `basedOn`, the `update` record; three answers that turn the parcel green → 200, `saved: null`, `projectAttempt: null`, `addVersion` not called, the last attempt's faults name p2; run `model` → `createChat`'s chat gets four messages first (the third has role `assistant`), a faulty first answer adds the answer and the retry note; run `prompt` → `system`, `user`, `update` texts and no chat; `{ mode: 'update', storyboardId }` → 400 `Send the storyboardId and the version to update ("basedOn").`; `basedOn` with `key-frames` → 400 `Only an update takes "basedOn".`; no such version → 404; animated base → 400; words changed → 400; no notes → 400; the guide fails → 500 `The guide could not be loaded.`; `addVersion` full → 409; the store throws → 500 without the error text; `GET` lists the three modes.
  - `apps/story/src/app/api/storyboard-agent/__tests__/route.test.ts`: passes unchanged except the `GET` modes assertion, if it has one.
- Docs: `docs/product-modules/story/storyboard-studio.md`: API table row of `/api/storyboard-agent` names `mode: 'update'` (`storyboardId`, `basedOn`; notes and approvals from the document; kept as an `update` version with the notes sent, what was fixed and the notes not applied; an answer that breaks the fixed input is never kept); a paragraph *Update* under Step 4: the chat (the earlier answer as the model's own turn, then the notes), what is fixed, what "the same" means, faults back to the model.
- Acceptance: `pnpm --filter @visual-flow/story test` and `typecheck` pass; the P3/P4 route tests pass. By hand with `pnpm dev:story`: `POST /api/storyboard-agent` run `prompt` with `mode: 'update'` on a storyboard with notes shows the update text (no model call).
- Parallel: no

### [x] P5.5 *Update storyboard*, the notes of an update, *Restore*

- Files:
  - `apps/story/src/components/create/UpdateBar.tsx`, `UpdateNotesPanel.tsx` (create): the table's rows.
  - `apps/story/src/components/create/StoryboardBoard.tsx` (change): `UpdateBar` below the story note (needs the version, the sheet, `review`, the run and `onUpdate`); `UpdateNotesPanel` above the key visuals for an `update` version.
  - `apps/story/src/components/create/ReviewStep.tsx` (change): `onUpdate` = `actions.run.update(version.id)`; the run's progress (`CreateProgress` with `run.state`, *Hide* → `run.clear`) above the version bar whenever it is not idle (this replaces showing only `outcome`; `outcome` stays in the props for P4's tests).
  - `apps/story/src/components/create/VersionBar.tsx` (change): update option text; *Restore this version* with its states (`onRestore?: () => Promise<void>`).
  - `apps/story/src/components/create/use-create-run.ts`, `create-outcome.ts`, `CreateProgress.tsx`, `studio-api.ts` (change): `update(basedOn)`, `AgentMode`, `notApplied`, `updateVersion`, the response fields (Design § The studio).
  - `apps/story/src/components/create/StudioWorkspace.tsx` (change): `onKept` with `withApprovalsOf`.
  - `apps/story/src/components/create/use-storyboard.ts` (change): the `updatedAt` guard in `adopt`.
- Tests:
  - `components/create/__tests__/parcel-versions.ts` (extend): `UPDATE_ANSWER` (fixture update answer as text), `UPDATE_PROJECT` (assembled after `splitUpdateAnswer`), `updateVersion(over?)`: v2 of mode `update`, `basedOn: 'v1'`, with the `update` record of the fixture (notes with doc ids, fixed, N2 not applied).
  - `components/create/__tests__/update-run.test.ts` (create; `StoryboardStudio` at `initialStep 4` with `fakeApi`: doc GET (parcel v1, notes N1/N2 on v1, approvals p1, p2), version GETs, PUT echo, `POST /api/storyboard-agent`, `POST …/restore`; fake timers where the clock matters):
    - the bar says `Sends 2 notes on v1. Stays as it is: frames 1.1, 1.2 · key visuals The warehouse`;
    - typing a third note and pressing *Update storyboard* at once → the calls are `PUT` (with the note) then `POST /api/storyboard-agent` with body exactly `{ mode: 'update', storyboardId: DOC_ID, basedOn: 'v1' }`; while it is held open the progress says `The model writes the whole updated storyboard at once · 0:00` and the note boxes are disabled;
    - the POST answers a kept v2 (doc with v2 current and server approvals of v2 on p1, p2) → v2 is shown, `Version 2 of 2`, the panel `Notes of this update` with `Update of v1`, `2 notes sent · 1 not applied`, `Frame 2.1 To the door: “Show a truck instead of the house.”` `Applied`, `Key visual The parcel: “Make the parcel green.”` `Not applied: The parcel is in the approved key frame 1.2, so its colour stays as it is.`, `Stayed as they were: frames 1.1, 1.2 · key visuals The warehouse`; frames 1.1 and 1.2 of v2 show `✓ Approved`; the next PUT carries the v2 approvals; the progress says `1 note not applied: see the notes of this update.`;
    - nothing kept (`saved: null`, three attempts with the p2 fault) → `role="alert"` `No answer passed the checks in 3 answers:` with the p2 fault, v1 stays shown, notes kept;
    - the PUT fails → the "not saved" alert and no POST;
    - no notes on v1 → the button is disabled with `Write a note on a frame, a scene, a key visual or the story first.`;
    - the speech of scene 2 changed in the doc → disabled with the words-changed line;
    - viewing v1 while v2 is current shows *Restore this version*; pressing it posts `{ versionId: 'v1' }`, then the bar says `(current)` on v1, the button is gone and step 4's meta says `Version 1 of 2 · Storyboard`; a 500 answer shows `The version could not be restored.` as an alert and v2 stays current; on the current version there is no *Restore* button; no PUT after a restore carries `currentVersionId`.
  - `components/create/__tests__/create-outcome.test.ts` (extend): an update response with two `notApplied` → `notApplied: 2`, `mode: 'update'`; a create → `0`.
  - `components/create/__tests__/use-storyboard.test.ts` (extend): `adopt` of a server doc with an earlier `updatedAt` changes nothing; with a later one takes its versions and current version; `onSaved` of a late PUT answer older than a restore keeps the restored current version.
  - `components/create/__tests__/studio-api.test.ts` (extend): `updateVersion` posts exactly `{ mode: 'update', storyboardId: DOC_ID, basedOn: 'v1' }`; a response without `notApplied` parses with `[]`; `mode: 'update'` parses.
  - `components/create/__tests__/review-step.test.ts`: the P4 cases pass unchanged.
- Docs: `docs/product-modules/story/storyboard-studio.md`, Step 4: *Update storyboard* (what it sends, what stays, the bar's reasons when it cannot run, the notes of an update with applied / not applied, approvals carried to the frames that stayed), *Restore* (no confirm: nothing is lost; the current version changes only by a new version or *Restore*).
- Acceptance: `pnpm --filter @visual-flow/story test` and `typecheck` pass. By hand: P5.7.
- Parallel: no

### [x] P5.6 *Compare*

- Files:
  - `apps/story/src/components/create/storyboard-compare.ts` (create): Design § Compare in words.
  - `apps/story/src/components/create/CompareView.tsx`, `CompareRow.tsx` (create): the table's rows; `CompareView` loads the other version with `useStoryboardVersion` and shows `Loading the version…`, its failure with *Try again*, or `This version has no pictures.` as `ReviewStep` does.
  - `apps/story/src/components/create/BoardControls.tsx` (change): the *Compare* toggle (`compare: { isOn: boolean; canCompare: boolean; onToggle: () => void } | null`).
  - `apps/story/src/components/create/ReviewStep.tsx` (change): `compareWith: string | null` (on: `defaultCompareWith`; reset to null when the shown version changes); while on, `CompareView` replaces the board and the rough play stops.
- Tests:
  - `components/create/__tests__/storyboard-compare.test.ts` (create): `compareVersions` of v1 (parcel) and v2 (update fixture) → rows `1.1` Same, `1.2` Same, `2.1` Changed with lines `"truck" is new here` and `"house" is gone` (neither is a key visual), `2.2` Same; summary `1 of 4 key frames changed`; no key-visual lines; v2 against a version where p4 is missing → p4 `New` on the right side; the reverse → `Gone` last with the left label; `compareCandidates` leaves out animated versions and the shown one, newest first; `defaultCompareWith` → `basedOn`; without `basedOn` the newest earlier storyboard/update; none → null; `differenceText` for each kind; `compareSummary` with new and gone parts and `No key frame changed`.
  - `components/create/__tests__/compare-view.test.ts` (create; `ReviewStep` with `fakeApi` for both version GETs, versions v1 storyboard, v2 update, v3 animated): *Compare* is enabled on v2, pressed → the `Compare` section with `Compare with` set to `v1`, heads `v1 · Storyboard` and `v2 · Update of v1 (shown)`, the summary, four rows with `data-change` `same`, `same`, `changed`, `same`, two stills per row (`Before: Frame 2.1 To the door`, `After: Frame 2.1 To the door`); choosing another candidate reloads; *Sheet*, *Grid*, *Rough play*, notes and *Update storyboard* are not shown while comparing; pressing *Compare* again brings the board back; on a doc with only v1 *Compare* is disabled; switching the shown version turns compare off; only GETs are sent.
- Docs: `docs/product-modules/story/storyboard-studio.md`, Step 4: *Compare* (the shown version beside another storyboard version, by default the one it was made from; rows marked Changed, Same, New, Gone with what changed; read-only; compared as stored); the wireframe's header keeps *Compare* without "P5".
- Acceptance: `pnpm --filter @visual-flow/story test` and `typecheck` pass.
- Parallel: no

### [x] P5.7 Preview in the browser pane, docs and statuses

- Files: only fixes found in the preview (each named in the commit body), and the docs below.
- Preview (before the commit; **no paid model call**: never press *Update storyboard*, *Create storyboard* or *Create animated draft*; the doc's model is the paid default): start the launch configuration `story` (port 3001; `story-3011` when taken) from this worktree and open `/create` in the browser pane.
  1. *New storyboard* "Parcel notes"; step 2: paste the two-scene parcel script of P4.6 and *Read into scenes*.
  2. Seed v1: print the parcel answer (`pnpm --filter @visual-flow/story exec tsx -e "import { KEY_FRAMES_FIXTURES } from '@visual-flow/story-core'; console.log(JSON.stringify(KEY_FRAMES_FIXTURES.parcel.answer))"`) into a scratchpad file, then `POST /api/storyboard-agent` `{ "mode": "key-frames", "run": "answers", "storyboardId": "<id>", "answers": ["<that JSON as a string>"], "source": "fixture" }`.
  3. Reload `/create?id=<id>&step=4` (v1): approve 1.1 and 1.2; on 1.2 see that *Note* is hidden; write the frame note on 2.1 `Show a truck instead of the house.` and the key-visual note on *The parcel* `Make the parcel green.` (its card shows the approved-frame warning); type a scene note and a story note, then clear both (blank removes them); see *Approve* disabled on 2.1. The update bar says `Sends 2 notes on v1. Stays as it is: frames 1.1, 1.2 · key visuals The warehouse`. Reload: notes and approvals are still there.
  4. Seed the update without a model: print `KEY_FRAMES_UPDATE_FIXTURE.answer` the same way, then `POST /api/storyboard-agent` `{ "mode": "update", "run": "answers", "storyboardId": "<id>", "basedOn": "v1", "answers": ["<that JSON as a string>"], "source": "fixture" }` → kept as v2 with N2 not applied. Also run `"run": "prompt"` with the same body (without answers and source) once and read the update text.
  5. Reload step 4 (v2 current): the notes panel (`2 notes sent · 1 not applied`, the reason, what stayed), 1.1 and 1.2 approved (carried by the server), 2.1 shows the truck; *Rough play* plays; *Compare* with v1: 2.1 Changed, the rest Same.
  6. Pick v1 in *Version*: its notes and approvals show; *Restore this version*: v1 becomes current (the stepper's meta and `storyboard.json`); restore v2 back.
  7. The console shows no errors or React warnings from the studio; `read_network_requests` (filter `/api/`): no PUT carries `currentVersionId`; viewing and comparing send only GETs; each restore is one POST.
  Screenshots: v1 with notes and approvals and the update bar; v2 with the notes panel; *Compare*; after *Restore*. Then remove the storyboards made in the preview (`apps/story/storyboards/parcel-notes-*`, git-ignored) and stop the server.
- Tests: none new unless a preview fix needs one (then in the file of the component fixed).
- Docs:
  - `docs/product-modules/story/storyboard-studio.md`: US-SB-005 `Done` with its criteria checked by `review-notes.test.ts` (AC-SB-005-1), `key-frames-compare.test.ts`, `storyboard-update.test.ts` and `update.test.ts` (AC-SB-005-2), `update-run.test.ts` (AC-SB-005-3), `update-run.test.ts` and `compare-view.test.ts` (AC-SB-005-4); FR-SB-006 `Done`; the "Built in P4" paragraph of Step 4 becomes "Built in P4 and P5" (notes, approvals, update, compare, restore); the *Code* table: a row *Notes, update, versions (P5)* with `lib/storyboard-notes.ts`, `lib/server/storyboard-update.ts`, `packages/story-core/src/key-frames/compare.ts`, `update.ts`, `components/create/` (`FrameReview`, `NoteBox`, `UpdateBar`, `UpdateNotesPanel`, `CompareView`, `CompareRow`; `board-review.ts`, `review-actions.ts`, `storyboard-compare.ts`).
  - `AGENTS.md`, Feature map row *Story storyboard studio*: status text adds "P5 built: notes and approvals per version, *Update storyboard* with fixed input checked by code (`notApplied` shown), *Compare* and *Restore*"; the code and tests columns gain the P5 paths above and `packages/story-core/src/__tests__/key-frames-compare.test.ts`, `key-frames-update.test.ts`, `apps/story/src/lib/__tests__/storyboard-notes.test.ts`, `lib/server/__tests__/storyboard-update.test.ts`, `app/api/storyboard-agent/__tests__/update.test.ts`.
  - `docs/product-modules/story/README.md`: the Storyboard studio row stays `InProgress` (P6 to come; check only).
- Acceptance: `pnpm check` passes; the screenshots are shown to the lead; the walk-through's points hold; `git status` shows nothing under `apps/story/storyboards/`.
- Parallel: no

## Risks and edge cases

- **Derived fields in element records.** "The same element" compares the assembled element record. If assembly writes into a record something that depends on other frames (a measured size, a reference), a fixed frame would be faulted although the model kept it. P5.3's tests catch this ("the parcel against itself", "a change in p3 only leaves p1 and p2 the same"). If one shows up, the implementer stops and reports the field (it is then left out of the comparison by name, as `focusSnapshotId`), and does not loosen the rule otherwise.
- **A key-visual note on a key visual in an approved frame** cannot be carried out (one element, one look). The studio warns on the card; the request tells the model to list it in `notApplied`; the fixture shows that case. The author unapproves the frame to let it change.
- **A story note** frees every frame that is not approved but no key visual; a story note such as "use drawings instead of icons" can then only be partly carried out for the key visuals. That follows ADR-010 ("key visuals no note names are fixed"); the model lists it as partly applied.
- **Nothing kept after three answers** when the model keeps breaking the fixed input: the studio shows the faults and keeps the notes; the author can approve less or write the note differently. The cost of the three answers is spent.
- **Settings changed since the base version** (style, theme, font) apply to the update: the base is assembled again in the current font, so fixed frames are compared fairly, but the update's frames can look different from the base's stored pictures. Not shown as a warning in P5.
- **Compare uses the stored projects.** Two versions made with different engine versions can show a frame as Changed that the model did not change. The fixed-input check does not have this problem (it assembles the base again).
- **Words changed** after a version: the update is refused with the reason (incremental generation is out of scope); a new storyboard is made in step 3.
- **Race between autosave, run and restore**: the `updatedAt` guard in `adopt` keeps a late answer from undoing a newer document; approvals of a new update version come from the server and are merged into the local edit in `onKept`.
- **Many notes and approvals** accumulate over versions (2000 notes, 4000 approvals); a doc that reaches the limit is refused by the autosave with "Not saved: notes is not valid." Deleting old versions is not in this plan.
- **The browser pane** cancels `confirm()`; P5 has no confirm, so every control can be walked by hand. The pane cannot press *Update storyboard* safely (paid default model): the button's request is covered by `update-run.test.ts`; the preview seeds the update through the route with `run: "answers"`.
- **Ties of depth are not compared** (review round 2). On the stage, two elements at the same depth lie in their order in `story.elements`. The fixed-input check does not compare that order: the engine puts its own elements (area backdrops, dividers, slot placeholders) first in order of first appearance, so a change in a noted frame moves them in a fixed frame's list. Since review round 3 that move changes no colour either: the player coloured an element without a tone by its position in the list, so a storyboard's assembly now gives every coloured element a tone (`key-frames/tones.ts`). The leak left: a model that reorders its own elements can change which of two overlapping elements of equal depth is on top in a fixed frame, and the check does not see it.
- **The view anchor is not compared** (review round 3). Code sets `anchor: 'view'` from the camera moves of the whole storyboard, and an anchored element is lifted above the world in a still too (`view-layer.ts`), so a camera move in a noted frame can change which of two overlapping elements is on top in a fixed one. Comparing it would fault fixed frames for changes made elsewhere (the B3 problem of round 2), so it stays out; the check does not see this case.
- **For P6** (to the lead): an update has no estimate in P5; P6's "one update with notes" should log its cost and time, and needs a way to run an update outside the UI (the route with `mode: 'update'` and a doc with notes, or a runner flag).

## Deviations from the master plan

Approved by the product owner, 2026-12-19: "P5 approved as planned"; fixed input decided as strict: only frames named by a note (on the frame, its scene, a key visual seen in it, or a story note) may change.

1. **Seven steps instead of four.** Master P5.1 becomes P5.1 (the document) and P5.2 (the UI of notes and approvals); master P5.2 becomes P5.3 (engine) and P5.4 (route); master P5.3 becomes P5.5 (*Update storyboard*, the notes of an update, *Restore*) and P5.6 (*Compare*); master P5.4 becomes P5.7, with the component tests written in each step. P5.3 may run in parallel with P5.1 and P5.2.
2. **Approvals are a new list in the document** (`approvals`, P1 had none: "P5 adds them, additive"), not the lab's `FrameReview` shape: the lab keys entries by scene title and frame number with hashes of a script; the studio has stable snapshot ids per version, so a note or approval is `{ versionId, place }`. `FrameComment`'s behaviour is kept (approve or note, never both); its component is not reused (it is bound to the lab's strip and verdicts).
3. **Notes and approvals belong to a version** (Decision 1); a scene note targets the version's project scene id, not the doc's scene id (P1's "orphaned notes" remark is dropped).
4. **The route mode is named `update`** (the master plan says `revise`), matching the version mode and the button; it takes `basedOn` and reads the notes and approvals from the saved document.
5. **"Same ids, same boxes" is made exact** (Decision 4): also the same seen elements, element records, camera and segments; tolerances 0.5 px / 0.0005 / 0.001; compared after assembly, the base assembled again. **Unnoted, unapproved frames are fixed too** (Decision 3, from *Why this flow* 4 and spec v2's rule), which is stricter than AC-SB-005-2 alone.
6. **A broken fixed input is sent back to the model, never put back by code, and an update that still breaks it after three answers is not kept** (P3 keeps a version with faults).
7. **An update needs the same words as its base version; an animated draft is not updated** (Decisions 7 and 8).
8. **Changes to P1–P4 code**: `MAX_NOTES` 500 → 2000, `NOTE_TEXT_LIMIT`, exported note schema, `AGENT_MODES`, an optional `update` record on versions, approvals carried by `addVersion`, `editOf` and `updateStoryboard` with approvals, `chatRoundsFrom`, `checkKeyFramesValue`, `CreateRun.update`, the `updatedAt` guard in `adopt`, the run's progress shown in step 4 for any run.
9. **No cost or time estimate for *Update storyboard*** in P5 (not measured; P6 measures one update).
10. ***Restore* has no confirm** (nothing is lost, and the browser pane cancels `confirm()`).

## Review

<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

**Preview (lead, browser pane, 2026-12-19).** Seeding v1 from the parcel fixture first failed with 500 "The storyboard version could not be saved.": a scene with an empty *What it shows* made an empty scene note in the version's generation input (`guideNoteSchema` text min 1). The bug is on dev since P3 and would break any real create with an optional field left empty. Fixed in the P5.7 commit (`apps/story/src/lib/server/generation-input.ts`: blank scene notes are left out, blank titles give no target; tests in `lib/server/__tests__/generation-input.test.ts` and `app/api/storyboard-agent/__tests__/route.test.ts`). After the fix: v1 kept; approving 1.1 and 1.2 hides *Note*; the frame note on 2.1 and the key-visual note on *The parcel* written, a scene note typed and cleared (removed); the update bar reads "Sends 2 notes on v1. Stays as it is: frames 1.1, 1.2 · key visuals The warehouse"; notes and approvals are kept over a reload; the `run: 'prompt'` update text lists N1, N2, the fixed frames and key visuals and the `notApplied` rule; v2 seeded from `KEY_FRAMES_UPDATE_FIXTURE` kept with N2 not applied; v2's panel "2 notes sent · 1 not applied" with *Applied* / *Not applied* and the reason, "Stayed as they were: frames 1.1, 1.2 · key visuals The warehouse"; 1.1 and 1.2 approved on v2 (carried); 2.1 shows the truck; *Compare* with v1: "1 of 4 key frames changed", 2.1 Changed (`"house" is gone`, `"truck" is new here`), the rest Same; viewing v1 shows its notes and approvals; *Restore* made v1 current (stepper "Version 1 of 2 · Storyboard") and then v2 again; viewing and comparing sent only GETs, each restore one POST; console errors only from the Player page (HMR websocket, the known FontPicker hydration mismatch). Nit seen: the key visual cards show the approved-frame warning in orange even when they have no note, on every version: noisy; better shown only when the card has a note (left for review). No paid model call was made; the preview storyboard was removed.

**Round 1 (opus):** no blocking; plan 1 (own icons and palette outside the fixed check) and plan 2 (ignored notes shown Applied; no-change answer kept) decided by the product owner: fix in P5 — fixed; nits 3–9 fixed; the card warning waits for the product owner. Fix commit: this commit (SB P5.fix). What changed:
- Plan 1 (`key-frames/compare.ts`): an element's record as compared also holds the drawing of every `custom:` icon it names (`project.assets.icons`), for fixed frames, fixed key visuals and *Compare*; with `CompareOptions.palette` (the route passes it when `run.theme === null`) also the palette colours of the tones it names (any `tone` field of the record: its own, `look.border`, `look.fill`, colour scales, drawing parts). A kind's default tone when the element names none is not counted (the renderer picks it, not the record). The relative order of the elements seen in a frame (their order in `story.elements`, which breaks ties of depth on the stage) is part of "the same" too: a new difference `{ kind: 'order' }` ("its elements lie on one another in another order" for the model, "Another thing lies on top" in *Compare*). The update request's fixed-frames line adds "in the same order in "elements"" and a third line says that the own icons and the palette are shared by every key frame.
- Plan 2: `ignoredNotes` (story-core) gives the faults of `updateNoteFaults` with the handles of the notes faulted; `checkUpdateAnswer` keeps such notes as not applied with `partly: false` and the reason `Not carried out, and the model gave no reason.` (`NO_REASON`), in note order with the model's entries. An answer that changed nothing (`keyFramesChanged` false) is never built; when it listed notes in `notApplied` the round also says `Nothing changed, so there is no update to keep. Carry out the notes that can be carried out.` (`NOTHING_TO_KEEP`), so a run where every answer changes nothing shows why nothing was kept.
- Nit 6: one id limit, `KEY_FRAME_LIMITS.id` = 120: the reader refuses (stops the assembly) a key frame, element or scene id longer than that; key-visual ids were already at most 40. Scene ids are included because a scene note's target is one.
- Nits 3, 4, 5, 7, 8, 9 as listed by the lead (note box stays open once written in; `withNote` gives the same array for blank text without a note and step 4 sends no change then; a restore clears only a view of the restored version; `update.test.ts` checks the kept record against `newVersionSchema`; compare lines keyed by index; *Approve* and *Note* described by the frame's title or the key visual's name).

**Round 2 (opus, c7d77e2..0424888):** blocking B1 (order check faulted fixed frames through engine-drawn elements: removed), B2 (hint-only changes counted as nothing changed), B3 (engine-numbered ids faulted fixed frames; since P5.3) fixed; plan: a no-change answer listing every note stops at once and shows the reasons, decided by the product owner; card warning only with a note, decided by the product owner; nit 5 (default tones) fixed. Fix commit: this commit (SB P5.fix2). What changed:
- B1: the `order` difference of round 1 is gone (engine, request line, *Compare* text, ADR, product doc); the small leak it leaves is under *Risks*. Tests: a new element at the end of `elements`, an element removed with the noted frame that showed it, and engine-drawn dividers and backdrops reordered by a noted frame never fault a fixed frame.
- B2: two new differences, `hint` (moves, text, keeps) and `title`, from the sheet rows. They make a frame `changed` (so they count in `keyFramesChanged`, in the frame, scene and key-visual checks of `ignoredNotes`, and in *Compare*: "The move into it changed", "Its title changed"), and `fixedFrameFault` leaves them out: a fixed frame's hint and title may change (Decision 4; the title is treated like the hint).
- B3: elements the engine numbers in order of first appearance (`<area>--area`, `<area>--area-N`, `<id>--text-N`) are matched between the two stills by their base id and their record without the id, so a renumbering alone is never a difference; a new look of a backdrop still is (the old one hidden, the new one shown). `anchor` is left out of the compared record by name: `viewAnchors` sets `anchor: 'view'` from the camera moves of all frames, and it acts only during a move.
- Plan (product owner): an update answer that changed nothing and lists every note in a `notApplied` that reads has no faults, so the run stops at once (no retry) and keeps nothing; the route returns the notes with their reasons (`stoppedNotApplied`), and step 4's progress says `No version was made: the model changed nothing and said why for each note.` with each note as `“<text>”: Not applied: <reason>`. `NOTHING_TO_KEEP` stays for an answer that changed nothing while some note is neither carried out nor listed.
- Card warning (product owner): only when the card has a note or its note box is open.
- Nit 5: with the theme by model, an element that names no tone counts its kind's default tones (`list` primary, `marker` accent, `map` neutral and primary, `map-region` primary) and a colour scale without a tone counts primary.

**Round 3 (opus, 0424888..06718ca):** no blocking; plan (toneless elements coloured by position) — give them a tone at key-frames assembly, the product owner's standing instruction to take the recommendation; nits 1–6 fixed. Fix commit: this commit (SB P5.fix3). What changed:
- Plan: `key-frames/tones.ts` (`withElementTones`, in `assembleKeyFrames`): every element of a coloured kind (icon, icon-label, detail, chapter, shape, chip, card, group, stat, list) that names no tone gets its parent's resolved tone when nested, else `primary`. Words, maps, markers, legends, lines, drawings and plates keep their own rules. Only storyboards and their updates are assembled this way; animated drafts and existing stories keep today's colours.
- Nit 1: when the last answer of an update stops (changed nothing, every note listed), the route keeps nothing even if an earlier round built (`RunSpec.isStop`), and returns the reasons.
- Nit 2: the hint and title differences of fixed frames are left out when the route decides whether an answer changed anything (and for the note checks), so an answer whose only changes are those is "nothing changed".
- Nit 3: the update request has a line on numbers (one width across the story, decimals kept: set `width` or `decimals`); `writtenAlike` (story-core) tells which elements the model wrote as in the base answer, and a fault on such an element says the engine changed it because of another key frame (for a number, why and what to set).
- Nit 4: the `anchor` wording says it lifts an element in a still too; it stays out of the comparison, recorded under *Risks*.
- Nit 5: a map always counts `neutral` and no default `primary`; a legend counts its map's scale tone.
- Nit 6: the describe title; a stopped update's last answer reads `changed nothing and said why for each note`.

**Round 4 (opus, 06718ca..eeedf3e):** B1 light panels (plate) left position-coloured, B2 drawing tone colours outside the palette check, B3 numbers advice refused or not followable — fixed; nit list row bullets fixed; versions saved before fix3 keep position colours (dev only, none on disk). Fix commit: this commit (SB P5.fix4). What changed:
- B1: `plate` (a light panel) is a coloured kind in `withElementTones`; its tone shows in its outline, glow and look.
- B2: with the theme by model, an element counts the roles of the `tone:<role>` colours of its drawing as its tones.
- B3: a number's `decimals: 0` is compared as no `decimals` (the player writes both alike, assembly adds decimals only above 0). A fault on a number the model wrote as before quotes the base's values, e.g. `set "width": 210 and "decimals": 0 on "a"`; tests show that writing them keeps the fixed frame (stat and figure). A number without an engine-given width gets only `decimals` and is told to list the note in `notApplied` when it still changes. `NUMBERS_LINE` says to set the values a fault names.
- Nit: words in a list (its rows) without a tone take the list's resolved tone, so their bullets keep their colour (key-frames assembly only).
