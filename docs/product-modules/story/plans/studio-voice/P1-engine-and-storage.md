# P1: Engine and storage

Master plan: [master-plan.md](./master-plan.md) · Status: done

## Context

Everything the pages of P2 to P4 stand on, without a page of its own:

- In the engine: joining the parts of scenes into one transcript, giving the words of recordings to scenes, counting the words that differ.
- In the app: the voice document of a storyboard with its files and routes, the joined sound, and which parts a version plays.
- The recorder moves out of `components/lab/`, and a recording may be 15 minutes long outside the lab.

Read before a step: [ADR-018](../../../../technical-architecture/adr-018-recordings-and-scene-parts.md), [ADR-005](../../../../technical-architecture/adr-005-voice-drives-the-story.md), root `AGENTS.md`, for engine steps also `packages/story-core/AGENTS.md`.

What P0 settled: a voice is generated per scene; 15 minutes are transcribed as one WAV in one request; every recording is transcribed by itself, never the joined sound; a video's late start has to be kept.

What does not change: the stored form of the storyboard and its autosave, the lab and its files, `matchVoice`, `alignWords`, and every request to a drawing model.

No step calls a paid service. Tests replace the service, as the existing ones do.

**Commands.** `core <file>` stands for `pnpm --filter @visual-flow/story-core exec vitest run src/__tests__/<file>`, `story <file>` for `pnpm --filter @visual-flow/story exec vitest run <file>` (paths from `apps/story/`), run in `C:\EMK-Dev\VisualStory-studio-voice`. Each step also runs the `typecheck` of the package it touches (`pnpm --filter <package> typecheck`). `pnpm check` runs once, in SN1.15.

## Design

### Engine: parts (`packages/story-core/src/voice/parts.ts`)

```ts
/** A piece of a recording. Times are those of the recording. */
export interface RecordingPart { recordingId: string; fromSeconds: number; toSeconds: number }

/** Silence between two parts that do not follow each other in one recording. */
export const JOIN_PAUSE_SECONDS = 0.5;

/** `silentSeconds`: how long the scene lasts when it has no parts. */
export interface JoinScene { parts: readonly RecordingPart[]; silentSeconds: number }

/** A stretch of a recording and where it starts in the joined sound. */
export interface JoinedRun extends RecordingPart { startSeconds: number }

export interface JoinedVoice { transcript: Transcript; runs: JoinedRun[] }

export function joinVoice(scenes: readonly JoinScene[], transcripts: Readonly<Record<string, Transcript>>): JoinedVoice;
export function wordsOfPart(transcript: Transcript, part: RecordingPart): SpokenWord[];
export function cutBefore(transcript: Transcript, index: number): number;
```

Rules:

- **A word belongs to the part that holds its middle**: `from <= middle < to`; a part that ends at or after the end of the recording also takes a word whose middle is there. So a word on a cut is in exactly one of two neighbouring parts. `wordsOfPart` answers the words with the recording's times, unchanged.
- **Neighbours are one run.** A part goes on with the run before it when it is of the same recording and starts within 0.001 s of its end, also across two scenes. Nothing is added between them, and a word on their border is not clipped.
- **Before any other part that follows a part there is `JOIN_PAUSE_SECONDS`.** None at the start, and none beside the silence of a scene.
- A scene without parts adds `silentSeconds` of silence and ends the run.
- Parts that are not longer than 0 count as not there.
- A word in the joined transcript: `run.startSeconds + (time - run.fromSeconds)`, with the word's times first clipped to the run. The end of a run is `run.startSeconds + (run.toSeconds - run.fromSeconds)`. With this order of the sums one run from 0 gives exactly the times of the recording.
- `transcript.durationSeconds` is the end of the last run or silence.
- A recording without a transcript gives sound and no words. No error.
- `cutBefore(transcript, index)`: where a recording is cut before word `index`: the middle of the pause before it. 0 for index 0 or less, the length of the sound for an index past the last word. A recording is divided by giving the same cut to the end of one part and the start of the next.

### Engine: words to scenes (`voice/assign.ts`)

```ts
/** `lines`: the speech segments of the scene, in order; [] for a scene without words. */
export interface SceneLines { sceneId: string; lines: readonly string[] }
export interface RecordedWords { recordingId: string; transcript: Transcript }
/** Words no scene got. `text`: the words, with spaces between them. */
export interface UnusedPart extends RecordingPart { text: string }
export interface VoiceAssignment {
  /** Only scenes that got a part, in script order. */
  scenes: { sceneId: string; parts: RecordingPart[] }[];
  unused: UnusedPart[];
}
export function assignRecordings(scenes: readonly SceneLines[], recordings: readonly RecordedWords[]): VoiceAssignment;
```

A proposal only: nothing is stored. The caller chooses the scenes (*Record again* gives one).

**1. Each recording alone** is aligned with the lines of all scenes (`alignWords`), so recordings may come in any order and may cover any run of scenes.

- *Heard words* of a scene: the sum of `alignment.lines[k].words.length` over its lines. A scene is **voiced** when its heard words are at least `MISSING_SHARE` of its words (`lineWords`). The words of a scene that is not voiced count as in no scene.
- *Loose words*: words in no scene, at least one of them not only a sound like "um" (`wordUnits([text])` has a unit that is not `isFiller`).

