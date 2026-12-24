# P3: Own recordings for an existing script

Master plan: [master-plan.md](./master-plan.md) · Status: done

## Context

After this phase the author records in the app or adds sound and video files, sees which scenes a recording would voice, and decides. Each scene can use the generated or the own voice. Where words and script differ, the author sees how, and can take the recorded words.

Criteria: US-SN-102 in [studio-voice.md](../../studio-voice.md).

| Criterion | Steps |
|---|---|
| AC-1 Record in the app, add several files at once | SN3.2, SN3.3, SN3.7 to SN3.9, SN3.11 |
| AC-2 A recording over several scenes gives each its part | SN3.6, SN3.10 |
| AC-3 The scenes are seen before anything is kept; nothing is replaced without a question | SN3.6, SN3.10 |
| AC-4 Words that differ: take them, record again, leave it | SN3.1, SN3.11, SN3.13 |
| AC-5 Generated and own voice, and back | SN3.12 |

Read before a step: this file, [P1](./P1-engine-and-storage.md) and [P2](./P2-generated-voice.md) (their *Design*), [ADR-018](../../../../technical-architecture/adr-018-recordings-and-scene-parts.md), the [file trial](./tests/sn0-file-trial.md), root `AGENTS.md`; for SN3.1 also `packages/story-core/AGENTS.md`.

**Built already, used here and not changed**

| From | What |
|---|---|
| `@visual-flow/story-core` | `assignRecordings`, `joinVoice`, `wordDifferences`, `splitSegments`, `RecordingPart`, `UnusedPart`, `SpokenWord` |
| `lib/story-voice.ts` | `StoryVoice`, `VoiceView`, `OwnRecording`, `partsInUse`, `withSceneChanges`, `sceneVoiceState`, `ORIGINAL_EXTENSIONS`, `RECORDING_NAME_LIMIT` |
| `lib/wav.ts` | `readVoiceWav`, `MAX_RECORDING_SECONDS`, `VOICE_SAMPLE_RATE` |
| `components/voice/` | `openRecording`, `toVoiceSound`, `useRecorder`, `RecordedSound` |
| Routes under `/api/storyboards/[id]/voice` | PATCH `/` (`{ scenes }`), POST `/recordings`, DELETE `/recordings/[r]`, POST `/recordings/[r]/transcribe`, PUT `/recordings/[r]/original?extension=`, POST `/joined` |

**No route and no stored form changes in this phase.** The server already transcribes a recording once: saved words are answered without asking Google, and two requests for one recording wait for each other. So every *Try again* here is free of a second payment for words that are there.

What does not change: the storyboard's stored form and autosave, the lab, the run of the generated voice, Review, every request to a drawing model.

Not in this phase: scenes from recordings and the order of recordings (P4), cutting pauses, showing the video, renaming a recording.

No test calls Google or a microphone, and none needs a media file on disk. Only SN3.15 makes paid calls.

**Paths.** `lib/` is `apps/story/src/lib/`, `voice/` is `apps/story/src/components/voice/`, `create/` is `apps/story/src/components/create/`, `tests/` is `create/__tests__/`.

**Commands.** `core <file>` stands for `pnpm --filter @visual-flow/story-core exec vitest run src/__tests__/<file>`, `story <file>` for `pnpm --filter @visual-flow/story exec vitest run <file>` (paths from `apps/story/`), run in `C:\EMK-Dev\VisualStory-studio-voice`. Each step also runs the `typecheck` of the package it touches. `pnpm check` runs once, in SN3.15.

**Rules for all steps**: as in P2 (files under 400 lines, functions under 50, no `any`, immutable updates, one component per file, named exports; US English in short plain sentences; only the button styles that are there; `.test.ts` with `createElement`, component tests with `// @vitest-environment jsdom`). When a control that has the focus goes away or is switched off, the focus goes to what took its place, as in `VoiceRunStatus`.

**Start after the review fixes of P2 (SN2.fix) are in.**

## Design

### 1. From a file or the microphone to a recording

```
 file ──▶ read its sound in the browser ─┐
                                         ├▶ save the WAV ─▶ find the words ─▶ which scenes? ─▶ the author decides
 microphone ──▶ stop, listen, *Use* ─────┘                                 └▶ the original file, in the background
```

Files are read and saved one after the other, in the order chosen, so the recordings have that order. The words of up to 3 recordings are looked for at a time. The original files go one at a time, after that.

`voice/file-sound.ts`:

```ts
/** What is kept beside the sound: the file as it came. */
export interface OriginalFile { blob: Blob; extension: OriginalExtension }
/** A sound that is ready to be saved. `original` null: there is none, or it is too large to keep. */
export interface SavableSound { wav: Blob; recording: OwnRecording; original: OriginalFile | null }
/** Its message can be shown. */
export class FileSoundError extends Error {}
export function soundOfFile(file: File, onProgress: (share: number) => void): Promise<SavableSound>;
```

`soundOfFile`:

1. The extension of the name, in lower case, must be one of `ORIGINAL_EXTENSIONS`.
2. `await import('mediabunny')`, only here. No other file imports the package, also not its types.
3. `new Input({ formats: ALL_FORMATS, source: new BlobSource(file) })`; `dispose()` in every case.
4. `getPrimaryAudioTrack()`, `getPrimaryVideoTrack()`. `soundStart = max(0, first timestamp of the sound)`, `pictureStart = max(0, …of the picture)`.
5. **Length before anything is converted**: `track.computeDuration()` gives the end of the sound; more than `MAX_RECORDING_SECONDS + 0.5` after `soundStart` is refused.
6. `Conversion.init({ input, output, tracks: 'primary', video: { discard: true }, audio: { sampleRate: 16000, numberOfChannels: 1, codec: 'pcm-s16' }, tags: {}, showWarnings: false })` with `WavOutputFormat` and `BufferTarget`; `isValid` checked; `onProgress` passed on; `execute()`.
   - `tags: {}` is needed: without it the title and the cover picture of an MP3 are copied into the WAV, which then can be larger than the server takes.
   - `tracks: 'primary'` is needed: phones write a second sound track.
7. The WAV is read with `readVoiceWav(bytes, MAX_RECORDING_SECONDS)`. Almost silent (`isAlmostSilent`): refused.
8. `source`: 'video-file' when there is a picture track, else 'sound-file'. `name`: the file name, trimmed, cut to `RECORDING_NAME_LIMIT`.
9. **`videoOffsetSeconds = soundStart − pictureStart`**, only for a video. Not the plain difference of the two timestamps: the sound of an MP4 often starts at −0.02 s, and Mediabunny cuts what is before 0, so the WAV starts at 0.
10. A file above `MAX_ORIGINAL_BYTES`: its sound is used, `original` is null.

| Refused | Message |
|---|---|
| Other extension | *This kind of file cannot be read. Add an MP4, MOV, M4V, WebM, MKV, M4A, MP3, WAV, OGG, Opus, AAC or FLAC file.* |
| Mediabunny does not know the format, or any other error while reading | *The file could not be read. It may be damaged.* |
| The import fails | *The part of the app that reads files could not be loaded. Reload the page and try again.* |
| No sound track | *There is no sound in this file.* |
| `isValid` false | *This browser cannot read the sound of this file. Save the sound as M4A, MP3 or WAV and add that file.* |
| Too long | *The sound is 23:10 long. A recording can have at most 15 minutes: cut the file and add the pieces.* |
| Almost silent | *There is almost no sound in this file.* |

