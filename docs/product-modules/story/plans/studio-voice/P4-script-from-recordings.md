# P4: Script from recordings

Master plan: [master-plan.md](./master-plan.md) · Status: done

## Context

After this phase a story can start from recordings. The author records or adds files, puts them in order, sees the words cut into sentences, divides them into scenes, corrects titles and words, and presses *Make scenes*. The new scenes have their words and their voice at once. The same page adds scenes to a story that has some already.

Criteria: US-SN-103 in [studio-voice.md](../../studio-voice.md).

| Criterion | Steps |
|---|---|
| AC-1 Recordings in an order give sentences I can play | SN4.1, SN4.2, SN4.5, SN4.6 |
| AC-2 Start a scene at any sentence, join, correct titles and words | SN4.3, SN4.6, SN4.7 |
| AC-3 Nothing changes before *Make scenes*; existing scenes stay | SN4.4, SN4.8 |
| AC-4 Every sentence in exactly one scene, in order | SN4.1, SN4.3 |

Read before a step: this file, [P1](./P1-engine-and-storage.md) and [P3](./P3-recordings.md) (their *Design*), [ADR-018](../../../../technical-architecture/adr-018-recordings-and-scene-parts.md), root `AGENTS.md`; for SN4.1 also `packages/story-core/AGENTS.md`.

**This file was written while P3 was being built.** The names of P3 are those of its plan. Where the code has another name or shape, the code counts: use it, and note the difference under *Deviations*.

**Built already, used here**

| From | What |
|---|---|
| `@visual-flow/story-core` | `cutBefore`, `wordsOfPart`, `withRecordedWords`, `splitSegments`, `isSceneLine`, `RecordingPart`, `Transcript` |
| `lib/story-voice.ts` | `StoryVoice`, `VoiceView`, `SceneVoiceChanges`, `MAX_SCENE_PARTS`, `RECORDING_ID`, `MAX_RECORDINGS` |
| `lib/storyboard-scenes.ts` | `newSceneId`, `oneLine`, `sceneStats` |
| `create/` (P3) | `useRecordings` (`batch`, `endBatch`, `findWords`, `remove`, `take`), `StoryVoiceState.changeScenes`, `MyRecordings`, `AddingList`, `RecordingRow`, `RecordPage`, `recordingUse`, `useVoicePlayer(storyboardId)` with `toggle(key, parts per scene)` |

What does not change: the stored form of the storyboard and of the voice, autosave, the lab, Review, the generated voice, every request to a drawing model. No new route; PATCH `/voice` gets one more form.

Not in this phase: a proposal by a model (P5), leaving a sentence out, cutting pauses.

**No step makes a paid call.** The words of all test recordings are invented or there already.

**Paths.** `lib/` is `apps/story/src/lib/`, `create/` is `apps/story/src/components/create/`, `tests/` is `create/__tests__/`.

**Commands.** `core <file>` stands for `pnpm --filter @visual-flow/story-core exec vitest run src/__tests__/<file>`, `story <file>` for `pnpm --filter @visual-flow/story exec vitest run <file>` (paths from `apps/story/`), run in `C:\EMK-Dev\VisualStory-studio-voice`. Each step also runs the `typecheck` of the package it touches. `pnpm check` runs once, in SN4.10.

**Rules for all steps**: as in P2 and P3 (files under 400 lines, functions under 50, no `any`, immutable updates, one component per file, named exports; US English in short plain sentences; only the button styles that are there; `.test.ts` with `createElement`, component tests with `// @vitest-environment jsdom`). When a control that has the focus goes away or is switched off, the focus goes to what took its place.

## Design

### 1. Sentences of a recording

`packages/story-core/src/voice/scene-breaks.ts`:

```ts
/** A sentence of a recording, or a part of a long one: the smallest piece a scene can start with. */
export interface SpokenSentence {
  /** Positions in `transcript.words`, both included. */
  firstWord: number;
  lastWord: number;
  /** What was said, without sounds such as "um". */
  text: string;
  /** Its stretch of the recording. The end is exactly the start of the next one. */
  fromSeconds: number;
  toSeconds: number;
  /** The silence before its first word; 0 for the first sentence. */
  pauseSeconds: number;
}
/** A pause of this length can end a sentence that is too long. */
export const SENTENCE_PAUSE_SECONDS = 0.5;
/** No sentence has more words, whatever was said. */
export const MAX_SENTENCE_WORDS = 40;
export function spokenSentences(transcript: Transcript): SpokenSentence[];
```

The words are cut in this order. Positions are those of **all** words, "um" included.

| Step | Cut | For |
|---|---|---|
| 1 | At the marks of the transcript, by the rules of `splitSegments` ("Dr. Smith" stays whole) | Normal transcripts |
| 2 | A piece of more than `MAX_SEGMENT_WORDS` (20) words: at its longest pause of at least `SENTENCE_PAUSE_SECONDS`, the first of equal ones, with at least 3 words on both sides; again for each half | Transcripts without punctuation, free speech |
| 3 | What still has more than 20 words: at commas and clause words, by the rules of `splitSegments` | Long sentences |
| 4 | What still has more than `MAX_SENTENCE_WORDS`: at its longest pause, or in the middle when no word has a pause after it; again until it fits | Speech without any mark or pause. Without this rule 15 minutes could be one sentence, which no run can draw |
| 5 | A piece without a word (only "um"), or without length, goes to the next one, the last to the one before | Every sentence has text and can be played |