**2. Cuts.** Between two voiced scenes A and B that follow each other in this recording:

| | Cut |
|---|---|
| A scene with words lies between them in the script, and there are loose words between them in the sound | Two cuts: after A's last word and before B's first one. What lies between is unused: probably the skipped scene in other words |
| Else | One cut in the longest pause between A's last and B's first word; the first of equal ones. Loose words stay with the scene on their side |

The start and the end of the recording follow the same table: a scene with words before the first voiced one (after the last) and loose words there: they are unused. Else the part starts at 0 (ends with the sound). All cuts are `cutBefore`.

**3. Several recordings**, in the order given. A scene's second take:

- goes on with the scene when its first heard line comes after the last heard line so far: its part is added;
- else replaces what is there when it has at least as many heard words: of two equal takes the later counts, as in `alignWords`;
- else is not taken.

What loses is listed in `unused`. A recording without any voiced scene is unused as a whole, when it has loose words.

### Engine: words that differ (`voice/word-differences.ts`)

```ts
/** How many words must be changed, added or left out to get from the script to what was said. */
export function wordDifferences(lines: readonly string[], said: readonly SpokenWord[]): number;
```

The smallest number of changes (edit distance, each costs 1) between the word units of the lines (units line by line) and those of what was said (one list; a pause over `NUMBER_PAUSE_SECONDS` between two words ends a number). Units that are fillers count on neither side. `alignWords` cannot be asked instead: it takes up to three unknown words for misheard ones.

Two units are the same word by a new export of `align.ts`, beside `isSimilar`; `score` stays as it is:

```ts
/** Numbers by their value ("26", "twenty six"); other words equal, or as similar as a transcription can make them. */
export function isSameWord(a: WordUnit, b: WordUnit): boolean;
```

`NUMBER_PAUSE_SECONDS` of `align.ts` is exported too.

### App: the voice document (`apps/story/src/lib/story-voice.ts`, client-safe)

```ts
export const VOICE_SCHEMA = 1;
export const RECORDING_ID = /^r[1-9][0-9]{0,4}$/;
export const MAX_RECORDINGS = 200;
export const MAX_SCENE_PARTS = 50;
export const RECORDING_NAME_LIMIT = 200;
export const FILE_SOURCES = ['microphone', 'sound-file', 'video-file'] as const;   // an author's own
export const ORIGINAL_EXTENSIONS = ['mp4', 'm4v', 'mov', 'webm', 'mkv', 'm4a', 'mp3', 'wav', 'ogg', 'opus', 'aac', 'flac'] as const;
export type OriginalExtension = (typeof ORIGINAL_EXTENSIONS)[number];

export interface Recording {
  id: string;
  source: 'generated' | (typeof FILE_SOURCES)[number];
  name: string;
  durationSeconds: number;
  /** Only and always for 'generated': what was read, and who reads. */
  spokenText?: string;
  voiceName?: string;
  /** Only for 'video-file': seconds from its first picture to its first sound; add it to a time of the recording to get the time in the video. */
  videoOffsetSeconds?: number;
  /** `<id>.original.<extension>`; left out while there is none. */
  originalFile?: string;
}
export interface SceneVoice { generated?: RecordingPart[]; own?: RecordingPart[]; use: 'generated' | 'own' }
export interface StoryVoice {
  schema: typeof VOICE_SCHEMA;
  /** In the author's order. */
  recordings: Recording[];
  /** How many were ever made: the next id is one higher, so no id comes back after a deletion. */
  recordingsMade: number;
  scenes: Record<string, SceneVoice>;
}
/** `transcripts`: by recording id, only of recordings that are transcribed. */
export interface VoiceView { voice: StoryVoice; transcripts: Record<string, Transcript> }
/** Left out: stays. Null or []: none. */
export interface SceneVoiceChange { generated?: RecordingPart[] | null; own?: RecordingPart[] | null; use?: SceneVoice['use'] }
export type SceneVoiceChanges = Record<string, SceneVoiceChange>;

export const EMPTY_VOICE: StoryVoice;
export const storyVoiceSchema: z.ZodType<StoryVoice>;
export const sceneVoiceChangesSchema: z.ZodType<SceneVoiceChanges>;
export const ownRecordingSchema: z.ZodType<OwnRecording>;      // the body of an upload
export type OwnRecording = Pick<Recording, 'name' | 'videoOffsetSeconds'> & { source: (typeof FILE_SOURCES)[number] };
export type NewRecording = Omit<Recording, 'id' | 'durationSeconds' | 'originalFile'>;

export function partsInUse(voice: StoryVoice, sceneId: string): RecordingPart[];
export function withSceneChanges(voice: StoryVoice, changes: SceneVoiceChanges): StoryVoice;
export function withoutRecording(voice: StoryVoice, recordingId: string): StoryVoice;

export type SceneVoiceState =
  | { kind: 'none' }
  | { kind: 'fits' }
  | { kind: 'out-of-date' }              // generated from other words
  | { kind: 'not-transcribed' }          // own, words not known yet
  | { kind: 'differs'; words: number };  // own
export function sceneVoiceState(view: VoiceView, sceneId: string, lines: readonly string[]): SceneVoiceState;
```

