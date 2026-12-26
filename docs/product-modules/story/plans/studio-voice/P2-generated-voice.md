# P2: Generated voice, heard in Review

Master plan: [master-plan.md](./master-plan.md) · Status: done

## Context

After this phase the author presses *Generate voice* in *Script*, hears one scene or all of them, and *Review* plays the storyboard or animated draft with that voice and captions. Criteria: US-SN-101, AC-1 to AC-6, in [studio-voice.md](../../studio-voice.md).

Read before a step: this file, [P1](./P1-engine-and-storage.md) (sections *Design* and *For the next phases*), [ADR-018](../../../../technical-architecture/adr-018-recordings-and-scene-parts.md), root `AGENTS.md`; for the pages also [storyboard-studio.md](../../storyboard-studio.md) (Step 2) and [storyboard-review.md](../../storyboard-review.md) (*Open and watch*).

What P1 gives, used here and not changed:

| From | What |
|---|---|
| `@visual-flow/story-core` | `RecordingPart`, `JoinScene`, `JoinedVoice`, `joinVoice(scenes, transcripts)`, `matchVoice(project, transcript)`, `splitSegments`, `hasSameWords`, `captionAt` |
| `lib/story-voice.ts` | `StoryVoice`, `VoiceView`, `SceneVoiceChanges`, `storyVoiceSchema`, `partsInUse`, `withSceneChanges`, `withoutRecording`, `sceneVoiceState` |
| `lib/server/story-voices.ts` | `readVoice`, `changeVoice`, `addRecording`, `saveRecordingWords` |
| `lib/version-voice.ts` | `versionVoice(version, project, scenes, voice): JoinScene[] \| null` |
| Routes under `/api/storyboards/[id]/voice` | GET `/` (`VoiceView`), PATCH `/` (`{ scenes }` → `{ voice }`), POST `/joined` (`{ runs, durationSeconds }` → WAV) |

Measured in the [trial](./tests/sn0-voice-trial.md): 3 to 6 seconds per scene; 10 requests at once worked, 15 were refused (429), and it worked again after about a minute.

What does not change: the storyboard's stored form and autosave, the lab, `StoryViewer`, `matchVoice`, *Motion only* and *Stills* in Review, and every request to a drawing model. **A storyboard without a voice looks and plays in Review as before.**

**No Record or Upload button, no list of recordings, no switch between own and generated**: P3. Texts for own voices are written now only where a state has to be named.

Tests never call Google: `speakText`, `transcribeWav` or `fetch` are replaced. Only SN2.15 makes paid calls.

**Paths.** `lib/` is `apps/story/src/lib/`, `create/` is `apps/story/src/components/create/`, `tests/` is `create/__tests__/`.

**Commands.** `story <file>` stands for `pnpm --filter @visual-flow/story exec vitest run <file>` (paths from `apps/story/`), run in `C:\EMK-Dev\VisualStory-studio-voice`. Each step also runs `pnpm --filter @visual-flow/story typecheck`. `pnpm check` runs once, in SN2.15.

**Rules for all steps**: files under 400 lines, functions under 50, no `any`, immutable updates, one component per file, named exports. UI text in US English, short plain sentences. No new colors or button styles: `PAGE_BUTTON` (`page-field.ts`), `TEXT_BUTTON` (`option-card.ts`), the `PRIMARY` classes of `ScriptTools.tsx`; secondary text `text-[13px] text-slate-600`, something to do `text-amber-800`. Tests are `.test.ts` with `createElement`, component tests start with `// @vitest-environment jsdom`.

## Design

### 1. The run lives on the server

```
page                          server
 POST generate ─────────────▶ starts the run, answers at once
 GET generate, each second ─▶ how far it is               3 scenes at a time:
 GET voice, after each scene ▶ the new voice               speak ▶ transcribe ▶ save ▶ give it to the scene
```

A run goes on when the page is closed, the step changes or another variant opens; the page finds it again. It is lost only when the app restarts, and then every finished scene is kept.

`lib/voice-run.ts` (client-safe):

```ts
export interface VoiceRunState {
  /** `Date.now()`. */
  startedAt: number;
  /** How many scenes it makes. */
  total: number;
  /** Scene ids, in the order they were finished. */
  done: string[];
  failed: { sceneId: string; message: string }[];
  /** 'stopping': no new scene starts, those under way are finished. */
  status: 'running' | 'stopping' | 'done';
  /** It waits for Google's limit. */
  isWaiting: boolean;
  /** Why it ended before all scenes were tried; null otherwise, also after *Stop*. */
  message: string | null;
}
export const voiceRunSchema: z.ZodType<VoiceRunState>;
export const voiceRunAskSchema;   // strict { voice: z.enum(SPEECH_VOICES), sceneIds: 1 to SCENE_LIMITS.scenes ids by SCENE_ID, each once, recordingsMade: what the page knows (SN2.fix) }
export type VoiceRunAsk = z.infer<typeof voiceRunAskSchema>;
```

**A scene above 360 words** is read in pieces. `lib/speech-pieces.ts`:

```ts
export interface SpeechPiece { text: string; lines: string[] }
export function speechPieces(speech: string): SpeechPiece[];
```

It joins the segments of `splitSegments(speech)` (`before` + `text`; the first of a piece without `before`) as long as the piece has at most `MAX_SCRIPT_WORDS` words and `MAX_SCRIPT_CHARS` characters. A single segment that is longer is cut between words by the same limits; one word longer than that stays whole. `lines` are the segments (or cut pieces of one). Pieces without a word (`hasSameWords(text, '')`) are left out; `[]` for a scene without words. Each piece becomes one recording and one part of the scene; `joinVoice` puts 0.5 seconds between them.

**The gate**, `lib/server/request-gate.ts`. All requests of a run go through one:

```ts
export const LIMIT_WAIT_MS = 65_000;
export const MAX_LIMIT_WAITS = 3;
/** A request that waited when the run was stopped. */
export class GateStopped extends Error {}
export interface RequestGate {
  run<T>(request: () => Promise<T>): Promise<T>;
  /** Ends every wait, now and later, with `GateStopped`. A request that is under way goes on. */
  stop(): void;
}
export function createRequestGate(options: { isLimit: (error: unknown) => boolean; onWaiting: (isWaiting: boolean) => void }): RequestGate;
```

- A request that fails with `isLimit` waits `LIMIT_WAIT_MS` and is **repeated by itself**. The wait holds up all requests of the run. Three requests refused together are one wait: a refusal that arrives during a wait joins it.
- After `MAX_LIMIT_WAITS` waits in a row without a success in between, the next refusal is thrown to the caller. A success sets the count to 0.
- Any other error is thrown at once.