- For 1 and 3 `narration.ts` exports `sentenceRanges(words)`, `cutLongSentence(words)` as they are (from the module, not from `index.ts`). `splitSegments` does not change.
- **Times**: `fromSeconds` is `cutBefore(transcript, firstWord)`, `toSeconds` that of the next sentence. So the first starts at 0, the last ends with the sound, and all of them together are the recording without a gap.
- **Text**: `withRecordedWords('', words)`: it leaves out sounds of thinking and puts a comma between numbers that were said apart. Then: when words were left out at the start and the first of them had a capital, the first word gets it ("Um, so we" → "So we"); when words were left out at the end and carried an end mark, the text ends with that mark ("done, um." → "done.").
- `[]` for a transcript without a real word.

### 2. The draft

What the author does on the page is a draft beside the storyboard. It holds only **what differs from the start**, by the id of a sentence, so it stays right when a recording is added, moved or deleted.

`lib/scene-draft.ts` (client-safe, pure):

```ts
export interface DraftSentence {
  /** `<recordingId>:<firstWord>-<lastWord>`. */
  id: string;
  /** What was heard, on one line. */
  heard: string;
  /** What stands between it and the sentence before in the words of a scene: a line break. */
  before: string;
  /** Null: a sentence of a written script (P5). */
  part: RecordingPart | null;
  pauseSeconds: number;
  /** A scene starts here unless the author says otherwise: the first of a recording. */
  isStart: boolean;
}
export interface SceneDraft {
  /** By recording id: used or left out, where the author changed it. */
  ticks: Readonly<Record<string, boolean>>;
  /** By sentence id: a scene starts here or not, where it differs from `isStart`. */
  starts: Readonly<Record<string, boolean>>;
  /** By the id of the sentence a scene starts with. */
  titles: Readonly<Record<string, string>>;
  /** By sentence id: corrected words. */
  texts: Readonly<Record<string, string>>;
}
export interface DraftScene {
  /** The id of its first sentence. */
  id: string;
  title: string;
  sentences: DraftSentence[];
  /** Its words as the scene gets them. */
  speech: string;
  /** One part for each recording it goes through, in order. */
  parts: RecordingPart[];
  seconds: number;
}
export const EMPTY_DRAFT: SceneDraft;

/** An own recording can be used when it has a sentence. */
export function isUsed(draft: SceneDraft, recordingId: string, isInScript: boolean): boolean;
export function recordingSentences(recordingId: string, transcript: Transcript): DraftSentence[];
export function draftScenes(sentences: readonly DraftSentence[], draft: SceneDraft): DraftScene[];
/** The words of a sentence as they are now. */
export function sentenceText(sentence: DraftSentence, draft: SceneDraft): string;

export function withTick(draft: SceneDraft, recordingId: string, isTicked: boolean): SceneDraft;
export function withStart(draft: SceneDraft, sentenceId: string, isStart: boolean): SceneDraft;
export function withTitle(draft: SceneDraft, sceneId: string, title: string): SceneDraft;
export function withText(draft: SceneDraft, sentence: DraftSentence, text: string): SceneDraft;
/** What is left of the draft after its scenes were made: that of the recordings that were not used. */
export function withoutRecordings(draft: SceneDraft, recordingIds: readonly string[]): SceneDraft;

/** The scenes to add, with new ids, and the voice of each. */
export function scenesToAdd(drafted: readonly DraftScene[], taken: ReadonlySet<string>, newId?: (taken: ReadonlySet<string>) => string): { scenes: StoryboardScene[]; changes: SceneVoiceChanges };
/** `faults`: why the scenes cannot be made. `hints`: what the author should know. */
export function draftReport(drafted: readonly DraftScene[], existing: readonly StoryboardScene[]): { faults: string[]; hints: string[] };
```

- **AC-4 holds by construction**: the scenes are cut out of the one list of sentences, and nothing can be moved or taken away.
- **Order**: that of the recordings in the voice document, then that of the sentences.
- **The start**: one scene per recording. The first sentence of all always starts a scene.
- **Used at the start** (`isUsed` without a tick): a recording that no scene of the script has parts of, used or kept. So in a new storyboard all are used, and in a story with scenes only the new ones.
- A part goes from the start of its first sentence to the end of its last one in that recording. Two scenes that share a recording so meet at one time, and `joinVoice` plays them without a gap.
- **Speech**: the texts, each after its `before`; the first without it. Each sentence stands on a line of its own, so it stays a speech segment whatever its marks are.
- A corrected text is made one line with `oneLine`, and signs that would make it a scene line (`#`, `>`) are taken off its start; `heard` too. A blank text, or the one that was heard, takes the correction away. A title is one line, at most `SCENE_LIMITS.title` characters. A blank one stays blank, and the studio shows *Scene 3*, as for *Add scene*.
- Look ids up with `Object.hasOwn`.