A refused file sends nothing, and the others go on.

**The microphone.** `RecordedSound` gets `original?: Blob`: what the browser recorded (48 kHz, about 1 MB per minute). It is kept like the original of a file, because an export with 16 kHz sounds dull and the better sound cannot be got back later. It costs no new code on the server.

**Licence.** Mediabunny 1.66.8 is under MPL-2.0. It is used unchanged from npm, so nothing of VisualStory has to be published. A changed copy of its files would have to be. Said in `studio-voice.md` and at the top of `file-sound.ts`.

### 2. One batch at a time

`create/adding.ts` (pure) and `create/use-adding.ts`:

```ts
export type AddStage = 'waiting' | 'reading' | 'saving' | 'finding-words' | 'done' | 'failed';
/** One sound on its way to a recording with words. */
export interface AddItem {
  key: number;
  name: string;
  stage: AddStage;
  /** Share of the file that is read, 0 to 1. */
  progress: number;
  /** Only when 'failed'. */
  message: string | null;
  /** Set once it is saved. */
  recordingId: string | null;
  /** The scenes the author chose to record; null for files: any scene. */
  sceneIds: readonly string[] | null;
  /** 'failed', and *Try again* goes on where it stopped: the sound is in the page or saved. */
  canRetry: boolean;
}
/** What is under way, and then the question which scenes it voices. */
export interface RecordingBatch {
  sceneIds: readonly string[] | null;
  /** Null while the sounds are made ready; then those with words, in the order they were added. */
  recordingIds: readonly string[] | null;
}
```

```ts
export const FILES_AT_ONCE = 20;
export const WORDS_AT_ONCE = 3;
export interface Adding {
  items: readonly AddItem[];
  batch: RecordingBatch | null;
  addFiles(files: readonly File[]): void;
  addSound(sound: SavableSound, sceneIds: readonly string[]): void;
  /** Looks for the words of a recording that has none. */
  findWords(recording: Pick<Recording, 'id' | 'name'>): void;
  /** Asks again which scenes a recording with words voices. */
  chooseScenes(recordingId: string): void;
  retry(key: number): void;
  hide(key: number): void;
  endBatch(): void;
}
export function useAdding(options: {
  storyboardId: string;
  /** Reads the voice again. */
  refresh: () => Promise<void>;
  /** The originals of the sounds that were saved, after the words were looked for. */
  onSaved: (originals: readonly { recordingId: string; original: OriginalFile }[]) => void;
}): Adding;
```

- **While there is a batch nothing else starts**: `addFiles`, `addSound`, `findWords`, `chooseScenes` and `retry` do nothing. The page switches their buttons off. So there is only ever one question, and nothing is mixed.
- The way of an item: a file is read (`soundOfFile`), then saved, then its words are found; a take starts at saving; `findWords` and a retry start where the item stopped.
- When all items of the batch are done or failed: `refresh()`, then items that are done go away and failed ones stay; `recordingIds` are those with words. None: `batch` is null.
- Failed while reading: `canRetry` false; the author adds the file again. Failed while saving or finding words: true.
- `hide` takes a failed item away. The recording, if it was saved, stays in the list.
- More than `FILES_AT_ONCE` files: none is taken; one failed item named *Files* says *Add at most 20 files at a time.*
- After unmount no further item is started and nothing is set. What the server is doing goes on: it saves the words, and the recording is in the list the next time.

`lib/limiter.ts`: `createLimiter(count: number): <T>(job: () => Promise<T>) => Promise<T>`: at most `count` jobs at a time, the others in order; a failed job does not hold up the next.

New calls in `create/voice-api.ts` (each fails with a sentence, as the others):

```ts
export function addOwnRecording(storyboardId: string, sound: Pick<SavableSound, 'wav' | 'recording'>): Promise<string>;   // the recording's id
export function findRecordingWords(storyboardId: string, recordingId: string): Promise<void>;
export function keepOriginal(storyboardId: string, recordingId: string, original: OriginalFile): Promise<void>;
export function deleteRecording(storyboardId: string, recordingId: string): Promise<void>;
```

### 3. What lives with the open storyboard

`create/use-recordings.ts`, called in `StudioWorkspace` beside `useStoryVoice`, so that adding goes on while the author is in another scene or step:

```ts
/** A recording from the microphone that is not saved. `sceneIds`: what was to be read. */
export interface Take { sound: RecordedSound; sceneIds: readonly string[] }
export type OriginalState = { status: 'sending' } | { status: 'failed'; message: string };
export interface RecordingsState extends Omit<Adding, 'addSound'> {
  take: Take | null;
  setTake(take: Take | null): void;
  /** Saves the take and looks for its words. */
  useTake(): void;
  /** Said by the page while the microphone is on. */
  setRecording(isRecording: boolean): void;
  /** By recording id; nothing for one that is kept or was not tried by this page. */
  originals: Readonly<Record<string, OriginalState>>;
  retryOriginal(recordingId: string): void;
  /** Deletes a recording with its files and its parts. */
  remove(recordingId: string): Promise<void>;
  /** Why the last deletion failed. */
  message: string | null;
  /** Something would be lost with the page: the microphone is on, a take, a sound on its way or whose saving failed, an original on its way. */
  hasUnsaved: boolean;
}
export function useRecordings(options: { storyboardId: string; refresh: () => Promise<void> }): RecordingsState;
```

- `useTake` makes a `SavableSound` with `source: 'microphone'`, name *Microphone*, and the original by the type of the blob: `audio/webm` → `webm`, `audio/mp4` → `m4a`, `audio/ogg` → `ogg` (parameters after `;` ignored), others: no original. The take is then an item; it is not lost when saving fails.
- **Leaving.** While `hasUnsaved` the browser asks before the page is closed (`beforeunload`). *All storyboards* and another variant ask with `window.confirm`: *Some sound is not saved yet and would be lost. Leave anyway?*
- **A failed original never touches the recording.** It has its sound and words by then.

`StoryVoiceState` gets two functions:

```ts
/** Reads the voice again without showing *Loading*. */
refresh(): Promise<void>;
/** Other parts for some scenes, then reads the voice. Rejects with a sentence. */
changeScenes(changes: SceneVoiceChanges): Promise<void>;
```

### 4. Which scenes this voices

`lib/voice-proposal.ts` (client-safe, pure):

```ts
export interface ProposalRow {
  sceneId: string;
  /** Its place in the script, from 0. */
  position: number;
  parts: RecordingPart[];
  seconds: number;
  /** How the scene would stand with these parts. */
  state: SceneVoiceState;
  /** 'own': the scene has other parts of the author, used or kept. 'generated': it uses a generated voice, which is kept. */
  replaces: 'own' | 'generated' | null;
  /** Ticked when the question opens. */
  isTicked: boolean;
}
export interface VoiceProposal {
  /** In script order. */
  rows: ProposalRow[];
  unused: UnusedPart[];
  /** Places of chosen scenes that were not heard. */
  notHeard: number[];
}
export function voiceProposal(scenes: readonly StoryboardScene[], view: VoiceView, batch: { recordingIds: readonly string[]; sceneIds: readonly string[] | null }): VoiceProposal;
/** The row of a scene that is to have the whole recordings. */
export function wholeRow(scenes: readonly StoryboardScene[], view: VoiceView, recordingIds: readonly string[], sceneId: string): ProposalRow | null;
export function proposalChanges(rows: readonly ProposalRow[], ticked: ReadonlySet<string>): SceneVoiceChanges;
```

