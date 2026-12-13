# VS1 — Record and transcribe

Master plan: [master-plan.md](./master-plan.md) · Status: done

## Context

After this phase, a user opens a saved story in the Script lab, reads its lines aloud into the microphone, listens to the recording, and gets the words back with a time for each. The story itself does not change yet: pictures and captions follow the voice in VS2.

Decisions: [ADR-005](../../../../technical-architecture/adr-005-voice-drives-the-story.md). Product doc: [voice.md](../../voice.md). The service, its request and its answer were tried in VS1.1: [report](./tests/vs1-1-word-times.md).

Rules that matter most here: root `AGENTS.md` (security, testing, file size), `packages/story-core/AGENTS.md` (no React, no DOM, no Node, everything public through `src/index.ts`).

**Four rules for every step**

1. No test and no agent calls the real service, reads `.env.local`, or uses a real recording. Tests use invented sound and invented answers.
2. No `*.voice.wav` or `*.voice.json` is ever committed. The GitHub repository is public.
3. A key, the service's own error text and the sound never appear in a log, an error message or a commit.
4. No upload of an existing audio file. It is outside this plan.

## Design

### Where things live

| Part | File | Runs in |
|---|---|---|
| Types of a transcript, the story's lines | `packages/story-core/src/voice/transcript.ts`, `lines.ts` | anywhere (pure) |
| The WAV format: write and read, limits | `apps/story/src/lib/wav.ts` | browser and server (pure) |
| What `<name>.voice.json` holds | `apps/story/src/lib/voice-record.ts` | browser and server (pure) |
| Service: interface, Google, ends of words | `apps/story/src/lib/server/transcribe/` | server |
| Files beside the script | `apps/story/src/lib/server/scripts-store.ts` | server |
| Routes | `apps/story/src/app/api/voice/route.ts`, `api/transcribe/route.ts` | server |
| Microphone, recording, panel | `apps/story/src/components/lab/` | browser |

### Types for a transcript (`story-core`)

VS2 uses these as they are, for the matcher and for `Project.voice`. Times are seconds from the start of the sound, named as in the rest of the engine.

```ts
// voice/transcript.ts
export interface SpokenWord { text: string; startSeconds: number; endSeconds: number }
export interface Transcript { words: SpokenWord[]; durationSeconds: number } // durationSeconds: length of the sound
export const transcriptSchema: z.ZodType<Transcript>;

// voice/lines.ts
export interface StoryLine { beatId: string; text: string }
export function storyLines(project: Project): StoryLine[];
```

- `transcriptSchema` checks: texts not empty; numbers finite and not negative; `endSeconds >= startSeconds`; starts never go down; a word ends at or before the next word's start; the last word ends at or before `durationSeconds`.
- `storyLines` gives one entry per `hold` segment of `resolveTimeline(project)`, in order, with the text of its speech segment. This way a scene join, which is not spoken a second time, is left out. A beat without words keeps its entry with `text: ''`, because VS2 needs its place.

### The voice sound format

16 kHz, mono, 16-bit PCM, at most 5 minutes: 9.6 MB, about 12.8 MB as base64. Google's documented limit for a request is 20 MB.

```ts
// lib/wav.ts
export const VOICE_SAMPLE_RATE = 16_000;
export const MAX_VOICE_SECONDS = 300;
export const MAX_VOICE_BYTES: number; // 300 s of samples plus 64 KB for headers and extra chunks
export interface VoiceSound { samples: Int16Array; durationSeconds: number }
export type ReadWavResult = { ok: true; sound: VoiceSound } | { ok: false; reason: string };
export function encodeWav(samples: Float32Array): ArrayBuffer;
export function readVoiceWav(bytes: Uint8Array): ReadWavResult;
```

`encodeWav` writes the 44-byte header and clips samples to -1…1.

`readVoiceWav` never trusts the header:

- Check the length before every read. Check `RIFF` and `WAVE`, then walk the chunks (a chunk of odd size has one padding byte). Skip unknown chunks such as `LIST`.
- Accept only format 1 (PCM), 1 channel, 16 bits, 16,000 Hz. A `data` size larger than what is left (some tools write 0 or 0xFFFFFFFF) counts as "to the end of the file".
- The length comes from the number of samples, not from a header field. More than `MAX_VOICE_SECONDS` plus 0.5 s is refused; no samples is refused.
- Read samples with a `DataView` and the view's own `byteOffset`. `Buffer.slice(...).buffer` points at Node's shared memory and gives wrong samples.
- Reasons in plain words: "This is not a WAV file.", "The sound must be 16 kHz, mono, 16 bit.", "The recording is longer than 5 minutes.", "The recording is empty."