- `storyVoiceSchema` (strict objects) also refuses: recording ids twice; `recordingsMade` below the highest id; a part of an unknown recording, with `from >= to`, or ending more than 0.01 s after its recording; `generated` parts of an own recording and `own` parts of a generated one; `use` of a kind without parts; `spokenText` or `voiceName` missing on 'generated' or present elsewhere; `videoOffsetSeconds` on anything but a 'video-file' (it may be negative; at most 900 in size); an `originalFile` that is not named after its id with an allowed extension. Scene ids by `SCENE_ID`; `spokenText` up to `SCENE_LIMITS.speech` characters. Look ids up with `Object.hasOwn`.
- `sceneVoiceChangesSchema`: 1 to `SCENE_LIMITS.scenes` scenes, up to `MAX_SCENE_PARTS` parts per kind.
- **`withSceneChanges`**: after a change, `use` is the one given, else the one before, else the kind that has parts; when the used kind has no parts it is the other one; a scene without any parts is left out. **A generated recording that a scene used before the change and none uses after it is taken out**: it was replaced. Own recordings always stay.
- **`withoutRecording`** also takes its parts out of all scenes, by the same rules for `use`. An unknown id answers the same object.
- `scenes` may hold ids that the script no longer has: older versions play them, and an undone deletion finds its voice again.
- **State.** Generated: `hasSameWords` of the `spokenText` of its recordings (each once, in the order of the parts, joined with a space) and of the lines, else 'out-of-date'. Not through the transcript, so that a misheard word never says so. Own: `wordDifferences` over the words of all its parts (`wordsOfPart`), 0 is 'fits'.
- Moving a scene needs no change. Duplicating one: the page sends the parts of the original for the new id. Deleting one: no change.

### App: files

```
apps/story/storyboards/<id>/voice/
  voice.json                 StoryVoice
  r1.wav                     16 kHz, mono, 16 bit
  r1.words.json              { service: string, transcript: Transcript }
  r1.original.mov            as it came, when the author gave a file
```

`apps/story/src/lib/server/story-voices.ts`:

```ts
export type VoiceWrite<T> = { kind: 'ok'; value: T } | { kind: 'missing' } | { kind: 'invalid' } | { kind: 'full' };
export interface RecordingWordsFile { service: string; transcript: Transcript }

export function readVoice(id: string): Promise<StoryVoice | null>;
export function readVoiceView(id: string): Promise<VoiceView | null>;
export function changeVoice(id: string, change: (voice: StoryVoice) => StoryVoice): Promise<VoiceWrite<StoryVoice>>;
export function addRecording(id: string, recording: NewRecording, sound: Uint8Array): Promise<VoiceWrite<{ voice: StoryVoice; recordingId: string }>>;
export function readRecordingSound(id: string, recordingId: string): Promise<Uint8Array | null>;
export function readRecordingWords(id: string, recordingId: string): Promise<RecordingWordsFile | null>;
export function saveRecordingWords(id: string, recordingId: string, words: RecordingWordsFile): Promise<boolean>;
export function saveOriginal(id: string, recordingId: string, extension: OriginalExtension, source: AsyncIterable<Uint8Array>, maxBytes?: number): Promise<VoiceWrite<StoryVoice> | { kind: 'too-large' }>;   // SN1.10
```

- **Path safety.** `storyboardFolder(id)` (new export of `storyboards.ts`): the folder, or null when the id does not match `STORYBOARD_ID` or there is no `storyboard.json`. `RECORDING_ID` is checked before a path is joined. File names are made from ids and the extension list, never from a name that was sent.
- `null` or 'missing': no such storyboard or recording. A storyboard without `voice.json` has `EMPTY_VOICE`. A `voice.json` that does not read or does not pass the schema **throws**; it is never taken for "no voice".
- **Queue**: all changes of one storyboard's voice run one after the other, in a queue of their own. A paid call never runs in it.
- **Order of writes.** Adding: the sound first, then `voice.json`. Removing: `voice.json` first, then the files. So a crash leaves at most a file nobody names. All writes go through `writeFileAtomic`.
- `changeVoice` parses the result with the schema: 'invalid' when it does not pass (for example a part of a recording deleted meanwhile), and nothing is written. The same object back: nothing is written. Files of recordings that are gone are removed; a file that cannot be removed is no error.
- `saveRecordingWords` checks in the queue that the recording is still there (false when not). A sound never changes and an id never comes back, so words cannot end up beside another sound.

### App: routes

All call `devOnly()` first, check the id (400), and answer `{ error }`. A thrown error gives 500 with a text that says nothing was changed. Under `/api/storyboards/[id]/voice`:

| Route | Body | Answer |
|---|---|---|
| GET `/` | – | `VoiceView` |
| PATCH `/` | `{ scenes: SceneVoiceChanges }` | `{ voice }`; 409 when 'invalid' |
| POST `/recordings` | form: `sound` (WAV), `recording` (JSON, `ownRecordingSchema`) | 201 `{ voice, recordingId }`; 413 too long; 409 when full |
| GET `/recordings/[recordingId]` | – | the WAV |
| DELETE `/recordings/[recordingId]` | – | `{ voice }`, also when it was gone already |
| POST `/recordings/[recordingId]/transcribe` | – | `{ transcript }`; the saved words when there are any, without asking the service again; 409 when the recording was deleted meanwhile |
| PUT `/recordings/[recordingId]/original?extension=mov` | the file itself | `{ voice }`; 413 above 4 GB |
| POST `/joined` | `{ runs: JoinedRun[], durationSeconds }` | the WAV of these runs |

There is no route for a generated voice: P2 adds it, with `addRecording`. The page joins the transcript with `joinVoice` and asks for the sound of the same runs, so the two always fit, and the same route plays a version, one scene or all scenes.

### App: which parts a version plays (`apps/story/src/lib/version-voice.ts`, client-safe)

```ts
/** The scenes of a version as `joinVoice` takes them, in its order; null when its scenes are not known. */
export function versionVoice(version: StoryboardVersion, project: Project, scenes: readonly StoryboardScene[], voice: StoryVoice): JoinScene[] | null;
```

- `scenesOfVersion(version, project)`; null gives null. One entry per id of `project.story.sceneIds`; a scene the version does not name is silent.
- The document's scene is `sceneId`. When that is null (an old version): the scene that `matchScenes(scenes, made, version.input.script.segments)` gives it, or none.
- `parts`: `partsInUse` of that scene, also when the script no longer has it.
- `silentSeconds`: on the timeline of `withoutVoice(project)`, from the end of the last hold of the scenes before to the end of this scene's last hold; 0 for a scene without a hold. So the moves into a scene count for it, and `matchVoice` finds as much room as without a voice.

## Steps

Steps of one group may run side by side: **A** SN1.1 → SN1.2 → SN1.3 (engine, one after the other: all change `index.ts`); **B** SN1.4, SN1.5, SN1.6, SN1.7 (app, disjoint). Then SN1.8 → SN1.9. Then **C** SN1.10 to SN1.14, disjoint. Last SN1.15.

### [x] SN1.1 Parts joined into one transcript
- Files: `packages/story-core/src/voice/parts.ts` (create): as designed; `packages/story-core/src/index.ts` (change): export `joinVoice`, `wordsOfPart`, `cutBefore`, `JOIN_PAUSE_SECONDS` and the types `RecordingPart`, `JoinScene`, `JoinedRun`, `JoinedVoice`
- Tests: `packages/story-core/src/__tests__/voice-parts.test.ts`:
  - `voice-clean-read` and `voice-pauses`, one part from 0 to the end, and the same cut at 10.51, 32.35 and 42.62 s (14.78, 47.28 and 60.35 s) into four scenes: `joinVoice` gives one run and a transcript that is `toEqual` the original, and `matchVoice` of the story `uc-voice-001` (`demo` in `__tests__/acceptance/demo-scripts.ts`) gives the same result
  - the same four pieces as four recordings that each start at 0: four runs; every beat starts as in the one sound, plus 0.5 s for each scene before it (`toBeCloseTo`, 6 digits)
  - scene 2 without parts and 28.1 s silence: two runs, no pause beside the silence, duration = all of it; lines 1, 2 and 9 to 12 are `found`, 3 to 8 `missing`; the beats of scene 2 start inside its silence
  - a word on a cut: in the part with its middle, clipped there; in neither of two parts that leave it out; whole when the parts are neighbours; its middle exactly on the cut: in the later part
  - a word without length at the very end of the recording stays
  - parts of one recording in reverse order, and the same part twice (a duplicated scene): a pause between them; neighbours that differ by 0.0005 s: one run
  - a scene with two parts of two recordings; a part of length 0; a recording without a transcript; no scenes: no words, 0 s; only silent scenes
  - every result passes `transcriptSchema`; the inputs are not changed
  - `cutBefore`: middle of a pause, index 0, index past the last word, a transcript without words
- Acceptance: `core voice-parts.test.ts`
- Parallel: yes

### [x] SN1.2 Words of recordings to scenes
- Files: `packages/story-core/src/voice/assign.ts` (create): as designed, functions under 50 lines; `index.ts` (change): export `assignRecordings` and its types
- Tests: `packages/story-core/src/__tests__/voice-assign.test.ts`. With `uc-voice-001`, its lines per scene from `storyLines` without the blank ones:
  - each of the two data sets as one recording: four parts, cut at the times of SN1.1, nothing unused
  - only the middle piece of the sound: scenes 2 and 3 get it from 0 to its end, scenes 1 and 4 nothing

  With four scenes of one line each, `Red apples grow here`, `Blue boats sail away`, `Green birds sing loudly`, `Yellow taxis wait outside`, half a second per word:
  - scenes 2 and 3 said, after "Okay then": "Okay then" is unused. After "Um": the part starts at 0, nothing unused
  - scene 2 in quite other words between 1 and 3: scene 2 gets nothing, those words are unused
  - an added sentence between 1 and 2, 0.2 s after 1 and 1 s before 2: it stays with 1
  - two recordings in the wrong order (3 and 4, then 1 and 2): every scene has its part
  - the same scene twice: the later recording counts, the first is unused; a later one with only half the words does not replace it
  - a scene of two lines, one per recording: two parts
  - nothing fits; a recording without words (not in `unused`); no scenes; a scene without words between or before others is no skipped scene; a small word that two scenes share does not voice a scene
  - no word is lost: every loose or assigned word lies in a part or in `unused` once
