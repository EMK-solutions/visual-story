# P6 — Scene by scene, pages

Master plan: [master-plan.md](./master-plan.md) · Status: done

## Context

The server can make key frames for chosen scenes, keep the rest, estimate such a run and give a storyboard a new look without a model ([P5](./P5-scene-runs.md)). The pages do not use it yet: *Create* always makes the whole story ([P4](./P4-create-page.md)), and Review does not know the script. After this phase the author ticks scenes in Create, Review shows what is missing or out of date, and *Apply new look* is in both.

- Master plan: Design 1, 4, 10, 16. Criteria AC-SB-003-8, 9, 10, AC-SB-001-7 and AC-SB-005-8.
- Mockups: `node mockups/view.mjs mockups` in this folder, then `R-create`, `R-more`, `R-review`. They decide layout and wording. Leave out the *Key frames / Animation* switch.
- Branch `feat/studio-scene-runs`. It has the server of P5. `dev` with PR 1 (P1 to P4) is merged in first (P6.0a).
- Rules: root `AGENTS.md`. Files under 400 lines, functions under 50, no `any`, immutable updates, plain English on the page.
- Not touched: the engine, the guide, the routes. Two server fixes: the theme of an update (P6.0b), and, added after the review, the save route (`knownVersionId`, section 1).
- **No paid model call** in this phase, not in the checks either. The trial is P7.

Paths: `create/` is `apps/story/src/components/create/`, `tests/` is `create/__tests__/`, `lib/` is `apps/story/src/lib/`.

### What P5 gives the pages

| Call | Body or query | Answer |
|---|---|---|
| `POST /api/storyboard-agent` | `{ mode: 'key-frames', storyboardId, sceneIds, basedOn: string \| null, stream: true }` | As a create. A run that keeps scenes also answers `basedOn`. `saved: { doc, version }` |
| `GET /api/storyboards/<id>/estimate?scenes=a,b&base=v3` | `base` left out for a first run; an empty `scenes` is a 400 | `ScenesEstimate { problem, segments, estimate }` |
| `POST /api/storyboards/<id>/look` | `{ versionId }`; it uses the **saved** settings | 201 `{ doc, version }`; 400, 404, 409 with `{ error }` |

- `sceneIds` and `basedOn` always go together. `basedOn` is `keptStoryboard(versions, shownVersionId)?.id ?? null`.
- All scenes ticked, or no key frames left to keep: the server makes an ordinary storyboard (mode `storyboard`). Otherwise the mode is `scenes`, with `kept: { scenes, frames }` in ids of the answer.
- `sceneStates(scenes, { version, project } | null, { notes, approvals })` in `lib/version-scenes.ts` gives per scene `{ sceneId, state, segments, made, frames, approved, notes }` and the scenes the script no longer has (`removed`). States: `no-words`, `no-key-frames`, `script-changed`, `needs-review`, `approved`.
- `newLookOf(settings, lookOfVersion(version, project), hasOwnPalette(answer))` in `lib/version-look.ts` is null when there is no new look.

## Design

### 1. After the merge

**The one conflict**, `create/studio-steps.ts` (checked with `git merge-file`; the other shared files merge by themselves): keep PR 1's file whole, with its imports of `StoryboardSettings`, `FONT_CATALOGUE`, `THEME_PRESETS`, `presetHeading` and `titleOfPreset`, and take from the branch: the type import `StoryboardVersion`, `scenes: 'New scenes'` and `look: 'New look'` in `VERSION_MODE_LABELS`, `BASED_WORDS` and `versionModeText`. `VersionBar` and `CompareView` import `versionModeText` from there; `storyboard-compare.ts` has none any more. `lib/storyboard-estimate.ts` keeps `estimateWords` (PR 1) and `ScenesEstimate`, `scenesEstimateSchema`, `ADVISED_SEGMENTS` (branch); `estimateLines` is gone.

**Marks of a kept version.** The autosave sends the whole edit, and a PUT replaces notes and approvals. As first built, `carryMarks` added the copies to the edit after a run. The review found that a page reopened during a run still deleted them. **As built now** (`carryMarks` is gone):

- A PUT carries `knownVersionId`, the newest version the page knew when the edit was made. `updateStoryboard` keeps the stored notes and approvals of later versions (`withLaterMarks` in `lib/storyboard-notes.ts`). Without the field it replaces them, as before.
- `adopt` in `use-storyboard.ts` takes those marks from **every** answer of the server into the local edit, without a PUT of its own. Marks deleted on a known version stay deleted, and none is doubled.

The first design:

```ts
// create/workspace-actions.ts
/** The notes and approvals the server copied to a new version, added to the local edit; nothing is sent when none is missing. */
export function carryMarks(doc: StoryboardDoc, server: StoryboardDoc, versionId: string, change: StoryboardState['change']): void;
/** Step 4's actions (moved here from StudioWorkspace, without `scenes`). */
export function reviewActions(doc: StoryboardDoc, change: StoryboardState['change'], run: CreateRun, restore: ReviewActions['restore']): ReviewActions;
```

`carryMarks` does **one** `change` with `withNotesOf` and `withApprovalsOf`, for every kept version (for a mode without copies nothing is missing). `ReviewActions.scenes` has no reader left and goes.

**The rows of Create** stand on `sceneStates`; the matching in `create-scenes.ts` (`matchScenes`, `wordsOf`, `wordsMade`, `bothOf`) goes.

```ts
// create/create-scenes.ts
/** What the rows are held against: a loaded storyboard; `none`: there is none; `unknown`: it loads, cannot be read, or does not say which scenes it has. */
export type SceneBase = LoadedBoard | 'none' | 'unknown';

export interface CreateSceneRow {
  sceneId: string;
  number: number;
  title: string;
  first: string;
  /** Its scene in the storyboard, found by `status.made.answerSceneId`. */
  made: SceneView | null;
  /** Null: not known. */
  status: SceneStatus | null;
}
/** `removed`: how many scenes of the storyboard the script no longer has. */
export function createSceneRows(scenes: readonly StoryboardScene[], base: SceneBase, marks: Pick<StoryboardDoc, 'notes' | 'approvals'>): { rows: CreateSceneRow[]; removed: number };
```

A board whose `scenesOfVersion(version, project)` is null counts as `unknown`: else every scene would read *No key frames yet*.