**The run**, `lib/server/voice-run.ts`:

```ts
export const SCENES_AT_ONCE = 3;
export interface VoiceRunScene { id: string; name: string; speech: string }
/** Null: one is under way for this storyboard. */
export function startVoiceRun(storyboardId: string, scenes: readonly VoiceRunScene[], voice: SpeechVoice): VoiceRunState | null;
/** The last run since the app started; null: none. */
export function voiceRunOf(storyboardId: string): VoiceRunState | null;
/** The state after the request; null: none was ever started. */
export function stopVoiceRun(storyboardId: string): VoiceRunState | null;
```

- The runs are in a map on `globalThis` under `Symbol.for('visual-flow.voice-runs')`, as the queues are (`queue.ts`), because each route can have its own copy of the module. States are replaced, never changed in place.
- Workers take the scenes in script order. **Per scene**: for each piece `gate.run(() => speakText(text, voice))`, then `gate.run(() => transcribeWav(wav, MAX_RECORDING_SECONDS))`, sound and words held in memory. When all pieces are there, they are saved: `addRecording` (source `generated`, name = the scene's name, `spokenText` = the piece's text, `voiceName`), `saveRecordingWords`, then **one** `changeVoice(id, (voice) => withSceneChanges(voice, { [sceneId]: { generated: parts } }))`. So a scene never plays half new, and `withSceneChanges` deletes the replaced recordings.
- **Part**: from 0 to `endWithScript(wav, transcript, lines)?.transcript.durationSeconds ?? durationSeconds`: the service sometimes says the last sentence twice. Recording and words are saved whole.
- `use` is not sent, so an own voice stays in use.
- Since SN2.fix a run keeps the recordings it replaces until it ends, and only then deletes them, so *Review* has its sound meanwhile; the next run sweeps what a crash left.
- When saving fails after a recording was added, the recordings of that scene are taken out again with `changeVoice(id, (voice) => withoutRecording(voice, recordingId))`; an error in that is ignored.

| What happens | Then |
|---|---|
| `rate-limit`, of the voice or the transcription | The gate waits. After three waits in vain the run ends with the error's message |
| `no-key`, `unreachable` | The run ends with the error's message; nothing else can work |
| `timeout`, `bad-reply`, `failed`, `bad-sound`, `no-speech` | Only this scene fails, with the error's message. The run goes on |
| Storyboard is gone ('missing') | The run ends: "The storyboard is no longer there." |
| 'full' | The run ends: "This storyboard has 200 recordings, and there is no room for more." |
| 'invalid', false from `saveRecordingWords`, any other thrown error | Only this scene fails: "The voice could not be saved." |
| *Stop* | No new scene; waits end, and a scene that waited is neither done nor failed; a scene under way is finished and kept |

"The run ends" means: no new scene starts and waits end; scenes under way are finished; then `status: 'done'`. A failed scene keeps the voice it had. Error messages come from `SpeakError` and `TranscribeError`, which are safe to show. The run's promise never rejects unhandled.

**Route** `apps/story/src/app/api/storyboards/[id]/voice/generate/route.ts`, `devOnly()` first, then the id (400):

| Method | Answer |
|---|---|
| POST `VoiceRunAsk` | 202 `{ run }`. 400 for a bad body; 404 without the storyboard; 409 `{ error: 'A voice is being made already.' }`; 409 also when `recordingsMade` differs from the stored one (SN2.fix); 400 `{ error: 'None of these scenes needs a generated voice.' }` when nothing is left |
| GET | `{ run: VoiceRunState \| null }` |
| DELETE | `{ run }`: asks it to stop |

POST reads the words from the storyboard on disk (`readStoryboard(id)`; the script is the same for all variants) and leaves out: ids it does not know, scenes without words (`speechPieces` gives `[]`), and **scenes that use an own voice** (`voice.scenes[id]?.use === 'own'`, with `Object.hasOwn`). Name: the title in one line (`oneLine`), else `Scene <n>`, cut to `RECORDING_NAME_LIMIT`.

### 2. What needs a voice, and what it costs

`lib/voice-needs.ts` (client-safe):

```ts
export interface SceneVoiceRow {
  sceneId: string;
  hasWords: boolean;
  /** The scene uses the author's own voice: never made here. */
  isOwn: boolean;
  state: SceneVoiceState;
  /** Seconds of the parts in use; null without. */
  voiceSeconds: number | null;
  estimateSeconds: number;          // sceneStats(scene).seconds
  /** Who reads the parts in use; null without a generated voice, or with several names. */
  voiceName: string | null;
}
export function sceneVoiceRows(scenes: readonly StoryboardScene[], view: VoiceView): SceneVoiceRow[];
/** `needed`: no voice, words that changed, or read by somebody else. `all`: every scene that can be made. */
export function scenesToMake(rows: readonly SceneVoiceRow[], voice: SpeechVoice): { needed: string[]; all: string[] };
/** The reader of the newest generated recording (highest id), else `DEFAULT_SPEECH_VOICE`. */
export function lastSpeechVoice(voice: StoryVoice): SpeechVoice;
/** The price of 1 January 2027 with the transcription, for the slowest of the voices: an upper bound. */
export const VOICE_USD_PER_MINUTE = 0.035;
/** Costs rounded up to a cent. */
export function voiceEstimate(rows: readonly SceneVoiceRow[], sceneIds: readonly string[]): { seconds: number; costUsd: number };
```

- `lines` for `sceneVoiceState` are `sceneStats(scene).segments`. `hasWords`: some segment has a word (`!hasSameWords(text, '')`).
- **Out of date** means other words, as `hasSameWords` sees them. A changed comma, capital letter, title, description, layout or place in the script does not count.
- `all`: has words and not `isOwn`. `needed`: of these, state `none` or `out-of-date`, or `voiceName !== voice`.
- The voice that was chosen is not stored: it is worked out from the last recording, and a choice lives in the page.

### 3. The voice in the page

`create/voice-api.ts`, in the manner of `studio-api.ts` (use its helpers; export `pathOf` and `getOrThrow` there if they are private). Every answer is checked with its schema, every failure is an `Error` with a sentence:

```ts
export function fetchVoice(storyboardId: string): Promise<VoiceView>;
export function changeSceneVoices(storyboardId: string, scenes: SceneVoiceChanges): Promise<StoryVoice>;
export function startVoice(storyboardId: string, ask: VoiceRunAsk): Promise<VoiceRunState>;
export function fetchVoiceRun(storyboardId: string): Promise<VoiceRunState | null>;
export function stopVoice(storyboardId: string): Promise<VoiceRunState | null>;
export function fetchJoinedSound(storyboardId: string, joined: Pick<JoinedVoice, 'runs' | 'transcript'>, signal?: AbortSignal): Promise<Blob>;
```