### Ends of words (`transcribe/word-ends.ts`)

The service lets a word last until the next one starts, also across a pause. Word starts are exact and are never changed.

```ts
export function correctWordEnds(words: readonly SpokenWord[], sound: VoiceSound): SpokenWord[];
```

1. Cut the sound into frames of 10 ms. The level of a frame is its RMS in dB, with a floor of -100 dB.
2. **Speech level** of this recording: for each word the loudest frame between its start and its end; then the median over all words. Long pauses do not affect it, because the pause is always quieter than the word.
3. **Background level**: the 5th percentile of all frames.
4. **Silence limit** = the larger of *speech level - 25 dB* and *background level + 6 dB*. The first part fits a quiet room, the second a noisy one. When the limit is less than 10 dB below the speech level, the recording can't tell silence from speech: return the words unchanged.
5. For each word, start at its first frame above the limit (a start can be given a little early). From there find the first run of frames below the limit that lasts at least **0.2 s**. The run must begin before the word's end; its length is measured past the word's end. The word then ends where the run begins.
6. No such run, or no frame above the limit: the word keeps its end. The end is never moved later, and never before the start.

Why this is safe: the gap inside a word (before "t" or "k") is shorter than 0.2 s, so it does not cut the word. A breath in a pause comes after the silence has begun, so it does not lengthen the word. The five numbers are named constants at the top of the file with a comment each.

### Service (`transcribe/`)

```ts
// types.ts
export type TranscribeErrorKind = 'no-key' | 'bad-sound' | 'no-speech' | 'rate-limit' | 'timeout' | 'unreachable' | 'bad-reply' | 'failed';
export class TranscribeError extends Error { readonly kind: TranscribeErrorKind; constructor(kind: TranscribeErrorKind, message: string) }
export interface SoundFile { bytes: Uint8Array; mimeType: string }
export interface TranscriptionService {
  id: string; // 'gemini-transcribe-1'
  /** Words in spoken order with the times the service gives; ends are not corrected yet. */
  transcribe(sound: SoundFile, signal: AbortSignal): Promise<SpokenWord[]>;
}

// google.ts
export const googleTranscription: TranscriptionService;
export function wordsFromReply(reply: unknown): SpokenWord[]; // exported for its tests

// index.ts
export interface TranscribeResult { service: string; transcript: Transcript }
export async function transcribeWav(bytes: Uint8Array): Promise<TranscribeResult>;
export { TranscribeError, type TranscribeErrorKind } from './types';
```