**The theme of an update** (server). With *Let the model choose*, `planUpdate` takes the theme from the settings alone, so a storyboard that has a preset look (by *Apply new look*) would go back to other colours. One helper for both kinds of run that keep key frames:

```ts
// lib/server/storyboard-update.ts
/** The settings of a run on a stored storyboard: when the model chooses the colours, in the theme its key frames are drawn in. */
export function settingsOn(settings: RunSettings, chosen: Pick<StoryboardSettings, 'themeId'>, look: VersionLook): RunSettings;
```

It gives `{ ...settings, theme, guide }`, `theme` from `themeFor(chosen, look)`, and `guide` with that theme or without the field for null. `planUpdate` and `runOfStory` (`storyboard-scenes-run.ts`) both use it.

### 2. Create: which scenes

```
┌ ←  Monthly review   1 Brief  2 Script [3 Create] 4 Review   Saved ────────────────────────┐
│ Which scenes need key frames?   New and changed  All  None  ┌ Create key frames for 2 … ┐ │
│ ┌───┬───────┬──────────────────────────┬────────────────┐   │ About 30 s, about $0.04   │ │
│ │ ☐ │ still │ 1 October: planned …     │   All approved │   │ ▸ About this estimate     │ │
│ │   │       │ Here is our team's …     │   6 key frames │   │ 1 scene keeps its key     │ │
│ ├───┼───────┼──────────────────────────┼────────────────┤   │ frames, notes and         │ │
│ │ ☑ │ still │ 2 November: the plan     │ Script changed │   │ approvals.                │ │
│ │   │       │ For November, we …       │   4 key frames │   │ Look …                    │ │
│ ├───┼───────┼──────────────────────────┼────────────────┤   │ Other options             │ │
│ │ ☑ │ ┆   ┆ │ 3 Risks                  │  No key frames │   └───────────────────────────┘ │
│ └───┴───────┴──────────────────────────┴────────────yet─┘                                 │
└───────────────────────────────────────────────────────────────────────────────────────────┘
```

**A row** gets a real checkbox in a column of 2.75 rem before the picture, name `Include scene 2`. Its label fills the height of the row, so the target is at least 44 px. The picture and the words do not tick. At the right the state stands above the count:

| State | First line | Second line |
|---|---|---|
| `no-words` | *No words yet* | the count, when it has key frames |
| `no-key-frames` | *No key frames yet* | none |
| `script-changed` | *Script changed*, amber (`text-amber-800`) | *4 key frames* |
| `needs-review` | none | *4 key frames* |
| `approved` | *All approved* | *4 key frames* |
| not known | none | none |

A scene without words cannot be ticked (`disabled`), and nothing can while the storyboard loads.

**The ticks** live in the workspace, so they survive a change of step and Review can set them. They are kept as differences from the default, so a scene added to the script later is ticked by itself:

```ts
// create/scene-ticks.ts, pure
/** What the author ticked or unticked, on one storyboard. `baseId`: the storyboard the runs start from; null: none yet. */
export interface TickChoice {
  baseId: string | null;
  ticks: Readonly<Record<string, boolean>>;
}
/** New scenes and scenes with a changed script. Nothing for a scene whose state is not known. */
export function isTickedAtFirst(row: CreateSceneRow): boolean;
export const canTick = (row: CreateSceneRow): boolean; // it has words (`row.first !== ''`)
/** The scenes ticked, in the order of the script. A choice made on another storyboard does not count. */
export function tickedScenes(rows: readonly CreateSceneRow[], baseId: string | null, choice: TickChoice | null): CreateSceneRow[];
/** The choice with some ticks set; starts anew when it was made on another storyboard. */
export function withTicks(choice: TickChoice | null, baseId: string | null, ticks: Readonly<Record<string, boolean>>): TickChoice;
```

A kept run, *Restore* or viewing another version gives another base, and with it the default ticks. Text buttons (`TEXT_BUTTON`) beside the heading: *New and changed* clears the choice (only with a storyboard whose states are known); *All* and *None* set every scene with words (only with two or more of them). `None` ends with nothing ticked, which is allowed.

**What the run does**, for the panel:

```ts
// create/scene-ticks.ts, pure
export interface RunOutlook {
  /** Ids of the scenes to make, in the order of the script. */
  sceneIds: string[];
  segments: number;
  /** Scenes that have key frames and are not ticked, whatever their state: the server keeps them. */
  kept: number;
  /** Numbers of kept scenes whose words are not those of the script now (`script-changed`, `no-words`). */
  keptOld: number[];
  /** Numbers of ticked scenes with approved key frames, and with notes. */
  approved: number[];
  noted: number[];
  removed: number;
}
export function runOutlook(rows: readonly CreateSceneRow[], ticked: readonly CreateSceneRow[], removed: number): RunOutlook;
/** Whether style or pace (preset or own text) differ from those the version was made with; false without a guide record. */
export function isStyleOrPaceNew({ style, pace }: StoryboardSettings, version: StoryboardVersion): boolean;
```

`isStyleOrPaceNew` reads `version.input.guide.params`: the entries named `style` and `pace`, with `preset` and an optional `text`.

**The panel**, top to bottom. `v3` is the base. A line without a reason is not there, so the usual panel is short. *Scenes 1 and 3* uses `listed` of `reach-words.ts`.