- Acceptance: `core voice-assign.test.ts`
- Parallel: no

### [x] SN1.3 Words that differ
- Files: `packages/story-core/src/voice/word-differences.ts` (create); `voice/align.ts` (change): export `isSameWord` and `NUMBER_PAUSE_SECONDS`, nothing else changes; `index.ts` (change): export `wordDifferences`
- Tests: `packages/story-core/src/__tests__/voice-word-differences.test.ts`:
  - the four scenes of `uc-voice-001`: `voice-clean-read` 0, 0, 0, 0 ("Analyse" is no difference), `voice-pauses` 0, 1, 0, 0 (one "then"; "um" does not count)
  - one word replaced, left out, added: 1 each; the words "it is twenty twenty six and do not stop" for `It's 2026 and don't stop`: 0; "forty percent" for `40%`: 0; six for `5`: 1
  - three words in a row replaced: 3 (where `alignWords` calls them misheard)
  - no script: the number of words said; nothing said: the number of words of the script; a dash alone counts nothing
- Acceptance: `core voice-word-differences.test.ts`, `core voice-align.test.ts`, `core voice-numbers.test.ts`
- Parallel: no

### [x] SN1.4 A recording may be longer than in the lab
- Files: `apps/story/src/lib/wav.ts` (change):
  - `MAX_RECORDING_SECONDS = 900`; `wavBytes(maxSeconds: number): number`, with `MAX_VOICE_BYTES = wavBytes(MAX_VOICE_SECONDS)`; `tooLongReason(maxSeconds: number): string`, "The recording is longer than 5 minutes." for 300
  - `readWav(bytes, sampleRate, maxSeconds = MAX_VOICE_SECONDS)`, `readVoiceWav(bytes, maxSeconds = MAX_VOICE_SECONDS)`
  - the comment at the top: 5 minutes in the lab, 15 for a recording of a storyboard

  `apps/story/src/lib/server/transcribe/index.ts` (change): `transcribeWav(bytes, maxSeconds = MAX_VOICE_SECONDS)`
- Tests: `apps/story/src/lib/__tests__/wav.test.ts` (add): 301 s refused by default and read with 900; 901 s refused with "The recording is longer than 15 minutes."; `MAX_VOICE_BYTES` is still 9,665,536. `lib/server/transcribe/__tests__/index.test.ts` (add): a sound of 301 s is sent with 900, and is `bad-sound` without
- Acceptance: `story src/lib/__tests__/wav.test.ts src/lib/server/transcribe src/app/api/voice src/app/api/transcribe src/lib/server/speak`; no existing expectation changed
- Parallel: yes

### [x] SN1.5 The recorder outside the lab
- Files: move with `git mv` to `apps/story/src/components/voice/`: `components/lab/recording.ts`, `components/lab/use-recorder.ts`; `components/lab/__tests__/recording.test.ts` to `components/voice/__tests__/`. Change:
  - `toVoiceSound(recording, maxSeconds = MAX_VOICE_SECONDS)`, `openRecording(onEnded, maxSeconds = MAX_VOICE_SECONDS)`, `useRecorder(onRecorded, maxSeconds = MAX_VOICE_SECONDS)`: the hook stops there and hands it on
  - imports in `components/lab/VoicePanel.tsx`, `VoiceViews.tsx`, and the imports and `vi.mock` paths of `components/lab/__tests__/script-lab-draft.test.ts` and `voice-panel-actions.test.ts`

  `voice-api.ts`, `use-saved-voice.ts` and the panels stay: they belong to the lab's one recording per story. All messages stay
- Tests: `components/voice/__tests__/recording.test.ts` (add): with a largest length of 2 s, 3 s of sound become 2 s
- Acceptance: `story src/components/voice src/components/lab`; `git grep "lab/recording\|lab/use-recorder" apps/story` finds nothing
- Parallel: yes

### [x] SN1.6 File and queue helpers of the stores
- Files: `apps/story/src/lib/server/files.ts` (create), moved out of `storyboards.ts` unchanged but for the type of the content: `hasCode`, `renameFile`, `writeFileAtomic(file: string, data: string | Uint8Array)`, `readText`, `jsonText`. `apps/story/src/lib/server/queue.ts` (create): `createQueue(key: string): <T>(id: string, change: () => Promise<T>) => Promise<T>`, the code of `inQueue` with the map on `globalThis[Symbol.for(key)]`. `lib/server/storyboards.ts` (change): imports them; `const inQueue = createQueue('visualstory.storyboard-queues')`, the same key as now. `scripts-store.ts` is not touched
- Tests: `apps/story/src/lib/server/__tests__/files.test.ts`: writes bytes and text, replaces a file, leaves no `.tmp`; `readText` of no file is null. `queue.test.ts`: changes of one id run one after the other, also after one that failed; those of two ids side by side; two queues of one key share their map, of two keys not
- Acceptance: `story src/lib/server/__tests__/files.test.ts src/lib/server/__tests__/queue.test.ts src/lib/server/__tests__/storyboards.test.ts src/lib/server/__tests__/storyboards-editions.test.ts`; the existing tests are unchanged
- Parallel: yes