`create/use-story-voice.ts`, one per open storyboard, in `StudioWorkspace`:

```ts
export const VOICE_POLL_MS = 1_000;
export interface SettledVoice { view: VoiceView | null; revision: number }
export interface StoryVoiceState {
  status: 'loading' | 'ready' | 'failed';
  /** Null while loading and after a failure. */
  view: VoiceView | null;
  /** Why it could not be read. */
  loadMessage: string | null;
  reload(): void;
  /** For Review: stays the same while a run is under way. `revision` goes up when the voice is another one. */
  settled: SettledVoice;
  /** A run of now, or one that this page saw end. */
  run: VoiceRunState | null;
  /** Between the press and the answer of the server. */
  isStarting: boolean;
  /** Why nothing was started, or what is wrong with asking for the run. */
  runMessage: string | null;
  generate(ask: VoiceRunAsk): Promise<void>;
  stop(): Promise<void>;
  /** Gives a copied scene the voice of its original; nothing when that has none. */
  copyScene(fromId: string, toId: string): void;
}
export function useStoryVoice(options: { storyboardId: string; flush: () => Promise<void>; hasUnsaved: () => boolean }): StoryVoiceState;
```

- On mount it reads the voice and the run. A run that has ended before is ignored: `run` stays null.
- `generate`: `flush()`, then `NOT_SAVED` (from `use-create-run.ts`) as `runMessage` when `hasUnsaved()`; else `startVoice`. A second call while one starts or runs does nothing.
- While `run.status !== 'done'` it asks every `VOICE_POLL_MS`, the next time only after an answer. When `done` got longer, and once at the end, it reads the voice again. Late answers of an older read are dropped.
- The server answers null for a run that was under way: `run` null, `runMessage` "The app was restarted while the voice was made. The scenes that were ready are kept. Press the button again for the rest.", and the voice is read again.
- Three failed questions in a row: `runMessage` "No connection to the app.", and it goes on asking; the next answer takes the message away.
- `copyScene` sends `{ [toId]: { generated, own, use } }` with what the original has. When it fails, the copy has no voice and says so in the list; no message.
- `settled` takes over `view` when no run is under way. `revision` starts at 0 with the first view and goes up only when the `voice` document differs (compare as JSON text).
- After unmount nothing is set and no timer is left.

### 4. The Voice panel in Script

The link *Voice* stands above *Import or copy the script* under the scene list. It opens the panel in place of the scene, as the other link does; *Done*, a scene of the list or *Add scene* closes it. An empty storyboard has no list and so no *Voice*.

```
┌ Scenes            « ┐ ┌ Voice                                                      [ Done ] ┐
│ 1 Why now           │ │ Read by [ Sulafat ▾ ]                                              │
│ 21 s                │ │                                                                    │
│ Generated voice     │ │ [ Generate voice for 2 scenes ]   Make all again                   │
│ 2 The plan          │ │ 2 scenes · about 38 s of speech · at most $0.03                    │
│ 27 s                │ │ The words go to Google. With a free key it costs nothing, and      │
│ Voice out of date   │ │ Google may use the words to improve its products.                  │
│ …                   │ │                                                                    │
│ [   Add scene    ]  │ │ (o) Making the voice: 1 of 2 scenes   0:07            [ Stop ]     │
│ Voice · 3 of 4      │ │                                                                    │
│ Import or copy …    │ │ [ ▶ Play all 1:20 ]                                                │
│ 4 scenes · 190 …    │ │ ▶  1 Why now        Generated voice                   21 s         │
└─────────────────────┘ │ ▶  2 The plan       Voice out of date                 27 s         │
                        │    3 Costs          No voice yet                about 32 s         │
                        └────────────────────────────────────────────────────────────────────┘
```

Texts, all in `create/voice-words.ts` (pure):

```ts
export function voiceStateWords(row: SceneVoiceRow): { text: string; isToDo: boolean };
export function voiceLinkWords(rows: readonly SceneVoiceRow[]): string;
export function generateWords(needed: number, all: number): string;
export function voiceEstimateWords(scenes: number, estimate: { seconds: number; costUsd: number }): string;
export function runWords(run: VoiceRunState): string;
export function runEndWords(run: VoiceRunState): string;
```

| Where | Text |
|---|---|
| State of a scene | `fits`: *Generated voice* or *My voice*; `none`: *No voice yet*; `out-of-date`: *Voice out of date*; `differs`: *1 word differs*, *4 words differ*; `not-transcribed`: *My voice, words not known yet*; no words: *No words yet*. To do (amber): `out-of-date`, `differs` |
| Link | *Voice* while no scene has one; else *Voice · 3 of 4 scenes* (scenes with words and any voice, of the scenes with words) |
| Main button | *Generate voice* when all scenes are needed; *Generate voice for 1 scene*, *… for 2 scenes*. With nothing needed the button is not there, and the line says *Every scene has its voice.* |
| Estimate | *2 scenes · about 38 s of speech · at most $0.03* |
| Another reader chosen than some scenes have | under the select: *Scenes read by another voice are made again, so that the story has one speaker.* |
| *Make all again* | a `TEXT_BUTTON`, there when `all` holds a scene that is not needed. `window.confirm`: *Make the voice of all 4 scenes again? It replaces the voice they have. About 1:20 of speech, at most $0.05.* |
| Starting | *Saving…* with the spinner |
| Running | *Making the voice: 1 of 2 scenes* (done and failed); waiting: *Google's limit is reached. It goes on by itself in about a minute.*; stopping: *Stopping. The scenes under way are finished.* |
| End | *The voice of 2 scenes is ready.*; stopped early: *Stopped. …*; none: *No voice was made.* Then `run.message` and, per failed scene, *Scene 2 "The plan": <message>* in amber |
| Voice not read | the message with *Try again*; the rest of the panel is not shown |

- `RunNow` shows the running line with `useElapsed(run.startedAt)`. While starting or running the select and both buttons are off, playing is not.
- Estimate and confirm use `voiceEstimate`, `formatDuration`, `plural`, `dollars` (`lib/storyboard-estimate.ts`).
- With several variants a `<ScopeMark of="all" />` stands beside the heading: all variants use this voice.

**Playing** (`create/use-voice-player.ts`): one hidden `<audio>` in the panel. A press asks for the joined sound of that scene, or of all scenes in script order that have a voice, and plays it. Scenes without a voice are passed over here; Review keeps their time. A second press, another scene, *Done* or a change of step stops it. So there is never more than one sound.