| # | Shown when | Text |
|---|---|---|
| 1 | the estimate has a problem | the server's sentence, `role="note"` |
| 2 | always | **Create key frames for 2 scenes** ("1 scene"); nothing ticked: **Create key frames**, off |
| 3 | nothing ticked | "Tick at least one scene." When every scene has words and is `needs-review` or `approved`: "Every scene has key frames that fit the script. Tick a scene to make it again." |
| 4 | ticked | the estimate and *About this estimate* |
| 5 | approved scenes ticked, amber | "Scene 1 has approved key frames. They will be made again." / "Scenes 1 and 3 have approved key frames. They will be made again." |
| 6 | more than `ADVISED_SEGMENTS` segments ticked, amber | "This is a lot for one run. It is safer to tick fewer scenes and make the rest after them." |
| 7 | ticked, something is kept | "1 scene keeps its key frames, notes and approvals." / "2 scenes keep their key frames, notes and approvals." |
| 8 | ticked, a storyboard exists, nothing is kept | "This makes a whole new storyboard. Version v3 stays as it is." |
| 9 | `keptOld`, ticked | "Scene 2 keeps the words it was made with." / "Scenes 2 and 4 keep the words they were made with." |
| 10 | `noted` | "The notes on scene 1 stay in version v3 and are not sent." / "The notes on scenes 1 and 3 stay …" |
| 11 | `removed`, ticked | "1 scene is no longer in the script. Its key frames stay in version v3." / "2 scenes are … Their key frames …" |
| 12 | `isStyleOrPaceNew`, something is kept, ticked | "Style or pace changed. Only the ticked scenes get it." |
| 7a | the base is not the newest version with key frames, something is kept, ticked | "Starts from version v1, not from the newest one (v5).", before line 7 |
| 12a | the colours or font of the Brief differ from those seen in the base, something is kept, ticked | "The kept scenes get the new colours too." / "… the new font too." / "… the new colours and font too." |
| 13 | after a run | the failure or the outcome with *Hide*, as today |

Then *Look* and *Other options*, as today. Lines 7 and 8 are `text-sm`, 9 to 12 are `text-[13px] text-slate-600`. The words are made by one pure function, `outlookLines(outlook, baseId, isStyleNew): { warnings: string[]; lines: string[]; details: string[] }` in `create/outlook-words.ts`.

The main button is off when nothing is ticked, while the storyboard loads, while the estimate loads, when it has a problem, and while a new look is being made (P6.3). When only the estimate failed it stays on. When the storyboard cannot be read, nothing is ticked at first; the author can still tick, and the server decides.

**The estimate of the ticked scenes**:

```ts
// create/studio-api.ts
/** GET …/estimate?scenes=<ids>&base=<v>; `base` left out for null. */
export function fetchScenesEstimate(id: string, sceneIds: readonly string[], basedOn: string | null): Promise<ScenesEstimate>;
/** Exactly { mode: 'key-frames', storyboardId, sceneIds, basedOn, stream: true }. */
export function createScenes(id: string, ask: ScenesAsk, onAnswer?: OnAnswer): Promise<CreateResponse>;
export interface ScenesAsk { sceneIds: readonly string[]; basedOn: string | null }

// create/use-scenes-estimate.ts
export type ScenesEstimateState = { status: 'none' } | { status: 'loading' } | { status: 'ready'; answer: ScenesEstimate } | { status: 'failed'; message: string };
/** Saves, then asks, 300 ms after the last tick. `none` and no request without an ask. An answer to an older ask is dropped. */
export function useScenesEstimate(storyboardId: string, ask: ScenesAsk | null, flush: () => Promise<void>): ScenesEstimateState;
```

It is `loading` from the first render with a new ask, not only after the 300 ms, so the button never acts on an old estimate. `useEstimates` (the whole story) stays for *Create animated draft*; its problem now stands under that button in *Other options* and no longer touches the main button. `EstimateNote` takes what both have in common:

```ts
export type EstimateView = { status: 'loading' } | { status: 'failed'; message: string } | { status: 'ready'; estimate: ModeEstimate | null };
export interface EstimateNoteProps { estimate: EstimateView }
```

**The run**: `CreateRun.startScenes(ask: ScenesAsk, estimateSeconds?: number)`. The states `saving` and `asking` get `scenes?: number`. Title in the panel: *Creating key frames for 2 scenes*; the other titles stay. The line under it: "You can keep writing. This run uses the words as they were when it started." `start(mode)` stays for the animated draft.

**The result.** `CreateOutcome.scenes` lists only the scenes that were made (those not in `version.kept.scenes`), and gets `approvalsLeft: number`: approvals of the base on `kept.frames` that the new version does not have, read from `response.saved`. It is more than 0 only when an older version of the app drew a kept key frame differently. Then `CreateProgress` says, amber: "2 approvals were not copied, because these key frames look a little different now. Please check them." ("1 approval was not copied, because this key frame looks …").

A new version of mode `scenes` opens in Review on its first new key frame (`startPlace`, section 3).

### 3. Review: what is missing, what is out of date

**The script beside the version** comes in as one optional prop; without it Review shows the version alone, as today's tests do:

```ts
// create/review-scenes.ts, pure but for the callbacks' type
export interface ReviewScript {
  scenes: readonly StoryboardScene[];
  /** To Create with exactly these scenes ticked. */
  onCreate: (sceneIds: readonly string[]) => void;
  /** To Script with this scene open. */
  onEdit: (sceneId: string) => void;
}
/** A scene of the script without key frames: a dashed place. */
export interface ScenePlace { sceneId: string; title: string; first: string }
export type BandEntry =
  | { kind: 'scene'; scene: SceneView; mark: 'script-changed' | 'removed' | null; scriptSceneId: string | null }
  | { kind: 'place'; place: ScenePlace };
export interface ReviewScenes {
  entries: BandEntry[];
  /** The scenes with words that are new or changed, in the order of the script. */
  toCreate: string[];
}
export function reviewScenes(scenes: readonly StoryboardScene[] | null, board: LoadedBoard): ReviewScenes;
```

- `sceneStates` is asked with empty marks, so a new note works nothing out again. `ReviewStep` keeps the result with `useMemo` on `scenes` and `board`.
- **Order**: the scenes of the version in **its** order, which is what plays. A place comes after the scene that is before it in the script (after a place that is there already), else first. A scene of the version that moved in the script stays where it plays.
- **Places have no number**: `2.1` belongs to the version, and notes name frames by it. Name and `aria-label`: the title, or *Untitled scene*.
- `scenes` null, or a version that does not say which scenes it has: only `scene` entries without marks, and `toCreate` is empty.

**In the band and in *All***: under a scene's title one small line, *Script changed* (amber) or *Removed from the script* (`text-slate-600`). A place is the title and one dashed 16:9 tile, "No key frames yet" ("No words yet" when `first` is empty), a button named `Scene Risks, no key frames yet`.

**A place opened** (`use-scene-place.ts`: `placeId`, `open(id)`, `close()`; a place that is gone counts as closed): the player rests first (`pick` of the frame shown), then the middle shows a dashed 16:9 box in `.review-picture`, and the right panel (`aria-label="Details"`) only "Notes can be written once the scene has key frames."