### [x] SN1.7 One answer for failed speech services
- Files: `apps/story/src/lib/server/transcribe/failure.ts` (create): `transcribeFailure(error: unknown): NextResponse`; `lib/server/speak/failure.ts` (create): `speechFailure(error: unknown): NextResponse`; both with the `STATUS` table, words and `kind` of the routes as they are. `app/api/transcribe/route.ts`, `app/api/speak/route.ts` (change): use them, their own tables go
- Tests: none new; the route tests cover every kind. Where one is missing in `app/api/transcribe/__tests__/route.test.ts` or `app/api/speak/__tests__/route.test.ts`, add it
- Acceptance: `story src/app/api/transcribe src/app/api/speak`
- Parallel: yes

### [x] SN1.8 The voice document
- Files: `apps/story/src/lib/story-voice.ts` (create): as designed
- Tests: `apps/story/src/lib/__tests__/story-voice.test.ts`:
  - schema: a full example with a generated, a microphone and a video recording passes; one case for each thing it refuses; `EMPTY_VOICE` passes; a part ending 0.005 s after its recording passes
  - `withSceneChanges`: the first own parts of a scene are used; own parts beside generated ones leave `use` as it was; a new `use`; the used kind taken away changes to the other; the last kind taken away removes the scene; `[]` is as null; other scenes stay as they are; the input is not changed
  - a generated recording that is replaced goes; one that a duplicated scene still uses stays; an own one always stays; one that no scene used before the change stays
  - `withoutRecording`: its parts go from all scenes and both kinds, parts of others stay; unknown id: the same object
  - duplicate and delete: with `duplicateScene` and `removeScene` of `components/create/scene-list.ts` and the original's parts sent for the new id, both scenes have the parts; after the deletion of the original its entry is still there
  - `sceneVoiceState`: each kind; generated with another comma fits, with another word is out of date, although its transcript has a misheard word it fits; generated with two parts of two recordings; own over two recordings; no words in the script and an own part: 'differs' with the words said; a scene id like `constructor` is 'none'
- Acceptance: `story src/lib/__tests__/story-voice.test.ts`
- Parallel: no (needs SN1.1, SN1.3)

### [x] SN1.9 The files of a voice
- Files: `apps/story/src/lib/server/story-voices.ts` (create): all but `saveOriginal`; queue key `visualstory.storyboard-voice-queues`. `lib/server/storyboards.ts` (change): export `storyboardFolder(id: string): Promise<string | null>`
- Tests: `apps/story/src/lib/server/__tests__/story-voices.test.ts`, set up as `storyboards.test.ts` (temp folder as `cwd`):
  - no voice yet: `EMPTY_VOICE`, and nothing is written; bad ids (`../x`, `nul`, ''), a storyboard nobody made: null or 'missing' from every function; recording ids `../r1`, `r0`, `R1`
  - add: id r1, r2; WAV and document there, length worked out from the sound; delete r2 and add: r3
  - 'full' at `MAX_RECORDINGS`; two adds at once: both there with different ids
  - words: saved and in the view, only for recordings that have them; false for a deleted recording; a words file that does not read is left out of the view and counts as none
  - `changeVoice`: a part of an unknown recording is 'invalid' and the file stays; the same object: the file is not written; a recording that goes loses its files; the storyboard document is untouched, byte for byte, and `updateStoryboard` leaves the voice untouched
  - a damaged `voice.json`: reading, adding and changing throw, and the file stays
  - no `.tmp` is left
- Acceptance: `story src/lib/server/__tests__/story-voices.test.ts src/lib/server/__tests__/storyboards.test.ts`
- Parallel: no (needs SN1.4, SN1.6, SN1.8)
- Note: `addRecording` reads the length with `readVoiceWav(sound, MAX_RECORDING_SECONDS)`; a sound that does not read, or a document that does not pass the schema, is 'invalid'

### [x] SN1.10 The original file
- Files: `lib/server/story-voices.ts` (change): `saveOriginal`, `MAX_ORIGINAL_BYTES = 4 * 1024 ** 3`. The file is written piece by piece (`pipeline` of `node:stream/promises`) to `<name>.<uuid>.tmp` outside the queue; then in the queue: recording still there, rename, `originalFile` into the document; an original with another extension is removed. The draft goes in every case. `app/api/storyboards/[id]/voice/recordings/[recordingId]/original/route.ts` (create): PUT as designed, from `request.body`, never `formData()` or `arrayBuffer()`
- Tests: `lib/server/__tests__/story-voices-original.test.ts`: bytes arrive unchanged from several pieces; too large (with a small `maxBytes`); the source fails halfway: nothing changed, no `.tmp`; the recording is deleted during the upload: 'missing', no file left; mp4 after mov: one file; a generated recording is 'invalid'. `app/api/storyboards/__tests__/voice-original.test.ts` (store mocked): 404 outside development, 400 for ids, extension missing or `exe` or `../x`, no body, 404, 413, 409, 200
- Acceptance: `story src/lib/server/__tests__/story-voices-original.test.ts src/app/api/storyboards/__tests__/voice-original.test.ts`
- Parallel: yes (only this step of group C changes the store)