- **One scene chosen**: it gets the whole recording, whatever was said (`wholeRow`). So a scene told in other words works too, and says how many differ. Nothing is unused.
- **Several scenes chosen**: `assignRecordings` with only these. **None chosen** (files, *Choose scenes*): with all scenes. Lines are `sceneStats(scene).segments`; scenes without words have `[]`.
- Recordings that are gone or have no words are left out.
- `state` is `sceneVoiceState` of the voice with `{ own: parts, use: 'own' }` for that scene.
- `replaces` is null when the scene has exactly these own parts.
- **`isTicked`**: not when an own voice would be replaced, unless the author chose the scene to record it.
- `proposalChanges`: `{ [sceneId]: { own: parts, use: 'own' } }` for the ticked rows. The generated voice of a scene is kept, and so is every recording.

**A recording the author does not use** stays in the list as *Not used*, with its words. *Choose scenes* opens the question again, at no cost.

### 5. Words that differ

Engine, `packages/story-core/src/voice/word-differences.ts`:

```ts
/** A stretch of the script, with the white space before its words, and what was said there. */
export interface WordPiece { isSame: boolean; script: string; said: string }
/** The script beside what was said, in order. The `script` of all pieces together is the script, letter for letter. */
export function compareWords(speech: string, said: readonly SpokenWord[]): WordPiece[];
/** The script with the words that were said. Words that are the same stay as the author wrote them. */
export function withRecordedWords(speech: string, said: readonly SpokenWord[]): string;
```

`speech` is the text of a scene, line breaks included. Lines are those of `splitSegments`; words that are not spoken (lines with `>` or `#`) belong to the white space before the next word, or after the last one.

- Same rules as `wordDifferences`: the smallest number of changes, `isSameWord`, a pause ends a number, fillers count on neither side and are never in `said`. Both use one table, so **the count is 0 exactly when all pieces are the same**. Of equal ways the one that keeps words side by side is taken (changed before left out before added).
- A word is the same only when all its units are, on both sides: "don't" and "do not" are the same; "don't" and "do" is one changed word.
- Neighbours of one kind are one piece. A piece with nothing said was left out; one without script was added.

`withRecordedWords`:

- Same pieces stay letter for letter, with capitals, marks, numbers and line breaks.
- A changed piece gives the said words. A said word that stands for a script word takes the white space before that word; an added one gets a space.
- **Line breaks stay.** When words are left out, the first line break before them goes to the next word, and so does every line that is not spoken.
- The last said word at the end of a segment gets the end mark of the script when it has none. The first said word of a segment gets a capital when the script had one.
- Two numbers said with a pause between them get a comma, so they stay two numbers.
- Afterwards `wordDifferences` of the new text and the same words is 0.

### 6. The Voice panel

```
┌ Voice                                                                        [ Done ] ┐
│ Read by [ Sulafat ▾ ]  [ Generate voice for 1 scene ] …            (as in P2)         │
│                                                                                       │
│ My recordings                                                                         │
│ [ Record ]  [ Add files ]                                                             │
│ Sound or video, up to 15 minutes each. Only the sound goes to Google, which finds     │
│ the words. With a free key it costs nothing, and Google may use the sound to          │
│ improve its products. Else 15 minutes cost about $0.05.                               │
│                                                                                       │
│   interview.mov   Reading the sound · 40%                                             │
│   notes.pdf       This kind of file cannot be read. …                         [Hide]  │
│                                                                                       │
│ ▶ 1  intro.mp4     Scenes 1 and 2                                       48 s     ⋯    │
│ ▶ 2  Microphone    Not used                                             32 s     ⋯    │
│                                                                                       │
│ [ ▶ Play all 1:20 ]                                                                   │
│ ▶ 1 Why now        My voice                                             21 s     ⋯    │
│ ▶ 2 The plan       4 words differ                                       27 s     ⋯    │
│   3 Costs          No voice yet                                   about 32 s     ⋯    │
└───────────────────────────────────────────────────────────────────────────────────────┘
```

The question stands between *My recordings* and its list:

```
│ Which scenes this voices                                                              │
│ [x] ▶ 1 Why now      intro.mp4, 0:00 to 0:21    Fits                                  │
│ [x] ▶ 2 The plan     intro.mp4, 0:21 to 0:48    4 words differ                        │
│ [ ] ▶ 3 Costs        intro.mp4, 0:48 to 1:15    Fits        Replaces my voice         │
│ ▸ 12 words fit no scene                                                               │
│ [ Use for 2 scenes ]   Not now        The recordings stay in the list either way.     │
```

Texts, in `create/recording-words.ts` (pure):

| Where | Text |
|---|---|
| Item | *Waiting* · *Reading the sound · 40%* · *Saving* · *Finding the words* · *Ready*; failed: the message, *Try again* (when it can), *Hide* |
| *Hide* of a take whose saving failed | `confirm`: *This recording is not saved. Throw it away?* |
| Use of a recording | *Scene 2* · *Scenes 1 and 2* · *Scenes 1, 2 and 4* (scenes of the script that play it now) · *Not used* · *Words not known yet* (without a transcript) |
| Original | sending: *Keeping the original file…*; failed: *Only the sound is kept. <message>* with *Try again*; a file source without one: *Only the sound is kept.* |
| Menu of a recording | *Choose scenes* (with words) or *Find the words* (without); *Delete* |
| *Delete* | `confirm`: *Delete the recording "intro.mp4"? Scenes 1 and 2 lose this voice.* Scenes that have a generated voice are named apart: *Scene 3 goes back to its generated voice.* A scene that only keeps parts of it: *Scene 4 can no longer switch to it.* Always at the end, for a file: *The file on your computer stays.* |
| Question, replaced | *Replaces my voice* (amber) · *The generated voice is kept* |
| Not heard | *Scene 3 was not heard.* / *Scenes 3 and 4 were not heard.* |
| Unused | *12 words fit no scene*, opens a list: *intro.mp4, 0:48 to 0:55: "…"* |
| No row | *These words fit no scene of the script.* With one recording also *Use the whole recording for* [*Choose a scene* ▾] |
| Buttons | *Use for 2 scenes* (off with none ticked), *Not now* |
| Menu of a scene | *Record* (*Record again* while it uses my voice); *Use the generated voice* / *Use my voice* (when it has both); *Remove my voice* (when it has one). The recording stays in the list |

- The list has the author's own recordings in the order of the document, numbered from 1. Generated ones belong to their scene and are replaced by themselves, so they are not listed. Without own recordings there is no list.
- While there is a batch, *Record*, *Add files*, *Try again*, *Find the words*, *Choose scenes* and *Delete* are off. Playing, *Generate* and the scenes are not.
- One player for the whole panel: a recording, a row of the question, a scene or all.

**The recording page** stands in place of the panel's content, under the same heading:

```
┌ Record                                                                       [ Back ] ┐
│ From [ 2 The plan ▾ ]  to [ 3 Costs ▾ ]      about 59 s to read                       │
│ [ Record ]                                                                            │
│   while it runs:  [ Stop ]  0:12 / 15:00  ▮▮▮▮▮▯▯▯▯▯                                  │
│   then:           ▶ ───●──── 0:58     [ Use this recording ]  Record again  Throw away│
│                                                                                       │
│ 2 The plan                                                                            │
│ We start with three changes.                                                          │
│ The first is the import.                                                              │
│ 3 Costs                                                                               │
│ …                                                                                     │
└───────────────────────────────────────────────────────────────────────────────────────┘
```

- *Record* of the panel starts from the first scene with words that does not use my voice (all do: the first) to the last scene with words. *Record* of a scene: from it to it. Scenes without words are not offered and not shown.
- The text is large, a line per segment. The row with the buttons stays in sight while the text scrolls.
- **Listen first, then send**: nothing leaves the page before *Use this recording*. Then the panel shows again with the item.
- Going elsewhere (*Back*, *Done*, a scene, another step) while the microphone is on stops it and **keeps the take**. The recording page opens with it the next time, and the link under the scene list says *Voice · recording not saved*.
- Almost silent: *The recording is almost silent. Check the microphone and record again.*, and *Use this recording* is off.
- Before the microphone opens, every sound of the page is paused (`pauseOtherSounds`).

### 7. States that are not worked out for every key

Measured with invented texts: `wordDifferences` takes 0.05 s for 500 words and 0.35 s for 2,250; `assignRecordings` 0.07 s and 1.2 s. The first runs now for every scene at every key press in *Script*; the second must run once per question.

`create/use-scene-voice-rows.ts`:

```ts
export const OWN_STATE_DELAY_MS = 400;
/** `sceneVoiceRows`, without working out again what cannot have changed. Undefined without a voice. */
export function useSceneVoiceRows(scenes: readonly StoryboardScene[], view: VoiceView | null): SceneVoiceRow[] | undefined;
```

- Only the state of a scene that uses an own voice is slow. It is remembered per scene id with what it was worked out from: the words, the parts in use, and which of their recordings have words.
- When only the words changed, the last state stays until no scene was changed for `OWN_STATE_DELAY_MS`; then only that scene is worked out. Any other change, and a scene seen for the first time: at once.
- Everything else of a row is of the moment.

**Review** opens anew when another voice is there. Today an added recording, a deletion of an unused one or a finished original counts as another voice. `settledWith` (`use-voice-view.ts`) compares only what can be heard: the `scenes` of the document, and which recordings named by them have words. Nothing else changes `settled`. The key of the board already covers the words (`use-voiced-version.ts`).

### 8. When something goes wrong

| What | Then |
|---|---|
| The microphone is refused, missing, busy or unsupported | The messages of `microphoneMessage`; *Record* is there again |
| The microphone goes away | The recording so far becomes the take, with the message |
| 15 minutes are reached | It stops by itself: *It stopped at 15 minutes.* |
| Page closed while reading or saving | The browser asked before. Nothing half is stored |
| Page closed while the words are found | The server finishes and saves them. Next time: in the list, *Not used*, *Choose scenes* |
| Page closed while an original is sent | The draft is removed. *Only the sound is kept.* |
| No key, Google's limit, no connection to Google, no answer in time | The item fails with Google's sentence. The recording is saved: *Try again*, or later *Find the words* |
| No words found | *No words were found in the recording. …* The recording stays in the list |
| 200 recordings | The sentence of the route |
| Another tab deleted the recording | 409 or 404 with a sentence; the voice is read again |

## Steps

First SN3.1, SN3.2, SN3.4 and SN3.6 at once (disjoint files). Then SN3.3, SN3.5 and SN3.7 at once. Then SN3.8 to SN3.15 in order.

### [x] SN3.1 The script beside what was said
- Files: `packages/story-core/src/voice/word-differences.ts` (change): `compareWords`, `withRecordedWords` (section 5), one table for all three functions; the way back through the table may move to `voice/compare-words.ts` when the file gets long. `packages/story-core/src/index.ts` (change): export both and `WordPiece`
- Tests: `packages/story-core/src/__tests__/voice-compare-words.test.ts`, half a second per word:
  - same words: one piece, letter for letter; the new text is the text. A word replaced, left out at the start, middle and end, added at the start, middle and end: the pieces, and the new text
  - three lines, the first word of line 2 left out: line 2 still starts on its own line; all words of line 2 left out: one line break, not two; an empty line between paragraphs stays
  - "don't" / "do not" and "26" / "twenty six" stay as written; "don't" / "do" is one changed word; "um" is in no piece and not in the text
  - the last word of a sentence replaced by one without a mark gets the point; one with a mark keeps its own; the first word gets the capital
  - "three" "two" said with a pause for `5`: "three, two"; the count is 0 afterwards
  - a `> note` line in the speech stays where it was, also when the words around it are left out
  - no script: all words; nothing said: an empty text but for lines that are not spoken; both empty: `[]`
  - for `voice-clean-read` and `voice-pauses` against each scene of `uc-voice-001`: the scripts of the pieces give the speech; the changed words add up as `wordDifferences` says; afterwards the count is 0
  - 2,000 words on both sides end within 2 s
- Acceptance: `core voice-compare-words.test.ts`, `core voice-word-differences.test.ts` (unchanged)
- Parallel: yes

### [x] SN3.2 Sound out of a file
- Files:
  - `apps/story/package.json` and the lock file: `pnpm --filter @visual-flow/story add mediabunny@1.66.8 --save-exact`
  - `voice/file-sound.ts` (create, section 1)
  - `lib/wav.ts` (change): `SILENT_PEAK = 0.005`, `isAlmostSilent(samples: Int16Array): boolean`
  - `lib/story-voice.ts` (change): `MAX_ORIGINAL_BYTES` moves here from `lib/server/story-voices.ts`; the store and the route `original` import it from there, and the mock in `app/api/storyboards/__tests__/voice-original.test.ts` follows
- Tests: `voice/__tests__/file-sound.test.ts`, in Node with the **real** Mediabunny. It reads and writes PCM there without a browser; a helper in the test makes the files with `Output`, `WavOutputFormat` / `MovOutputFormat`, `AudioSampleSource({ codec: 'pcm-s16' })` and, for a picture, `EncodedVideoPacketSource('vp9')` with a few invented packets and the decoder config `{ codec: 'vp09.00.10.08', codedWidth: 64, codedHeight: 64 }`:
  - a WAV of 48 kHz stereo: 16 kHz, mono, its length, 'sound-file', no offset, progress reaches 1, the original is the same file with `wav`
  - a WAV with a title of 5,000 letters: the result is as small as without
  - a MOV with a picture and the sound 0.5 s later: 'video-file', offset 0.5; both from 0: offset 0
  - a MOV without sound, 1,000 random bytes named `.mp4`, an empty file, `.pdf`, a name without extension, `.MOV` in capitals (works), silence: the messages of the table
  - too long: a WAV of 901 s (8 kHz mono keeps it small) is refused before a conversion starts
  - the sound of an unreadable codec and a failed import with `vi.doMock('mediabunny')`; also a sound that starts at −0.02 s: offset 0
  - a file above 4 GB (`size` overwritten): `original` null, the sound is there
  - `lib/__tests__/wav.test.ts`: `isAlmostSilent` below, at and above the limit, and without samples
- Acceptance: `story src/components/voice src/lib/__tests__/wav.test.ts src/lib/server/__tests__/story-voices-original.test.ts src/app/api/storyboards/__tests__/voice-original.test.ts`; `git grep "mediabunny" -- apps/story/src` names only `file-sound.ts` and its test
- Parallel: yes