```
┌ ┆ ┆ ┆ ┆ ┆ ┆ ┆ ┆ ┆ ┆ ┆ ┆ ┆ ┆ ┐
        Risks
┆       No key frames yet     ┆
        Two risks remain …
┆ [Create this scene]  [Edit its script] ┆
└ ┆ ┆ ┆ ┆ ┆ ┆ ┆ ┆ ┆ ┆ ┆ ┆ ┆ ┆ ┘
```

Without words: "No words yet" and only *Edit its script*. A frame, *All*, or *Esc* closes it. The arrows, Space, N and B do nothing while it is open. The tile keeps the focus when a place opens; when it closes with the focus on `body`, the focus goes to the current tile of the band (`useFocusAfterAll`, which then also watches the place). The arrows and the player pass over places.

**A changed scene** (`ScriptChangedBar`): one row between the title and the picture, `bg-[#fffbeb] border-[#b45309]`: "The script of this scene changed after these key frames were made." **[Show the change]** **[Create again]**. The room for it is kept on every frame of a version that has a changed scene (`invisible` on the others), so the picture keeps its size while the story plays. Not in *Enlarge*. `ReviewFrame` gets `bar?: ReactNode`.

*Show the change* opens the *Script* tab and puts the focus on its first heading. There, above the words of the frame, only for a changed scene:

```ts
// create/scene-change.ts, pure
export interface ChangeLine { kind: 'same' | 'before' | 'now'; text: string }
/** Speech segments and lines of the description, before and now, in one list each (longest common subsequence). `shows` is [] when the description is the same, `words` when the words are. */
export function sceneChange(scene: StoryboardScene, made: VersionScene, segments: readonly string[]): { words: ChangeLine[]; shows: ChangeLine[] };
```

`SceneChangePart` shows it: heading (`h3`) *What changed in this scene*, then *Words* and *What the picture shows*, each line in order; `before` in `<del>`, `now` in `<ins>`, with *Before* and *Now* as small words in front, so colour is not the only sign. When the scene is no longer changed the part is gone.

**Ways into Create**, each with exactly the scenes named: *Create this scene*, *Create again* (the bar), *Make this scene again* as a third button in the scene's `⋯` menu (every scene that is in the script and has words; its group is then called *Scene 2*, with *Approvals* as before), and in the top bar **3 scenes need key frames** (`toCreate`; "1 scene needs key frames"), a plain button before *Update storyboard*. It is not there with nothing to create, during a run, in *Compare* or while a version loads. None of them starts a run. The focus goes to the step's section: `StudioStepPage` gets `takesFocus?: boolean`, read when it mounts, because the page is mounted anew when the author comes from Review.

**Where a version opens**: `startPlace(version, view, placeOf): ReviewPlace | undefined` in `review-view.ts`: where the author left it; else for mode `scenes` its first key frame that is not in `kept.frames`; else for mode `look` the place left in its base; else undefined.

### 4. Apply new look

```ts
// create/new-look.ts, pure
export interface NewLookOffer { versionId: string; from: string; to: string }
/** Null when the look is the same, for an animated draft, and when the colours differ but the version has no guide record (the server refuses that). */
export function newLookOffer(settings: StoryboardSettings, board: LoadedBoard): NewLookOffer | null;
// create/studio-steps.ts, beside lookNames (comes with P6.4)
/** 'Midnight, Inter'; "Model's colours, Lora". */
export function lookWords(look: VersionLook): string;

// create/use-new-look.ts, held by the workspace
export type NewLookState = { kind: 'idle' } | { kind: 'applying' } | { kind: 'failed'; versionId: string; message: string } | { kind: 'done'; versionId: string; newFaults: number };
export interface NewLook { state: NewLookState; apply(versionId: string): Promise<void> }
export function useNewLook(options: { storyboardId: string; flush: () => Promise<void>; hasUnsaved: () => boolean; onKept: (doc: StoryboardDoc, versionId: string) => void }): NewLook;
```

`apply`: does nothing while applying; saves; refuses with "Your last changes are not saved, so nothing was made. Save them first (see the top of the page)." (the same constant as the run); `applyLook(id, versionId)` in `studio-api.ts`; `onKept` = `adopt`, `carryMarks`, show the new version. The step does not change. `newFaults`: `version.input.run.faults` above those of its base (0 when the base has no run record).

**`ApplyNewLook`** (props `offer`, `newLook`, `shownId`, `isOff`):

- Offer: "The key frames are in Midnight, Inter." **[Apply new look]** "Makes a new version in Daylight, Lora. No model is asked, so it costs nothing. Notes and approvals are copied."
- Applying: the button reads *Applying…* and is off. During a run it is off with the line "Wait until the run is over."
- Failed on the version shown: the message, `role="alert"`, the button stays.
- Done, and its version is shown: "New look applied." With `newFaults`: "New look applied. The checks found 2 new faults: look at the key frames." (`role="status"`, takes the focus when the button had it).
- No offer and nothing to say: nothing is rendered.

**Places**: in Create under *Look*, for the storyboard the stills come from; in Review in the version menu under the version's data, for the version shown, with notes enabled only (`actions`). The names in *Look* stay what the next run uses. `versionMeta` of a `look` version: `GPT-6.2 Sol · new look without a model · no faults left`, not "0 answers · 0 s · $0.00".

### 5. Compare and Restore

Two versions can now hold different scenes. Two things are wrong today and are fixed here:

1. **A kept frame after a new scene reads *Changed · Covers other words***, because its segments have new numbers (`s3` is `s5`) and `compareKeyFrames` compares ids. `compareVersions` gives it sheets whose `rows[].segmentIds` hold the **words** of the segments instead of the ids (`bySpokenWords(project, sheet)`, only for the comparison; the view keeps the ids).
2. **A new look reads *No key frame changed***, as colours and font are not compared.

```ts
// create/storyboard-compare.ts
export interface CompareGroup {
  key: string;
  /** 'Scene 2 · On the road', by the right side; by the left one for a scene that is gone. */
  label: string;
  /** 'New scene', 'Made again', 'Not in v4'; null: in both. */
  words: string | null;
  rows: CompareRow[];
}
// VersionComparison gets:
groups: CompareGroup[];
/** 'Colours and font: Midnight, Inter → Daylight, Lora'; null when they are the same. */
lookLine: string | null;
```