`draftReport`, with the numbers of `lib/run-limits.ts` (`RUN_LIMITS` and `STORY_LIMITS` move there from `lib/server/storyboard-run.ts`, which exports them on). Scenes are named by their number on the page. "Sentences" are `sceneStats(…).segments`.

| | When | Text |
|---|---|---|
| Fault | More than 40 scenes with those of the story | *That makes 44 scenes with the 4 you have. A storyboard holds at most 40, so join some.* |
| Fault | Speech over `SCENE_LIMITS.speech` | *Scene 3 has more than 20,000 characters. Start another scene in it.* |
| Fault | More than `MAX_SCENE_PARTS` parts | *Scene 3 goes through more than 50 recordings. Start another scene in it.* |
| Hint | A scene over 80 sentences | *Scene 1 has 130 sentences. Key frames can be made for at most 80 at a time, so start another scene in it.* |
| Hint | More than 200 sentences with those of the story | *The story would have 260 sentences. Key frames can be made for at most 200.* |
| Hint | More than one run (scenes in order, at most 12 scenes and 80 sentences each) | *In Create, these scenes take at least 3 runs.* |

Hints do not hold the author up: scenes can be divided and shortened later.

### 3. The draft stays

`lib/scene-draft-store.ts`: `readDraft(storage, storyboardId): SceneDraft` and `writeDraft(storage, storyboardId, draft): void`, key `visual-story:scene-draft:v1:<storyboardId>`, checked with Zod, as `lib/text-edits/edit-store.ts` does (its `browserStorage` is used). An entry that does not read is an empty draft; an empty draft removes the entry; a storage that refuses is ignored, and the draft lives as long as the page.

So the draft survives another scene, another step, another variant, a reload and a closed browser. It holds changes only, a few kilobytes. Two tabs: the last change counts.

`create/use-scene-draft.ts`, called in `StudioWorkspace` beside `useRecordings`:

```ts
export interface SceneDraftState {
  draft: SceneDraft;
  change(update: (draft: SceneDraft) => SceneDraft): void;
  /** Between the press and the scenes. The draft cannot be changed meanwhile. */
  isMaking: boolean;
  /** Why nothing was made. */
  message: string | null;
  /** Adds the scenes with their voice. The id of the first one; null when nothing was made. */
  make(drafted: readonly DraftScene[]): Promise<string | null>;
}
export function useSceneDraft(options: {
  storyboardId: string;
  scenes: readonly StoryboardScene[];
  update: ScenesUpdate;
  voice: Pick<StoryVoiceState, 'view' | 'changeScenes'>;
}): SceneDraftState;
```

### 4. *Make scenes*: two documents, one step

The script and the voice are two documents with two queues. **The voice goes first, the script second**, because a voice for a scene that is not in the script is allowed and does nothing (a deleted scene has one too), while a scene without its voice would be wrong.

```
 make ─▶ new ids ─▶ PATCH /voice { scenes: { <new id>: { own: parts, use: 'own' } } } ─▶ add the scenes to the script ─▶ autosave
                         │ fails                                                              │ fails
                         └▶ nothing has changed; the draft stays; press again                 └▶ "Not saved" with Retry, as for every edit
```

- New ids are free in the script **and** in the voice document (`Object.keys(voice.scenes)`).
- The scenes are added after the last one, in one `update`, without a layout of their own.
- After the voice is saved the number of scenes is looked at again: more than 40 by now means the message of the fault and no scene.
- Then the draft keeps only what belongs to recordings that were not used (`withoutRecordings`). A second press while one is under way does nothing.

| What | Then |
|---|---|
| No connection, or the recordings have changed in another tab (409) | The sentence stands beside the button. `changeScenes` has read the voice again, so the page shows what is there |
| The page is closed after the voice was saved and before the script was | The script is as before, the draft is still there. The parts of ids nobody has stay in `voice.json` and are harmless |
| The variant is changed or the storyboard left before the answer | No scene is added; as above |
| The autosave of the script fails | The scenes are on the page with their voice, and the top row says *Not saved* |

### 5. The order of recordings

```ts
/** `lib/story-voice.ts`: own recordings in this order, own ones not named after them, then the generated ones. The same object when nothing moves. */
export function withRecordingOrder(voice: StoryVoice, order: readonly string[]): StoryVoice;
export const recordingOrderSchema: z.ZodType<string[]>;   // 1 to MAX_RECORDINGS ids, each once
```

PATCH `/api/storyboards/[id]/voice` takes `{ scenes }` or `{ order }`, never both. Ids it does not know are ignored. `create/voice-api.ts`: `orderRecordings(storyboardId, order): Promise<StoryVoice>`; `StoryVoiceState.orderRecordings(order: readonly string[]): Promise<void>` sends it and reads the voice again, as `changeScenes`.