**Scene list**: a third line with the state, only when some scene has a voice, so a story without one looks as today. The time is that of the voice when the state is `fits`, else the estimate; the page of the scene shows the same. Collapsed: a scene to do has the amber dot and *, voice out of date* (or *, 4 words differ*) in its name.

The note "361 words: a generated voice takes at most 360" goes away, with `isOverVoiceLimit`: it is no longer true.

**Moving, deleting, importing, duplicating.** Parts are kept by scene id: moving and deleting need nothing, an import that keeps a scene's id keeps its voice, variants share the document. Only duplicating sends something (`copyScene`).

### 5. A version with its voice

`lib/voiced-version.ts` (client-safe):

```ts
export interface VoicedVersion {
  /** The project with `voice`: pictures, captions and named items follow the words. */
  project: Project;
  joined: JoinedVoice;
  /** Scenes of the version without a voice, by their number in it (from 1). */
  silentScenes: number[];
}
export function voicedVersion(version: StoryboardVersion, project: Project, scenes: readonly StoryboardScene[], view: VoiceView): VoicedVersion | null;
```

`versionVoice` → `joinVoice` → `matchVoice`. Null when the scenes are not known, when no scene has a part, or when `matchVoice` gives null.

**Older versions** play the voice of now with their own pictures and order. When words were changed since, the matcher places what it finds and shares the time for the rest; the bar *Script changed* that Review already has says why. Nothing is hidden or refused.

`create/use-joined-sound.ts`:

```ts
export type JoinedSound =
  | { status: 'none' }
  | { status: 'loading' }
  | { status: 'ready'; url: string }
  | { status: 'failed'; message: string; retry: () => void };
export function useJoinedSound(storyboardId: string, joined: JoinedVoice | null): JoinedSound;
```

It asks when `joined` changes, aborts on a change and on unmount, and makes the URL with `useObjectUrl`.

### 6. *With voice* in Review

`PLAY_AS` gets a first entry `{ id: 'voice', label: 'With voice', hint: 'Simulated moves between the frames, on the words of the voice' }`. The switch shows it **only when the version has a voice**.

Which one is on (`playAsOf(choices, hasVoice): PlayAs` in `use-review-choices.ts`): with a voice and nothing chosen by the author, *With voice*; *With voice* chosen but no voice in this version: *With speech timing*; else what is chosen. *Play* turns to *Motion only* by itself only when *With voice* is not on, so only without a voice, as today.

**Time line.** With a voice the words of a frame begin before its picture stands: the picture moves in while the line is said. So a frame's time starts at its **enter**, not at its hold. In `create/review-time.ts`:

```ts
export interface ReviewStop {
  /* as now */
  /** Only with a voice: where the words of this frame begin, and where they end inside its hold. */
  enterSeconds?: number;
  restSeconds?: number;
}
/** The outline Review plays by. With a voice every key frame is a stop, also one the voice runs across. */
export function reviewOutline(project: Project): StorylineOutline;
```

- `reviewOutline` without `project.voice` is `storylineOutline(project)`. With a voice, `isStop` is `kind === 'key' && !joined` for every beat, and `stops` are those beats. So the stops are the same frames, in the same positions, in every way of playing.
- `stopsOfOutline` with a voice (its beats have `enterSeconds`): a stop's `enterSeconds` is 0 for the first one, else the later of the end of the stop before and the start of its scene; `restSeconds` is that of the beat. What an interim picture says before a frame so belongs to that frame.
- `stopIndexAt` uses `enterSeconds ?? startSeconds`. `moveStart` gives `enterSeconds` when there is one.
- `sceneRange` (`components/scene-range.ts`) with a voice, for scenes that are not the first or last: start = `startSeconds` of the first scene covered (its first word), end = `restSeconds` of the last beat of the last one (just before the next frame would show). Without a voice nothing changes.

**Playback.** `useReviewPlayback(project, startFrameId?, voice?: PlaybackVoice | null)`:

```ts
export interface PlaybackVoice {
  project: Project;                       // VoicedVersion.project
  media: HTMLMediaElement | null;         // the clock; null: silent, on the times of the voice
  /** The sound is there, or it is known that it will not come. */
  isReady: boolean;
}
```

- `ReviewPlayback` gets `hasVoice: boolean`; its `choices.playAs` is `playAsOf(…)`.
- `project` played: the voiced one with *With voice*. Clock: `useStoryClock(playAs === 'voice' ? media : null, …)`. `isReady` also waits for `voice.isReady` while *With voice* is on. A change between two ways with other times (voice, speech and stills, motion) rests on the frame shown, as `choosePlayAs` does now for *Motion only*.

| With voice | Does |
|---|---|
| Opens, a pick, ← →, the slider let go | Rests on the still of the frame, silent (also → : no move is played) |
| *Play*, resting on a frame | From the first word of that frame (`enterSeconds`) to the end of the scenes covered |
| *Play*, paused inside a line | Goes on from there |
| *Play* at the end of the scenes covered | From their beginning |
| *Pause* while the picture stands | Stops there |
| *Pause* in a move | Stops the sound at once and rests on the frame that was coming; *Play* says its line again |
| *Play all* off | *Play* says the words of one frame and stops at `restSeconds`; the next *Play* says those of the next frame; after the last one it goes back to the first frame of the scenes covered |
| *Play this move* | From `enterSeconds` to the still, with sound |
| *Restart* | As now |

What *Play* does is decided by a pure function in `create/voice-play.ts`:

```ts
export type VoicePlay = { kind: 'play'; fromSeconds: number; toSeconds: number } | { kind: 'rest'; index: number };
export function voicePlay(now: { stops: readonly ReviewStop[]; index: number; timeSeconds: number; range: SceneRange; isPlayAll: boolean }): VoicePlay;
```

`isResting` = the time is that of the shown stop's still (1e-6). *Play all* on: outside the range (`index < range.firstStop`) → the whole range; resting → from `enterSeconds` to the end of the range; at or after the end of the range → the whole range; else from the time to the end. Off: resting → `enterSeconds` to `restSeconds`; before `restSeconds` → from the time to `restSeconds`; else, on `range.lastStop` → rest on `range.firstStop`, otherwise from the time to `restSeconds` of the next stop. The status is `playing` in all of these, so the button says *Pause*.

**On the page**: `<audio data-testid="story-sound" hidden preload="auto" src={url} muted={!isSoundOn}>` stands in `ReviewBoard`, so that *All* and the place of a scene do not unmount it. `SoundSwitch` with `useSoundChoice` stands after *Play as* while *With voice* is on. Captions come from `captionAt(playback.project, …)` as now, and show the word that is said. Below the controls one line, only with *With voice* on:

- *Loading the voice…*
- `failed`: the message, "It plays without sound.", and *Try again*
- silent scenes: *Scene 3 has no voice and plays silently.* / *Scenes 3 and 4 have no voice and play silently.*