- Scenes belong together by the scene id of the document (`scenesOfVersion`), and where one side has none, by their id in the answer. `create/compare-scenes.ts` holds this and the groups.
- *Made again*: in both, but with another id in the answer, or without a common key frame.
- Order: the scenes of the right side; a scene that is gone after the scene before it on the left side. In a group its frames in the order of the right side, then its gone ones. A frame that moved to another scene stands in its scene on the right.
- A frame with another number on the left gets the line "Was 2.1". It does not make it *Changed*.
- The summary counts scenes too when they differ: `1 of 4 key frames changed · 2 new · 1 new scene`. Parts in this order: changed, new, gone, *n new scenes*, *n scenes made again*, *n scenes gone*.
- `rows` stays as it is: `use-base-version.ts` and `update-report.ts` read it.

**Restore** needs no new code: states, places, ticks and the look offer follow the version shown and the script does not change. Tests hold it to that.

### 6. Nearby frames

Decided by the product owner on 2026-12-22: **leave as is.** Approved and other fixed frames never change in an update, also when the frame beside them does. The transition between them adapts. What a note cannot get without changing a fixed frame, the model reports in `notApplied` with its reason, which the *Update* tab shows. No jump warnings, no extra buttons, no code.

## Steps

### [x] P6.0a Merge, copied notes, states

- Files:
  - merge `dev` (with PR 1) into the branch; `create/studio-steps.ts` as section 1 says. The merge is a commit of its own (`chore(story): merge dev into the scene runs (SS P6.0)`), the rest is the commit below
  - `create/workspace-actions.ts` (create): `reviewActions`, `carryMarks`
  - `create/StudioWorkspace.tsx`: uses both; `onKept` calls `carryMarks`
  - `create/review-actions.ts`: without `scenes`
  - `create/create-scenes.ts`: `SceneBase`, `CreateSceneRow.status`, `createSceneRows` on `sceneStates`; the own matching goes
  - `create/CreateScenes.tsx`, `CreateStep.tsx`: take `marks` (notes and approvals of the document) and use the new rows. The page looks the same after this step
  - the test helpers that build `ReviewActions` with `scenes`: `board-host.ts`, `note-state.ts`, `update-page-host.ts`, `compare-view.test.ts`, `update-summary.test.ts`, `update-tab.test.ts`
- Tests:
  - `tests/carry-marks.test.ts` (create): a kept version with copied notes and approvals: both are in the edit after one change, and the next PUT has them; an update with approvals only; nothing missing: no change and no PUT; a note typed during the run stays; a PUT sent before the answer of the run arrived: the PUT after it has the copies
  - `tests/create-scenes.test.ts` (change): the cases of `createSceneRows` with stored scenes (`version.scenes`) and with an old version without them; `none`, `unknown`; a board that does not say which scenes it has is unknown; `removed` counts; the scene view is found by the answer's scene id. Cases that only tested the old matching go: `version-scenes.test.ts` has them
  - `version-mode-words.test.ts` passes after the merge
- Docs: none yet
- Acceptance: `pnpm check`. By hand: Create and Review of a copied storyboard look as before
- Commit: `feat(story): copied notes stay, scene states in create (SS P6.0)`
- Parallel: no

### [x] P6.0b An update keeps the colours of its storyboard

- Files: `lib/server/storyboard-update.ts` (`settingsOn`, used by `planUpdate` with `lookOfVersion(base.version, side.project)`), `lib/server/storyboard-scenes-run.ts` (`runOfStory` uses it)
- Tests, `lib/server/__tests__/storyboard-update.test.ts`:
  - *Let the model choose* on a base with a preset look: `run.theme` and `run.guide.theme` are that preset
  - the same on a base in the model's own colours: `run.theme` is null and the guide has no `theme`
  - a chosen preset wins over the look of the base
  - the inputs are not changed; `storyboard-scenes-run.test.ts` passes unchanged
- Docs: none yet
- Acceptance: `pnpm --filter @visual-flow/story test`, `pnpm check`
- Commit: `fix(story): an update keeps the colours of its storyboard (SS P6.0)`
- Parallel: yes, with P6.1a and P6.4

### [x] P6.1a Calls and run for chosen scenes

- Files:
  - `create/studio-api.ts`: `ScenesAsk`, `createScenes`, `fetchScenesEstimate`; the body of `askAgent` becomes `Record<string, unknown>`; `createResponseSchema` accepts `basedOn`
  - `create/use-create-run.ts`: `startScenes`, `scenes` in `saving` and `asking`; the "not saved" sentence exported as `NOT_SAVED`
  - `create/use-scenes-estimate.ts` (create)
  - `create/create-outcome.ts`: only the scenes that were made, `approvalsLeft`
  - `create/CreateProgress.tsx`: the line for `approvalsLeft`
  - the test helpers with a `CreateRun`: `startScenes: vi.fn()`
- Tests:
  - `tests/studio-api.test.ts`: the exact body, with `basedOn: null` too; the query with and without `base`; the ids encoded; an answer that cannot be read; the route's sentence
  - `tests/use-create-run.test.ts`: saves first, refuses unsaved; the number of scenes while saving and asking; a second start does nothing
  - `tests/use-scenes-estimate.test.ts` (create): no request without an ask; three quick ticks give one request; an old answer that comes late is dropped; `loading` at once after a new ask; saved before asking; a failure
  - `tests/create-outcome.test.ts`: a `scenes` version lists only what was made; a storyboard lists all; `approvalsLeft` 0, 1, 2; nothing saved
- Docs: none yet
- Acceptance: `pnpm check`. The page is unchanged
- Commit: `feat(story): the page can ask for chosen scenes (SS P6.1)`
- Parallel: yes, with P6.0b and P6.4

### [x] P6.1b Create: ticks, states, what is kept