The buttons ↑ and ↓ stand on this page only: elsewhere the order changes nothing.

### 6. The page

**Ways in.** `ScriptPage` gets a third value, `'recordings'`.

| Where | What |
|---|---|
| Empty storyboard | Under *Write the first scene*: the button *Start from recordings*, with *Speak first, write later. The words of your recordings become the script.*; with recordings there already also *2 recordings are here.* |
| Voice panel, under the list of recordings | The button *Make scenes from recordings*, when there is an own recording |

*Back* leads to where the author came from: the Voice panel, or the start page with the focus on *Start from recordings*. The page stands in the place of the scene; the scene list stays beside it when there are scenes.

```
┌ Scenes from recordings                                                       [ Back ] ┐
│ [ Record ]  [ Add files ]                                                             │
│ (the line about sound, Google and cost, and the files under way, as in the panel)     │
│                                                                                       │
│ [x] ▶ 1  intro.mp4                                             48 s    ↑  ↓     ⋯     │
│ [x] ▶ 2  Microphone                                            32 s    ↑  ↓     ⋯     │
│ [ ]   3  notes.m4a     Words not known yet                     12 s    ↑  ↓     ⋯     │
│                                                                                       │
│ ▶ Scene 1  [ Why now                       ]   21 s · 58 words                        │
│   Recording 1 · intro.mp4                                                             │
│   ▶ 0:00  Every month we lose two days to the same report.                            │
│   ▶ 0:06  Here is where that time goes.                       Start a scene here      │
│                                                                                       │
│ ▶ Scene 2  [ Title                         ]   27 s · 66 words   Join with scene 1    │
│   ▶ 0:21  We start with three changes.                                                │
│   ▶ 0:27  The first is the import.                            Start a scene here      │
│           Heard: The first is the in port.                                            │
├───────────────────────────────────────────────────────────────────────────────────────┤
│ 3 scenes · 190 words · 1:20      [ Make 3 scenes ]                                    │
│ Nothing in the storyboard changes before this. They come after the 4 scenes you have. │
└───────────────────────────────────────────────────────────────────────────────────────┘
```

Texts, in `create/draft-words.ts` (pure):

| Where | Text |
|---|---|
| No recording yet | *Record, or add sound and video files. Their words become the script.* |
| All left out | *Tick the recordings to make scenes from.* |
| Recording that scenes use | *Scenes 1 and 2*, as in the panel. Not ticked at the start |
| Without words | *Words not known yet*; its menu has *Find the words*. The tick is off |
| Only sounds such as "um" | *No words in it*. The tick is off |
| Sentence | its time in the recording (`0:27`), its words; corrected: under it *Heard: …* |
| A sentence that begins another recording | above it *Recording 2 · Microphone* |
| Scene | *Scene 2* (its number on this page), the field *Title of scene 2* with the placeholder *Title*, its length and words, *Join with scene 1* (not for the first) |
| Corrections | *You corrected 2 sentences. The sound stays as it is, so their scenes will say that words differ.* |
| Button | *Make 1 scene*, *Make 3 scenes*; while it works *Making the scenes…* |
| Under it | *Nothing in the storyboard changes before this.*, with scenes also *They come after the 4 scenes you have.* |
| Afterwards, above the first new scene (`place.setNotices`) | *3 scenes were added from your recordings.* |

- **Recordings.** `AddRecordings.tsx` is taken out of `MyRecordings`: *Record*, *Add files*, the privacy line and `AddingList`. `RecordingRow` gets optional props: a tick, `onMove(delta)`; `onChooseScenes` becomes optional, and without it the menu has no *Choose scenes*. *Delete* stays: an empty storyboard has no other place for it.
- **A batch ends here without a question**: as soon as `batch.recordingIds` is there, the page calls `endBatch()`. The new recordings are ticked by themselves.
- **Recording freely**: `RecordPage` gets `isFree`: no *From … to* and no text to read, but *Say what the story tells, in your own words. You divide it into scenes afterwards.* `Take.sceneIds` may be null: no scene was chosen, as for a file.
- **Playing**: ▶ of a sentence plays that sentence, ▶ of a scene the whole scene, ▶ of a recording the recording; a second press stops. One player for the page.
- ***Start a scene here*** is a `TEXT_BUTTON` at the end of the row, seen when the pointer or the focus is in the row, always on a touch screen (`pointer-coarse`). The focus then goes to the title of the new scene; after *Join* to the button that took its place.
- **Correcting**: a click on the words opens a field in the row, one at a time. *Enter* or leaving it keeps the words, *Esc* does not. No line breaks.
- **While scenes are made** everything but playing is off.
- The lower part sticks to the bottom of the panel (`sticky bottom-0`).

**Corrected words and "N words differ".** A correction changes the script, not the recording. So a scene with a corrected word says *1 word differs*, which is true: the sound has another word, or the transcript misheard it. The author can leave it. The page says so before the scenes are made. Scenes without corrections say *My voice*.