`ReviewStep` gets `voice?: Pick<StoryVoiceState, 'status' | 'settled'>`. Absent: as today, and nothing is asked. While `status` is `loading` it shows *Loading the version…*; `failed` counts as no voice. The key of the board (and of the draft) is `` `${version.id}/${settled.revision}` ``: a new voice opens the same frame again, paused.

**Animated draft.** `AnimatedDraftView` gives `StoryViewer` the voiced project, the sound and `voiceLabel="With voice"`; the viewer already has captions, *Sound*, the timing switch and *Motion only*. The line about silent scenes or the failed sound stands in the note under the player. Band and places stay on the project without a voice.

## Steps

At once (disjoint files): SN2.1, SN2.2 and SN2.9. SN2.10 can go beside SN2.6 to SN2.8. The rest in order.

### [x] SN2.1 Pieces of a long scene, and what needs a voice
- Files (create): `lib/speech-pieces.ts`, `lib/voice-needs.ts` (section 1 and 2)
- Tests: `lib/__tests__/speech-pieces.test.ts`:
  - a short scene is one piece with its text (line breaks kept) and all its lines; no words, white space, only a dash: `[]`; a line that starts with `>` is not in a piece
  - 800 words in sentences: pieces of at most 360 words, cut between segments only, together the same words in the same order (`hasSameWords`); the limit of characters with few long words; exactly 360 words are one piece; one sentence of 500 words without marks is cut between words; one word of 5,000 characters stays whole

  `lib/__tests__/voice-needs.test.ts`:
  - rows of a scene without words, without a voice, that fits, with another word, with only a comma or a capital changed (fits), with an own voice; two pieces of one scene fit together; seconds are the sum of the parts
  - `scenesToMake`: an own voice is in neither list, also when its words differ; another reader makes a fitting scene needed; a scene read by two names is needed
  - `lastSpeechVoice`: no recording, the highest id (r10 after r9), a name that is no longer offered gives the default; own recordings do not count
  - `voiceEstimate`: only the scenes asked for; rounded up to a cent; `[]` is 0
- Acceptance: `story src/lib/__tests__/speech-pieces.test.ts src/lib/__tests__/voice-needs.test.ts`
- Parallel: yes

### [x] SN2.2 The gate for refused requests
- Files (create): `lib/server/request-gate.ts`
- Tests: `lib/server/__tests__/request-gate.test.ts`, fake timers: a request that works passes its answer; another error is thrown at once, without a wait; refused once: nothing is asked again before 65 s, then exactly this request, and `onWaiting` said true, then false; two running requests refused one after the other share one wait; a new request during a wait is held up; refused, a success, refused …: never ends; four refusals in a row: the fourth is thrown, after three waits; `stop` during a wait: `GateStopped` for all that wait, `onWaiting(false)`; after `stop` a request still runs, but its refusal is `GateStopped`
- Acceptance: `story src/lib/server/__tests__/request-gate.test.ts`
- Parallel: yes