- Files:
  - `create/scene-ticks.ts`, `create/outlook-words.ts` (create): section 2
  - `create/use-create-scenes.ts` (create): loads the storyboard, gives `rows`, `removed`, `ticked`, the still and the load state, so that the list and the panel share them
  - `create/StudioWorkspace.tsx`: `tickChoice` as state; passes it, `flush`, `notes` and `approvals` to `CreateStep`
  - `create/CreateStep.tsx`: uses the hook, `useScenesEstimate`, `runOutlook`
  - `create/CreateScenes.tsx`: heading *Which scenes need key frames?* and the text buttons; the message of a storyboard that cannot be read stays
  - `create/CreateSceneItem.tsx`: the checkbox, the two lines of state, a new first column
  - `create/CreatePanel.tsx`: the table of section 2; the lines in `create/RunOutlookLines.tsx` (create)
  - `create/EstimateNote.tsx` (`EstimateView`), `create/OtherOptions.tsx` (own problem, own `isDisabled`), `create/CreateRunning.tsx` (title with the number, new line)
- Tests. `tests/create-step.test.ts` has 505 lines: its host and routes go to `tests/create-host.ts`, its blocks *the run*, *the place of a run* and *the flush* to `tests/create-run.test.ts`. The fake estimate route answers `?scenes=` with a `ScenesEstimate`
  - `tests/scene-ticks.test.ts` (create): each state at first; no storyboard; unknown states; a choice on another base; a scene added after a choice is ticked; an unticked scene stays unticked; a scene that lost its words is not ticked; `runOutlook` for a kept scene with changed words and for one without words; everything ticked; `isStyleOrPaceNew`: another preset, another own text, own text taken back, no guide record
  - `tests/outlook-words.test.ts` (create): each line in singular and plural, and that it is absent without its reason
  - `tests/create-ticks.test.ts` (create): the page after a first run, with a new, a changed, an approved and a silent scene: states and ticks; *New and changed*, *All*, *None*; *All* and *None* are missing with one scene; the POST has the ticked ids in script order and the base; first run: `basedOn` null; the warning for approved scenes; nothing ticked: button off, both sentences; the server's refusal ("Tick it too.") stands above the button, and after the tick it goes; a problem of the whole story stops only the animated draft; a storyboard that cannot be read; ticks survive a visit to Script; after a kept run the default is back; a run started, then the ticks changed: the title keeps its number
  - `tests/create-step.test.ts`, `tests/create-run.test.ts`: heading, body and titles adapted
- Docs: none yet
- Acceptance: `pnpm check`. By hand: `R-create` and `R-more` against the page, at 1440 × 900 and 880 × 800; Tab reaches each checkbox, Space ticks, the ring is seen
- Commit: `feat(story): choose the scenes that get key frames (SS P6.1)`
- Parallel: no (after P6.0a and P6.1a)

### [x] P6.2a Review: scenes without key frames

- Files:
  - `create/review-scenes.ts`, `create/use-scene-place.ts`, `create/ScenePlaceView.tsx` (middle and panel of an opened place), `create/BandPlace.tsx` (title and dashed tile, for the band and *All*) (create)
  - `create/StudioWorkspace.tsx`: `ReviewScript`: `onCreate` sets the ticks of every scene (the named ones on, the others off) and goes to Create, `onEdit` does `script.select(id)` and goes to Script; both ask for the focus
  - `create/StudioStepPage.tsx`: `takesFocus`
  - `create/ReviewStep.tsx`: prop `script?`, `reviewScenes`, `startPlace`
  - `create/ReviewBoard.tsx`: takes `entries`; the place in the layout and in the keys
  - `create/FrameBand.tsx`, `create/AllFrames.tsx`: go through `entries`; `create/BandScene.tsx`: the line under the title
  - `create/review-view.ts`: `startPlace`
- Tests:
  - `tests/review-scenes.test.ts` (create): a place first, in the middle, last, two in a row; a scene moved in the script; removed; changed words, changed description, a new title alone; no words; no script; a version that does not say its scenes; `toCreate` in script order
  - `tests/scene-place.test.ts` (create): the band and *All* show the tile; it opens, the story rests; *Create this scene* opens Create with only that scene ticked and the focus on the section; *Edit its script* opens that scene; no words: only *Edit its script*; a frame, *All* and *Esc* close it; the arrows, Space, N and B do nothing; the focus after *Esc*; no note field
  - `tests/review-step.test.ts`: a `scenes` version opens on its first new frame, and where the author left it the second time; a `look` version where its base was left; without `script` all as today
  - `tests/studio-step-page.test.ts`: `takesFocus` on mount, and none without it
  - `tests/restore-version.test.ts`: the case described in P6.4, which was built before this step
- Docs: none yet
- Acceptance: `pnpm check`. By hand: a scene added in Script stands in the band in its place; `R-review`
- Commit: `feat(story): review shows scenes without key frames (SS P6.2)`
- Parallel: no (after P6.1b)

### [x] P6.2b Review: a changed script

- Files:
  - `create/scene-change.ts`, `create/SceneChangePart.tsx`, `create/ScriptChangedBar.tsx` (create)
  - `create/ReviewFrame.tsx` (`bar`), `create/OneFrame.tsx`, `create/ReviewPanel.tsx`, `create/ScriptTab.tsx` (`change`), `create/SceneMenu.tsx` (*Make this scene again*), `create/BandScene.tsx`, `create/ReviewBoard.tsx`
  - `create/ReviewTopBar.tsx`: the button *3 scenes need key frames*
- *Show the change*: `flushSync(() => setTab('script'))`, then the focus on the heading by its id
- Tests:
  - `tests/scene-change.test.ts` (create): a segment changed, added, taken out, moved; everything new; only the description; the same words with other line breaks give nothing; no description before
  - `tests/script-changed.test.ts` (create): the bar on a changed scene, `invisible` on another, no room for it in a version without changes, none in *Enlarge*; it stays while the story plays; *Show the change* opens the tab with the focus on the heading; *Create again* and *Make this scene again* tick only that scene and start nothing; a removed scene has neither; the top bar's button: number, singular, hidden at 0, in *Compare*, during a run; the notes and approvals of a changed scene still work, and *Update storyboard* is not off because of it (AC-SB-005-8)
  - `tests/scene-menu.test.ts`: its focus rules with three buttons
- Docs: none yet
- Acceptance: `pnpm check`. By hand: change a word in Script, look at the scene in Review, play from the scene before it: the picture does not change its size
- Commit: `feat(story): review shows a changed script (SS P6.2)`
- Parallel: no

### [x] P6.3 Apply new look