### [x] SN3.3 The microphone's own file, and leaving while recording
- Files:
  - `voice/recording.ts` (change): `RecordedSound.original?: Blob`, filled by `toVoiceSound` with what it was given; `SILENT_PEAK` from `lib/wav.ts`; the message for an unsupported browser says *Open this page at http://localhost in Chrome or Edge.*
  - `voice/use-recorder.ts` (change): third parameter `{ keepsOnLeave = false }: { keepsOnLeave?: boolean } = {}`. With it, a recording that runs or is being prepared when the hook is unmounted is stopped, the microphone released and the sound handed to `onRecorded`. Without it as now: thrown away
- Tests: `voice/__tests__/recording.test.ts` (add): the original is the recorded blob; adapt the text. `voice/__tests__/use-recorder.test.ts` (create; `openRecording` mocked): with `keepsOnLeave`: unmount while recording and while preparing hands the sound on once; unmount while the browser asks cancels and hands nothing on; without it nothing is handed on; the limit given to the hook stops it
- Acceptance: `story src/components/voice src/components/lab`; no lab test changes
- Parallel: yes (beside SN3.5 and SN3.7)

### [x] SN3.4 States that wait for a pause in typing
- Files: `lib/voice-needs.ts` (change): `sceneVoiceRows(scenes, view, stateOf = …)` with `stateOf: (scene: StoryboardScene, lines: readonly string[]) => SceneVoiceState`, by default `sceneVoiceState`. `create/use-scene-voice-rows.ts` (create, section 7). `create/ScenesStep.tsx`: uses it, and gives `rows` to `create/VoicePanel.tsx`, which no longer works them out (new prop `rows: readonly SceneVoiceRow[]`, `[]` without a voice)
- Tests: `tests/use-scene-voice-rows.test.ts` (fake timers, `sceneVoiceState` counted through a mock that calls the real one): 10 changes of one own scene within the delay: worked out once, 400 ms after the last; until then the old state with the new estimate; other scenes never again; new scene objects with the same words: not again; a generated scene is out of date at once; another part, words that arrive, a scene added, moved, deleted: right at once and in the right order; `view` null: undefined; unmount leaves no timer. `tests/voice-panel.test.ts`: its helper gives `rows: sceneVoiceRows(SCENES, view)`; no expectation changes
- Acceptance: `story src/components/create/__tests__/use-scene-voice-rows.test.ts src/components/create/__tests__/voice-panel.test.ts src/components/create/__tests__/scenes-step.test.ts src/lib/__tests__/voice-needs.test.ts`
- Parallel: yes

### [x] SN3.5 Review stays when only the list changes
- Files: `create/use-voice-view.ts` (change): `settledWith` as in section 7; `lib/story-voice.ts` (change): export `heldRecordings`
- Tests: `tests/use-story-voice.test.ts` (add): after `reload`: an unused recording more, one less, an `originalFile`, words of an unused recording: `settled` is the same object; words of a used one: the same revision, the new view; other parts or `use`: one revision more
- Acceptance: `story src/components/create/__tests__/use-story-voice.test.ts src/components/create/__tests__/review-voice.test.ts src/lib/__tests__/story-voice.test.ts`
- Parallel: yes (beside SN3.3 and SN3.7, after SN3.2)

### [x] SN3.6 Which scenes a recording voices
- Files: `lib/voice-proposal.ts` (create, section 4)
- Tests: `lib/__tests__/voice-proposal.test.ts`, with short scenes and invented words:
  - one recording over scenes 1 and 2 of five: two ticked rows that meet at one time, 'fits'; one wrong word: 'differs' 1
  - a sentence that fits nothing is in `unused` with its text; a recording that fits nothing: no rows
  - two recordings, each half of a scene: one row with two parts; the same scene twice: the later one, the first in `unused`
  - `replaces`: none; generated in use; own in use; own kept beside a generated one in use ('own'); exactly the same own parts (null)
  - `isTicked`: false for 'own' without chosen scenes, true with them
  - one chosen scene, said in quite other words: the whole recording, 'differs'; several chosen, one not heard: `notHeard`; a neighbour that was not chosen but was read gets nothing
  - recordings without words or gone; scenes without words; no scenes
  - `wholeRow` of an unknown scene is null; `proposalChanges` of some and of none; applied with `withSceneChanges` the generated parts are still there; inputs unchanged
- Acceptance: `story src/lib/__tests__/voice-proposal.test.ts`
- Parallel: yes

### [x] SN3.7 From a sound to a recording with words
- Files: `lib/limiter.ts`, `create/adding.ts`, `create/use-adding.ts` (create, section 2); `create/voice-api.ts` (change): the four calls; `send` also takes a body that is no JSON
- Tests: `lib/__tests__/limiter.test.ts`: never more than the count, the order, a failure. `tests/voice-api-recordings.test.ts` (`fakeApi`): form fields `sound` and `recording`; the file itself as the body with its extension; the route's sentence; no connection. `tests/use-adding.test.ts` (`soundOfFile` mocked, `fakeApi`):
  - three files: read one at a time, saved in the order chosen although the first takes longest, words asked for 3 at a time; then one read of the voice, `recordingIds` in order, items gone, `onSaved` once with the three originals, after the words
  - the second file cannot be read: it stays with its message and no *Try again*; the batch has the other two
  - saving fails, `retry`: the file is not read again; words fail, `retry`: nothing is saved again, one request for the words; both ask afterwards with the scenes of the item
  - all fail: `batch` null. `addSound` keeps its scenes. `findWords`; `chooseScenes` sends nothing
  - while a batch is there every start does nothing; after `endBatch` it works; `hide`
  - 21 files: none is taken; no files: nothing happens
  - unmount while the first of two is saved: no further request
- Acceptance: `story src/lib/__tests__/limiter.test.ts src/components/create/__tests__/voice-api-recordings.test.ts src/components/create/__tests__/use-adding.test.ts`
- Parallel: yes (beside SN3.3 and SN3.5, after SN3.2)

### [x] SN3.8 Recordings of the open storyboard
- Files:
  - create `create/use-originals.ts` (`{ originals, keep(list), retry(recordingId) }`, one at a time, then `refresh()`), `create/use-recordings.ts` (section 3)
  - `create/use-story-voice.ts` (change): `refresh`, `changeScenes`; `copyScene` uses `changeScenes`; `tests/voice-state.ts` follows
  - `create/StudioWorkspace.tsx` (change): calls the hook; `onClose` and `onEdition` ask while `hasUnsaved`
- Tests: `tests/use-recordings.test.ts`: a take becomes a recording with source, name, scenes and the original with its extension (`audio/webm;codecs=opus`, `audio/mp4`, an unknown type without original); originals go one after the other; one that fails: message, `retryOriginal` sends the same file, the recording stays; `hasUnsaved` for each reason of section 3 and false afterwards; the browser's question only then; `remove`: one DELETE, one read, its failure is `message`; unmount. `tests/use-story-voice.test.ts` (add): `refresh` never shows 'loading'; `changeScenes` sends, reads, and rejects with the sentence of a 409 after reading. `tests/storyboard-studio.test.ts` (add): with a take *All storyboards* asks; no: stays; yes: leaves; without one it does not ask
- Acceptance: `story src/components/create`
- Parallel: no