**15 minutes, 2,250 words** give about 150 to 250 rows. What keeps the page quick:

- `recordingSentences` is worked out once per transcript (`useMemo` by recording). The voice is read again after every change, so the memory compares the transcript as JSON length and recording id: a recording never changes, and its words are found once.
- `DraftSentenceRow` is a `memo` with stable callbacks that take ids. A letter in a title draws one scene heading, not the rows.
- `draftReport` cuts all words again: it is worked out from `useDeferredValue(drafted)`. *Make scenes* works it out once more at the press.

## Steps

SN4.1 and SN4.2 at once (disjoint files). The rest in order.

### [x] SN4.1 Sentences of a recording
- Files: `packages/story-core/src/voice/scene-breaks.ts` (create, section 1); `voice/narration.ts` (change): `export` on `sentenceRanges` and `cutLongSentence`, nothing else; `src/index.ts` (change): export `spokenSentences`, `SpokenSentence`; `packages/story-core/AGENTS.md`: `scene-breaks.ts` in the row of `voice/parts.ts`
- Tests: `packages/story-core/src/__tests__/voice-scene-breaks.test.ts`, words of 0.4 s without gaps unless said:
  - every voice data set of `fixtures/data-sets`: each word is in exactly one sentence, in order; the first starts at 0, the last ends with the sound, each ends where the next starts; `wordsOfPart` of each stretch gives exactly its words; `wordDifferences([text], its words)` is 0 for each, and 0 for all texts joined with line breaks
  - "Dr. Smith came. It rained.": two; a point before a small letter: one
  - 60 words without marks, pauses of 0.6 s after 15 and 38: cut there; pauses of 0.4 s are no cut; a pause after the 2nd word is none; two equal pauses: the first one first
  - a marked sentence of 18 words with a pause of 2 s stays whole
  - 30 words without a pause, with a comma or "because": cut there
  - 500 words "one", without marks, pauses or clause words: none has more than 40 words, none fewer than 3
  - "Um, so we start." → "So we start."; "We are done, um." → "We are done."; "So, um, we go" → "So, we go"; "three", "two" said with 0.5 s between: "three, two"
  - "Um." alone between two sentences goes to the next, at the end to the one before; only "um": `[]`; no words: `[]`; a last word without length stays in a sentence
  - `pauseSeconds`; the input is not changed; 9,000 words end within 1 s
- Acceptance: `core voice-scene-breaks.test.ts`, `core voice-narration.test.ts` (unchanged)
- Parallel: yes

### [x] SN4.2 The order of recordings
- Files: `lib/story-voice.ts`, `app/api/storyboards/[id]/voice/route.ts`, `create/voice-api.ts`, `create/use-story-voice.ts` (change, section 5); `tests/voice-state.ts` follows
- Tests: `lib/__tests__/story-voice.test.ts` (add): own ones in the given order, generated ones behind them; an own one that is not named comes after them; unknown ids; the same order: the same object; the result passes the schema; scenes and `recordingsMade` as before. `app/api/storyboards/__tests__/voice.test.ts` (add): `{ order }` 200; both fields, no field, an id twice, a bad id, an empty list: 400; `{ scenes }` as before. `tests/use-story-voice.test.ts` (add): `orderRecordings` sends, reads, keeps `settled` the same object, and rejects with the sentence
- Acceptance: `story src/lib/__tests__/story-voice.test.ts src/app/api/storyboards/__tests__/voice.test.ts src/components/create/__tests__/use-story-voice.test.ts`
- Parallel: yes

### [x] SN4.3 The draft of the scenes
- Files: `lib/run-limits.ts` (create): `RUN_LIMITS`, `STORY_LIMITS`; `lib/server/storyboard-run.ts` (change): imports and exports them on. `lib/scene-draft.ts` (create, section 2)
- Tests: `lib/__tests__/scene-draft.test.ts`, two recordings of 4 and 3 short sentences:
  - no changes: two scenes, each its whole recording; the parts pass `sceneVoiceChangesSchema`
  - a start in recording 1: its two scenes meet at one time; join recording 2 with the scene before: one scene, two parts; start and join at the same place: as before; a start of a sentence that is not there does nothing; the first sentence cannot be joined
  - after 200 random starts and joins (own seed): the sentences of all scenes are the list, each once, in order
  - recordings in the other order: starts, titles and texts stay with their sentences; a recording added later starts a scene of its own; one deleted takes its changes out of sight
  - a title goes with its sentence: join, start again: it is back; over 200 characters is cut; line breaks become a space
  - a corrected text is in the speech; blank or as heard: the correction is gone; `# new` and `> new` become "new"
  - `isUsed`: in no scene, in a scene, with a tick either way
  - `scenesToAdd`: ids are not in `taken`; words, title and `{ own, use: 'own' }` per scene; `sceneVoiceState` of every scene without a correction is 'fits' (with `voice-clean-read` and `voice-pauses` too), of one with another word 'differs' 1
  - `withoutRecordings` keeps the changes of the others
  - `draftReport`: each row of the table at its limit and one above; two hints at once; no scenes: nothing; 13 short scenes: 2 runs; 3 scenes of 50 sentences: 3 runs