### [x] SN2.3 The run on the server
- Files (create): `lib/voice-run.ts`, `lib/server/voice-run.ts` (section 1; when it gets long, one scene's work goes to `lib/server/scene-voice.ts`)
- Tests: `lib/server/__tests__/voice-run.test.ts`, on the real store in a temporary folder (as `story-voices.test.ts` does), `speakText` and `transcribeWav` mocked, fake timers where it waits:
  - two scenes: both have one generated part over the sound, the words are saved, `spokenText`, `voiceName` and name are there, `status` ends as `done`
  - 700 words in one scene: two recordings, two parts in order
  - the last sentence said twice (build the sound and words as `script-end.test.ts` does): the part ends earlier, the recording is whole
  - never more than 3 scenes at once with 8 scenes; each scene is in `voice.json` as soon as it is done, while others still run
  - a scene made again: its old recording and files are gone; a recording that a duplicate still uses stays; an own voice of the scene is still in use after the run
  - each row of the table in section 1: `timeout` fails one scene and the others are made, its old voice stays; `no-key` ends the run with its message and starts no further scene; a refusal of the voice, and one of the transcription (the voice is not asked for again); three waits in vain; storyboard deleted meanwhile; full; words not saved: the added recording is out again
  - stop: no new scene, the one under way is kept, a waiting one is neither done nor failed; stop after the end changes nothing
  - a second start while one runs: null; after the end a new one; two storyboards at the same time
- Acceptance: `story src/lib/server/__tests__/voice-run.test.ts`
- Parallel: no

### [x] SN2.4 The route of the run
- Files (create): `apps/story/src/app/api/storyboards/[id]/voice/generate/route.ts`
- Tests: `apps/story/src/app/api/storyboards/__tests__/voice-generate.test.ts` (storyboard in a temporary folder, `lib/server/voice-run` mocked): 404 outside development for every method, nothing started; bad id, bad body, unknown voice, no scenes, one scene twice: 400; 404; 202 with the scenes in script order, whatever the order of the ids, and their words from the disk; blank title gives `Scene 2`; unknown ids, scenes without words and scenes that use an own voice are left out; only such scenes: 400; one runs already: 409; GET null and a state; DELETE; a store that throws: 500 without a path in the text
- Acceptance: `story src/app/api/storyboards/__tests__/voice-generate.test.ts`
- Parallel: no

### [x] SN2.5 The voice in the page
- Files: create `create/voice-api.ts`, `create/use-story-voice.ts` (section 3). `create/StudioWorkspace.tsx`: `const voice = useStoryVoice({ storyboardId: doc.id, flush, hasUnsaved: state.hasUnsaved })`, given to `StudioStepBody` as `voice` (it passes it on in SN2.6)
- Tests: `tests/use-story-voice.test.ts` (`fakeApi`, `renderHook`, fake timers): loads; a failure, then `reload`; an ended run on mount is ignored, a running one is followed; `generate` saves first, refuses with `NOT_SAVED` and sends nothing; its 409 and 400 become `runMessage`; a second call while running sends nothing; the voice is read again after each finished scene and at the end; `settled` and its `revision` stay the same until the end, go up by one then, and stay when the voice is the same; server answers null; three failed questions, then a good one; `stop`; `copyScene` with both kinds and `use`, nothing without a voice, a 409 changes nothing; after unmount no request
  - Existing studio tests now see GET `/voice` and GET `/voice/generate`; the fake API answers 404, which is "no voice". Where a test counts or orders **all** calls, leave out paths with `/voice` in its filter. Change no other expectation
- Acceptance: `story src/components/create`
- Parallel: no

### [x] SN2.6 The Voice panel
- Files:
  - create `create/voice-words.ts`, `create/VoicePanel.tsx` (props `{ scenes: StoryboardScene[]; voice: StoryVoiceState; onClose: () => void }`), `create/VoiceMaker.tsx` (reader, buttons, estimate, privacy), `create/VoiceRunStatus.tsx` (running, end, failed scenes, *Stop*), `create/VoiceSceneRow.tsx` (number and title, state, time; the button to play comes in SN2.7)
  - `create/use-script-tools.ts`: `isOpen: boolean` becomes `page: ScriptPage | null` with `type ScriptPage = 'script' | 'voice'`, `link` becomes `linkOf(page: ScriptPage): RefObject<HTMLButtonElement | null>`, `toggle(page)`. `close()` puts the focus on the link of the page that was open
  - `create/ScenesStep.tsx`: optional prop `voice?: StoryVoiceState`; without it neither link nor panel. The second link, and `VoicePanel` when `page === 'voice'`. `create/StudioStepBody.tsx` passes it on
  - The heading takes the focus when the panel opens, as in `ScriptTools`
- Tests: `tests/voice-words.test.ts`: each row of the table, one and several. `tests/voice-panel.test.ts` (a fake `StoryVoiceState`): nothing has a voice: *Generate voice* sends all scenes with words and the chosen reader; one changed scene: *… for 1 scene* sends only that; another reader: all are offered, with the sentence; everything fits: no main button; *Make all again* asks first, and sends nothing when refused; estimate and privacy line; running, waiting, stopping, *Stop*; the end with a failed scene by number and title; buttons off while starting; voice not read: *Try again*. `tests/scenes-step.test.ts`: the link opens the panel and takes the focus back, a scene of the list closes it, one page replaces the other; without `voice` no link; empty storyboard: no link
- Acceptance: `story src/components/create/__tests__/voice-words.test.ts src/components/create/__tests__/voice-panel.test.ts src/components/create/__tests__/scenes-step.test.ts src/components/create/__tests__/script-import.test.ts`
- Parallel: no

### [x] SN2.7 Play one scene or all
- Files: create `create/use-voice-player.ts`; `create/VoicePanel.tsx`, `create/VoiceSceneRow.tsx`

  ```ts
  export type VoiceTarget = 'all' | string;    // a scene id
  export interface VoicePlayer {
    /** Loading or playing. */
    target: VoiceTarget | null;
    isLoading: boolean;
    message: string | null;
    /** Give it to `<audio hidden data-testid="voice-sound">`. */
    audio: RefObject<HTMLAudioElement | null>;
    toggle(target: VoiceTarget): void;
  }
  export function useVoicePlayer(storyboardId: string, scenes: readonly StoryboardScene[], view: VoiceView): VoicePlayer;
  ```

  The sound: `joinVoice` of `{ parts: partsInUse(voice, id), silentSeconds: 0 }` for the scenes with parts, then `fetchJoinedSound`. It ends with the element's `ended`. The object URL is released when another starts and on unmount. `VoicePanel` needs the storyboard's id: a prop `storyboardId` through `ScenesStep` (optional there, given together with `voice`)
  - Buttons: *▶ Play all 1:20* / *■ Stop* (`PAGE_BUTTON`; the time is `transcript.durationSeconds` of all), per scene an icon button `aria-label` *Play scene 2* / *Stop scene 2*. Not there without a voice. A play that is refused or a sound that does not come gives `message`: "The voice could not be played." or the message of the call
- Tests: `tests/voice-player.test.ts` (media mocked as in `components/__tests__/story-viewer-voice.test.ts`, `URL.createObjectURL` stubbed): one scene asks for its runs only, two pieces of one scene for both; all: script order, a scene without a voice is passed over; a second press stops; another scene stops the first, whose late answer is dropped; `ended` resets the button; an error is shown and the next press tries again; unmount stops the sound, aborts and releases the URL
- Acceptance: `story src/components/create/__tests__/voice-player.test.ts src/components/create/__tests__/voice-panel.test.ts`
- Parallel: no

### [x] SN2.8 The voice in the scene list, and copies
- Files:
  - `create/SceneList.tsx`, `create/SceneListItem.tsx`: optional prop `voiceRows?: readonly SceneVoiceRow[]` / `voice?: { text: string; isToDo: boolean }`; third line and time as in section 4
  - `create/ScenesStep.tsx`: works out the rows once (`useMemo`) for the list, the link and the open scene; rows only count when `view` is there. `create/OpenScene.tsx`, `create/ScenePage.tsx`: optional `voiceSeconds?: number` in place of the estimate
  - `create/SceneTotals.tsx`: optional `seconds?: number` (the sum of the times shown); the note goes away. `lib/storyboard-scenes.ts`: `isOverVoiceLimit` goes away
  - `create/use-scene-actions.ts`: fourth parameter `onDuplicated?: (fromId: string, toId: string) => void`, called after the update; `ScenesStep` gives `voice?.copyScene`
- Tests: `tests/scene-list.test.ts` or `scenes-step.test.ts`: without a voice no third line, the times of today; states and times; to do in the collapsed list by name; the link's count; duplicating calls with both ids; moving and deleting send nothing to the voice. The two tests of the 360-word note become: 361 words show no note. `lib/__tests__/storyboard-scenes.test.ts`: the lines about `isOverVoiceLimit` go
- Acceptance: `story src/components/create src/lib/__tests__/storyboard-scenes.test.ts`
- Parallel: no

### [x] SN2.9 The time line of Review with a voice
- Files: `create/review-time.ts`, `components/scene-range.ts`; create `create/voice-play.ts`, `tests/voiced-parcel.ts` (test helper: `VOICED_PARCEL: Project`, the parcel project with `matchVoice` of a transcript that says `PARCEL_SEGMENTS`, one word each 0.4 s, 1 s between the segments; and that transcript)
- Tests: `tests/review-time.test.ts`: the same frames and positions as without a voice, also for a project whose voice runs across a key frame (one segment without words after a long one) and for one with an interim beat; `enterSeconds` never before the end of the stop before; the index changes at `enterSeconds`, at `stillSeconds` and `restSeconds` it is that frame; without a voice every function answers as before. `components/__tests__/scene-range.test.ts`: a middle scene with a voice starts at its first word and ends before the next frame shows; first, last and all. `tests/voice-play.test.ts`: each line of the rule in section 6, also the first and the last frame and *This scene*
- Acceptance: `story src/components/create/__tests__/review-time.test.ts src/components/create/__tests__/voice-play.test.ts src/components/__tests__/scene-range.test.ts`
- Parallel: yes

### [x] SN2.10 A version with its voice and its sound
- Files (create): `lib/voiced-version.ts`, `create/use-joined-sound.ts`
- Tests: `lib/__tests__/voiced-version.test.ts` (versions as in `version-voice.test.ts`, the parcel story): both scenes voiced: every frame starts on its words; only the second: the first is silent for its estimated time and in `silentScenes`; a script reordered since: the voice in the order of the version; a word changed in the script and made again: the older version still plays, the word is not heard; no voice, unknown scenes, a voice in which no word fits: null; the given project is unchanged. `tests/use-joined-sound.test.ts`: none, loading, ready; failed and `retry`; another `joined` aborts the first; unmount releases the URL
- Acceptance: `story src/lib/__tests__/voiced-version.test.ts src/components/create/__tests__/use-joined-sound.test.ts`
- Parallel: yes (after SN2.5)

### [x] SN2.11 Playing with the voice
- Files: `create/use-review-playback.ts`, `create/use-review-choices.ts` (`PLAY_AS`, `playAsOf`). The switch of `ReviewFrame.tsx` leaves out *With voice* when `!playback.hasVoice`, so nothing changes on the page yet
- Tests: `tests/use-review-playback.test.ts`, a new part with `VOICED_PARCEL` and a fake media element: opens on *With voice*, resting; each row of the table in section 6, with the time the element was given and whether it plays; the time comes from the element; → does not play a move; Stills, *With speech timing* and *Motion only* keep the frame, and the element is paused; back to *With voice* too; `media` null and ready: plays silently on the times of the voice; not ready: *Play* does nothing; chosen *Motion only* stays for the next version with a voice; *With voice* chosen, version without: *With speech timing*. All existing tests unchanged
- Acceptance: `story src/components/create/__tests__/use-review-playback.test.ts src/components/create/__tests__/review-frame.test.ts src/components/create/__tests__/review-board.test.ts`
- Parallel: no

### [x] SN2.12 *With voice* on the page of a storyboard
- Files:
  - create `create/voice-notice-words.ts` (`silentWords(scenes: readonly number[]): string | null`), `create/VoiceNotice.tsx` (props `{ sound: JoinedSound; silentScenes: readonly number[] }`, the line below the controls)
  - `create/ReviewStep.tsx`: prop `voice`, the voiced version (`useMemo`), waiting and key as in section 6. `create/ReviewBoard.tsx`: prop `voiced?: { storyboardId: string; version: VoicedVersion } | null`, `useJoinedSound`, the `<audio>`, the third argument of `useReviewPlayback`. `create/OneFrame.tsx`, `create/ReviewFrame.tsx`: optional `voiceNotice?: ReactNode`, `SoundSwitch`
  - `create/StudioWorkspace.tsx`: `voice={voice}` for `ReviewStep`
- Tests: `tests/review-voice.test.ts` (`ReviewStep` with the parcel version, `fakeApi`, media mocked): *With voice* is there and on, the sound is asked for once with the runs of the version; *Play* plays the element and the caption shows the words; *Sound* mutes; a silent scene is named; the sound fails: message, silent play, *Try again*; *All* and back: the element is the same; *Stills* shows no *Sound* and no line; a new `revision` opens the same frame, paused; no voice, a failed voice and no `voice` prop: the page as before, no request for a sound; `status` loading: *Loading the version…*
- Acceptance: `story src/components/create`
- Parallel: no

### [x] SN2.13 The animated draft with the voice
- Files: `create/ReviewStep.tsx` (voiced version of a draft, key), `create/AnimatedDraftView.tsx` (prop `voiced`, `useJoinedSound`, `StoryViewer` with voiced project, `soundUrl`, `voiceLabel="With voice"`, `VoiceNotice` in the note)
- Tests: `tests/animated-draft-voice.test.ts`: the timing switch says *With voice* and is on; the element has the sound and *Play* starts it; captions on the words; *Motion only* works as before; a silent scene is named; without a voice the viewer gets the same project object as today and no sound
- Acceptance: `story src/components/create/__tests__/animated-draft-voice.test.ts src/components/create/__tests__/review-step.test.ts`
- Parallel: no

### [x] SN2.14 Docs
- Files, docs only:
  - `docs/product-modules/story/studio-voice.md`: US-SN-101 `InProgress` (SN2.15 closes it); a section *Generated voice* (panel, what is out of date, reader, run, Google's limit, long scenes, price and privacy) and *In Review* (table of section 6 in short)
  - `docs/product-modules/story/storyboard-studio.md`, Step 2: the link *Voice*, the state and time in the scene list; without the note of 360 words
  - `docs/product-modules/story/storyboard-review.md`, *Open and watch*: *With voice*, what *Play*, *Pause* and *Play all* off do with it, *Sound*, silent scenes; the sketch of *Play as*
  - `docs/product-modules/story/voice.md`: a link to the voice of the studio, if it says there is only one voice per story
  - root `AGENTS.md`, Feature map, row *Story voice in the studio*: P2, its code and tests
- Acceptance: links resolve; texts on the page and in the docs are the same
- Parallel: no

### [x] SN2.15 The whole way in the browser
**Paid calls: speech only, about $0.02.** No drawing model: the versions come from the stored parcel answer.

1. Preparation: a throwaway script in the session's scratchpad (never in the repository), run with `pnpm --filter @visual-flow/story exec tsx <path>` so that the working folder is `apps/story`. It uses `createStoryboard`, `updateStoryboard`, `addVersion` of `lib/server/storyboards.ts` and `KEY_FRAMES_FIXTURES.parcel` (as `app/api/storyboards/__tests__/look.test.ts` does) to make a storyboard with the two parcel scenes, a storyboard version and an animated version. Start `story-3011` from the worktree.
2. *Script*: add a third scene with one sentence. *Voice*: check estimate and privacy line, press *Generate voice*, close the browser tab at once, open it again: the run is found or finished. Play one scene, then all.
3. Change one word in scene 2: the list says *Voice out of date*, the panel offers *1 scene*; make it. In `voice/` the old recording's files are gone and scenes 1 and 3 have the recordings they had.
4. Move scene 2 up, duplicate it, delete the copy: every scene keeps its voice. A new variant shows the same voice.
5. *Review*, storyboard: *With voice* is on. Listen to the whole: pictures come with their words, captions run along, no jump in the sound. *Pause* in a move, → while playing, *Play all* off, *This scene*, the slider, *Sound*, *Enlarge*, *Motion only* and back.
6. Take the voice of scene 1 away (PATCH `{ "scenes": { "<id>": { "generated": null } } }`): Review names the silent scene and plays it silently for its time; the captions of the next scene are right (risk of P1: words of a silent scene found in a neighbour).
7. *Review*, animated draft: voice, captions, *Motion only*.
8. A storyboard without a voice: *Script* and *Review* as before. The Script lab still plays a story with a recording.
9. Look at 1280 × 800 and at 800 px width; no error in the console.

- Then: the storyboards of the check are deleted; the program started for it is stopped. What was found and what it cost goes under *Review* below. US-SN-101 `Done` in `studio-voice.md` when all criteria hold; AC-1 above 360 words is shown by the tests of SN2.1 and SN2.3, not paid for
- Acceptance: the list above, `pnpm check` green, `git status` clean of test data
- Parallel: no

## Risks and edge cases

| Risk | Handling |
|---|---|
| Google's free amount of the day is used up: waiting a minute does not help | After three waits the run ends with Google's sentence, which says so. Finished scenes are kept; the button offers the rest |
| The app restarts during a run | The page says so; finished scenes are kept. A crash between two writes of one scene can leave a generated recording nobody uses: harmless, seen in the list of P3 |
| Words are changed while the voice is made | The scene gets the voice of the words it had and is shown as out of date |
| A scene is deleted during a run | Its voice is saved under its id, as for any deleted scene; an undone deletion finds it |
| Two tabs start a run | The second gets 409 |
| A generated voice of a deleted scene stays, and the 200 recordings can fill up | Rare; the sentence says what is wrong. Deleting recordings is in P3 |
| Loudness differs a little between scenes (up to 2.3 dB in the trial) | Accepted; even loudness is plan 3 |
| The sound of an older revision is asked for after its recording was replaced (404) | Only in another tab; *Try again* and a reload read the voice anew |
| In an animated draft the band cannot jump to a frame the voice runs across | As in the lab's player today; key frames made in the studio have words of their own |
| The estimate is too low for a slow reader | The price takes the slowest voice of the trial and the price of 2027; the time is said as "about" |
| Play as opens on *With voice*, but the browser refuses sound without a click | Nothing plays without a press of *Play* |

## Deviations from the master plan

For the lead to confirm.

1. **The panel lists scenes, not recordings.** A generated recording belongs to one scene and is replaced by itself, so a list of recordings says nothing more. It comes with own recordings in P3, with the mockup's *Recordings*, *Record* and *Upload*.
2. **The run lives on the server and the page asks for it each second**; *Create* streams instead. Needed because the voice has to be finished when the page is closed.
3. **Another reader chosen makes all scenes needed.** The master plan names only "without one or out of date".
4. **The note above 360 words is removed**: the limit no longer exists for the author.
5. **The chosen reader is not stored.** It follows from the last generated recording.
6. **The proof of a story above 360 words is by tests**, to keep the paid part small.

**Answers of the product owner (2026-12-24)**: Review opens on *With voice*, paused; another reader makes all generated scenes again; without a voice *With voice* is not shown. All as written here.

**Addition to SN2.11, very short holds.** When a picture stands for 0.1 s or less, its still and its `restSeconds` are the same moment, so `voicePlay` would say the frame again on every *Play*. SN2.11 gives `voicePlay` one more input, whether playback stopped by itself at the end of this frame's words (cleared by a seek, a click on a frame, or *Pause*). Then *Play* goes on to the next frame, and with *This scene* at the last frame it starts the scene again. Tests: a hold of 0.05 s in the middle and as the last frame of a scene.

**Addition to SN2.6, while a run is under way.** The running line and *Stop* stay also when the voice cannot be read for a moment (`view` null). A 409 from another tab makes the page read again and follow that run.

## Review
<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

**To fix with the review (SN2.fix):** when a run ends, the buttons are on again until the new voice has been read. A press in that moment makes, and pays for, the same scenes again. The buttons stay off until that read has ended.

**Also in SN2.fix:** one failed read of the voice while Review is open must not reopen the board without the voice: `use-voiced-version.ts` uses the last good voice (`settled.view`) whenever there is one.

**Browser check (SN2.15, 2026-12-24)**, three real voices of 5 s each, under $0.01, no drawing model:

| Checked | Result |
|---|---|
| Generate, leave the page at once, come back | The run goes on and is found again; finished scenes are there |
| One word changed | Only that scene is offered and made; its old recording is deleted, the other scene keeps its own |
| Duplicate, move up | Every scene keeps its voice |
| Play one scene, play all | Works, one sound at a time |
| *Review*, storyboard and animated draft | Opens on *With voice*, paused. Pictures come with their words; page time and sound differ by 0.3 s at most, right after the start |
| *Pause*, →, *Sound*, *This scene*, *Restart*, *Motion only* and back | Right; the sound element stays the same |
| A scene without a voice | Named, silent for its time; the next scene starts on its words, also with one word changed since |
| No voice at all | As before |
| 800 px wide | Usable |
| Script lab | A story with a recording plays as before |

Not done: *Delete* of a scene (the pane cannot answer the question; covered by tests), recording in the lab (no microphone here), listening by a person.

**Also in SN2.fix:** a silent scene shows no captions. The words should show there as they do without a voice, since nobody can hear them.

**Round 1 (2026-12-24, 53f0a972..b5218392):** 2 blocking, 10 nits, 1 plan note. Decisions of the lead for SN2.fix:

| Finding | Decision |
|---|---|
| B1 Review has no sound while scenes are made again; *Try again* cannot help | A run deletes replaced recordings when it ends, not scene by scene; a generated recording that no scene has parts of is also swept when a run starts. *Try again* reads the voice again first, then asks for the sound. A read keeps the voice shown while it is under way |
| B2 A run that ends while a note is typed drops what is typed next, and Space plays | A new revision is taken over only when no text field of the page has the focus; until then the board stays |
| N1 A tab with an old view makes everything again | The page sends the `recordingsMade` it knows; 409 when it differs, and the page reads again |
| N2, and the known gap | Buttons stay off until the voice has been read after a run, in every way a run can end |
| N3 to N5, N7 to N10 | Fixed as proposed |
| N6 Long scripts freeze the page | To P6, which measures long stories: about 0.4 s for 1,500 words, 1.8 s for 3,000 |
| Plan note: a transcription that fails once loses paid speech | The transcription is repeated once after a timeout or a bad answer |
| Known | Captions in silent scenes; `SceneList` under 50 lines |

**Fixed** in c52e62f1 and 1827a005 (a few lines in 58cecc68). Seen in the browser: a note typed while a run ends keeps every letter and no key acts as a shortcut; when the field is left, the same frame opens with the new voice, paused. A silent scene shows its captions.

**Round 2 (2026-12-24, c52e62f1 and 1827a005):** no blocking finding, 5 nits. Four are fixed in the SN2.fix commits after it: the lock after *Try again*, a test of *Stop*, *Tab* then Space after a note, and a click on *Play* that ends the typing. The fifth, this file, is corrected.