### [x] SN3.9 *Add files* and the list of recordings
- Files:
  - `create/use-voice-player.ts` (change): `useVoicePlayer(storyboardId)`, `toggle(key: string, scenes: readonly (readonly RecordingPart[])[])`, `target: string | null`; it no longer knows scenes. `create/VoiceSceneList.tsx` (change): gets the player as a prop; `create/VoicePanel.tsx` makes it and holds the `<audio>`
  - create `create/recording-words.ts` (texts of section 6, and `recordingUse(voice, scenes, recordingId)`: places of the scenes that play it, and of those that only keep it), `create/MyRecordings.tsx` (heading, *Add files* with a hidden `<input type="file" multiple accept="…">`, the privacy line, items, list), `create/AddingList.tsx`, `create/RecordingRow.tsx` (with `TopBarMenu isNarrow`)
  - `create/VoicePanel.tsx`, `create/ScenesStep.tsx`, `create/StudioStepBody.tsx`, `create/StudioWorkspace.tsx`: `recordings: RecordingsState` handed through; optional in `ScenesStep`, given together with `voice`
  - A batch with `recordingIds` is ended here at once; SN3.10 puts the question there
- Tests: `tests/recording-words.test.ts`: each text, one, two and three scenes, the three kinds of scenes in the question of *Delete*. `tests/my-recordings.test.ts` (state helper `tests/recordings-state.ts`): choosing two files hands both on, and the same file can be chosen again; each stage; *Try again* only when it can; *Hide* asks for a take; the list with numbers, use, length, the original's three lines; *Delete* asks, and does nothing after no; everything off during a batch but playing; no generated recording in the list; no list without own ones. `tests/voice-player.test.ts`: adapted to the new call; a recording plays from 0 to its end; a scene stops it
- Acceptance: `story src/components/create`
- Parallel: no

### [x] SN3.10 The question which scenes it voices
- Files: create `create/PlaceProposal.tsx` (props `{ scenes, view, batch, player, onUse: (changes: SceneVoiceChanges) => Promise<void>, onClose }`), `create/ProposalRow.tsx`; `create/recording-words.ts`; `create/MyRecordings.tsx`: shows it when `batch.recordingIds` is there and the view has the words of all of them that still exist
  - The proposal is worked out **once**, when the question opens; later reads of the voice do not start it again. Before that, *Comparing with the script…* is drawn
  - *Use* sends all ticked scenes in one change, then closes. A failure stays in the question, with its sentence
- Tests: `tests/place-proposal.test.ts`: rows, times, states, what is replaced; an own voice is not ticked; ticks change the button and what is sent; none ticked: off; *Not now* sends nothing; unused words open; not heard; nothing fits: choosing a scene gives its row, and *Use for 1 scene* sends the whole recording; two recordings that fit nothing: no select; a 409 shows its sentence and keeps the ticks; playing a row asks for its part only; a new `view` keeps ticks and does not compare again. `tests/voice-recordings-flow.test.ts` (`StudioWorkspace` or `ScenesStep` with real hooks, `fakeApi` with a small store, `soundOfFile` mocked): two files for five scenes, the first over scenes 1 and 2, the second for scene 3; scene 4 has a generated voice, 5 none: question, *Use*, the scene list says *My voice* three times and scene 4 is as before; nothing was sent to PATCH before *Use*
- Acceptance: `story src/components/create/__tests__/place-proposal.test.ts src/components/create/__tests__/voice-recordings-flow.test.ts src/components/create/__tests__/my-recordings.test.ts`
- Parallel: no

### [x] SN3.11 Record in the app
- Files: create `create/RecordPage.tsx` (range, recorder, take), `create/RecorderBar.tsx` (*Stop*, time of 15:00, level, *30 seconds left* at the end), `create/TakeBar.tsx`, `create/ReadingText.tsx`, `create/record-range.ts` (pure: scenes offered, first range, scene ids and seconds of a range); `create/VoicePanel.tsx`: opens it, also when there is a take; `create/MyRecordings.tsx`: *Record*; `create/voice-words.ts` (`voiceLinkWords(rows, hasTake)`), `create/ScenesStep.tsx`
  - `useRecorder(onRecorded, MAX_RECORDING_SECONDS, { keepsOnLeave: true })`; `setRecording` while its state is not 'idle'. The scenes of a take are those of the moment *Record* was pressed; while it records the range cannot be changed. An old take stays until the new one is there
  - A range longer than 15 minutes: *A recording ends at 15 minutes. Choose fewer scenes.* It is a hint, not a lock