- Files:
  - `create/new-look.ts`, `create/use-new-look.ts`, `create/ApplyNewLook.tsx` (create)
  - `create/studio-api.ts`: `applyLook(id, versionId): Promise<{ doc: StoryboardDoc; version: StoryboardVersion }>`
  - `create/StudioWorkspace.tsx`: the hook, its `onKept`; `create/CreatePanel.tsx` and `create/VersionMenu.tsx` (through `ReviewStep`, `ReviewTopBar`): the part; the main button of Create is off while applying
  - `create/storyboard-view.ts`: `versionMeta` for mode `look`
- Tests:
  - `tests/new-look.test.ts` (create): the same look; other colours; another font; *Let the model choose* on a base with its own palette, in a preset look with one, and without one; no guide record: colours no, font yes; an animated draft
  - `tests/apply-new-look.test.ts` (create): offered in Create and in the version menu, not when the look is the same; a colour changed in Brief a moment ago is saved before the request; not saved: nothing is sent, and the sentence; the request has exactly `versionId`, and **no** call goes to `/api/storyboard-agent`; after it the new version is shown, its copied notes and approvals are in the next PUT, the step is the same; a second press sends nothing; the route's sentence; off during a run; the focus on the result; new faults are said, faults the base had are not
  - `tests/storyboard-view.test.ts`: the words of a look version
  - "Nothing but tones and font changes" is tested on the server (`storyboard-look.test.ts`, P5); not repeated
- Docs: none yet
- Acceptance: `pnpm check`. By hand (no model is asked): Daylight and Lora on a copied storyboard, then back; the frames keep their content, notes and approvals; one whose colours the model chose
- Commit: `feat(story): apply a new look from create and review (SS P6.3)`
- Parallel: no (after P6.1b and P6.2b, same files, and P6.4 for `lookWords`)

### [x] P6.4 Compare and Restore across scenes

- Files:
  - `create/compare-scenes.ts` (create): pairs of scenes and groups
  - `create/storyboard-compare.ts`: `bySpokenWords`, `groups`, `lookLine`, the summary, "Was 2.1".
  - `create/studio-steps.ts`: `lookWords` (section 4); `lookNames` uses the same titles
  - `create/CompareView.tsx`: the look line under the summary; a heading (`h3`) per group with its words, then its rows; `create/CompareRow.tsx` only if the line needs it
- Tests, with `KEY_FRAMES_SCENES_FIXTURE` (the parcel with a scene between its two) as the right side:
  - `tests/storyboard-compare.test.ts`: the kept frames before the new scene are the same; `p3` differs only by the move into it, not by its words; "Was 2.1"; a frame that really covers other words still says so; a look version: `lookLine`, no frame changed
  - `tests/compare-scenes.test.ts` (create): *New scene*, *Made again* (another answer id, and no common frame), *Not in v2* first, in the middle, last; scenes in another order; an old version without stored scenes; both without; a frame that moved to another scene; the summary
  - `tests/compare-view.test.ts`: headings and words; the look line
  - `tests/restore-version.test.ts`: v1 with two scenes, v2 with three: after restoring v1 the third scene is a place in Review and is ticked in Create, the script is the same, the notes of v2 are still there with v2
  - `tests/use-base-version.test.ts`, `tests/update-report.test.ts` pass unchanged
- Docs: none yet
- Acceptance: `pnpm check`. By hand: compare two stored versions of one storyboard; the marks are as before
- Commit: `feat(story): compare versions with different scenes (SS P6.4)`
- Parallel: yes, with P6.0b, P6.1a, P6.1b and P6.2a. The case of `restore-version.test.ts` needs P6.2a: when P6.4 comes first, that case goes into P6.2a

### [x] P6.5 Documents, browser check