- Acceptance: `story src/lib/__tests__/scene-draft.test.ts src/lib/server/__tests__/storyboard-run.test.ts src/app/api/storyboard-agent`
- Parallel: no (needs SN4.1)

### [x] SN4.4 A draft that stays, and the scenes made from it
- Files: `lib/scene-draft-store.ts`, `create/use-scene-draft.ts` (create, sections 3 and 4); `create/StudioWorkspace.tsx` (change): calls the hook and hands `sceneDraft` to `StudioStepBody`, which passes it on in SN4.5
- Tests: `lib/__tests__/scene-draft-store.test.ts`: write and read; two storyboards apart; broken JSON, another form, no storage, a full storage; empty removes the entry. `tests/use-scene-draft.test.ts` (`renderHook`):
  - a change is there after a new mount
  - `make`: the voice is asked first and the script changes only after its answer; one `update`; the scenes stand after the old ones, which are the same objects; the id of the first; the draft of the used recordings is gone, that of others stays
  - the voice refuses: no `update`, the sentence, the draft as before; the next press works and the message goes
  - ids avoid those of the script and of deleted scenes in the voice document
  - a second press while making does nothing; 40 scenes by the time of the answer: no `update` and the message; unmount before the answer: no `update`
- Acceptance: `story src/lib/__tests__/scene-draft-store.test.ts src/components/create/__tests__/use-scene-draft.test.ts src/components/create/__tests__/storyboard-studio.test.ts`
- Parallel: no

### [x] SN4.5 The page and its recordings
- Files:
  - create `create/DraftPage.tsx` (props `{ storyboardId, scenes, voice, recordings, sceneDraft, onClose, onMade: (sceneId: string, count: number) => void }`; heading, voice loading or not read with *Try again* as in the panel, recordings), `create/DraftRecordings.tsx`, `create/AddRecordings.tsx` (out of `MyRecordings`), `create/draft-words.ts`, `create/use-draft-sentences.ts` (own recordings in order with their sentences, `isUsed`, and the sentences of the used ones; the memory of section 6)
  - change `create/RecordingRow.tsx`, `create/MyRecordings.tsx`, `create/RecordPage.tsx` and its hook (`isFree`, `Take.sceneIds` null), `create/use-script-tools.ts` (`'recordings'`; `close` as in *Ways in*), `create/ScriptTools.tsx` (*Start from recordings*), `create/VoicePanel.tsx` (*Make scenes from recordings*), `create/ScenesStep.tsx` (the page, also without scenes; prop `sceneDraft`), `create/StudioStepBody.tsx`
- Tests: `tests/draft-page.test.ts` (states from `tests/voice-state.ts`, `tests/recordings-state.ts`): no recording: the sentence; ticks at the start: used by a scene, not used, without words, only "um"; a tick changes the draft; ↑ and ↓ send the new order of own recordings, the first has no ↑, the focus stays on the row; a move that fails shows its sentence; *Find the words*, *Delete*; a batch that is ready is ended without a question; *Record* opens the page without a text and hands on `null` as scenes; voice not read: *Try again*. `tests/scenes-step.test.ts` (add): empty storyboard: *Start from recordings* opens the page, *Back* gives it the focus; from the Voice panel and back; without `voice` neither button. All tests of P3 unchanged but for moved parts
- Acceptance: `story src/components/create`
- Parallel: no

### [x] SN4.6 Scenes and sentences
- Files: create `create/DraftScenes.tsx` (the list), `create/DraftSceneBlock.tsx` (heading: play, title, length, *Join*), `create/DraftSentenceRow.tsx` (`memo`; play, time, words, *Start a scene here*), `create/use-draft-focus.ts` (the focus after *Start* and *Join*); `create/DraftPage.tsx`, `create/draft-words.ts`
- Tests: `tests/draft-scenes.test.ts`: two recordings: two scenes with their names, times and words; *Start a scene here* divides, the focus is in the new title; *Join with scene 1* puts it together, the focus is on the button of that sentence; the first scene has no *Join*, the first sentence of a scene no *Start*; the name of a recording stands above its first sentence, also inside a joined scene; a title is typed and stays after a new mount; ▶ of a sentence, of a scene over two recordings and of a recording ask for exactly these parts; a second press stops; typing in a title does not draw the rows again (count the draws of `DraftSentenceRow` through a mock); unticking a recording takes its sentences out and ticking brings its scenes back
- Acceptance: `story src/components/create/__tests__/draft-scenes.test.ts src/components/create/__tests__/draft-page.test.ts`
- Parallel: no