- Tests: `tests/record-range.test.ts`: first range with no, some and all own voices; scenes without words; to before from: both become the same scene. `tests/record-page.test.ts` (`voice/recording` mocked as in the lab's tests): the words of the range by scene and segment, before and while recording; asking with *Cancel*; refused, missing, busy: the message, and *Record* again; the take can be heard; *Use* hands sound and scenes on, once; silent: off with its sentence; *Record again*; *Throw away*; stopped at the limit: the sentence; *Back* and unmount while recording keep the take, the link says so and the page opens with it; a playing sound is paused
- Acceptance: `story src/components/create/__tests__/record-range.test.ts src/components/create/__tests__/record-page.test.ts src/components/create/__tests__/voice-panel.test.ts src/components/create/__tests__/scenes-step.test.ts src/components/create/__tests__/voice-words.test.ts`
- Parallel: no

### [x] SN3.12 Generated or my voice, per scene
- Files: `lib/voice-needs.ts` (change): `SceneVoiceRow.kept: 'generated' | 'own' | null` (the kind the scene has and does not use). Create `create/SceneVoiceMenu.tsx` (section 6); `create/VoiceSceneRow.tsx`, `create/VoiceSceneList.tsx`, `create/VoicePanel.tsx`: the menu, `voice.changeScenes`, *Record* opens the page with that scene; a failure stands above the list
  - *Use the generated voice* `{ use: 'generated' }`, *Use my voice* `{ use: 'own' }`, *Remove my voice* `{ own: null }`. A scene without words and without a voice has no menu
- Tests: `lib/__tests__/voice-needs.test.ts` (add): `kept`. `tests/scene-voice-menu.test.ts`: which entries for: no voice, generated, own, both with either in use, no words with an own voice; what each one sends; *Record again*; a failed change shows its sentence; after the switch to a generated voice made from other words the row says *Voice out of date*, and *Generate voice for 1 scene* is offered
- Acceptance: `story src/components/create/__tests__/scene-voice-menu.test.ts src/components/create/__tests__/voice-panel.test.ts src/lib/__tests__/voice-needs.test.ts`
- Parallel: no

### [x] SN3.13 *4 words differ*
- Files: `lib/story-voice.ts` (change): `saidWords(view: VoiceView, sceneId: string): SpokenWord[]` (the words of the parts in use, joined), used by `sceneVoiceState`. Create `create/WordDifferences.tsx`. `create/VoiceSceneRow.tsx`: for 'differs' the state is a button (`aria-expanded`) that opens it under the row, one at a time. `create/VoicePanel.tsx`: new prop `onSpeech: (sceneId: string, speech: string) => void`; `create/ScenesStep.tsx` gives it with `updateScene`
  - It shows the script with what differs: words of the script struck through (`<del>`), recorded ones underlined (`<ins>`), under the line *Struck through: only in the script. Underlined: only in the recording.*
  - *Use the recorded words* (writes `withRecordedWords` into the scene: **the only place where a recording changes the script**), *Record again*, and *Or leave it as it is: the scene plays the recording.*
  - Above `SCENE_LIMITS.speech` characters the first button is off: *The recorded words are too long for one scene.*
- Tests: `tests/word-differences.test.ts`: the pieces; opening sends and changes nothing; *Use* changes the speech of that scene only, line breaks and equal words stay, and the row says *My voice*; *Record again* opens the page with that scene; another row closes the first; too long. `lib/__tests__/story-voice.test.ts` (add): `saidWords` over two recordings, without a voice, without words
- Acceptance: `story src/components/create/__tests__/word-differences.test.ts src/components/create/__tests__/scenes-step.test.ts src/lib/__tests__/story-voice.test.ts`
- Parallel: no

### [x] SN3.14 Docs
- Files, docs only:
  - `docs/product-modules/story/studio-voice.md`: US-SN-102 `InProgress` (SN3.15 closes it); a section *My recordings* (recording, files and their formats, the question, what is replaced and what is kept, the switch, words that differ, what happens when the page is closed); in *How it is kept* that the microphone's own file is kept too and that a file above 4 GB leaves only its sound; in *Notes* the licence of Mediabunny and that only the sound is sent
  - `docs/product-modules/story/storyboard-studio.md`, Step 2: *Voice* also records and takes files
  - root `AGENTS.md`, Feature map, row *Story voice in the studio*: P3, its code and tests; `packages/story-core/AGENTS.md`: `compareWords`, `withRecordedWords`
- Acceptance: links resolve; the texts are those of the page
- Parallel: no

### [x] SN3.15 The whole way in the browser
**Paid: the words of two short recordings, about $0.01.** No drawing model. Test files: the folder of the trial that the lead names (`a.mp4`, `b-hevc.mov`, `c-pcm.mov`, `d.webm`, `e.m4a`, `f.mp3`, `g-late.mp4`, `h-long.mp4` with 994 MB, `gen-<n>.wav` with the words in `gen-<n>.json`). Never copied into the repository.

1. Preparation, with a throwaway script in the scratchpad (as in SN2.15): a storyboard with five scenes and a storyboard version of it. Scenes 1 and 2 say what is said in `a.mp4` (all files from `a` to `g` hold the sound of `apps/story/scripts/uc-voice-001.voice.wav` in the main checkout; its words are in the `.voice.json` beside it), with one other word in scene 2; scenes 3, 4 and 5 say `gen-1`, `gen-2`, `gen-3`. Scene 5 has a generated voice (`addRecording`, `saveRecordingWords`, `changeVoice` with `gen-3.wav`), and `gen-2.wav` is there twice as an own recording with its words that no scene uses.
2. **Files without paying**: start the app with `STORY_ENV_FILE` naming an empty file, so that there is no key (first see that the worktree has no `apps/story/.env.local` and the shell no `GEMINI_API_KEY`). Not beside a running `story-3011`: both would write the same `.next`. Add all eight files at once, and a `.txt`:
   - each goes through reading and saving with its own line; every sound that was saved fails with the sentence about the key; the text file is refused
   - in `voice/`: a WAV per file, the originals with the size of the files, in `voice.json` 'video-file' and 'sound-file' as they are, about 0.5 s offset for `g-late.mp4` and 0 for `a.mp4`
   - memory of the browser and of the server while `h-long.mp4` is read and kept; the page answers meanwhile; then again with a page closed in the middle of keeping it: the browser asks, no draft is left, the row says *Only the sound is kept.*
   - Delete the eight recordings again: their files are gone
3. Normal start (`story-3011`), **paid**: add `a.mp4`. The question ticks scenes 1 and 2, scene 2 with *1 word differs*; hear both rows; *Use for 2 scenes*. Nothing was in `voice.json` for scenes before.
4. **Paid**: record scene 3. Chrome with `--use-fake-device-for-media-stream --use-fake-ui-for-media-stream --use-file-for-audio-capture=<gen-1.wav>` (started with `puppeteer-core`, as in the trial). While it records open another scene: the take is kept. Then *Use this recording*, and in `voice/` `rN.original.webm` is there.
5. *Choose scenes* for the first recording of `gen-2.wav`: scene 4, without a request to Google. Now three own recordings voice four scenes, and scene 5 has its generated voice.
6. Scene 2: open the differences, *Use the recorded words*: the script has the word, the line breaks are as before, the state is *My voice*.
7. Give scene 4 a generated part by the script, switch to it and back. *Remove my voice* from scene 4, then *Choose scenes* again. *Choose scenes* for the second recording of `gen-2.wav`: scene 4 with *Replaces my voice*, not ticked; *Not now*.
8. *Review*: the whole story plays with the own and the generated voice, captions on the words, no jump between scenes 1 and 2. While it plays, delete an unused recording in another tab: nothing jumps.
9. No microphone: Chrome without permission shows the message. Two tabs: delete a recording in one and use it in the other: the sentence, no broken page.
10. Typing in a scene whose own voice has 10 minutes of words (`long2.wav` with `long2.words.json`, brought in by the script): no wait per key. The question for that recording: note how long the page stands still.
11. Look at 1280 × 800 and at 800 px width; keyboard only through *Add files*, question, menu and recording page; no error in the console. The network list loads Mediabunny only after a file was chosen.

- Then: the storyboards of the check are deleted, the programs started for it stopped. What was found and what it cost goes under *Review*. US-SN-102 `Done` when all criteria hold
- Acceptance: the list above, `pnpm check` green, `pnpm --filter @visual-flow/story build` passes, `git status` clean of test data
- Parallel: no

## For P4

- The order of recordings: one more field in PATCH (`{ order: recordingIds }`), and dragging in the list. Nothing reads the order before that.
- *Start from recordings* can use `useRecordings`, `AddingList` and `RecordingRow`; a batch there leads to the transcript page and not to the question.
- `assignRecordings` counts the last of two equal takes, in the order given. Here that is the order in which files were added.

## Risks and edge cases

| Risk | Handling |
|---|---|
| Files straight from a phone or camera were never tried | Clear messages, and the sound alone as the way out. The product owner's own test |
| A bundler takes Mediabunny into the page's first load, or stumbles over its Node file | It is imported in one place with `import()`; SN3.15 looks at the network list and builds |
| A file that was cut off is read as far as it goes, without an error | The length is in the list, and the words that are missing show in the question |
| Comparing 15 minutes with a long script stops the page for 1 to 4 s | Once per question, after *Comparing with the script…*. Measured in SN3.15; a worker only if it is too long |
| The answer to saving is lost and the author tries again | The recording is there twice, one of them *Not used*. It can be deleted |
| Google is asked, answers, and the app stops before the words are saved | That one is paid again. Cannot be seen from outside |
| The browser gives up waiting for the words, the server does not | *Try again* waits for the first request and finds its words |
| "Words differ" misses a word with one other letter, or counts numbers too high | As in P1: a hint. The comparison shows what it means |
| *Use the recorded words* takes over a misheard word | The words are seen before the click; the text can be edited as always |
| Another variant is opened while files are added | The page asks. What was sent is kept, what was not is not |
| The sound of another program is recorded with the voice | Only sounds of this page are paused |

## Deviations from the master plan

For the lead to confirm.

1. **The order of recordings moves to P4.** In P3 it would change nothing that can be seen or heard: the story follows the scenes.
2. **The button is called *Add files*.** Which kinds is said below it.
3. **The list has only the author's own recordings.** P2 expected generated leftovers in it. They belong to scenes, are replaced by themselves, and cannot come near 200 in normal use.
4. **"Words differ" stands with the scene, not with the recording**: a recording can voice several.
5. **No renaming.** Number, name of the file and scenes tell recordings apart.
6. **The microphone's own recording is kept** beside the 16 kHz sound, about 1 MB per minute.
7. **A file above 4 GB is not refused**: its sound is used, the file is not kept.
8. **No routes are added.** Two of P1 are used for the first time (`original`, DELETE).

## Questions for the product owner

They change what is seen. The steps are written for the recommendation.

1. **A file covers a scene that already has your own voice. Is the scene ticked in the question?** A: no, you tick it yourself. B: yes. **Recommended: A**; a scene you chose to record again is ticked.
2. **After *Stop*, is a recording sent at once?** A: you hear it first and press *Use this recording*. B: it is saved and sent at once. **Recommended: A**; a slip costs nothing and does not fill the list.
3. ***Use the recorded words* changes your text. Is seeing the differences before the click enough?** A: yes. B: also an *Undo* until you leave the panel. **Recommended: A.**

**Change to SN3.8 and SN3.11 (lead, after SN3.3): the recorder lives in the workspace.** `useRecordings` calls `useRecorder`, and `RecordPage` only shows and steers it. When the page goes away while recording, it calls *stop*: the hook is still there, converts the sound and hands on the take. So

- `hasUnsaved` is true from *Record* until the take is used, thrown away or has failed; a failed conversion is a message that is still there when the author comes back;
- the scenes chosen at *Record* are kept beside the take, in the workspace;
- *Record* is off while a take is converted or waits, so a late take never replaces a newer one;
- `keepsOnLeave` stays for the case that the workspace itself goes away inside the app. If nothing needs it then, SN3.8 removes it.

## Review
<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

**Browser check, first part (2026-12-24, before SN3.11):** a real M4A of 48 s (about $0.003): read, saved and its words found in about 4 s; the question ticks scenes 1 and 2, scene 2 with *1 word differs*, and names 55 words that fit no scene; after *Use for 2 scenes* the scenes say *My voice* and *1 word differs*, and *Review* plays both parts without a jump, sound and time line together, the word marked in the captions. *Choose scenes* for a recording with words: scene 4, no request. A talk of 9:58 with 1,630 words over 10 scenes: the page stands still for 0.24 s once, all ten *Fits*.

**Browser check, second part (2026-12-24, after SN3.14; gate green: 13,536 tests).** Paid: three short requests, under $0.01.

| Check | Result |
|---|---|
| Eight files at once (MP4, HEVC MOV, PCM MOV, WebM, M4A, MP3, late sound, 994 MB) and a text file; words blocked, so nothing was paid | All read and saved, each with its own line; the text file refused with its sentence. 994 MB: read in 4 s, stored whole in the background 10 s after it was chosen; the page uses about 40 MB |
| Late sound | `videoOffsetSeconds` 0.479, the others 0 |
| Without a key | The recording and its original are kept, the row says *Words not known yet*, *Find the words* in its menu |
| Record scene 3 from its menu (page fed with a sound file as microphone) | The text of the scene, *Stop*, listen, *Use this recording*, *Fits*, *My voice*; `r16.original.webm` kept |
| Leave while recording | *Voice · recording not saved*; the take waits on the page |
| A beep instead of speech | *No speech*, and the question with *Use the whole recording for* |
| *Use the recorded words* | The word and the line break as they should be; the scene says *My voice* |

Not checked: a real microphone, files straight from a phone or camera. Chrome's fake microphone only plays its beep here, so the stream was made in the page. A dev server in a worktree loses the shared key when a new route is added while it runs (Next.js reads its environment again): restart it.

**Round 1 (2026-12-24, SN3.1 to SN3.14):** 1 blocking, 9 nits, 1 plan note. Decisions of the lead for SN3.fix:

| Finding | Decision |
|---|---|
| 1, blocking: *Record again* drops the waiting take before there is a new one; a busy microphone, *Cancel* or a failed conversion loses it | The old take stays until the new one is handed over, and shows again after each of these |
| 2 A deleted recording goes on sounding | *Delete* stops the player when what it plays names the recording |
| 3 *Leave anyway?* comes after a variant is created or archived | Asked before |
| 4 Moving a scene can empty the range | The smaller and the larger place; while recording, the recorded scenes by id |
| 5 Functions over 50 lines | Split |
| 6 Words that stand in two scenes go to the later one | With equal fit, a scene without an own voice, then the first |
| 7 Two halves of a scene join only in script order | Joined in line order, whatever the order of the files |
| 8 The page stands still for a long proposal (0.6 s for 2,250 words, 5 s for 9,000, after SN6.1) | A turn for the page between recordings |
| 9, 10 Status, feature map | Corrected |
| 11, plan note: a recording whose conversion fails is lost | The browser's file is kept, with *Try again* and *Save the file* |

**Fixed** in 020c23ce and d842eea6 (three files stand in a66b9476).

**Round 2 (2026-12-24, the fixes only):** 2 blocking, 2 nits, 1 plan note. Decisions of the lead for the second SN3.fix:

| Finding | Decision |
|---|---|
| 1, blocking: files move to a scene with similar words (another country, another number); also slow with many scenes of one length | A run moves only between scenes with the same words |
| 2, blocking: *Record again* replaces a good take with a silent one, one second after a disconnect, or a press by mistake | The earlier take stays beside the new one until the author uses or throws away one of them |
| 3 A kept file is lost when the next recording fails too | Kept the same way |
| 4 Tests miss parallel sentences | Added |
| 5 An error of the browser's recorder drops everything so far | What was handed over before the error is kept, when the browser still gives it |

**Round 3 (2026-12-24, the second fixes only):** 1 blocking, 6 nits. The skill asks the product owner after two rounds; the owner's rule is to take the lead's recommendations without asking. Decisions for the third SN3.fix:

| Finding | Decision |
|---|---|
| 1, blocking: a second *Record again*, or *Try again* on a kept file, silently drops the take that is not shown | With two takes, the author throws one away first; the page says so. Nothing is dropped without a press |
| 2 One "um" splits a file between two parallel scenes | Fixed when no other result of the matching changes |
| 3, 4 Script lab: a fragment after an error replaces a good take; files pile up | Fixed |
| 5, 6 The same sentence in three scenes read twice; two files for two scenes with the same words | Fixed |
| 7 Holding Enter on *Throw away* drops both | Fixed |

**Fixed** in d4b68633 and 9b18459a. The "um" is kept although equal scores can now fall the other way: in 3,000 random stories per row with parallel lines and 5 to 30% altered words, 174 were better and 30 worse; unrelated lines are the same up to 15%.

**Round 4 (2026-12-24, d4b68633 and 882d962a):** no blocking finding, 5 nits. Fixed: *Use this recording* dropped a take of other scenes; the Script lab kept a silent take instead of a good new one; the words after *Save the file*. Left, both rare: after a failed *Try again* on one of two files the page can show the scenes of the other until *Record again* is pressed; after a reload while *Make scenes* is being saved, a recording the author ticked by hand can be offered once more.