### [x] SN1.11 Routes of the voice
- Files (create, under `apps/story/src/app/api/storyboards/[id]/voice/`): `route.ts` (GET, PATCH), `recordings/route.ts` (POST), `recordings/[recordingId]/route.ts` (GET, DELETE). The upload checks as `app/api/voice/route.ts` does: `content-length` first, then the size of the file (`wavBytes(MAX_RECORDING_SECONDS)`), then `readVoiceWav` with 900 s
- Tests: `apps/story/src/app/api/storyboards/__tests__/voice.test.ts` (store mocked): every method 404 outside development with the store not asked; 400 for a bad storyboard or recording id, a body that is no JSON, no scenes, 41 scenes, an unknown field; 404; PATCH 409 when 'invalid'; POST: 201, 400 without a sound, for a sound that is no WAV and for the source `generated`, 413 for 901 s and by `content-length`, 409 when full, a video offset arrives, one on a microphone recording is refused; GET answers the WAV with its length; a store that throws gives 500 without the path in the text
- Acceptance: `story src/app/api/storyboards/__tests__/voice.test.ts`
- Parallel: yes

### [x] SN1.12 Transcribe a recording
- Files: `.../voice/recordings/[recordingId]/transcribe/route.ts` (create): saved words first; else `readRecordingSound`, `transcribeWav(sound, MAX_RECORDING_SECONDS)`, `saveRecordingWords`, `transcribeFailure`. The words are kept whole, also for a generated voice
- Tests: `apps/story/src/app/api/storyboards/__tests__/voice-transcribe.test.ts` (store and `transcribeWav` mocked): the words are saved with the service and answered; there already: the service is not asked; 404 without a recording; deleted meanwhile: 409; every `TranscribeError` kind keeps its status; 404 outside development; saving fails: 500
- Acceptance: `story src/app/api/storyboards/__tests__/voice-transcribe.test.ts`
- Parallel: yes

### [x] SN1.13 The joined sound
- Files: `apps/story/src/lib/server/joined-sound.ts` (create):
  - `MAX_JOINED_SECONDS = 3600`, `joinedSoundSchema` (`{ runs, durationSeconds }`: 1 to 2000 runs, ids by `RECORDING_ID`, `from < to`, no run ends more than 0.01 s after `durationSeconds`)
  - `joinSound(runs: readonly JoinedRun[], durationSeconds: number, soundOf: (recordingId: string) => Promise<Int16Array | null>): Promise<Uint8Array | null>`: silence of `Math.round(durationSeconds * VOICE_SAMPLE_RATE)` samples; each run's samples from `Math.round(from * rate)` to `Math.round(to * rate)` copied to `Math.round(start * rate)`, cut at both ends of the sounds. One recording after the other, each read once. Null when a sound is missing

  `.../voice/joined/route.ts` (create): POST; 400 for a bad body, 413 above `MAX_JOINED_SECONDS`, 404 for a missing recording
- Tests: `apps/story/src/lib/server/__tests__/joined-sound.test.ts`: one run over the whole recording gives the same samples; two halves of one recording as two runs side by side too; silence before, between and after; a run past the end of its recording gives silence there; each recording is asked for once; null. With `joinVoice` and a sound that has a different value in each word: the samples in the middle of every word of the joined transcript are those of that word. `apps/story/src/app/api/storyboards/__tests__/voice-joined.test.ts`: statuses, the content type and length
- Acceptance: `story src/lib/server/__tests__/joined-sound.test.ts src/app/api/storyboards/__tests__/voice-joined.test.ts`
- Parallel: yes

### [x] SN1.14 The parts a version plays
- Files: `apps/story/src/lib/version-voice.ts` (create): as designed
- Tests: `apps/story/src/lib/__tests__/version-voice.test.ts`, with versions built as in `lib/__tests__/version-scenes.test.ts` and a compiled story as project:
  - parts in the order of the version, although the script was reordered since; a scene deleted from the script still plays; a scene added since is not there; a duplicated scene plays its parts after those of the original
  - an old version (`scenes` left out, and `sceneId: null`) finds its scenes by their words; one that fits nothing is silent; scenes that cannot be worked out: null
  - the used kind only, before and after a switch
  - `silentSeconds` of all scenes add up to the length of the story without a voice, also when the project has a voice
  - the whole way: `versionVoice` → `joinVoice` → `matchVoice` gives the beat times of the one sound; after two scenes change places in script and version, every scene still has its own words
- Acceptance: `story src/lib/__tests__/version-voice.test.ts`
- Parallel: yes