### [x] SN4.7 Correct the words
- Files: create `create/SentenceEditor.tsx`; `create/DraftSentenceRow.tsx`, `create/DraftScenes.tsx`, `create/draft-words.ts`
- Tests: `tests/sentence-editor.test.ts`: the click opens a field with the words and the focus; *Enter* and leaving keep, *Esc* does not, the focus goes back to the words; pasted line breaks become spaces; blank: what was heard is back; *Heard:* stands under a corrected sentence only; another row closes the first and keeps its words; the line about corrections, one and several; the sound asked for by ▶ is the same as before
- Acceptance: `story src/components/create/__tests__/sentence-editor.test.ts src/components/create/__tests__/draft-scenes.test.ts`
- Parallel: no

### [x] SN4.8 *Make scenes*
- Files: create `create/DraftFooter.tsx` (totals, faults, hints, button, message); `create/DraftPage.tsx`; `create/use-scene-actions.ts` (change): `openAt(sceneId: string): void`, opens a scene with the focus on its title; `create/ScenesStep.tsx`: `onMade` closes the page, sets the notice and opens the first new scene
- Tests: `tests/draft-footer.test.ts`: one and several; a fault switches the button off, a hint does not; nothing used: no button; while making everything but playing is off; a refusal shows its sentence and the button is on again. `tests/draft-flow.test.ts` (`StudioWorkspace` with real hooks, `fakeApi` with a small store that keeps script and voice):
  - an empty storyboard with two recordings: start, one more scene, a title, a corrected word, *Make 3 scenes*: before the press neither PUT nor PATCH was sent; then PATCH before PUT; three scenes, the first is open; the scene list says *My voice* twice and *1 word differs* once
  - a story of two scenes with a generated voice: they and their voice are unchanged, the new ones come after them
  - PATCH fails: no PUT, the page as before; press again: scenes once
  - PUT fails after PATCH: *Not saved*, *Retry*, and the store has both
  - open the page again: the used recordings are not ticked
  - another step and back, and a new mount, before *Make scenes*: the draft is as it was
- Acceptance: `story src/components/create`
- Parallel: no

### [x] SN4.9 Docs
- Files, docs only:
  - `docs/product-modules/story/studio-voice.md`: US-SN-103 `InProgress` (SN4.10 closes it); a section *Script from recordings* (ways in, order, how sentences are cut, what is left out of the script, the draft and how long it stays, corrected words, *Make scenes* and its limits)
  - `docs/product-modules/story/storyboard-studio.md`, Step 2: *Start from recordings*
  - root `AGENTS.md`, Feature map, row *Story voice in the studio*: P4, its code and tests
- Acceptance: links resolve; the texts are those of the page
- Parallel: no

### [x] SN4.10 The whole way in the browser
**No paid call.** Start the app without a key (`STORY_ENV_FILE` naming an empty file, as in SN3.15, step 2), so that none can happen.

1. Preparation, with a throwaway script in the scratchpad (as in SN2.15): an empty storyboard with own recordings and their words (`addRecording`, `saveRecordingWords`): `uc-voice-001.voice.wav` and `script-warehouse.voice.wav` with the `.voice.json` beside them (main checkout, `apps/story/scripts/`), and one without words. A second storyboard with a recording of 15 minutes and 2,250 invented words, half of them without marks and pauses; the sound can be a tone.
2. *Start from recordings*: put the warehouse first, listen to a sentence, a scene and a recording. The one without words is left out and says why.
3. Start scenes in the middle of both, join the end of one recording with the start of the other, give titles, correct one word. Look at `storyboard.json` and `voice.json`: unchanged. Go to *Brief* and back, reload the page, close and open the tab: the draft is there.
4. *Make scenes*: the scenes, their states and their words. Play the joined scene in *Voice*: no word is cut at the borders, and the two recordings have a short pause between them.
5. *Script* → *Voice* → *Make scenes from recordings*: nothing is ticked. Tick one, make one more scene: it comes last, the others are unchanged.
6. **To Review**: a third storyboard whose recording says the words of the parcel story (invented words with times over a tone, as `tests/voiced-parcel.ts`). Make its two scenes on the page, let the script add the storyboard version of the parcel answer for them (as in SN2.15), reload: *Review* plays it *With voice*, with captions on the words.
7. Stop the app before *Make scenes*, press it: the sentence, nothing changed. Start it again, press again: scenes once.
8. The 15 minutes: note the time until the page shows, per letter in a title, per *Start a scene here*, and of *Make scenes*. Goal: no step over 1 s, no wait while typing.
9. Free recording: with Chrome's fake microphone (SN3.15, step 4) up to the sentence about the key; *Find the words* is offered.
10. 1280 × 800 and 800 px width; keyboard only from *Start from recordings* to *Make scenes*; no error in the console.

- Then: delete the storyboards of the check, stop the programs started for it. What was found goes under *Review*. US-SN-103 `Done` when all criteria hold
- Acceptance: the list above, `pnpm check` green, `git status` clean of test data
- Parallel: no

## For P5

- *Propose scenes* sets `starts` and `titles` of the draft for all sentences; `texts` and `ticks` stay. It needs nothing else of the page.
- A pasted script becomes sentences with `part: null` and their own `before`. `make` then needs no call to the voice; P5 takes it out of `useSceneDraft`.
- `pauseSeconds` is there for the request.

