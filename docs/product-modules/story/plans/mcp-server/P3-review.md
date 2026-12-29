# P3 — Review steps, and the studio beside the harness

Master plan: [master-plan.md](./master-plan.md) · Status: in progress

## Context

After this phase a harness can do the *Review* step: write and delete notes, approve key frames, go back to an earlier version, and have the notes carried out (mode `update`). A person can keep the studio page open meanwhile: a save of the page never writes over a change of the harness.

Follow these:

- The spec [mcp-server.md](../../mcp-server.md): names, fields and error sentences. Every difference is under *Deviations*.
- [P2-generation.md](./P2-generation.md), mainly *Design 2* to *6* and *What later phases take from here*, and the code it left in `lib/server/mcp/`.
- `AGENTS.md` of the repository; `apps/web/src/components/AGENTS.md` for components (the story app has no next-intl: its words stand in the components); `apps/web/src/app/api/AGENTS.md` for routes.
- [storyboard-studio.md](../../storyboard-studio.md), *Step 4 · Review*: the rules of notes and approvals. ADR-012, ADR-013, ADR-022 for updates. ADR-016 and ADR-017: the words, the goal and the name belong to all variants.
- ADR-023: several servers can work on one storyboard, so a change can run again on a newer document. ADR-021: `paid-calls.test.ts` and `paid-routes.ts` stay as they are.

P4 opens the endpoint on the hosted site. It is not built here.

Paths are relative to `apps/story/src/` unless they start with `docs/`, `apps/` or `packages/`.

## Design

### 1. Scopes of notes

What the code does today:

| Scope | Studio | `updateRequestOf`, `planUpdate` |
|---|---|---|
| `story`, `scene`, `frame` | Writes them, several per place, ids from `newNoteId()` | Sent; free the frames they reach |
| `block` | Writes them in the tab *Blocks*, **one per block**, id from `noteId(versionId, place)` | Sent; frees every frame that the block reaches, in key frames and in drafts |
| `key-visual` | Never written any more. Old ones are listed under *Older notes on key visuals* with *Remove note* | Still sent |

**Decision:** `add_notes` takes `story`, `scene`, `frame` and `block`, and no `key-visual`. A key visual that recurs is a building block too, and `get_version` lists the blocks with their ids. `delete_notes` deletes a note of any scope, so old ones can go. Blocks exist in animated drafts too, so no scope is refused for a draft.

The tools keep the rules of the page:

- A block has one note. A second one is refused; it is not replaced silently.
- A key frame is approved or has notes of its own, never both. An update would refuse the pair.
- The target of a note is an id of the version, never of the script.
- New notes have no `on`: that names the part a person selected on the picture.

### 2. Two writers: the save names what it started from, part by part

**What happens today.** `PUT` replaces name, settings, scenes, notes and approvals with the whole copy of the page. A change of the harness since the page was loaded is lost. Only marks of versions the page did not know are safe (`knownVersionId`).

**Options for "the document it started from":**

| Option | Verdict |
|---|---|
| `updatedAt` | No. It also changes with a new version, a restore, a new variant and an edit of another variant. Saves would be refused for nothing |
| A revision | No. Files have none, and it changes as often as `updatedAt` |
| One stamp over the fields that `PUT` replaces | Not enough. It is right about *whether*, but a person who types in scene 1 while the harness changes scene 2 would be refused. Two tabs would refuse each other. A save on page hide cannot be tried again, so its words would be lost |
| **For each part the page changed: its value before the change** | **Chosen** |

A plain refusal looks smaller, but the page would then need the same merge to keep the typed words. So there is one pure merge. The server uses it when it saves, inside the queue, and the page uses it when it takes a document over.

**Parts.** An edit is cut into parts:

| Key | Value |
|---|---|
| `name` | string |
| `settings.goal`, `.style`, `.pace`, `.themeId`, `.font`, `.model`, `.format` | the setting |
| `scenes` | the scene ids in order |
| `scene:<id>` | the scene |
| `note:<id>` | the note |
| `approval:<versionId>/<frameId>` | `true` (when it was approved does not count) |
| `texts:<versionId>` | the text steps |

**The rule**, for each part, with `base` = the value before the page's change:

1. The page did not change it (not in `base`): the server's value stays.
2. The page and the server have the same value: fine.
3. The server still has the value of `base`: the page's value is taken.
4. Else both changed it: a conflict. The whole save is refused, nothing is written.

More rules:

- **The order of the scenes** is merged: both sides can add and delete scenes. It is a conflict only when both moved scenes that were there before.
- **A mark on a version that the server no longer has** is dropped, without a conflict, as today.
- **The name** counts as the same when it differs only in blanks at its ends: the server trims it while the person types.
- **A save whose answer was lost** (no connection, a 5xx, an answer that cannot be read) may have been written. The next save says per part what such saves sent (`unsure`: the first value and the newest 4, equal ones once). Rule 3 then reads: the server still has the value of `base` **or one of the `unsure` values**. This counts only for parts in `base`, and for the order of the scenes too. So a part that was changed back after a lost save is in `base` as well: else the lost save would win.
- **All or nothing.** Saving only some parts would leave half of an edit. The person loses nothing by it, see *Design 4*.

**What this gives:**