- Docs:
  - `docs/product-modules/story/storyboard-studio.md`: the version record (`scenes`, `basedOn`, `kept`) and the five modes; the routes with `sceneIds` and `basedOn`, `/estimate?scenes=&base=`, `/look`; the limits (12 scenes and 80 segments per run, 40 scenes and 200 segments per storyboard, 200 versions); *Pages to come (SS)* goes, with the links to it; *Step 3* with the sketch of section 2, ticks, states, what is kept; *Step 4*, *Update storyboard*, *Restore*, *Compare* as built, without the lines that an update is refused when the words changed; an estimate learns from versions of the modes `storyboard` and `scenes`; *Code*; AC-SB-001-7, 003-8, 003-9, 003-10 and 005-8 name their tests instead of "not built yet" (003-8 and 003-10 keep "trial: SS P7")
  - `docs/product-modules/story/storyboard-review.md`: section 2 (places, *Script changed*, *Removed from the script*, where a version opens), section 6 (without the refusal for changed words; earlier notes also go through runs of scenes and new looks), the *Script* tab, the keys while a place is open, *Code*
  - `docs/technical-architecture/adr-014-key-frames-scene-by-scene.md`: *Settled in P5*, the nine points of [P5](./P5-scene-runs.md#docs-to-write-once-the-pages-are-merged-into-this-branch), and: a new look is **the stored project drawn in the new theme and font**, not assembled again; it is refused for a version without a guide record when the colours change (its font can change); a run of scenes keeps the base's palette in its answer (this replaces "stores no palette" in point 5); approvals of kept frames are copied only when the frame looks as in the stored project; an update too stays in the theme of its base. Status stays *Proposed* until P7
  - root `AGENTS.md`, row *Story storyboard studio*: the files P5 lists, and the new ones of this phase with their tests; `packages/story-core/AGENTS.md`, row `key-frames/`, as P5 lists
  - `docs/product-modules/story/README.md`, `roadmap.md`, `authoring-experience.md`: only sentences that say step 3 makes the whole story or that scene runs are to come
  - Statuses stay `InProgress`. The text corrections of P7.2 are **not** made here
- Browser check, no model call. Port 3012; copies of the stored storyboards in `apps/story/storyboards/` (not in git) under new ids, never the originals. A `scenes` version is made without a model by a throwaway test in the scratchpad that calls `addVersion` with the plan and the answer of `KEY_FRAMES_SCENES_FIXTURE` (as `storyboard-scenes-run.test.ts` builds it), on a parcel storyboard; it is deleted afterwards. The main button of Create is **never pressed**; for the look of a run the tests stand
  - Sizes 1440 × 900, 1280 × 720, 880 × 800; no sideways scrolling, no console errors
  - Create: first run, all states at once, 12 scenes, nothing ticked, *All* with approved scenes, a problem, a storyboard that cannot be read
  - Script: add, move, delete, change a scene; back in Create and Review the states are right
  - Review: places in the band and in *All*, a place opened, the bar, *Show the change*, the ways into Create, *Enlarge*, playing across a changed scene
  - *Apply new look*: colours, font, back; *Compare* of it; *Restore* of a version with fewer scenes
  - With the keyboard alone: tick, open a place, close it, go to Create, back to Review. Every ring is seen
- Acceptance: `pnpm check`. Findings are fixed in this step and written under *Review*
- Commit: `docs(story): scene runs on the pages, as built (SS P6.5)`
- Parallel: no. No pull request here: PR 2 comes after P7

**Order**: P6.0a, then P6.0b, P6.1a and P6.4 side by side; P6.1b, P6.2a, P6.2b, P6.3 one after the other; P6.5 last.

## Risks and edge cases

- **Copied notes deleted by the autosave.** A PUT from a page that does not know the new version yet, also one reopened during the run, would replace the notes without the copies. `knownVersionId` prevents it (section 1). Tested in `carry-marks.test.ts` and `storyboards.test.ts`.
- **Two ways of numbering.** Create numbers by the script, Review by the version. With a missing scene in the middle, scene 3 in Create is scene 2 in Review. Sentences on both pages use titles where they could be confused; places have no number.
- **Ticks against the server.** The server can refuse what looks fine (a kept scene that takes parts from the scene before it). The estimate asks the same plan, so the sentence is there before the press; the main button is off with it.
- **The script changes during a run.** The run uses the saved words of its start. The new version then reads *Script changed* for that scene, which is right.
- **A kept scene with changed words** stays out of date on purpose. Line 9 says so, and it is ticked again by default after the run.
- **A storyboard whose first version is an animated draft only**: there is no base, `basedOn` is null and all scenes with words are ticked.
- **Two tabs.** `basedOn: null` on a storyboard that has key frames by now is refused with "Reload the page."; the sentence is shown as any other.
- **An update in a preset look on a base with the model's palette** (P6.0b): the palette stays in the answer unless the model sends one. A run of scenes restores it by code, an update does not. Not checked whether the model ever does; the trial (P7) looks at it.
- **The bar takes about 40 px** from the picture in a version with a changed scene. Accepted, because a picture that jumps while it plays is worse.
- **Long storyboards**: `reviewScenes` and the rows run once per script and version, not per note or tick of the player.

## Decided here

| Question | Decision | Why |
|---|---|---|
| Heading in Create | *Which scenes need key frames?* always, also before the first run | As in both mockups; the scenes have ticks from the start |
| What a tick is kept as | A difference from the default, for one base | A scene added later is ticked by itself; a new version starts clean |
| `basedOn` and `sceneIds` | Sent always, also for a first run and for all scenes | One way to ask; the server decides what kind of run it is |
| Place of the missing scenes in the band | The order of the version, places after their neighbour in the script | The band is also the order the player goes through |
| Room for the yellow bar | Kept on all frames of a version with a changed scene | The picture must not change its size while playing |
| What the buttons in Review do | They lead to Create with ticks and never start a run | A paid run has one place with its price |
| *Update storyboard* with a changed script | Stays on; the bar is enough | An update keeps the words of its version (AC-SB-005-8) |
| *Apply new look* in Review | In the version menu | It is about the version, and the top bar is full |
| Compare | Grouped by scene, nothing folded | The rows of one scene belong together; folding hides *Same* that people look for |

## Deviations from the master plan

- **More commits, same content.** P6.0, P6.1 and P6.2 are two steps each. The documents and the browser check, which the master plan does not list, are P6.5.
- **P6.0 has one server fix**, the theme of an update. It was found in P5 and belongs to no page.
- **P6.4 fixes an error of *Compare*** that runs of scenes make visible: a kept frame after a new scene would read *Covers other words*.
- **Two additions in Review**: *Make this scene again* in the scene's menu (else a scene that is neither new nor changed has no way into Create from there), and a `scenes` version opens on its first new key frame.
- **The save route changed** (`knownVersionId`), after the review: the pages alone could not keep the copied notes.
- **`scene-list.test.ts`** gets no new cases: the new helpers have files of their own.

## Review

All findings are fixed, each with a test that fails without the fix, except the last one, which only moves code.

| Finding | What was done |
|---|---|
| A page reopened during a run deleted the copied notes and approvals of the new version (blocking) | `knownVersionId` on the PUT, `withLaterMarks` on the server and in `adopt`; `carryMarks` removed |
| Create did not say that it starts from an older version; the stepper named the current version, not the one shown | Line 7a; `stepMeta` takes the version shown |
| *Apply new look* lost the author's ticks | The choice moves along to the new version |
| Old ticks came back with an old base | Reset when the base changes and after a run |
| An update could start while a new look was made | *Start update* is off, with the reason |
| A hook after an early return in `ReviewBoard` | Moved before it |
| Focus lost when a place closed over a folded scene | The scene of the frame unfolds |
| "New look applied." never went away | Forgotten with another step or version, or when a run starts |
| *Apply new look* offered without an answer file | No offer |
| A scene of only `#` or `>` lines counted as having words | `firstSpokenLine` in `lib/storyboard-scenes.ts` decides |
| Kept scenes also get new colours and a new font, and the panel did not say so (checked in `settingsOn` and `checkScenesAnswer`) | Line 12a, by the colours really seen |
| `StudioWorkspace` and `ReviewStep` too long | `use-studio-versions.ts`, `StudioStepBody`, `ReviewStepBar`, `use-compare.ts` |

The browser check of P6.5 is still open.

Browser check (P6.5, 2026-12-22, by the lead), at 1440 × 900 and 880 × 800:

- Seen: ticks and states; dashed places with *Esc* and focus; the yellow bar and *Show the change*; *Apply new look* (Midnight to Daylight, approvals kept, own ticks kept); *Compare* with the line of colours.
- Not checked in a browser: reopening a page during a run (covered by tests), the update menu on a slow network, *Restore*, playing across a changed scene, a pass with the keyboard alone.