## Risks and edge cases

| Risk | Handling |
|---|---|
| The rules for sentences change later | The id of a sentence holds its first and last word: changes of a draft that no longer fit are ignored, never put on other words |
| The transcript has wrong marks, so sentences are cut in odd places | A scene can start at every piece; the words can be corrected. Two pieces cannot be made one sentence here, but in the scene afterwards |
| A recording holds *Let me start again* | Every sentence is in a scene. The author takes the words out of the scene afterwards; the sound stays until plan 3 cuts it |
| A deleted recording had corrections | They are out of sight and stay in the browser's storage, a few bytes |
| A misheard name in every scene gives *1 word differs* in every scene | True, and said before. See the choices |
| Words without length at a border fall into the next sentence | One word more in *differs*; not seen in the recordings we have |
| Free speech was not tried with a real recording | Invented words without marks and pauses are; the product owner's own test follows |

## Choices

Taken without asking, for fine-tuning after the test by hand.

| # | Choice | Alternative |
|---|---|---|
| 1 | The page starts with **one scene per recording** | Also a scene at every long pause (2 s): more to join in slow speech |
| 2 | Recordings are moved with **↑ and ↓**, on this page only | Dragging; the studio has none so far |
| 3 | New scenes come **after the last one** | After the open scene |
| 4 | Recordings that a scene uses already are **not ticked** | All ticked: words would come twice |
| 5 | **A corrected word counts as *differs***. No new stored data | Correct the saved words of the recording: *My voice*, and better matching. Or a button *This is fine* on the scene |
| 6 | **No sentence can be left out** (AC-4) | A tick per sentence, which cuts its sound too |
| 7 | "um" and the like are left out of the script; other fillers ("you know") stay | A longer list |
| 8 | Each sentence on **a line of its own** in the scene | Joined to paragraphs: easier to read, but a sentence without a mark would run into the next |
| 9 | The draft is kept **in the browser** | In a file beside the storyboard: also in another browser, with one more route |
| 10 | More than 200 sentences, or 80 in a scene, is **said, not refused** | Refuse, as for 40 scenes |
| 11 | ▶ plays one sentence | From this sentence on to the end of the scene |

## Deviations from the master plan

For the lead to confirm.

1. **No button *Get the script*.** The words are found when a recording is added (P3), so the sentences are there at once.
2. **Breaks are not dragged.** *Start a scene here* and *Join* do the same with the keyboard too.
3. ***Add scenes from a recording* is the same page**, opened from *Voice*, not a second one.
4. **"Sentences" are speech segments**: a long sentence shows as two or three lines, as it will in the scene.
5. **The order of recordings** comes from P3 and is set here.

**From SN4.4 (549ec7a4) for SN4.5 to SN4.8:** `sceneDraft: SceneDraftState` arrives in `StudioStepBody`, which does not pass it on yet. `make(drafted)` gives the id of the first new scene or null and never rejects (the reason is in `message`); it checks the faults itself. `change` ignores calls while `isMaking`, so controls are switched off then. The footer switches *Make scenes* off while `voice.isOutdated`. Tests that mount the workspace clear `draftStorageKey(id)`.

## Review
<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

**Browser check (2026-12-24, nothing paid):** two recordings ticked; a scene started at a sentence, the focus goes to its title; a title typed, a sentence corrected, *Heard: …* below it and the hint that words will differ; after a reload the draft is there with recording, start, title and correction. *Make 3 scenes*: PATCH of the voice, then PUT of the script; the three scenes stand after the five old ones, each with exactly its part of the recording (0 to 13.3 s and 13.3 to 26.37 s of one file), the corrected one says *1 word differs*, the focus is in the title of the first new scene, and the page says *3 scenes were added from your recordings.* At 1280, 800 and 390 px nothing is wider than the page. Found and fixed: sentences showed below the bar with *Make scenes*. Open for SN6.6: 250 sentences, *Review* of made scenes.

**Round 1 (2026-12-24, SN4.1 to SN4.9):** 1 blocking, 4 nits. 4,500 random stories: every word in exactly one scene, once and in order. 250 sentences open in 52 ms, 1,000 in 116 ms. Decisions of the lead for SN4.fix:

| Finding | Decision |
|---|---|
| 1, blocking: *Make scenes* deletes the draft before the script is saved; a failed save loses the work | After the press only the ticks of the used recordings go; starts, titles and corrections go when the script is saved |
| 2 The first press on *Make scenes* is lost while a correction is open: a line appears and moves the button | The line has its room from the start |
| 3 Going to another window closes the field | It stays open |
| 4 With full storage an older draft comes back | The old entry is removed, and the page says that the draft is not kept |
| 5 Functions over 50 lines | Split |

**Fixed** in 013fb487; second review of the fix under way.

**Round 2 (2026-12-24, the fixes only):** no blocking finding, 2 nits, both to be fixed: a save answered with 404 counts as saved and drops the draft; after a failed save a recording that an older scene uses too is not ticked again.

**Fixed** in 882d962a.