- The own saves of a page do not refuse each other: after each save the base moves on, and a lost one is `unsure` (*Design 3*).
- Two tabs refuse each other only when both changed the same part, and a tab takes the changes over when it gets the focus.
- New versions, restores, voice and variants never refuse a save.
- A save on page hide is merged by the server.
- A page from before this change sends no `base`: it works as today, and can still write over a change until it is reloaded.

```ts
// lib/storyboard-merge.ts — pure, client-safe
export type Parts = ReadonlyMap<string, unknown>;
/** The values before the page's change, of the parts it changed; null: there was none. */
export type SaveBase = Readonly<Record<string, unknown>>;

export function partsOf(edit: StoryboardEdit): Parts;
/** Deep comparison: the order of keys does not count, and a missing field equals `undefined`. */
export function isSamePart(key: string, a: unknown, b: unknown): boolean;
export function changedParts(before: Parts, now: Parts): string[];
/** `base` of a save. */
export function saveBase(before: Parts, edit: StoryboardEdit, unsure?: Unsure): SaveBase;
/** Per part what saves without a clear answer sent; null: the part was not there. */
export type Unsure = Readonly<Record<string, readonly unknown[]>>;
/** After a save without a clear answer. */
export function afterLost(unsure: Unsure, sent: StoryboardEdit, sentBase: SaveBase): Unsure;
export interface MergedEdit { edit: StoryboardEdit; conflicts: string[] }
/** `prefer`: whose value a conflict gets. */
export function mergeEdits(base: SaveBase, mine: StoryboardEdit, theirs: StoryboardDoc, prefer: 'mine' | 'theirs', unsure?: Unsure): MergedEdit;

/** What a page shows, and what the server last had of it. */
export interface HeldEdit { edit: StoryboardEdit; base: Parts; unsure?: Unsure }
/** The page after a document of the server came. */
export function afterServer(held: HeldEdit, theirs: StoryboardDoc, prefer?: 'mine' | 'theirs'): HeldEdit;
/** The base after a save was accepted: the parts it named have the values that were sent. */
export function afterSave(base: Parts, sent: StoryboardEdit, sentBase: SaveBase): Parts;
```

Details of `mergeEdits`:

- Read `base` with `Object.hasOwn`. A key that no part has is ignored.
- **Order:** `movedMine` / `movedTheirs` = the ids that all three orders have stand in another order than in `base.scenes` (without `base.scenes` the page's order is the base). Both moved, and not to the same order: conflict `scenes`; `prefer` decides. Start with the order of the side that moved, else with the server's. Keep the ids whose scene is in the result. Put each scene that is missing after the scene that precedes it in the other order, or first.
- **Lists:** notes and approvals in the order of the server, the page's new ones after them. `textEdits` is in the result when either side has the field, also as `[]`: a missing field means "leave the stored ones".
- With `prefer: 'mine'` a name that is the same but for blanks stays as the page has it, also when it is not in `base`.

Details of `afterServer`: merge with `saveBase(held.base, held.edit)`. The new base is `partsOf(theirs)`, but a part in conflict keeps its **old** base value (only with `prefer: 'mine'`). So the next save of that part is refused by the server and is not taken for a change of the harness's text.

**On the wire:** `StoryboardSave` gets `base?: Record<string, unknown>`; schema `z.record(z.string().max(400), z.unknown()).optional()`. `unsure?: Record<string, unknown[]>` has the same keys and at most 5 values each. The values are only compared, never stored. `knownVersionId` and `hasOwnLook` are still sent. With `base` the server ignores `knownVersionId`, because marks the page does not name stay anyway.

**The server:** `updateStoryboard` with `base` saves `mergeEdits(base, edit, doc, 'mine')`, made from the document of its turn. With conflicts it throws `SaveConflict` (new, `lib/server/save-conflict.ts`, `readonly parts: string[]`; `mergedSave` beside it does the merge). A look that the page took for the other kind (`hasOwnLook`) is left out of `base`: it is not written, so it is no conflict; for this `saveEdit` tells the change whether the look is the variant's own. When the merged lists are over a limit of `storyboardSaveSchema`, it throws `SaveConflict` with `scenes`, or with the keys of the notes or approvals the page added. The route answers 409 `{ error: 'The storyboard was changed outside this page.', parts }`.

### 3. The page's side of a save

In `use-storyboard.ts`, beside `docRef`: `marksRef: { base: Parts; unsure: Unsure }` (`base` from the loaded document). What was sent is known from the save itself.

- **A save is made when it is sent**, not when the person typed: from `docRef`, with `saveBase(base, edit, unsure)`. Else a waiting copy from before a takeover would bring old values back as if the person had written them. For this `createAutosave` gets the option `prepare?: (edit: StoryboardSave) => StoryboardSave`, called right before the check and the sending, also in `dispose`. Default: the edit as it is.
- **An answer to a save:** the base is `afterSave(...)` first, always, and nothing is unsure any more. Then `adopt`, which ignores a document older than the page's, as today.
- **No clear answer:** what was sent goes to `unsure` (`afterLost`). A 4xx, a 409 among them, was not written and adds nothing (`isNotWritten` of `SaveResult`). A document taken over leaves `unsure` as it is: it is there only while something is unsaved.
- **The page is left during a save:** a last save can follow. The hook keeps the page as it was left, and moves the base of that copy. Else this save would be refused over the page's own one, or be made of another storyboard.
- **`adopt(server)`** (a run, a restore, a save, a look): `afterServer({ edit, base }, server)`; the shown document is `{ ...server, ...edit }`. This replaces `withLaterMarks` and `withoutGoneMarks` there. Those two stay for pages without `base` and in `story-editions.ts`.
- **`setEditions`** that takes another look over: the four look parts of the base move too, because this is no edit; unsure values of them go.
- **409:** `saveStoryboard` gives `{ kind: 'conflict', parts }`; the autosave keeps the edit as unsent and goes to `{ kind: 'conflict', parts }`. It counts as unsaved (`hasUnsaved` true, `isSaved` false), so runs refuse to start and closing the tab asks. The next change tries again.

### 4. Taking over, and what the person sees

**When the page looks** (`use-outside-look.ts`): on `focus`, when the page gets visible, and every 15 seconds while it is visible. A page cannot know of a run of the harness, so the look does not depend on a run. It looks only when nothing is unsaved: an unsaved change brings the outside ones with the answer to its save. A failed look says nothing, the next one tries again.

`GET /api/storyboards/<id>?edition=<e>&since=<updatedAt>` answers `{ unchanged: true }` when the document still has this `updatedAt`. Here `updatedAt` is right: any change is a reason to look.

A look adopts the document without a word. The page changes under the person's eyes only in parts they did not touch.

**Conflict.** One bar above the page, until the save goes through or the person presses *Reload*:

> **Scene 2 was also changed outside this page. Your changes are not saved yet. To keep your text, copy it before you reload.** [Reload]

- What was changed, from `parts`, at most three, then "and more": the name; the goal; the style; the pace; the colours; the font; the model; the format; the order of the scenes (`scenes`); Scene 2 (its number on the page); a note; an approval; the texts of v1. One: "… was also changed"; several: "… were also changed".
- *Reload* reads the document and merges with `prefer: 'theirs'`: only the parts named go to the other text. Everything else the person changed stays and is saved. While it reads the button is off. When it fails, the bar says "No connection to the app." after its sentences.
- `role="alert"`, amber as in `ScriptChangedBar`. The save state in the top row says "Not saved".
- The words stay in their fields until *Reload*, so they can be copied.

**Another version became the current one** while Review is open. Review shows the current version, so it would jump away under a person who is writing a note. It stays, and a quiet bar says one of:

> A new version was made outside this page. [Show it]
>
> Another version was made the current one outside this page. [Show it]

- The first when the current version is newer than the one the page followed, else the second. No version number, because `feat/freestyle` changes how versions are named.
- In steps 1 to 3 the page follows the current version without a bar.
- `role="status"`, in slate. It goes when the person presses *Show it* or views that version.

### 5. Overlap with `origin/feat/freestyle`

| File | There | Here | Expected |
|---|---|---|---|
| `components/create/StudioWorkspace.tsx` | Wraps and indents the whole `return` anew, two imports, one `useMemo` | One line inside the `review-page` div, one import | **A conflict**: take theirs, add the line and the import again |
| `components/create/studio-api.ts` | One line (`editionSchema`) | `SaveResult`, `saveStoryboard`, one new function | None |
| `components/create/__tests__/fake-api.ts` | One line (`ORIGINAL`) | `savedIn` | None |
| `lib/server/storyboards.ts`, `lib/story-editions.ts`, `lib/storyboard-notes.ts` | `createEdition`; `adaptedFrom`; `noteLimit` | `updateStoryboard` only; nothing; nothing | None |

`use-storyboard.ts`, `autosave.ts`, `use-studio-versions.ts`, `StudioEditor.tsx`, `SaveStatus.tsx`, `storyboard-doc.ts` and `app/api/storyboards/[id]/route.ts` are not touched there. Do not reformat `StudioWorkspace.tsx`.

## Steps

P3.1 and P3.2 can run beside P3.3: they touch only `lib/server/mcp/`. P3.1 needs P2 finished.

### [x] P3.1 `add_notes`, `delete_notes`, `approve_frames`, `restore_version`
- Implementer: sonnet
- Files:
  - `lib/server/mcp/version-view.ts` (create): `readVersionView(storyboardId: string, versionId: string): Promise<{ read: VersionRead; view: StoryboardView }>`: the part of `get_version` that reads the version and its view, with its two errors ("No such version.", "Version v2 has no pictures."). `version-tools.ts` (change): uses it, same answers.
  - `lib/server/mcp/version-page.ts` (change): export `notesField` (the `total` and the 20 newest).
  - `lib/server/mcp/review-change.ts` (create), pure:
    ```ts
    export interface WantedNote { scope: 'story' | 'scene' | 'frame' | 'block'; target?: string; text: string }
    export function withNewNotes(doc: StoryboardDoc, versionId: string, view: StoryboardView, wanted: readonly WantedNote[], now: Date, newId?: () => string): { notes: StoryboardNote[]; added: string[] };
    export function withoutNotes(doc: StoryboardDoc, versionId: string, noteIds: readonly string[]): StoryboardNote[];
    export function withFrames(doc: StoryboardDoc, versionId: string, view: StoryboardView, frameIds: readonly string[], approved: boolean, now: Date): StoryboardApproval[];
    ```
    All three throw a `ToolError` when `doc.versions` no longer has the version ("No such version."). `added` has the ids in the order of `wanted`. Blocks go through `withNote`, the others through `addNote` with `newNoteId`.
  - `lib/server/mcp/review-tools.ts` (create): exports `REVIEW_TOOLS`; `server.ts` (change) adds the list at the end. `fields.ts` (change): `noteIds`.
    - Each tool: `openForTool(storyboardId, undefined, versionId)`, the view where ids are checked, then `editStoryboard(storyboardId, change, new Date(), view.editionId)`. The change is made from the document of its turn. `missing`: "No such storyboard.". No tool has `editionId`: the version names its variant. Links go to step 4 with `linkEdition`.
    - `add_notes` (change): `versionId`; `notes`: 1 to `MAX_UPDATE_ITEMS`; per note `scope`, `target` (1 to 200 characters, optional), `text` (1 to 2,000 characters, not blank). Answers `{ storyboardId, versionId, added, notes, link }`, `notes` from `notesField`.
      Description: `Writes notes on a version: what should change in its pictures. scope story is the whole story; scene, frame (a key frame) and block (a building block) need target, an id from get_version. Notes change nothing by themselves: an update carries them out, get_own_model_request with mode update.`
    - `delete_notes` (change, destructive): `versionId`, `noteIds` (1 to 200 different ids, regex of `storyboardNoteSchema`). Answers `{ storyboardId, versionId, notes?, link }`.
      Description: `Deletes notes of a version. The person may have written them: ask first. If one id is wrong, nothing is deleted.`
    - `approve_frames` (change): `versionId`, `frameIds` (1 to 200 different ids of at most 200 characters), `approved` (boolean, default true). A frame that is in the wanted state already is fine. Answers `{ storyboardId, versionId, approved: [{ id, place }], frames, link }`: the approved frames in story order, and how many frames there are.
      Description: `Approves key frames of a version, or takes the approval back with approved false. An update never changes an approved key frame. Approve only what the person approved.`
    - `restore_version` (change): `versionId`. `restoreVersion`; `unknown-version` is "No such version.". When it is the current one already, nothing is saved. Answers `{ storyboardId, currentVersionId, made, link }`, `made` from `versionModeText`.
      Description: `Makes an earlier version the current one. No version is lost, and the script does not change.`
  - Errors (nothing is saved then):
    - `target` left out: "A note on a scene needs a target." (also "a key frame", "a building block"); `target` with `story`: "A note on the story has no target.".
    - Unknown: `"scene-1" is no scene of version v2. Its scenes: s1, s2. Take the ids from get_version.` (also "key frame", "building block"; at most 20 ids, then `…`).
    - "Key frame p2 is approved. Take the approval back first, or put the note on its scene."
    - "Building block element:parcel has a note already (n-v1-block-…). Delete it first, or write both in one note." Also for two in one call: "Building block element:parcel is named twice. Write one note."
    - "Version v2 has 198 notes and can hold 200. Delete some first, or update the storyboard." / "The storyboard has 1,999 notes in all versions and can hold 2,000. Delete some first."
    - "Version v2 has no note n-…."
    - `approve_frames`: "Key frame p3 has a note of its own. Delete the note first." and "The storyboard can hold 4,000 approvals. Take some back first."
- Tests:
  - `lib/server/mcp/__tests__/review-change.test.ts`: each scope; two notes on one scene; a block with a note, a block twice in one call; note on an approved frame; each unknown target, with its list cut at 20; 200 notes on a version, 2,000 in all; the input is not changed. Deleting an old `key-visual` note; one wrong id among good ones. Approving, twice, taking back, a frame with a note, the 4,000 limit; approvals of other versions stay.
  - `lib/server/mcp/__tests__/review-tools.test.ts`, through `connectMcp`, with `makeParcelStory` and `keepParcel`: each tool and what `readStoryboard` has after it; notes on an animated draft (a `block` too); a version of the second variant is found by its id alone, and the link names it; the note of a block is the one `noteAt` finds for the page; a scene that `editStoryboard` changed between reading and saving stays changed; restore of v1, and of the current version (`updatedAt` stays); blank text, 2,001 characters, scope `key-visual` name the field; hints: `delete_notes` destructive, the others not.
  - `lib/server/mcp/__tests__/version-tools.test.ts` passes as it is. `whole-way.test.ts` (change): four more tool names.
- Docs: none (P3.5).
- Acceptance: `pnpm check` passes.
- Parallel: yes (with P3.3)

### [x] P3.2 Mode `update`
- Implementer: sonnet
- Files:
  - `lib/server/mcp/run-target.ts` (change): a branch for `mode: 'update'` after `versionsFullError`: `sceneIds` given: "sceneIds does not go with mode update: the notes say what changes."; `basedOn` is `baseVersionId`, else `doc.currentVersionId`; none: "The storyboard has no version to update yet. Make key frames first.". The request has no `sceneIds`. The kind of the base does not matter: a draft stays a draft.
  - `lib/server/mcp/generation-tools.ts`, `own-model-tools.ts` (change): `mode` takes `AGENT_MODES`. Texts:
    - `start_generation`, added: `mode update carries out the notes of a version (see add_notes); baseVersionId says which, left out: the current one. There is no estimate for an update: say so when you ask the person.`
    - `get_own_model_request`, added: `mode update carries out the notes of a version (see add_notes): the request then holds the storyboard so far.`
    - `baseVersionId`, its field text: `With sceneIds: the version whose other scenes are kept. With mode update: the version whose notes are carried out. Left out: the current one`.
  - `lib/server/mcp/generation-answers.ts` (change): `outcomeAnswer(outcome, notes: readonly StoryboardNote[] = [])`: each entry of `notApplied` also has `note`, the text of the note, cut to 120 characters; left out when the note is gone. `get_generation` and `submit_own_model_answer` pass `doc.notes`.
  - `lib/server/mcp/server.ts` (change): a paragraph in `INSTRUCTIONS`, after the one on key frames:

    > To change pictures that are there, write what should change with add_notes, then use mode update of get_own_model_request. approve_frames locks key frames that must stay as they are. Afterwards tell the person which notes were not carried out, and why. restore_version goes back to an earlier version.
- Tests:
  - `lib/server/mcp/__tests__/run-target.test.ts` (change): the branch: the current version, a named one, a draft, none, `sceneIds`.
  - `lib/server/mcp/__tests__/generation-answers.test.ts` (change): `notApplied` with its text, cut, and with a note that is gone.
  - `lib/server/mcp/__tests__/update-way.test.ts` (create), through `connectMcp`, parcel storyboard with v1, notes and approvals by the tools:
    - own model: the request has four turns and names the notes; `KEY_FRAMES_UPDATE_FIXTURE.changes` is kept as v2 (mode `update`, based on v1, approvals carried on, the notes stay on v1), and the answer names the note not carried out with its text and reason (notes as in `app/api/storyboard-agent/__tests__/update.test.ts`, the `key-visual` note written straight into the document);
    - an answer that changes an approved frame: `correct it`, then kept;
    - an answer that changes nothing and gives a reason for every note: `nothing kept`, with the reasons, no version;
    - an animated draft with `DRAFT_UPDATE`: the new version is a draft;
    - a note written between the request and the answer: "The storyboard has changed since you read the request. …";
    - our server's model (mocked chat): started, asked about, v2 with `notApplied`;
    - refused: no notes, every frame approved (without "Reload the page"), no version, `sceneIds`.
- Docs: none (P3.5).
- Acceptance: `pnpm check` passes; `paid-calls.test.ts` and `paid-routes.ts` unchanged; the first paragraph of `INSTRUCTIONS` has at most 512 characters.
- Parallel: no (after P3.1; may run beside P3.3)

### [x] P3.3 A save names what it started from
- Implementer: **opus**. One commit, because the page and the server must agree. Write the pure module and its tests first.
- Files:
  - `lib/storyboard-merge.ts` (create): as in *Design 2*. Under 250 lines; no import from `components/`.
  - `lib/storyboard-doc.ts` (change): `base` in `StoryboardSave` and `storyboardSaveSchema`.
  - `lib/server/save-conflict.ts` (create): `SaveConflict`. `lib/server/storyboards.ts` (change): `updateStoryboard`, as in *Design 2*; without `base` as before. The merge runs inside the change given to `saveEdit`, so it runs again after `StaleStoryError`. The merged edit goes on without `base` and `knownVersionId`, with `hasOwnLook`.
  - `app/api/storyboards/[id]/route.ts` (change): 409 with `parts`; one line in the comment.
  - `components/create/studio-api.ts` (change): `SaveResult` gets `{ kind: 'conflict'; parts: string[] }`; `saveStoryboard` reads it from a 409. One it cannot read is `failed`.
  - `components/create/autosave.ts` (change): `prepare`, the state `conflict`, `base` in `saveOf`.
  - `components/create/use-storyboard.ts` (change): as in *Design 3*. `StoryboardState` gets nothing new yet.
  - `components/create/SaveStatus.tsx` (change): `conflict` reads "Not saved", in amber.
  - `components/create/__tests__/fake-api.ts` (change): `savedIn` merges when the body has `base`, as the store does.
- Tests:
  - `lib/__tests__/storyboard-merge.test.ts`:
    - rule 1 to 4 for a scene, a setting, the name, a note; the other order of keys and a missing field are the same;
    - scenes: added on both sides; deleted on one side, changed on the other (conflict); deleted on both; moved on one side, added on the other; moved on both the same way and in different ways; `prefer: 'mine'` keeps a changed scene that the server deleted, in its place;
    - approvals: both approve one frame; one takes it back. Two notes added on both sides. Marks on a version that is gone. `textEdits` missing, and `[]` after the last one was taken off;
    - a name with a blank at its end stays as typed, and is saved trimmed;
    - `afterServer`: a part in conflict keeps its old base, so the next `saveBase` still names the old value; `prefer: 'theirs'` leaves nothing changed in it; `afterSave` with a change made during the save;
    - a base with unknown keys and `__proto__` changes nothing.
  - `lib/server/__tests__/storyboards-merge.test.ts` (create; files, temporary folder):
    - **page first, harness second**, and **harness first, page second**: different scenes, the same scene (conflict, the file unchanged), a scene and the look, notes from both;
    - a save without `base` writes all, as before;
    - a new version, a restore, a new variant and an edit in another variant between load and save refuse nothing; words changed through another variant do conflict;
    - 39 scenes and one more from each side: conflict `scenes`;
    - a store whose `save` throws `StaleStoryError` once: the merge is made on the newer document;
    - `hasOwnLook` of the other kind: the look is not written, as before.
  - `app/api/storyboards/__tests__/routes.test.ts` (change): 409 with `parts` and nothing else; `base` that is no object: 400.
  - `components/create/__tests__/autosave.test.ts` (change): `prepare` is asked when the save is sent, on retry and on dispose; a conflict counts as unsaved, and the next push tries again.
  - `components/create/__tests__/use-storyboard.test.ts` (change): the first save has the base of the changed part only; two saves in a row: the second names the first one's value; typing during a save; an outside change in the answer to a save is shown, and is not sent back as the page's; an outside change of a scene that is being typed: the words stay on the page and the next save is a conflict; a late answer after a restore; another look from `setEditions` is no change; a name with a blank at its end; a kept version with a save under way.
  - Tests whose fake `PUT` answers a fixed document can fail now, because the page takes the server's values. Let them answer with `savedIn`. Change no other expectation; the lists of the sent fields get `base`.
- Docs: none (P3.5).
- Acceptance: `pnpm check` passes. By hand, for pages from before this change: a `PUT` without `base`, sent with `curl`, is saved whole as before.
- Parallel: yes (with P3.1 and P3.2)

### [x] P3.4 The page takes outside changes over, and says so when it cannot
- Implementer: **opus**. **Preview for the user before the commit.** The step ends uncommitted; the lead shows it, then commits.
- Files:
  - `app/api/storyboards/[id]/route.ts` (change): `GET` with `since`: `{ unchanged: true }` when `updatedAt` is equal.
  - `components/create/studio-api.ts` (change): `readChanged(id: string, editionId: string, since: string): Promise<OpenStoryboard | 'unchanged' | null>`.
  - `components/create/use-outside-look.ts` (create): `LOOK_EVERY_MS = 15_000`; `useOutsideLook(look: () => Promise<void>): void`: focus, visible, interval while visible; one look at a time; nothing after unmount.
  - `components/create/use-storyboard.ts` (change): the look (`setEditions`, then `adopt`); `StoryboardState` gets `conflict: readonly string[] | null` (set by a conflict, null after the next good save, so it does not flicker while the person types) and `takeOver(): Promise<string | null>` (*Reload*; the reason when it failed). After `takeOver` the autosave gets a push, so what is left is saved and the state goes back to *Saved*. A document that is gone changes nothing.
  - `components/create/part-words.ts` (create), pure: `conflictWords(parts: readonly string[], scenes: readonly StoryboardScene[]): string`: the first sentence of the bar. A scene that is not on the page is "a scene".
  - Too many scenes: the conflict `scenes` also comes when both sides together have more than 40 scenes, and after *Reload* the page then holds 41 (found in P3.3). The save state says so in a sentence a person can act on ("Not saved: a storyboard can have 40 scenes. Delete one."), not "scenes is not valid", and nothing is lost.
  - `components/create/OutsideNotice.tsx` (create): both bars of *Design 4*. Props: `conflict: string | null`, `onReload`, `version: 'new' | 'other' | null`, `onShow`. The conflict comes first; one bar at a time. `shrink-0`, no room kept when there is none. Buttons as in `ScriptChangedBar`. An outer `div` with `tabIndex={-1}` is always there, empty and without height when there is nothing to say; it is the `box` of `useLostFocus`, so the focus is not lost when the button goes away.
  - `components/create/use-studio-versions.ts` (change): the page follows a version (`followedId`, at first `doc.currentVersionId`): shown is `viewed ?? followed ?? current ?? newest`, each only when the document has it. Runs, *Apply new look*, *Restore* and *Delete all versions* of this page follow at once. Outside of step 4 it follows the current version. `StudioVersions` gets `outside: 'new' | 'other' | null` and `showCurrent(): void`.
  - `components/create/StudioWorkspace.tsx` (change): `<OutsideNotice … />` as the first child of the `review-page` div. Only this and the import.
- Tests:
  - `components/create/__tests__/use-outside-look.test.ts`: focus, visible, every 15 seconds, not while hidden, one at a time, stops on unmount.
  - `components/create/__tests__/use-storyboard.test.ts` (change): a look takes a scene over without a save; `unchanged` changes nothing; no look while something is unsaved; words typed while a look is under way stay; a failed look is silent; a new variant list comes along; `takeOver` keeps the person's other changes, saves them, and ends in *Saved*; `takeOver` without a connection.
  - `components/create/__tests__/part-words.test.ts`: each kind of part, one, two, three, four; a scene that is gone.
  - `components/create/__tests__/outside-notice.test.ts`: through `StoryboardStudio` with `fakeApi`: the conflict bar in Script with the number of the scene, *Reload* shows the other text, keeps another changed scene and takes the bar away; Review stays on v1 when v2 comes, *Show it* opens v2; the second sentence after a restore outside; no version bar in step 2; none after a run, a restore or a new look of this page; a note that is being typed stays.
  - `components/create/__tests__/studio-versions.test.ts` (change): passes; ticks of Create after an outside version.
  - `app/api/storyboards/__tests__/routes.test.ts` (change): `since` equal and older.
- Preview, on a dev server from this worktree on a free port (its own entry in the launcher; `.claude/launch.json` is not committed). Make a storyboard with three scenes, and two versions by `submit_own_model_answer` or `POST /api/storyboards/<id>/versions`. Call the tools over JSON-RPC, as in the check of P1.6. The lead shows the user pictures of these states, wide and at 900 px:

  | State | How to reach it |
  |---|---|
  | Takeover without a word | Page in Script on scene 2, nothing unsaved. `update_scene` with new words, then wait 15 seconds or click into the window |
  | Conflict | In the console of the page: `const f = window.fetch; window.fetch = (u, i) => i?.method === 'PUT' ? Promise.reject(new TypeError('off')) : f(u, i)`. Type in scene 2: "Not saved". `update_scene` on scene 2. Then `window.fetch = f` and press *Retry* |
  | After *Reload* | As before, with a change in scene 3 too: scene 2 has the other text, scene 3 the typed one, "Saved" |
  | New version in Review | Page in Review on the current version; submit another version |
  | Another current version | Page in Review on v2; `restore_version` v1 |

  Questions for the user: are the sentences clear, is *Reload* the right word, is the bar in the right place.
- Docs: none (P3.5).
- Acceptance: `pnpm check` and `pnpm --filter @visual-flow/story build` pass; the user accepted the preview; no console errors.
- Parallel: no (after P3.3)

### [x] P3.5 Both orders of writing, instructions, docs
- Implementer: sonnet
- Files:
  - `components/create/__tests__/two-writers.test.ts` (create, jsdom): `useStoryboard` with a `fetch` that calls the real `GET` and `PUT` of `app/api/storyboards/[id]/route.ts` on a temporary folder (`useTempStudio`). The tools through `runStudioTool` with the tools of `STUDIO_TOOLS`. No other fakes.
  - `lib/server/mcp/server.ts` (change): the last paragraph of `INSTRUCTIONS` ("If the person has the studio page open, ask them to reload it …") becomes:

    > The person may have the studio page open. It takes over your changes within seconds. Before you change a scene again, read it with get_storyboard, because the person may have changed it.
- Tests:
  - `two-writers.test.ts`:
    1. the page types in scene 1 and saves, then the tool changes scene 2: both are there, and the next look shows it;
    2. the tool changes scene 2, then the page types in scene 1 without having looked: both are there, and the page shows both;
    3. the same scene: refused, the file has the tool's words, the page has the person's; after `takeOver` both have the tool's;
    4. the tool adds a scene while the page adds one: both are there;
    5. the tool writes a note, the page approves another frame: both are there;
    6. a version is kept by `submit_own_model_answer` while the page has an unsaved word: the word is saved, and the version stays the current one;
    7. page hide with a waiting change after a change of the tool: both are there;
    8. two pages: each changes another scene, neither is refused;
    9. a page that sends no `base`: its save is taken.
  - `lib/server/mcp/__tests__/server.test.ts` (change): `INSTRUCTIONS` does not contain "reload".
- Docs:
  - `docs/product-modules/story/mcp-server.md`: what is built; in *Connect on the dev server* the paragraph "An open studio page saves its own copy …" goes away; `add_notes` with the scopes of *Design 1*, one note per block, an approved frame; the answers of the four tools; mode `update` in *Errors of a run* (the new sentences); `notApplied` with the text of the note; *When the studio is open too* without "(P3)": parts, takeover on focus and every 15 seconds, the conflict bar, the version bar, and that a page from before the change must be reloaded once; the open question is answered and goes away; *Code* and *Tests*. `US-MCP-004` and `US-MCP-005` get `Done` only after the check by hand.
  - `docs/product-modules/story/storyboard-studio.md`: the rows of `GET` and `PUT /api/storyboards/<id>` (`since`, `base`, 409 with `parts`); the save state; *A change from outside the page* in a short paragraph; code and tests.
  - `docs/technical-architecture/adr-027-mcp-server.md`: decision 6: "A save of the studio names, for each part it changed, the value it started from. The server merges parts that only one side changed and refuses the save when both changed the same part.", with the options that were not taken in *Alternatives*.
  - `AGENTS.md`: the rows of the MCP server and of the storyboard studio.
- Acceptance: `pnpm check` and `pnpm --filter @visual-flow/story build` pass. By hand on the dev server, with the page open beside a harness (or over JSON-RPC when the client has no log-in, as in P1.6):
  1. "Make the parcel larger on the second key frame, and keep the first one." The harness writes a note, approves the first frame, answers an update, and names what was not carried out. Review says that there is a new version, *Show it* opens it, and *Compare* shows the first frame unchanged.
  2. A person renames scene 1 in the studio while the harness rewrites scene 2: both stay.
  3. No console errors. Stop only the server that was started here.
- Parallel: no

## What later phases take from here

- **P4:** the look reads the whole document of the person every 15 seconds per visible page, though it answers in a few bytes. If the database counts that as too much, read `updated_at` alone. `/api/storyboards` stays closed to tokens of outside clients.
- **P5:** whether the harness writes good notes, and whether it asks before `delete_notes` and `approve_frames`.
- **When `feat/freestyle` comes in:** the table in *Design 5*. Its wording of versions (`nameOf`) does not reach the bars, because they name no version. The error sentences of the tools keep the ids.

## Risks and edge cases

- **A harness rewrites a scene from an older reading.** Words that the person saved there since are replaced without a message; only `INSTRUCTIONS` ask it to read again. The user decided on 2026-12-29 to leave it so. Options not taken: refuse a change from an old reading; answer with the text that was replaced.

- **A lost save that arrives after the retry** (saves have no timeout of their own): usually it gets a 409 and writes nothing. When the person changed the part back to its old value meanwhile, it is accepted, and the changed text returns without a word. Accepted: it needs a broken connection, a late arrival and a change back in the same part.

- **A person closes the page within 0.8 seconds of typing in a scene that the harness has just changed.** The browser asks before it closes. When the person leaves anyway, their last words in this scene are lost and the harness's stay.
- **A save on page hide over 60,000 bytes** is sent without `keepalive`, as today. The base makes a body larger by the parts that changed.
- **An open editor with its own draft** (*Own instructions* of style and pace) does not show an outside change until it is opened again. Its *Save* then counts as a change of the text it now has.
- **An approval on one side and a note on the same frame on the other** are both kept. The update then says "Key frame … is approved and has a note: remove one of the two."
- **An outside version resets the ticks in Create**, as any new base does.
- **A late answer of a save beside a newer document** can leave one part of the page old until the next change. Nothing is lost: a save of that part would be refused.
- **Clocks of two hosted servers** can differ by milliseconds: a document that seems older is ignored until the next look, as today.
- **A bug in the merge would lose words silently.** So the rule is one pure module with its own tests, and P3.5 runs both orders against the real store.

## Deviations from the master plan

The user approved 1 (merge by part) and 3 (Review stays, with a bar) on 2026-12-29. 2, 4 and 5 follow from them or only cut the steps differently.

1. **A stale save is merged, and refused only when both sides changed the same part.** The master plan says that a save that is out of date is refused. A plain refusal would lose typed words on page hide, make tabs refuse each other, and still need the same merge on the page.
2. **The page looks every 15 seconds while it is visible, not only while a run works.** The page cannot know that the harness works.
3. **Review stays on its version** when another one becomes current outside, with a second short bar (*Show it*). Not in the plan; without it the page would jump while a person writes a note.
4. **P3.3 also holds the page's side of the save**, and P3.4 only what is seen. So P3.4 is still the step with the preview.
5. **P3.3 and P3.4 are for Opus**, the rest for Sonnet.

Differences of the code from the steps above:

6. **The conflict bar names every part**, not at most three and "and more": *Reload* gives all of them up, so the person has to know them. The part `scenes` is called "the list of scenes", because it also stands for too many scenes, not only for their order.
7. **The texts of `get_own_model_request` and of `INSTRUCTIONS` say more than P3.2 gives**: when to use `sceneIds` (scenes without pictures, or drawn anew) and when mode `update` (pictures that are there, as in "draw scene 2 larger").
8. **The arrow *All storyboards* does not leave over unsaved changes** (found in the review): it stays the first time, then tries once more and asks. See `leave-storyboard.ts` and *Leaving for the list* in [storyboard-studio.md](../../storyboard-studio.md).

The user accepted the preview of both bars (P3.4) on 2026-12-29.

Differences from the spec, written into it in P3.5: `add_notes` takes `block` instead of `key-visual`; a block takes one note, an approved frame none, and a frame with a note cannot be approved; the answers list the 20 newest notes with their number.

## Review

<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

### Round 1 (Opus, `26188d03..dbcb35c6`)

- Blocking, fixed in P3.fix: the back arrow left the storyboard and dropped unsaved words without a question when the last save was a conflict. It now stays, and asks when it is pressed again.
- Plan: the tools write without comparing. The user leaves it as it is (see *Risks*).
- Nits fixed: the differences from the design are recorded; clear sentences for too many notes or approvals; a test that could fail under load.
- Nit left: `useStoryboard` is one function of about 225 lines (the rule is 50; it was too long before). The marks and the look could be hooks of their own.
- The reviewer also ran the page and the server merge against a second writer in about 17,000 random runs: no words of either side were lost unseen.

### Check by hand (2026-12-29)

A blind agent with only the tools, on the dev server, with the studio open in *Review*. Wishes: a larger bar on the second key frame, the first one stays, and shorter words in scene 2. Meanwhile scene 1 got a new title in the studio.

- 1 answer of 3, no faults, no errors. The first frame is unchanged and approved, the bar is larger, both changes of the script stayed, and the bar *A new version was made outside this page* came by itself.
- Also seen in the browser: a scene changed outside appears by itself; the conflict bar; *Reload* keeps the sentence typed in another scene; *Another version was made the current one*; the bars at 900 px. Console errors only from the interrupted saves of the trial and from the reload socket of the dev server.

For P5 (texts and answers):

1. An update that carried out all notes says nothing about them. Say it: "all notes carried out".
2. An update keeps the old words of a scene whose script changed. Its answer and `get_version` do not say so, only `get_storyboard` does. A harness could tell the person that the new words are in the version.
3. No tool text says how new words get into a version (`sceneIds` draws anew).
4. The guide asks for the whole corrected JSON, the end of an update request for the changes only.
5. Parts break in the middle of a JSON object.
6. `approve_frames`: say whether "keep it as it is" counts as approval.