### [x] SN1.15 Docs and proof
- Files, docs only:
  - `packages/story-core/AGENTS.md`: a row for `voice/parts.ts`, `voice/assign.ts`, `voice/word-differences.ts`
  - root `AGENTS.md`, Feature map: the row *Story voice in the studio* gets its code and tests and "P1 done"; in the row *Story voice* the paths `components/voice/recording.ts`, `use-recorder.ts` and the moved test
  - `docs/product-modules/story/studio-voice.md`: a section *How it is kept* (files, document, what a deletion does, that a replaced generated voice is deleted), the rules for giving words to scenes, the limits (15 minutes a recording, 200 recordings, 60 minutes to play, 4 GB a file). User stories stay `ToDo`: nothing can be seen yet
  - `docs/product-modules/story/voice.md`: where the recorder is now, if it names the path
- Tests: none new
- Acceptance: `pnpm check` green. Proof that requests to the drawing models are byte-identical: `story src/lib/server/__tests__/plain-requests.test.ts` passes and `git diff origin/dev --stat -- "apps/story/src/lib/server/__tests__/__snapshots__"` is empty. By hand, without a paid call: in the Script lab open a story that has a recording, play it with *With voice*, record 5 seconds and throw them away
- Parallel: no

## Risks and edge cases

| Risk | Handling |
|---|---|
| A misread script: "words differ" counts wrongly for numbers said in a row ("three, two, one" transcribed without commas is one number) and misses a word with one other letter ("cats", "bats") | Accepted: it is a hint, and nothing is changed by it. Generated voices are not judged by their transcript |
| The words of a silent scene can be found in the voice of a neighbour that says the same | As in the lab with a skipped line; the aligner prefers whole runs of words. Looked at in P2 with real stories |
| `matchVoice` fills a table of script words × spoken words: about 200 MB of memory for 5,000 words, over half an hour of speech | Far above a normal story; P6 measures the longest one tried |
| A joined sound of 60 minutes is 115 MB in the browser | A local app; the limit is said in the docs |
| Two tabs: one replaces a voice while the other sends old parts | Changes are per scene and kind; parts of a recording that is gone are refused with 409, and the page reads again |
| A file is held by a player or a virus scanner | `renameFile` tries again; a file that cannot be removed stays, unnamed |
| A route is given a copy of its own of a module | The queues are on `globalThis`, as now |

## For the next phases

- **P2**: the route for a generated voice (`speakText`, `addRecording` with `spokenText` = the spoken words of the scene, words, scene change) and its queue for refusals (429). A repeat at the end is not cut out of the recording: the part ends at `endWithScript(…)?.transcript.durationSeconds`, and `endWithScript` gives null when there is nothing to cut. A scene over 360 words becomes several recordings, one part each. The fetches of the page, sending the parts of a duplicated scene, *Play all* and one scene through `/joined`.
- **P3**: changing the order of recordings (one more field in PATCH), Mediabunny, the original of a microphone recording (`RecordedSound` has only the WAV), and the words "Open the lab at…" in `recording.ts`.
- **P4**: `scene-breaks.ts`; its cuts are `cutBefore`.

## Deviations from the master plan

Of form, for the lead to confirm; none changes what the author gets.

1. **Name**: a part is `RecordingPart`. `VoicePart` already is an exported type of `story-core` (a further segment of a beat).
2. **Document**: three fields more than in the master plan. `recordingsMade` (without it an id comes back after a deletion, and late words could end up beside another sound), `videoOffsetSeconds` (found in P0), `originalFile` (which extension the file has).
3. **No function that divides parts at a time.** The studio cannot split a scene, so nobody would call it. A recording is divided by `cutBefore`, used by the assignment and by P4.
4. **The joined sound is asked for by its runs, not by version.** One route plays a version, a scene or all, and transcript and sound cannot differ.
5. **Only the recorder moves out of `lab/`.** Speech and transcription were already in `lib/server/`; they get a length and a shared answer for failures.
6. **New behaviour**: a generated recording that was replaced and is used by no scene any more is deleted with its files. Otherwise each *Generate* would leave one in the list. An author's own recording is only deleted when the author says so.
7. **New limits**: 200 recordings per storyboard, 60 minutes for one joined sound, 4 GB per original file.

`scene-breaks.ts`, named with the engine code in the master plan, is part of P4.
8. **A silent scene's first picture** comes right after the last heard word, up to half a pause (0.25 s) before the silence starts: `matchVoice` places it so, and it stays unchanged. The test of SN1.1 expects 10.26 s, not 10.51 s.

## Review

**Round 1 (2026-12-24, a7c70ad5..53f0a972):** no blocking findings, 7 nits, all fixed in 8f6a2aaf (SN1.fix):

1. Two transcribe requests for one recording at once both pay: a queue per recording around read, ask and save.
2. "Words differ" compares times of two recordings where they meet: use the joined transcript.
3. A silent scene of 0 s removes the pause between two recordings.
4. `wordDifferences` takes 1.5 s for 2,000 words: remember compared pairs.
5. Files nobody names stay when a recording is deleted: delete everything that starts with `<id>.`.
6. The limit of 2 minutes for Google's answer did not grow with 15 minutes of sound.
7. Two routes have their own copy of the shared error answers.

Not checked by the reviewer: the manual test of the Script lab (SN1.15). It is done with the browser step of P2.

Left as it is: `fetch` gives up after 5 minutes without an answer, so a sound over about 12.5 minutes waits 5 minutes, not 6. The trial needed 12 s for 15 minutes.