`transcribeWav` reads the WAV (`bad-sound` with the reader's reason), calls the service with a 120 s limit, throws `no-speech` when there are no words, brings times into range (`tidyWords`, below), corrects the ends, and checks the result with `transcriptSchema` (failure: `bad-reply`).

`tidyWords(words, durationSeconds)` in `word-ends.ts`, run before the correction: a start is raised to the start of the word before it and limited to the length of the sound; an end is limited to the next word's start and to the length, and never lies before its own start.

**Request: plain `fetch`, not `@google/genai`.** The installed version 3.9.0 can call this endpoint (`interactions.create`), but `fetch` is the better fit here:

- The trial proved exactly this request and answer.
- The library repeats and continues requests by itself, so a long wait or a second charge would be out of our hands, and it does not export the error class it throws for this endpoint.
- The answer is checked with Zod in any case, so the library's types gain little. Tests can replace `fetch` and see what is really sent.

The request is the one in the [trial report](./tests/vs1-1-word-times.md#request-and-price), with one field added: **`store: false`**. By default Google keeps every request of this endpoint, sound included: 1 day on the free tier, 55 days on the paid tier ([Google's docs](https://aistudio.google.com/docs/interactions-overview), read 2026-12-13). The key goes in the `x-goog-api-key` header, never in the URL. Key: `GEMINI_API_KEY`, else `GOOGLE_API_KEY`; an empty or blank value counts as missing.

`wordsFromReply` takes every annotation with `type: 'word_info'` from `steps[].content[].annotations[]`, in order. Steps, content or annotations of other types are skipped. Details:

- Offsets are text such as `"1.480s"` or `"2s"`. A first word without `start_offset` starts at 0 (Google leaves out zero values). Any other missing or unreadable offset is `bad-reply`. Words with blank text are dropped.
- A `status` other than `completed` is `failed`. Without a `status`, the words decide.
- Valid answer without words: an empty list.

**Errors.** The text the user sees, and the status of the route:

| Kind | When | Message | Status |
|---|---|---|---|
| `no-key` | No key set | Transcription needs a Google key. Add GEMINI_API_KEY to apps/story/.env.local and restart the app. | 401 |
| `no-key` | 401 or 403, or 400 whose body contains `API_KEY_INVALID` or "API key not valid" | Google rejected the key. Check GEMINI_API_KEY in apps/story/.env.local. | 401 |
| `bad-sound` | The WAV can't be used | the reader's reason | 400 |
| `no-speech` | No words | No words were found in the recording. Listen to it, check the microphone and record again. | 422 |
| `rate-limit` | 429 | Google's limit for this key is reached. Wait a minute and try again. | 429 |
| `timeout` | 120 s passed | Google did not answer within 2 minutes. Try again. | 504 |
| `unreachable` | `fetch` failed | Could not reach Google. Check the internet connection and try again. | 502 |
| `bad-reply` | Answer without usable times | Google's answer had no usable word times. Try again. | 502 |
| `failed` | Anything else | Google could not transcribe the recording (error 503). | 502 |

No automatic retry: the recording is saved, so the user can press *Transcribe* again.

### Files beside the script

`<name>.voice.wav` is the sound. `<name>.voice.json` holds `{ lines }` from the moment the sound is saved, and the whole record once it is transcribed:

```ts
// lib/voice-record.ts
export interface VoiceRecord {
  service: string;
  /** The story's lines when the recording was made, '' for a beat without words. VS2.5 compares them to spot a changed story. */
  lines: string[];
  transcript: Transcript;
}
export const voiceRecordSchema: z.ZodType<VoiceRecord>;

// scripts-store.ts (added)
export async function readVoiceSound(name: string): Promise<Uint8Array | null>;
export async function writeVoiceSound(name: string, bytes: Uint8Array, lines: readonly string[]): Promise<void>; // removes the old record first
export async function readVoiceLines(name: string): Promise<string[] | null>; // the lines that were read
export async function readVoiceRecord(name: string): Promise<VoiceRecord | null>;      // a broken file, or one with only lines, counts as none
export async function writeVoiceRecord(name: string, record: VoiceRecord): Promise<void>;
export async function deleteVoice(name: string): Promise<void>;                         // both files; no error when missing
```

- **Path safety**: every function checks `SCRIPT_NAME` as the existing ones do. Reads give `null`, writes and deletes throw `Invalid script name`.
- **Sound without a record is a normal state**: the transcription failed or was never started. The panel then offers *Transcribe*.
- **Story not saved** (generated, pasted, opened from a test run): recording is off, with the reason. There is no name to store it under.
- **Story saved under another name**: this makes a copy of the story, as today. The recording stays with the old name; the new story has none.
- **Built-in demos** on the start page (`/`) are not files in `scripts/` and the lab can't open them, so they have no recorder.
- **Story text changed after the recording**: the recording stays. VS2.5 reports the change.

### Routes

Both start with `devOnly()`. Neither answers with a file path.

| Route | Does |
|---|---|
| `GET /api/voice?name=` | `{ name, hasSound, record }`, `record` is `VoiceRecord` or `null` (always `null` without a sound) |
| `GET /api/voice?name=&part=sound` | The WAV (`audio/wav`), or 404 |
| `PUT /api/voice?name=` | Body: a form with `sound` (the WAV) and `lines` (JSON, the lines that were read). Checks and saves both; answers `{ name, durationSeconds }` |
| `DELETE /api/voice?name=` | Removes both files; answers `{ name }` |
| `POST /api/transcribe` | `{ name }`: transcribes the saved sound, writes the record with the saved lines and answers `{ record }`. 409, and nothing is written, when the sound was replaced or deleted meanwhile |

- The sound is saved first and transcribed second, so a failed transcription never loses a recording.
- **Body size**: Next.js sets no limit for a route handler when the app has no `proxy.ts` or `middleware.ts` (checked 2026-12-13 in this app with Next.js 16.1.6: 13 MB arrived whole). With such a file only the first 10 MB arrive, and the size check cannot see that. `apps/story` has none; if one is ever added, `experimental.proxyClientMaxBodySize` must be raised.
- `PUT` answers 413 "The recording is longer than 5 minutes." when `content-length` is above `MAX_VOICE_BYTES` plus room for the lines, before it reads the body, and checks the real length again after.

### Recording in the browser

```ts
// components/lab/recording.ts (no React)
export interface RecordedSound { wav: Blob; durationSeconds: number; isSilent: boolean }
export interface RecordingSession {
  stop(): Promise<RecordedSound>; // also releases the microphone; a second call gives the same promise
  cancel(): void;                 // releases the microphone, keeps nothing
  level(): number;                // 0 to 1, for the level bar
  elapsedSeconds(): number;
}
/** `onEnded`: the microphone went away ('disconnected', the sound so far is kept) or the recorder failed ('failed', nothing is left). */
export async function openRecording(onEnded: (reason: EndReason) => void): Promise<RecordingSession>;
export async function toVoiceSound(recording: Blob): Promise<RecordedSound>;
export function microphoneMessage(error: unknown): string;
export function levelOf(samples: Float32Array): number;

// components/lab/use-recorder.ts
export type RecorderState =
  | { kind: 'idle' } | { kind: 'asking' }
  | { kind: 'recording'; seconds: number; level: number }
  | { kind: 'converting' };
export interface Recorder { state: RecorderState; problem: string | null; start: () => Promise<void>; stop: () => void; clearProblem: () => void }
export function useRecorder(onRecorded: (sound: RecordedSound) => void): Recorder;
```

- **Capture** with `MediaRecorder` (128 kbit/s). On stop, `new OfflineAudioContext(1, 1, VOICE_SAMPLE_RATE).decodeAudioData(...)` decodes it *and* converts it to 16 kHz. Two channels are averaged to one. Then cut to `MAX_VOICE_SECONDS` and `encodeWav`. No resampler of our own and no audio worklet. The same WAV is transcribed and played, so word times always fit the sound the user hears.
- **Microphone settings**: `channelCount: 1`, and `echoCancellation`, `noiseSuppression` and `autoGainControl` all `false`. They cut the beginnings of words and raise the noise in pauses.
- **Level**: an `AnalyserNode` on the same stream, not connected to the speakers. `levelOf` maps -60 dB…0 dB to 0…1. The hook reads level and time every 100 ms.
- **Limit**: at 300 s the hook stops by itself and keeps the recording. From 4:30 on the panel shows "30 seconds left".
- **Release the microphone** (stop every track, close the audio context) on stop, on cancel, on an error, and when the component goes away. When the user leaves while the browser still asks for permission, a session that opens later is cancelled at once.
- **Silent**: the loudest sample is below 0.005.

Messages (`microphoneMessage`, by `error.name`):

| Case | Message |
|---|---|
| `NotAllowedError`, `SecurityError` | The browser may not use the microphone. Allow it with the icon beside the address, and check Windows Settings › Privacy › Microphone. Then press Record again. If the browser never asks, as in the pane of the Claude app, open this page in Chrome or Edge. |
| `NotFoundError`, `OverconstrainedError` | No microphone was found. Connect one and press Record again. |
| `NotReadableError` | The microphone is used by another program, or Windows blocks it. Close that program and press Record again. |
| No `navigator.mediaDevices` or `MediaRecorder` | This browser can't record here. Open the lab at http://localhost in Chrome or Edge. |
| Anything else | The recording did not work. Press Record again. |

### The panel

A fifth section of the lab's side panel, "4 · Voice", after "3 · Script", closed at first.

- A **take** is a fresh recording that lives in the browser only. *Transcribe* saves it and sends it. So a bad take never overwrites a good recording.
- *Transcribe* on a take: `PUT /api/voice`, then `POST /api/transcribe`. On a saved recording without a record: only the second.
- Closing the section while recording stops and keeps the take. Opening another story, or leaving the page, stops and throws the take away.
- `ScriptLab` renders `<VoicePanel key={name ?? 'unsaved'} …/>`, so a new story always starts clean.

| State | What the user sees |
|---|---|
| Story not saved | "Save the story first (3 · Script). The recording is stored beside it." Record is off |
| Story does not compile | "Fix the script first." Record is off. A running recording keeps *Stop*, and a take or saved recording stays |
| Saved recording could not be loaded | The reason and *Try again*; no Record, because there may be a recording |
| Ready | The story's lines, numbered, without empty ones; *Record* |
| Asking | "Allow the microphone in the browser." |
| Recording | *Stop*, `0:47 / 5:00`, level bar, the lines |
| Converting | "Preparing the recording…" |
| Take | Player, *Transcribe*, *Record again*, *Discard*; "This recording is not saved yet. Transcribe saves it beside the story." When silent: "The recording is almost silent. Check the microphone." |
| Saving and transcribing | "Transcribing… A short recording takes a few seconds, 5 minutes can take a minute or two." Buttons are off |
| Failed | The message of the route, and *Transcribe* again |
| Saved, transcribed | Player, the words as plain text (clickable from VS1.5), *Record again*, *Delete* (asks first with `window.confirm`) |

Below *Transcribe*, small: "Sends the recording to Google. With a free key, Google may use it to improve its products."

The player is `<audio controls>` on an object URL of the whole sound. A URL of the route would need range requests to jump inside the sound. Object URLs are released when they are replaced and when the panel goes away.

## Steps

### [x] VS1.1 Trial of the service
Passed on 2026-12-13 (a0c86c2): word starts off by 0.03 s in the middle case and 0.11 s at worst. [Report](./tests/vs1-1-word-times.md).

### [x] VS1.2a Transcript types, sound format, ends of words
- Files:
  - `.gitignore` (change): a section "Story voice: recordings and transcripts, never in this public repository" with `*.voice.wav` and `*.voice.json`. First in the phase, before anything writes such files
  - `packages/story-core/src/voice/transcript.ts`, `voice/lines.ts` (create), `src/index.ts` (change): types, schema and function as in Design
  - `apps/story/src/lib/wav.ts` (create)
  - `apps/story/src/lib/server/transcribe/word-ends.ts` (create): `tidyWords`, `correctWordEnds`
- Tests:
  - `packages/story-core/src/__tests__/voice-transcript.test.ts`: a valid transcript; no words is valid; refused: end before start, starts that go down, overlapping words, a word after the end of the sound, blank text, `NaN`. `storyLines`: order across scenes, not the order of the `scenes` object; a scene join gives one line, not two; a beat without words is there with `''`; one segment used by two beats gives two lines
  - `apps/story/src/lib/__tests__/wav.test.ts`: write then read gives the same samples (to 1/32768) and length; values above 1 are clipped; a `LIST` chunk before `data`, with an odd size; `data` size 0xFFFFFFFF; a `Uint8Array` that is a view with an offset into a larger buffer; refused with the right reason and without an exception: empty input, 10 bytes, random bytes, a header cut off after `fmt `, stereo, 8 bit, 44.1 kHz, no samples, 301 s
  - `apps/story/src/lib/server/transcribe/__tests__/word-ends.test.ts`, on made-up sound: a helper that joins pieces of tone and of noise with a fixed seed. Cases: (a) a pause of 2 s after a word that "lasts" until the next: the end is at the end of the tone, tolerance 0.02 s; (b) words without a pause: unchanged; (c) a gap of 0.12 s inside a word: not cut; (d) tone, silence 0.5 s, breath (30 dB quieter than speech) 0.3 s, silence, word: the end is before the breath; (e) the last word ends with the tone, not with the sound; (f) the word is given 0.1 s too early: the silence before its sound does not end it; (g) the whole sound 20 dB quieter gives the same ends; (h) noise only 20 dB below speech: case (a) still works; (i) noise 8 dB below speech: unchanged; (j) digital silence (all zeros) in the pause; (k) an end given correctly, or earlier than the silence, is not moved later; (l) one word, no words; (m) the input is not changed. `tidyWords`: start before the word before, end after the next start, times after the end of the sound
- Docs: `docs/product-modules/story/voice.md` status `InProgress` and the sentence "Nothing is built yet" replaced; `roadmap.md` row VS1 `InProgress`; `docs/product-modules/story/README.md` row *Voice* `InProgress`; `packages/story-core/AGENTS.md`: a table row for `voice/`
- Acceptance: `pnpm check` passes. `git check-ignore -v apps/story/scripts/x.voice.wav apps/story/scripts/x.voice.json` names the two new rules; `git ls-files | grep voice.wav` finds nothing
- Parallel: no

### [x] VS1.2b The transcription service
- Files:
  - `apps/story/src/lib/server/transcribe/types.ts`, `google.ts`, `index.ts` (create): as in Design. `google.ts` holds the Zod schema of the answer (only the fields used; everything else passes), `wordsFromReply`, and the mapping to `TranscribeError`
  - `apps/story/.env.example` (change): the comment on `GEMINI_API_KEY` says that it is also used to transcribe recordings in the Script lab
- Tests: `apps/story/src/lib/server/transcribe/__tests__/`
  - `google-reply.ts` (helper): an invented answer in the shape of the trial report, about 12 words of *Payments first*, with invented times. Not a copy of the real answer
  - `google.test.ts`, with `fetch` replaced (`vi.stubGlobal`) and an invented key (`vi.stubEnv`): the request has the right address, the key in the header and not in the address, the model, `store: false`, `mime_type`, word times, `en-US`, and the sound as base64. The answer: words in order; `"2s"`; a first word without `start_offset`; annotations of other types and steps without content skipped; blank words dropped; an unreadable offset gives `bad-reply`; `status: 'failed'` gives `failed`. Errors: no key and a blank key (then `fetch` is not called); `GOOGLE_API_KEY` used when the first is empty; 400 with `API_KEY_INVALID`; 400 without it; 401; 403; 429; 503; `TypeError`; `TimeoutError`; an answer that is not JSON. No message contains the key or the service's own error text
  - `index.test.ts`, with `./google` replaced (`vi.mock`): ends are corrected with the sound; no words gives `no-speech`; a broken WAV gives `bad-sound` and the service is not called; the result passes `transcriptSchema`; `durationSeconds` is the length of the WAV
- Docs: ADR-005, rows *Ends of words* and *Service boundary*: the folder corrects the ends for any service; requests go through `fetch` with `store: false`, and why. `voice.md`, Privacy note: Google is asked not to keep the request
- Acceptance: `pnpm check` passes, also without any key in the environment
- Parallel: no

### [x] VS1.3 Files and routes
- Files:
  - `apps/story/src/lib/voice-record.ts` (create)
  - `apps/story/src/lib/server/scripts-store.ts` (change): the five voice functions; the comment at the top names the two files. `LAB_FILE_KINDS` stays as it is, so `/api/scripts` can't read or write a voice file
  - `apps/story/src/app/api/voice/route.ts` (create): `GET`, `PUT`, `DELETE`
  - `apps/story/src/app/api/transcribe/route.ts` (create): Zod body `{ name: SCRIPT_NAME, lines: string[] }` (at most 500 lines of at most 2,000 characters). 404 "There is no recording for this story." A `TranscribeError` answers `{ error, kind }` with the status of the table; anything else answers as `failed`
- Tests (`NODE_ENV` set to `development` with `vi.stubEnv`, because `devOnly()` answers 404 in tests):
  - `apps/story/src/lib/server/__tests__/voice-store.test.ts`: in a temporary folder, with `process.cwd` replaced before the module is imported, and removed at the end. Write and read both files; writing a sound removes the old record; a missing file, a broken JSON and a record of the wrong shape give `null`; delete removes both, and works when there is nothing; names such as `../x`, `a/b`, `a.b`, `A` and `''` are refused by all five; `listScripts()` does not list voice files
  - `apps/story/src/app/api/voice/__tests__/route.test.ts`, with the store replaced: 404 outside development for every method; a bad name 400; `GET` with and without a recording; the sound with `audio/wav`; `PUT` with a valid WAV saves the same bytes; not a WAV 400 and nothing is saved; too large by `content-length` 413; too large without that header 413; `DELETE`
  - `apps/story/src/app/api/transcribe/__tests__/route.test.ts`, with the store and `transcribeWav` replaced: saves and answers the record with the lines; no recording 404; a bad body 400; each error kind with its status; an unknown error shows no detail; on an error nothing is written
- Docs: ADR-005 row *Files*: the record keeps the lines themselves
- Acceptance: `pnpm check` passes. `git status` is clean after the tests
- Parallel: no

### [x] VS1.4a Recording in the browser
- Files: `apps/story/src/components/lab/recording.ts`, `use-recorder.ts` (create): as in Design. The hook holds no browser calls of its own except the timer
- Tests: `apps/story/src/components/lab/__tests__/recording.test.ts`, with invented stand-ins for `navigator`, `MediaRecorder`, `AudioContext` and `OfflineAudioContext` (`vi.stubGlobal`): the microphone is asked with the three settings off; `stop` gives a WAV that `readVoiceWav` accepts and stops every track; a second `stop` gives the same result; `cancel` stops every track and keeps nothing; tracks are stopped when `MediaRecorder` can't be created; `onEnded` is called when the track ends; stereo is averaged; a sound of 301 s is cut to 300 s; `isSilent` for an almost silent sound. `levelOf`: silence 0, full tone close to 1, never outside 0…1. `microphoneMessage`: each row of the table, and a value that is not an error
- Docs: none
- Acceptance: `pnpm check` passes. The hook is tried in VS1.4b
- Parallel: yes (needs only VS1.2a; shares no file with VS1.2b and VS1.3)

### [x] VS1.4b The voice panel ⏸ preview before the commit
- Files, in `apps/story/src/components/lab/`:
  - `lab-api.ts` (change): export its `json` helper
  - `voice-api.ts` (create): `fetchVoice(name): Promise<{ hasSound: boolean; record: VoiceRecord | null }>`, `fetchVoiceSound(name): Promise<Blob>`, `saveVoiceSound(name, wav: Blob): Promise<void>`, `transcribeVoice(name, lines: string[]): Promise<VoiceRecord>`, `deleteVoice(name): Promise<void>`
  - `voice-text.ts` (create): `formatClock(seconds): string` (`0:07`, `5:00`); `voiceMeta(record: VoiceRecord | null, hasSound: boolean): string | undefined` ("103 words · 0:47", "not transcribed", nothing)
  - `use-saved-voice.ts` (create): `useSavedVoice(name: string | null, open: boolean)` loads the saved recording when the panel is first opened, and gives `{ sound: { url: string } | null, record, busy, problem, transcribe(take, lines), remove() }`. An answer that arrives after the panel went away is ignored
  - `VoicePanel.tsx` (create): `VoicePanel({ name, lines, open, onOpenChange }: { name: string | null; lines: StoryLine[] | null; open: boolean; onOpenChange: (open: boolean) => void })`, `lines: null` when the story does not compile. It renders its own `PanelSection`. The lines shown when *Record* is pressed are kept with the take and sent with it. The words of a saved record show as plain text under the player. Parts that would push it over 200 lines go into `VoiceControls.tsx`
  - `ScriptLab.tsx` (change): section key `voice`, closed at first; `VoicePanel` after "3 · Script" with the key above; `lines` from `storyLines(compiled.project)` in a `useMemo`
- Tests: `__tests__/voice-text.test.ts` (0, 59.6, 60, 300 s; each kind of meta). `__tests__/voice-panel.test.ts` with `renderToStaticMarkup`, as in `components/__tests__/stage.test.ts`: story not saved, story that does not compile, and ready; empty lines are not shown and the numbers have no gaps
- Docs: `voice.md`, *What the user does in the lab*: steps 1 to 3 as built, the rule for takes, and what happens to the recording when the story is saved under another name
- Preview: see [Checks for the preview](#checks-for-the-preview). Commit after the product manager agrees
- Acceptance: `pnpm check` passes, the agent's list is done, the product manager has agreed
- Parallel: no

### [x] VS1.5 Transcript with click to play
- Files, in `apps/story/src/components/lab/`:
  - `VoiceTranscript.tsx` (create): `VoiceTranscript({ words, onPlayFrom }: { words: SpokenWord[]; onPlayFrom: (seconds: number) => void })`. Running text; each word is a button with its times as tooltip ("1.48 to 1.90 s"), so corrected ends can be checked
  - `VoicePanel.tsx` (change): shows it in place of the plain text when the saved recording has a record and no take is open, because the words belong to the saved sound. A click sets the player's `currentTime` and plays; a refused `play()` is ignored
- Tests: `__tests__/voice-transcript.test.ts` with `renderToStaticMarkup`: every word once and in order; the tooltip; the text has spaces between words
- Docs: `voice.md` (as built; status stays `InProgress`, because VS2 and VS3 follow); `roadmap.md` row VS1 `Done`; `AGENTS.md` Feature map row *Story voice*: entry points and tests that now exist, VS2 parts still "Planned"; `docs/product-modules/story/motion-verbs.md#script-lab`: one sentence about the voice section with a link to `voice.md`
- Acceptance: `pnpm check` passes. By hand, with the invented record of the preview: a click on a word starts the sound at that word; after *Record again* the old words are gone, after *Discard* they are back
- Parallel: no

## Checks for the preview

Another checkout may already use port 3001. Leave it alone and start this one with `pnpm --filter @visual-flow/story exec next dev -p 3002 --webpack`.

**What an agent checks.** It can't speak into a microphone, and it makes no paid call. Start the server with `GEMINI_API_KEY` and `GOOGLE_API_KEY` set to an empty value in the command's environment; they win over `.env.local`. Before the first *Transcribe*, `GET /api/models` must show `hasKey: false` for Google. If it shows `true`, stop.

1. *Unsaved story*, and a story with broken JSON: Record is off, with the reason.
2. *Recording with a made-up microphone*: in the page, replace `navigator.mediaDevices.getUserMedia` with a function that returns the stream of an audio graph (a tone that goes on and off, into a `MediaStreamAudioDestinationNode`). Record 10 s: time and level move; after Stop, the player has the right length and plays.
3. *Microphone blocked, missing, in use*: let the same function fail with each error name; each message appears, and Record works again afterwards.
4. *Release*: after Stop, after closing the section, after opening another story, and after leaving while the permission is still open, every track of the made-up stream is `ended`.
5. *5 minutes*: one real run in the background. It stops by itself, and `PUT /api/voice` accepts the file.
6. *Transcribe without a key*: the sound is saved, the message about the key appears, and after a page reload the recording is there with *Transcribe*.
7. *Transcript*: write an invented `<name>.voice.json` beside the recording; after a reload it shows. *Delete* removes both files.
8. `git status` shows none of these files. Delete them at the end.

**What only the product manager can check**, with the normal server and the key, on any saved story (`spring-review`, for example):

1. Chrome asks for the microphone; Block and then Allow give the right message and then work.
2. The level bar follows the voice, and the recording sounds clear and loud enough without the browser's own volume control.
3. Reading from the list in the side panel is comfortable.
4. A real transcription: the first real call in the app. The words are right, the wait feels acceptable.
5. After VS1.5: a click on a word plays from that word.

**One check for the lead**, outside the repository: run `transcribeWav`'s correction on the trial recording and its saved answer. "worked" must end about 2 s earlier than Google says, and no word in the middle of a phrase may become clearly shorter. If it fails, change the constants in `word-ends.ts`, not the method. Nothing from this check is committed.

## Risks and edge cases

| Risk | Handling |
|---|---|
| Google starts to refuse `store: false` for this model | Tried on 2026-12-13 with a computer voice: accepted, word times included, and the answer has no request id to read back. A later refusal shows as "Google could not transcribe the recording (error 400)": stop and ask the product manager |
| Soft endings ("s", "f") fall below the silence limit | Word ends a few hundredths early. Only captions use the ends, so it does not show |
| A quiet microphone, because automatic volume is off | The silence limit is relative to the recording, so the times stay right. How it sounds is for the product manager to judge in the preview |
| React runs effects twice in development | The hook must be idle and usable after its first clean-up |
| Two browser tabs on the same story | The last one wins. Accepted for a lab |
| Space on a lab button while the *Play* tab is open plays the story | Exists today for every button of the side panel. Not changed here |
| The development server can be reached from the local network | Exists today for all lab routes. Not changed here |

## Deviations from the master plan

Confirmed by the lead on 2026-12-13; none changes the scope:

1. **VS1.2 and VS1.4 are two steps each** (a, b), because one commit would be too large. The scope is the same.
2. **`.gitignore` moves from VS1.3 to VS1.2a**, so it comes before any code of this phase.
3. **One more route, `/api/voice`**, saves, reads and deletes the recording. `POST /api/transcribe` takes the story's name, not the sound. A failed transcription then never loses a recording, and the lab can show a saved recording again.
4. **`wav.ts` is in `apps/story/src/lib/`**, not in `components/lab/`, because the server reads what the browser writes.
5. **The record keeps the story's lines, not a fingerprint (hash) of them.** The comparison is as simple, and VS2.5 can say which line changed.
6. **`store: false`** is added to the request of the trial.

## Review
<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

### Round 1 (2026-12-13, opus, `origin/dev...77c7224`): 6 blocking, 9 nits

All six blocking findings are fixed in the `VS1.fix` commit:

1. The correction of word ends never finished when a sound did not end on a whole 10 ms and the last word reached its end. The server hung.
2. A late transcription wrote its words beside another recording, or beside none.
3. The lines that were read were lost when the transcription failed and the page was reloaded. They are now saved with the sound, so the routes changed (see Routes).
4. The microphone stayed on after an error of the browser's recorder.
5. An old microphone message hid why a transcription failed.
6. *Stop* disappeared when the script stopped compiling during a recording.

Nits fixed: strict reading of word times, steps of other types, a connection that breaks in the middle of the answer, *Try again* when loading fails, a story's name and text change together in the lab, the panel's key, the state after a hot reload, a lost space. `apps/story` now has `jsdom` and Testing Library, so the panel is tested with clicks.

Left: `openRecording`, `useRecorder`, `useSavedVoice` and `VoicePanel` are longer than 50 lines; splitting them would spread one life cycle over several places.

The fixes changed three signatures and the body of two routes. Design above is current; the steps VS1.3 and VS1.4b still name the first version.

### Round 2 (2026-12-13, opus, `77c7224..e39cbdb`): no blocking findings, 5 nits

All fixed: the lab sets a story's name only once it is loaded, a story that loads late no longer replaces a test run, a clearer message for lines that are too long, the meaning of an empty `lines`, this section. VS2.5 must treat an empty `lines` as "not known", not as a changed story.
