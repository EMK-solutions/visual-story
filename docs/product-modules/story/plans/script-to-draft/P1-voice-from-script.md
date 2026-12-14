# TS1: Voice from a script, with a time per segment

Master plan: [master-plan.md](./master-plan.md) · Status: todo

## Context

After this phase the author pastes a script into the Script lab, presses *Make voice*, hears it in a generated voice, and sees the script cut into **speech segments**, each with its start and length. There is no animation yet: that is TS3.

Covers UC-VOICE-004 ([case](../../use-cases/voice.md#uc-voice-004-a-generated-voice-reads-the-story), [criteria](../../use-cases/acceptance/voice.md#uc-voice-004)) and US-TXT-001 ([criteria](../../script-to-draft.md#user-stories)).

Read first: [ADR-006](../../../../technical-architecture/adr-006-script-to-draft.md), [ADR-005](../../../../technical-architecture/adr-005-voice-drives-the-story.md), the [trial report](./tests/ts0-voice-trial.md), the [scripts in P0](./P0-cases-and-trial.md#design-test-scripts), [voice.md](../../voice.md), root `AGENTS.md`, `packages/story-core/AGENTS.md`.

**Rules for every step**

1. No test and no agent calls the real service, reads `.env*`, or opens a recording of the user. In `apps/story/scripts/` never search with `*.json`: name `*.script.json`. The real voice is tried by the product manager at the preview (TS1.3b).
2. No `*.voice.wav` or `*.voice.json` is committed, no real sound, no real answer of a service. Never `git add -A` in `apps/story/scripts/`. The repository is public.
3. A key, the service's own error text and the script's text never appear in a log or an error message.
4. `story-core` stays pure: no React, DOM, Node or clock. Everything public goes through `src/index.ts`.
5. Existing stories, specs and recordings play as before. The cases of existing tests stay as they are; only mocks and test objects that lack a new field are extended, as the steps say.
6. Functions under 50 lines, files under 400 where possible (800 at most). No new package.

## Design

### Where things live

| Part | File | Runs in |
|---|---|---|
| Script to segments, segments to times | `packages/story-core/src/voice/narration.ts` (new) | anywhere (pure) |
| Limits of a script, names of the voices | `apps/story/src/lib/narration.ts` (new) | browser and server (pure) |
| Who speaks in a saved voice | `apps/story/src/lib/voice-record.ts` | browser and server (pure) |
| Starts and ends of words from the sound | `apps/story/src/lib/server/transcribe/` | server |
| One request to Google | `apps/story/src/lib/server/google-interactions.ts` (new) | server |
| Speech service | `apps/story/src/lib/server/speak/` (new) | server |
| Files and routes | `lib/server/scripts-store.ts`, `app/api/speak/` (new), `api/transcribe/`, `api/voice/`, `api/scripts/` | server |
| *Use my script* | `apps/story/src/components/lab/` | browser |

### Segments: `splitSegments`

```ts
// packages/story-core/src/voice/narration.ts
/** A piece of the author's script with a time of its own: a sentence or a part of one. */
export interface ScriptSegment {
  /** As the author wrote it, without white space at its ends. Never holds a line break. */
  text: string;
  /** The white space of the script before it: spaces within a line, line breaks between lines, an empty line between paragraphs. */
  before: string;
}
export function splitSegments(text: string): ScriptSegment[];
```

**Nothing is lost.** `segments.map(({ before, text }) => before + text).join('') === script.trimEnd()`, character by character, for every script. White space inside a segment (double spaces, tabs) stays in its `text`. Line breaks stay as they are in `before`, also `\r\n`. Only white space at the very end of the script belongs to no segment. An empty or blank script gives `[]`.

**Rules**, in this order. The principle: when in doubt, don't cut. A line break repairs a missing cut; nothing repairs a wrong one.

1. **Lines.** A line break (`\r\n`, `\n`, `\r`, ` `, ` `) always ends a segment. Blank lines give none. A *word* below is a run of characters without white space.
2. **Sentences.** Within a line a sentence ends after a word when all of these hold:
   - without closing marks (`"`, `'`, `’`, `”`, `»`, `)`, `]`) it ends with `.`, `?`, `!` or `…`;
   - the next word, without opening marks (`"`, `'`, `“`, `‘`, `«`, `(`, `[`), starts with a capital letter or a digit;
   - when it ends with one `.` (not `..` or `...`), what is before the point is none of these:
     - an abbreviation that never ends a sentence, in any case: `mr mrs ms dr prof st vs e.g i.e cf approx nr fig`;
     - `no`, when the next word starts with a digit ("No. 5");
     - one single letter ("J. Smith");
     - capital letters with points between them ("U.S.");
     - a whole number that is the first word of its sentence ("1. Checkout").

   "2.4" needs no rule: its point is inside a word. "3 p.m. We left" ends a sentence.
3. **Long sentences.** A sentence of at most `MAX_SEGMENT_WORDS = 20` words stays whole. A longer one is cut at one place, and then each part again while it has more than 20 words and a place. A place is *before a word*, at least 3 words from both ends of the part, and not inside a list (rule 4). Of the first rank that has a place, the place nearest to the middle counts; with two equally near, the earlier one:
   1. after a mark: the word before ends with `,`, `;`, `:`, `–` or `—` (also beside a closing mark), or is a lone `-`;
   2. before a clause word: `because but so which while when where whether although though unless until whereas if`;
   3. before `and` or `or`.

   No place: the part stays longer than 20 words.
4. **Lists stay whole.** Computed once per sentence, before cutting. For each `and` or `or` in it, look at the commas before it, nearest first. The words between a comma and the `and` (or the comma found before) are a list item when they are 1 to `MAX_LIST_ITEM_WORDS = 8` words, do not start with a clause word, and hold no other mark. Every comma found this way, and the `and` or `or` itself, is no place to cut; stop at the first one that is no item. When the sentence starts with `when while if once after before because since although though as unless until whereas`, its first comma ends the opening clause and never belongs to a list.

Case does not matter for the words in rules 2 to 4, and marks around a word are ignored.

**Expected segments.** These rules were tried on the four scripts and gave exactly this.

`script-media-library`, 11: its 11 lines, each whole.

`script-quarter-review`, 12:

| # | Segment |
|---|---|
| 1 | The third quarter was our best one yet. |
| 2 | Revenue grew by 18 percent, to 2.4 million euros. |
| 3 | Three things made the difference: the new checkout, the partner program and faster support. |
| 4 | The new checkout had the biggest effect. |
| 5 | Before, one in three customers left without paying. |
| 6 | Now it is one in five. |
| 7 | That alone brought in 200,000 euros. |
| 8 | Not everything went well. |
| 9 | The mobile app is six weeks late, because two developers left in July. |
| 10 | We have replaced them, and the new date is the end of November. |
| 11 | So we have one priority for the last quarter. |
| 12 | The mobile app comes first, and everything else waits. |

`script-first-weeks`, 11 (words in brackets):

| # | Segment |
|---|---|
| 1 | When a new colleague joins a team, (7) |
| 2 | the first weeks often decide whether they stay for years or look for another job after a few months. (19) |
| 3 | Most companies prepare a laptop, a badge and a list of passwords, (12) |
| 4 | but nobody tells the new person who makes decisions, (9) |
| 5 | where the important documents are, or whom to ask when something goes wrong. (13) |
| 6 | So they spend their first month guessing, (7) |
| 7 | which costs the company far more than the few hours it would take to write these things down. (18) |
| 8 | A good start needs only three things: (7) |
| 9 | a person to ask, a plan for the first thirty days, and one small task that can be finished in the first week. (23: a list, so it stays whole) |
| 10 | The person gives safety, the plan gives direction, and the small task gives the feeling of being useful, (18) |
| 11 | which is what most people miss at the beginning. (9) |

`script-warehouse`, 14: its 12 lines, each whole, except line 8, which gives three: "The lamp is near the door.", "The cable is at the other end of the hall.", "And the screws are upstairs."

**More cases for the tests:**

| Script | Segments, divided by ¦ |
|---|---|
| `Revenue grew 2.4 percent, e.g. in Basel. Dr. Smith agreed. "Why?" he asked. "It works." Then he left.` | Revenue grew 2.4 percent, e.g. in Basel. ¦ Dr. Smith agreed. ¦ "Why?" he asked. ¦ "It works." ¦ Then he left. |
| `We met at 3 p.m. in Bern. It was No. 5 of the list. The answer is no. We stop.` | We met at 3 p.m. in Bern. ¦ It was No. 5 of the list. ¦ The answer is no. ¦ We stop. |
| `1. Checkout comes first. 2. Refunds follow.` | 1. Checkout comes first. ¦ 2. Refunds follow. |
| `It grew in 2026. Three things helped... And then? Yes!` | It grew in 2026. ¦ Three things helped... ¦ And then? ¦ Yes! |
| `The U.S. Revenue team and J. Smith left.` | whole |
| `iPhone sales grew. iPads did not.` | whole (no capital letter; a line break helps) |
| `Every month we look at checkout, refunds, fraud, invoices, reports, support tickets, partner contracts, late deliveries, returns and open questions from the team.` | whole (23 words, one list) |
| `When a customer opens the app, the map shows the nearest shop, and the list below it shows what is in stock there right now.` | When a customer opens the app, the map shows the nearest shop, ¦ and the list below it shows what is in stock there right now. |
| `The team in Basel packs all parcels by hand because the machine that we bought last year still does not work as it should.` | The team in Basel packs all parcels by hand ¦ because the machine that we bought last year still does not work as it should. |
| `We went to the shop and we looked at every single shelf in the hall and then we wrote down what was there today.` | We went to the shop and we looked at every single shelf in the hall ¦ and then we wrote down what was there today. |
| `The price is 1,200,000 euros, which is more than we planned, so we ask the bank, the owners, and two partners for help this week.` | The price is 1,200,000 euros, which is more than we planned, ¦ so we ask the bank, the owners, and two partners for help this week. |
| 21 words without any mark or joining word | whole |

### Times: `segmentTimes`

```ts
// packages/story-core/src/voice/narration.ts
export interface TimedSegment {
  text: string;
  startSeconds: number;
  /** The start of the next segment; for the last one the end of the sound. */
  endSeconds: number;
  /** 'missing': not heard, so its time is a guess between its neighbours. */
  status: LineStatus;
}
/** When each segment is spoken, or null when none was heard. */
export function segmentTimes(segments: readonly string[], transcript: Transcript): TimedSegment[] | null;
```

- `alignWords(segments, transcript.words)` (`align.ts`) does the matching; nothing else is new there.
- A segment that was heard starts at the start of its first matched word. No lead is taken off: the player does that.
- Segments without matched words (not heard, or without words such as `---`) share the gap around them, in proportion to their number of words (`lineWords`, at least 1). The gap runs from the end of the last matched word before them (for the first segments: the start of the first word of the transcript) to the next start that is known (for the last ones: the end of the sound). When there is no gap, they are 0 s long and start with the next one.
- Starts never go down, and `segments[i].endSeconds === segments[i + 1].startSeconds`. The last `endSeconds` is `transcript.durationSeconds`.
- No segment with a matched word: `null`. An empty list of segments: `null`.

### Starts of words from the sound

Until now starts were never changed ("starts are exact"). For generated speech they can lie in the pause before the word (trial report). `transcribeWav` now corrects starts, then ends: `correctWordEnds(correctWordStarts(tidyWords(words, …), sound), sound)`. Saved transcripts are not computed again, so voices that exist keep their times.

```ts
// transcribe/sound-levels.ts (new; moved out of word-ends.ts, values unchanged)
export const FRAME_SECONDS = 0.01;
export const LEVEL_FLOOR_DB = -100;
export function frameLevels(samples: Int16Array): number[];
export interface SpeechLevels { /** Median of the loudest frame of each word. */ speechDb: number; /** Up to this level a frame is silent. */ silenceDb: number }
/** null when silence cannot be told from speech. */
export function speechLevels(words: readonly SpokenWord[], levels: readonly number[]): SpeechLevels | null;

// transcribe/word-starts.ts (new)
export function correctWordStarts(words: readonly SpokenWord[], sound: VoiceSound): SpokenWord[];
```

`speechLevels` is today's `silenceLimit` that also returns the speech level. `word-ends.ts` uses it and computes the same ends as before; `tidyWords` stays there. The comment "Starts are exact and never change" becomes "Starts are corrected before, in `word-starts.ts`".

**Rule.** A *pause* is a run of at least 0.15 s (15 frames) at or below `silenceDb`. A *loud* frame is above `speechDb - 18 dB`; a breath is louder than a pause, but not loud. The *span* of a word runs from its start to the start of the next word (the last word: to its own end). Frame of a time: `Math.floor(seconds / FRAME_SECONDS + 1e-6)`.

1. **The start lies in a pause.** The frame of the start is silent, its run of silent frames (in both directions) is a pause, and the run ends before the span does: the start moves to the end of the run.
2. **The start lies in the tail of the word before, or a soft sound fills a part of the pause.** From the start found in 1, take the first pause that begins and ends within the span. When at most 0.1 s of loud frames lie between the start and that pause, **and** at least 0.15 s of loud frames lie between the pause and the end of the span, the start moves to the end of the pause.

The second condition of rule 2 protects a short word with a pause after it ("a … lamp"): there is nothing loud of it after its pause, except a moment of the next word. A start never moves earlier, and never to or past the next start. When the word's given end is not after its new start, the end becomes the end of its span. `speechLevels` gives `null`: the words stay as they are. The input is not changed.

Measured on the 13 sounds of the trial with these values: 260 starts after a silence, middle 0.08 → 0.06 s, worst 0.42 → 0.20 s, over 0.25 s 3 → 0, none worse by more than 0.03 s. Rule 2 acts on 2 words, both the "and" after "thirty days,". The result is the same for every mix of 0.08 to 0.2 s loud before, 0.1 to 0.2 s loud after, and 12 to 20 dB.

### One request to Google

`transcribe/` and `speak/` use the same address, key and errors. The shared part knows no service and no words for the user:

```ts
// lib/server/google-interactions.ts (new; code moved out of transcribe/google.ts)
export type GoogleFailure = 'missing-key' | 'rejected-key' | 'rate-limit' | 'timeout' | 'unreachable' | 'not-json' | 'failed';
export class GoogleRequestError extends Error { readonly failure: GoogleFailure; readonly status: number | null }
/** Sends one request with `store: false` and answers its JSON. The key goes in a header only. Never repeats a request. */
export async function postInteraction(body: Record<string, unknown>, signal: AbortSignal): Promise<unknown>;
/** Every entry of `steps[].content[]` of an answer; parts of another shape are skipped. */
export function contentOf(reply: unknown): unknown[];
```

- Key: `GEMINI_API_KEY`, else `GOOGLE_API_KEY`; blank counts as missing, and then nothing is sent.
- The sorting of errors is today's (`errorFor`, `fetchError`, the `SyntaxError` case). `status` is the HTTP status, `null` when there was no answer. The message of `GoogleRequestError` is its `failure` word, never the service's text.
- `transcribe/google.ts` keeps its messages and kinds and turns a `GoogleRequestError` into its `TranscribeError`. Its tests pass **without a change**.

### Speech service: `speak/`

```ts
// speak/types.ts
export type SpeakErrorKind = 'no-key' | 'rate-limit' | 'timeout' | 'unreachable' | 'bad-reply' | 'failed';
/** Its message is safe to show. */
export class SpeakError extends Error { readonly kind: SpeakErrorKind }
export interface SpeechService {
  /** Mono samples from -1 to 1 at VOICE_SAMPLE_RATE. The adapter converts what its service sends. */
  speak(text: string, voice: SpeechVoice, signal: AbortSignal): Promise<Float32Array>;
}
// speak/google.ts
export const googleSpeech: SpeechService;
export function soundFromReply(reply: unknown): Int16Array; // 24 kHz; exported for its tests
// speak/resample.ts
export function from24kTo16k(samples: Int16Array): Float32Array;
// speak/index.ts
/** The script as one 16 kHz voice WAV. */
export async function speakText(text: string, voice: SpeechVoice): Promise<{ wav: Uint8Array; durationSeconds: number }>;
export { SpeakError, type SpeakErrorKind } from './types';
// lib/wav.ts: today's readVoiceWav with the rate as a parameter; readVoiceWav(bytes) calls it with VOICE_SAMPLE_RATE
export function readWav(bytes: Uint8Array, sampleRate: number): ReadWavResult;
```

**Request** (tried in TS0.4): `model: 'gemini-3.8-flash-tts'`, `store: false`, `input: [{ type: 'user_input', content: [{ type: 'text', text }] }]`, `response_format: { type: 'audio', mime_type: 'audio/wav' }`, `generation_config: { speech_config: [{ voice }] }`. No `sample_rate`: the service refuses it. `text` is the script with `trim()`, line breaks kept.

**Answer.** A `status` other than `completed` is `failed`; without one, the content decides. The sound is the first content of type `audio` with a text `data` (base64), read with `readWav(bytes, 24_000)`. No such content, another rate or an unreadable WAV: `bad-reply`.

**24 to 16 kHz.** `wav.ts` has no resampling: the recorder lets the browser do it (`OfflineAudioContext`), which a server does not have. So one pure function: a low-pass at 7,600 Hz (windowed sinc, Hann window, 32 samples to each side) whose value is taken every 1.5 samples. Only two sets of 65 weights exist, for whole and for half positions: compute them once and scale each set to the sum 1. Don't compute a sine per sample. Samples outside the sound count as 0. Length: `Math.floor(samples.length * 2 / 3)`. Tried: 5 minutes take about 1 s.

**Limits**, for the lab and the route:

```ts
// apps/story/src/lib/narration.ts
export const SPEECH_VOICES = ['Sulafat', 'Charon', 'Achird'] as const; // the three of the trial
export type SpeechVoice = (typeof SPEECH_VOICES)[number];
export const DEFAULT_SPEECH_VOICE: SpeechVoice = 'Sulafat';
export const MAX_SCRIPT_WORDS = 360; // about 2 minutes; the longest request of the trial had 363 words and 122 s
export const MAX_SCRIPT_CHARS = 4_000;
/** What is wrong with a script, in words for the author, or null. */
export function scriptProblem(text: string): string | null;
```

`scriptProblem`, first match: no letter or digit: "Write or paste a script first."; more words: "The script has 412 words. At most 360 (about 2 minutes) can be read at once."; more characters: "The script is too long. At most 4,000 characters can be read at once."

**Time limit** 180 s: 122 s of speech took 30 s.

**Errors.** No automatic retry. The text and the status of the route:

| Kind | When | Message | Status |
|---|---|---|---|
| `no-key` | No key set | A generated voice needs a Google key. Add GEMINI_API_KEY to apps/story/.env.local and restart the app. | 401 |
| `no-key` | Key refused | Google rejected the key. Check GEMINI_API_KEY in apps/story/.env.local. | 401 |
| `rate-limit` | 429 | Google's limit for this key is reached. Wait a minute and try again. If that does not help, the free amount of the day is used up: try again tomorrow. | 429 |
| `timeout` | 180 s passed | Google did not answer within 3 minutes. Try again, or with a shorter script. | 504 |
| `unreachable` | `fetch` failed | Could not reach Google. Check the internet connection and try again. | 502 |
| `bad-reply` | No usable sound, not JSON, longer than 5 minutes | Google's answer had no usable sound. Try again. | 502 |
| `failed` | Anything else | Google could not make the voice (error 503). Without a status: Google could not make the voice. | 502 |

### Files

```ts
// lib/voice-record.ts
/** Who speaks. Both fields are missing for the user's own recording, as in every file written before TS1. */
export interface VoiceOrigin { source?: 'generated'; /** Name of the generated voice. */ voice?: string }
export interface VoiceRecord extends VoiceOrigin { service: string; lines: string[]; transcript: Transcript }
export const voiceOriginSchema: z.ZodType<VoiceOrigin>;
```

`service` stays the transcription service. `voiceRecordSchema` gets the two optional fields; old files are valid and stay "own recording". Both fields are also in the file before the words are there (`{ lines, source, voice }`), because the question before replacing needs them.

```ts
// lib/server/scripts-store.ts
export const LAB_FILE_KINDS = ['script', 'outline', 'spec', 'review', 'narration'] as const; // '.narration.md'
export async function writeVoiceSound(name: string, bytes: Uint8Array, lines: readonly string[], origin?: VoiceOrigin): Promise<void>;
/** Who speaks in the saved voice; {} for an own recording, a broken file, or none. */
export async function readVoiceOrigin(name: string): Promise<VoiceOrigin>;
```

- `updateVoiceLines` (*Match again*) already keeps other fields.
- The script is in the app's own `scripts/` and in git, like the spec. The voice is in the shared folder (`voice-dir.ts`) and not in git.

### Route `/api/speak` (dev only)

```ts
const body = z.object({
  name: z.string().regex(SCRIPT_NAME),
  text: z.string().max(20_000),
  voice: z.enum(SPEECH_VOICES).default(DEFAULT_SPEECH_VOICE),
  /** The author agreed that their own recording is replaced. */
  replaceRecording: z.boolean().default(false),
});
```

`POST`, in this order:

1. `devOnly()`. A bad body: 400 "Send a story name and a script." `scriptProblem(text)`: 400 with its text.
2. Read the saved sound and its origin. A sound without `source: 'generated'` and no `replaceRecording`: **409** `{ error: 'This story has your own recording.', kind: 'own-recording' }`. Nothing is written or sent.
3. Write `<name>.narration.md`. The text is safe, whatever happens to the voice.
4. `speakText`. On an error the old voice is still there, untouched.
5. Read the saved sound again. When it is not the same as in 2 (replaced, deleted or new): 409 `{ error: 'The voice of this story was changed meanwhile, so the new one was not saved. Make it again.', kind: 'changed' }`.
6. `writeVoiceSound(name, wav, segments, { source: 'generated', voice })`; `segments` are the texts of `splitSegments(text)`. This removes the old words first, as for a recording.
7. Answer `{ name, durationSeconds }`.

A `SpeakError`: `{ error, kind }` with the status from the table. Anything else: 502 `{ error: 'Google could not make the voice.', kind: 'failed' }`, without detail.

**The words come from a second request**, the existing `/api/transcribe`, sent by the lab. So the lab can show two steps, and **when the transcription fails, the voice is saved, can be heard, and only the second step is repeated**: the voice is not paid for twice. `/api/transcribe` now keeps the origin: `{ service, lines, ...origin, transcript }`, with `readVoiceOrigin` read beside `readVoiceLines`.

`GET /api/voice` answers `origin` beside `record` when there is a sound. `PUT` stays: a recording has no origin, so it simply replaces a generated voice.

### Lab

`1 · Describe` becomes `1 · Start`:

```
1 · Start        (•) Describe it   ( ) Use my script
```

*Describe it* is chosen at first and shows the `BriefPanel` of today, unchanged. *Use my script*:

```
Your script becomes a voice. A line break starts a new segment.
[ New script ▾ ]                    ← or a saved one: script-warehouse, …
┌──────────────────────────────────────────────┐
│ (text box, 8 rows)                           │
└──────────────────────────────────────────────┘
[Use the lines of "uc-voice-001"]   ← only while the box is empty and a saved story is open
Voice [Sulafat ▾]  [Make voice]     103 words
Sends the text and the voice to Google. With a free key, Google may use them to improve its products.
▶ ───●──────────────── 0:12         ← <audio controls>
Voice: Sulafat · saved as can-local-ai-power-your-photo
 1   0.0   3.6 s  Can local AI power your photo and video library?
 2   3.6   6.3 s  Can your PC do what Google Photos …
 3   not heard    Find a photo or video by …
```

**The voice before any story exists.** The script has a name of its own, and the voice is saved under it. The panel has its own `<audio>` with the sound from `/api/voice`, as *4 · Voice* has. The tabs on the right don't change; they show the draft from TS3 on.

**Name.** Set when the first voice is made, from the first 6 words: `slug` of `GeneratePanel`, or `script` when that gives nothing ("generated"). When a `script` or `narration` file has the name, `-2`, `-3`, … is added. It then stays, also when the text changes. *New script* starts without a name. A saved script keeps its own.

**What the panel shows** depends on the text and the saved voice of its name (`narrationView`):

| State | When | Shows |
|---|---|---|
| `none` | No voice | Segments without times, already while typing |
| `untimed` | A sound without words | Player, "The voice is saved, but its words have no times yet.", button *Find the times* |
| `ready` | The saved lines and the segments of now have the same words, joined (`hasSameWords`) | Player, segments with times |
| `changed` | Other words | Player, segments without times, "The text has changed since the voice was made. Make the voice again to hear it." |
| `unmatched` | `segmentTimes` gives `null` | Player, segments without times, "The voice does not fit the script. Make it again." |

So a new line break, or another comma, needs no new voice: the segments are cut anew and get their times at once. A saved own recording with words gives times in the same way; the line then says "Your recording" instead of "Voice: Sulafat".

**Make voice** (*Make voice again* when there is a sound). Disabled while something runs, while the saved voice is busy, and while `scriptProblem` says something; a text that is too long shows that message.

1. "Making the voice… This takes about a quarter of the speaking time."
2. An own recording (409): `window.confirm('This story ("uc-voice-001") has your own recording. Replace it with a generated voice? The recording is then deleted and can\'t be restored.')`. *No* ends it without a message, *Yes* sends the request again with `replaceRecording: true`. The server decides, so the question also comes when the recording was made in another copy of the app.
3. "Finding the time of each segment…"
4. The saved voice is loaded. Nothing plays by itself.

An error is shown under the buttons (`role="alert"`). Text box and voice choice stay usable meanwhile; the choice of a saved script does not.

**Play from a segment.** A click on a row plays from 0.1 s before its start (not below 0): a start can be a little late, and the first sound must not be cut. Rows without a time can't be clicked. One sound plays at a time: `ScriptLab` does that for the whole page already.

**Leaving a text.** Choosing another script while the text is not empty and differs from the one last opened or sent: `window.confirm('Leave this text? It is saved when its voice is made.')`.

**One voice, two places.** *4 · Voice* and this panel can be about the same story. Then both use the same `SavedVoice`, or one would show an old sound after the other changed it:

```ts
// use-narration.ts
export interface NarrationState {
  name: string | null;
  text: string;
  setText: (text: string) => void;
  speaker: SpeechVoice;
  setSpeaker: (voice: SpeechVoice) => void;
  /** Names of the saved scripts. */
  saved: string[];
  step: 'idle' | 'speaking' | 'timing';
  problem: string | null;
  voice: SavedVoice;
  view: NarrationView;
  /** Opens a saved script, or an empty one with null. Asks first when text would be lost. */
  open: (name: string | null) => Promise<void>;
  /** Takes the lines of a story as the script, under the name of the story. */
  useLines: (name: string, lines: readonly string[]) => void;
  makeVoice: () => Promise<void>;
  findTimes: () => Promise<void>;
}
export function useNarration(story: { name: string | null; voice: SavedVoice }): NarrationState;
```

Inside: `const own = useSavedVoice(name === story.name ? null : name, true)`, and `voice` is `story.voice` when `name` is not null and equals `story.name`, else `own`. After making, `setName(target)` loads the voice by itself when the name is new; otherwise call `reload()` of the **latest** `voice`, kept in a ref. The `voice` of the render in which the button was pressed can belong to another story by then, and its `reload` would put that story's sound in the wrong place.

```ts
// narration-view.ts (pure)
export interface SegmentView { text: string; time: { startSeconds: number; durationSeconds: number } | null; status: LineStatus | null }
export type NarrationView = { state: 'none' | 'untimed' | 'ready' | 'changed' | 'unmatched'; segments: SegmentView[] };
export function narrationView(text: string, voice: Pick<SavedVoice, 'hasSound' | 'record'>): NarrationView;
export function narrationName(text: string, taken: readonly string[]): string;
```

A record with an empty `lines` (not known) goes on to `segmentTimes`.

**A voice for a story that exists.** *Use the lines of "…"* fills the box with the spoken lines of the open story, one per line, under the story's name. With it a story like `uc-voice-001` is read by a generated voice and plays with it on the *Play* tab: that is UC-VOICE-004, and the way to judge its *eye* criteria and the question before a recording is replaced. A story line of several sentences gives several segments; the *Play* tab then says that the number of lines changed, and *Match again* settles it.

### Which criterion is checked where

| Criterion | Test |
|---|---|
| AC-TXT-001-1, -2, -3 | `packages/story-core/src/__tests__/acceptance/txt-001.test.ts` (TS1.1) |
| AC-TXT-001-4 | same file, with `voice-clean-read` and a transcript with missing segments (TS1.1) |
| AC-TXT-001-5 | same file: the segment has status `missing`; `apps/story/.../lab/__tests__/narration-panel.test.ts`: its row says "not heard" (TS1.3b) |
| AC-TXT-001-6 (*eye*) | Preview; also `api/speak/__tests__/route.test.ts` (TS1.2c) and `use-narration.test.ts` (TS1.3b) |
| AC-TXT-001-7 (*eye*) | Preview; also `narration-panel.test.ts` (TS1.3b) |
| AC-VOICE-004-1 | `apps/story/.../lab/__tests__/use-lab-voice.test.ts` (the real path: two records that differ only in their origin; TS1.3a) and `packages/story-core/src/__tests__/acceptance/voice-004.test.ts` (where the checker looks; TS1.1) |
| AC-VOICE-004-2, -3, -4 (*eye*) | Preview (TS1.3b) |

## Steps

### [x] TS1.1 Segments and their times (story-core)
- Files:
  - `packages/story-core/src/voice/narration.ts` (create): `ScriptSegment`, `splitSegments`, `TimedSegment`, `segmentTimes`, as designed. Word lists and numbers are named constants with a comment
  - `packages/story-core/src/index.ts` (change): export the two functions and the two types
- Tests:
  - `src/__tests__/narration-scripts.ts` (create): the text of the four scripts (from P0) and their expected segments
  - `src/__tests__/acceptance/txt-001.test.ts` (create), tests named with the whole criterion ID:
    - `AC-TXT-001-1`: for each of the four scripts the words of the segments, joined, are the words of the script, and `before + text` joined is the script;
    - `AC-TXT-001-2`: `script-media-library` gives exactly its 11 lines; a break in the middle of a sentence starts a segment (`script-warehouse`, lines 4 to 6); also with `\r\n`;
    - `AC-TXT-001-3`: "2.4", "e.g.", "Dr." and the list in "It covers checkout, refunds and fraud."; also the 23-word list;
    - `AC-TXT-001-4`: the 11 segments of `script-media-library` on `voiceTranscript('voice-clean-read')` start at 0.4, 4.02, 10.76, 15, 21.05, 22.76, 27.57, 31.18, 32.6, 38.04 and 43.62 s; each ends where the next one starts; the last ends at `durationSeconds`; all are `found`;
    - `AC-TXT-001-5`: one of them left out of the transcript is `missing`, lies between its neighbours, and the others keep their starts
  - `src/__tests__/voice-narration.test.ts` (create): the expected segments of the four scripts; every row of *More cases*; blank script; leading white space goes to `before` of the first segment; tabs and double spaces stay; a line `---` is a segment; the join rule for every text of this file. `segmentTimes`: missing at the start, in the middle (two next to each other share by words), at the end; no gap gives 0 s; a wordless segment; nothing heard gives `null`; input not changed
  - `src/__tests__/acceptance/voice-004.test.ts` (create): `AC-VOICE-004-1`: the demo `uc-voice-001` with `voice-clean-read`, once as it is and once from an object with `source: 'generated'` and `voice: 'Sulafat'` beside its words: equal `matchVoice`, `resolveTimeline`, and `captionAt` at the middle of every word
- Docs: `packages/story-core/AGENTS.md`: `narration.ts` in the row of `voice/`. `docs/product-modules/story/script-to-draft.md`: section *How a script is cut into segments*, the rules in plain words with three examples
- Acceptance: `pnpm --filter @visual-flow/story-core test`, `typecheck` and `lint` pass; no existing test changed
- Parallel: yes (with TS1.2a and TS1.2b)

### [x] TS1.2a Word starts from the sound
- Files, all in `apps/story/src/lib/server/transcribe/`:
  - `sound-levels.ts` (create): moved from `word-ends.ts`, plus the speech level
  - `word-starts.ts` (create): `correctWordStarts`
  - `word-ends.ts` (change): uses `sound-levels.ts`; new comment
  - `index.ts` (change): starts, then ends
- Tests:
  - `__tests__/synthetic-sound.ts` (create): the helpers `sound`, `tone`, `quiet`, `word` from `word-ends.test.ts`, made in code with a fixed seed. `word-ends.test.ts` only imports them; its cases stay
  - `__tests__/word-starts.test.ts` (create). Speech at -20 dB; starts within 0.02 s:
    - start in a pause: tone 0.5, quiet 0.6, tone 0.4; words 0 to 0.7 and 0.7 to 1.5: the second starts at 1.1;
    - breath (the shape of the trial's worst case): tone 0.5, quiet 0.05, noise 0.12 at -42 dB, quiet 0.17, tone 0.57; words 0 to 0.44, 0.44 to 1.11, 1.11 to 1.41: the second starts at 0.84;
    - short word before a pause: tone 0.46, quiet 0.3, tone 0.4; words 0 to 0.4, 0.4 to 0.81, 0.81 to 1.16: nothing moves;
    - an exact start, and a gap of 0.12 s: nothing moves;
    - a soft word that is all below the limit (its pause ends with its span): nothing moves;
    - the last word starts in the silence at the end: nothing moves;
    - noise at -45 dB in the room: the first case still works; noise 8 dB below speech: nothing moves;
    - the given end lies before the new start: the end becomes the next start;
    - starts never go down; no words; input not changed
  - `__tests__/index.test.ts` (add): a second word given at 1.5 s starts at 2.5 s, and the first still ends at 0.5 s
- Docs: ADR-005, row *Ends of words*: one sentence that starts are corrected too since TS1, with a link to ADR-006. ADR-006, row *Time of each word* and *Checked in TS0.4*: the second rule and its numbers. `voice.md`, *Notes*
- Acceptance: `pnpm --filter @visual-flow/story test` passes; `git diff` of `word-ends.test.ts` shows only the moved helpers
- Parallel: yes (with TS1.1 and TS1.2b)

### [x] TS1.2b Speech service
- Files in `apps/story/src/lib/`:
  - `server/google-interactions.ts` (create), `server/transcribe/google.ts` (change: uses it; same messages)
  - `wav.ts` (change): `readWav` with a rate; `readVoiceWav` calls it
  - `narration.ts` (create): voices, limits, `scriptProblem`
  - `server/speak/types.ts`, `google.ts`, `resample.ts`, `index.ts` (create)
  - `apps/story/.env.example` (change): the Google key is also used for the generated voice
- Tests (stub `fetch`, invented answers made in code):
  - `server/__tests__/google-interactions.test.ts`: the key in a header only; `GOOGLE_API_KEY` as second choice; blank key sends nothing; one case per failure; one request even after an error; no service text in the error; `contentOf` with odd shapes
  - `server/speak/__tests__/resample.test.ts`: length; silence; a 1 kHz tone keeps its size and its place in time (largest difference below 0.001, the first and last 100 samples left out); a 10 kHz tone is at least 60 dB lower, so it does not come back as 6 kHz; no samples
  - `server/speak/__tests__/google.test.ts`: the exact request, **without** `sample_rate`; the sound found behind other steps; no audio content, `data` that is no text, a 16 kHz WAV, an empty one: `bad-reply`; other `status`: `failed`; each row of the error table, without the key, the script or the service's text in the message
  - `server/speak/__tests__/index.test.ts`: a 24 kHz sound of 3 s gives a WAV that `readVoiceWav` accepts, 3 s long; more than 5 minutes: `bad-reply`; the signal is passed on
  - `lib/__tests__/narration.test.ts`: `scriptProblem` at 360 and 361 words, 4,000 and 4,001 characters, blank, only `---`
  - `lib/__tests__/wav.test.ts` (add): `readWav` with 24,000 reads a 24 kHz WAV with the right length and refuses 16 kHz
- Docs: none beyond the comment in `.env.example`
- Acceptance: `pnpm --filter @visual-flow/story test` and `typecheck` pass; `transcribe/__tests__/google.test.ts` is unchanged
- Parallel: yes (with TS1.1 and TS1.2a)

### [x] TS1.2c Files and routes
- Files in `apps/story/src/`:
  - `lib/voice-record.ts`, `lib/server/scripts-store.ts` (change): as designed; the comment at the top names `.narration.md`
  - `lib/server/same-sound.ts` (create): `isSameSound(a: Uint8Array | null, b: Uint8Array | null): boolean`, moved from the transcribe route; two `null` are the same
  - `app/api/speak/route.ts` (create)
  - `app/api/transcribe/route.ts` (change): keeps the origin
  - `app/api/voice/route.ts` (change): `origin` in `GET`
  - `app/api/scripts/route.ts` (change): only `script` and `review` must be JSON. Today a `spec` is refused as "must be JSON", so *Save* fails for a story with a spec
  - `components/lab/lab-api.ts` (change): `'narration'` in `LabFileKind`
- Tests:
  - `app/api/speak/__tests__/route.test.ts` (create; store and `speak` mocked): 404 outside development; bad bodies; `scriptProblem` as 400; default voice; order of the writes (script before the service is asked, voice after); an own recording gives 409 `own-recording`, writes nothing and asks no service; with `replaceRecording` it goes on; a generated voice is replaced without a question; the sound changed, deleted or added meanwhile: 409 `changed` and no voice written; each `SpeakErrorKind` with its status and no voice written; an unknown error shows no detail; the saved lines are the segments, with their origin
  - `app/api/transcribe/__tests__/route.test.ts` (extend the mock): the record of a generated voice keeps `source` and `voice`; the old cases stay
  - `app/api/voice/__tests__/route.test.ts` (extend the mock): `origin` with a sound, none without
  - `app/api/scripts/__tests__/route.test.ts` (create): a narration and a spec are saved as text; a script that is not JSON is refused; read and list by kind `narration`
  - `lib/server/__tests__/voice-store.test.ts` (add): origin before and after the words; a file from before TS1 (without the fields) is a valid record with origin `{}`; a new recording removes the origin; `updateVoiceLines` keeps it; a narration does not show up as a voice or a script
- Docs: `voice.md`: what `<name>.voice.json` holds, and who speaks
- Acceptance: `pnpm --filter @visual-flow/story test` and `typecheck` pass
- Parallel: no (needs TS1.1 and TS1.2b)

### [x] TS1.3a The lab knows a generated voice
Nothing new to press yet. The places that say "recording" to a generated voice are put right.
- Files in `apps/story/src/components/`:
  - `lab/voice-api.ts`: `fetchVoice` also answers `origin` (`{}` when missing). New: `speakScript(request: { name: string; text: string; voice: SpeechVoice; replaceRecording: boolean }): Promise<'made' | 'own-recording'>`, which throws the route's `error` for anything else
  - `lab/use-saved-voice.ts`: `origin: VoiceOrigin` in `SavedVoice`; `{}` after a take is saved and after *Delete*
  - `lab/use-play-from.ts` (create): `usePlayFrom(): { playerRef: RefObject<HTMLAudioElement | null>; playFrom: (seconds: number) => void }`, moved out of `SavedView`
  - `lab/VoiceViews.tsx`, `lab/VoicePanel.tsx`: for a generated voice the line "Generated voice: Sulafat", the button *Record my voice* instead of *Record again*, and the question "Delete the generated voice and its words?". Its privacy line says "voice" instead of "recording"
  - `TimingSwitch.tsx`, `StoryViewer.tsx`: an optional `voiceLabel`, default "My voice". `ScriptLab.tsx` passes "Generated voice"
- Tests:
  - `lab/__tests__/use-lab-voice.test.ts` (add) `AC-VOICE-004-1`: a record and the same record with `source: 'generated'` and `voice: 'Sulafat'` give equal projects, timelines and captions. Its test object gets `origin: {}`
  - `lab/__tests__/use-saved-voice.test.ts` (add): the origin is loaded, is `{}` when the answer has none, and goes with a new take
  - `lab/__tests__/voice-panel.test.ts` (add): the words for a generated voice; an own recording as before
  - `lab/__tests__/voice-api.test.ts` (create): `speakScript` with 200, 409 `own-recording`, 409 `changed`, 429
  - `__tests__/story-viewer-voice.test.ts` (add): the label
- Docs: none (with TS1.3b)
- Acceptance: `pnpm --filter @visual-flow/story test` and `typecheck` pass; with an own recording the lab looks as before
- Parallel: no

### [x] TS1.3b *Use my script* ⏸ preview before the commit
- Files in `apps/story/src/components/lab/`:
  - `narration-view.ts`, `use-narration.ts` (create): as designed
  - `SegmentList.tsx` (create): props `{ segments: readonly SegmentView[]; onPlayFrom: (seconds: number) => void }`. An `<ol aria-label="Speech segments">`; a row with a time is a button: number, start and length with one decimal, text. `missing`: "not heard" in amber in place of the times; `weak`: the times, and "partly heard" after the text
  - `NarrationPanel.tsx` (create): props `{ narration: NarrationState; story: { name: string; lines: readonly string[] } | null }`; everything of *Use my script*
  - `StartPanel.tsx` (create): props `{ source: StartSource; onSourceChange: (source: StartSource) => void; describe: ReactNode; script: ReactNode }`, `StartSource = 'describe' | 'script'`; a radio group with the label "Start from"
  - `ScriptLab.tsx` (change): the section `1 · Start` with `StartPanel`; `useNarration({ name, voice: savedVoice })`; the voice of the open story is also loaded while *Use my script* is chosen. `story` is the open saved story with its lines that are not blank, or null. The file stays under 460 lines
- Tests in `lab/__tests__/`:
  - `narration-view.test.ts`: each state; a new line break and another comma stay `ready` with new times; an own recording gives times; unknown lines; a missing segment; `narrationName`: "can-local-ai-power-your-photo" for S1, `-2` and `-3` when taken, text without Latin letters, long words (always fits `SCRIPT_NAME`)
  - `use-narration.test.ts` (jsdom, APIs mocked): make a voice for a new text: order of the calls, name, loaded voice; the name stays when the text changes; own recording: *No* sends nothing more, *Yes* sends `replaceRecording: true`; the speech fails: no transcription, the old voice stays, problem shown; the transcription fails: state `untimed`, and *Find the times* asks only for the transcription; the story of the lab changes while the voice is made: its voice is not mixed up; opening another script asks when text would be lost
  - `narration-panel.test.ts` (jsdom): `AC-TXT-001-5` the row of a segment that was not heard says so; `AC-TXT-001-7` a click sets the player 0.1 s before the start, not below 0, and plays; *Make voice* is disabled for a blank text and for one that is too long, with the reason; progress texts; privacy line; *Use the lines of …* only with an empty box and an open story
  - `script-lab-narration.test.ts` (jsdom): the whole lab: *Describe it* at first, and the brief is still there after switching to *Use my script* and back
- Docs:
  - `script-to-draft.md`: status `InProgress`, US-TXT-001 `Done`, *What the user does in the lab*, limits (360 words), files; `voice.md`: scenario S3, privacy, *A generated voice*; `motion-verbs.md`, *Script lab*: the section *1 · Start*; `authoring-experience.md`: row D2; `roadmap.md`: TS1 `Done`; README of the story module
  - ADR-006: `;`, `:` and dashes as places to cut, opening clauses and lists, the two requests, 360 words
  - `use-cases/acceptance/voice.md`, UC-VOICE-004: remove "The product manager has not accepted these criteria yet" (accepted in TS0.3). `use-cases/voice.md`: when the product manager accepts the *eye* criteria, `Engine: Supported`, `Demo: script:uc-voice-001`, no *Gaps*; then `check-use-cases --compile --write-index`. When not, leave `NotYet` and say in *Gaps* what is missing
  - Root `AGENTS.md`, Feature map: the row *Story script to draft* with the new files and tests
- Acceptance: `pnpm check` passes. Then ⏸ **the preview**, before the commit. The product manager's key must be in `apps/story/.env.local` of the worktree. Start `pnpm dev:story`, open `http://localhost:3001/lab`:
  1. *Use my script*, choose `script-media-library`, *Make voice*: the voice says the script word for word; 11 segments with times; a click plays from there, without a cut first sound.
  2. The same with `script-first-weeks`: where a sentence is cut into two segments, the voice does not stop.
  3. Paste a text of your own: the name comes from its first words; reload the page, choose it again: text, voice and times are there.
  4. Add a line break: one more segment, with times, without a new voice. Change a word: the panel says that the text has changed.
  5. Open the story `uc-voice-001`, *Use the lines of …*, *Make voice*: the question about your own recording comes. **Keep the recording: answer *No* there.** To hear a story with a generated voice, first save `uc-voice-001` under another name and do it with that one; then *Play*: pictures, captions and voice are in sync.
- Parallel: no

## Risks and edge cases

- **A voice replaces a recording that can't be made again.** The server refuses without a yes, before it writes or sends anything, and looks again before it saves. A `.voice.json` that can't be read counts as an own recording; a `.voice.wav` that can't be read stops the request with an error.
- **The service reads an instruction in the text** ("Say this slowly:"). Speaking styles are out of scope; nothing is added to the text and nothing removed.
- **The voice says another word than the script.** Seen once in the trial, in a long text ("joins the team"). The segment is still found; the transcript in *4 · Voice* shows the word.
- **Two copies of the app** share the voices but not the scripts: a script made in one worktree is not in the list of another one until it is in git.
- **Same first words in another worktree:** its generated voice of the same name is replaced without a question. It can be made again; own recordings are asked for.
- **Sentences without a capital letter** are not cut. The panel shows it at once; a line break helps.
- **Price and limits:** a voice costs about 1.4 cents per minute of speech, twice that from 1 January 2027; *Make voice again* always asks the service again.

## For later phases

- TS3: the spec must keep `ScriptSegment.text` as it is, also double spaces, and `before` shows where a paragraph ends (a hint for a new scene). When the author cuts the script anew, the `lines` in the record are those of the old cut: update them with `saveVoiceLines` when the draft is saved, or the *Play* tab says that the number of lines changed.
- TS3: opening a story does not yet open its script in *Use my script*, and the notices above the stage (`voice-notice-text.ts`) still speak of a recording.

## Deviations from the master plan

Steps:
1. **TS1.2 is split into TS1.2a, b and c, and TS1.3 into TS1.3a and b.** Each is one commit. TS1.1, TS1.2a and TS1.2b touch different files.

Scope, to be confirmed by the product manager:

2. **Added: *Use the lines of "…"*** (approved by the product manager). The master plan has only the way from a new script. But a new script never meets an own recording, and there is no story to it before TS3. Without this button AC-TXT-001-6 and AC-VOICE-004-4 can't be judged in this phase.
3. **Added: a list of saved scripts** in the panel (approved by the product manager). Without it a script and its voice could not be opened again after a reload, nor could the four test scripts be used.

Within the decisions, more exact:

4. Long sentences are also cut at `:`, `;` and dashes, not only at a comma or a joining word. A list that is longer than 20 words stays whole (one case: segment 9 of `script-first-weeks`, 23 words).
5. Word starts get a second rule, for a pause that a soft sound partly fills. With it no start of the trial is off by more than 0.2 s.
6. The limit is 360 words, not 300: it is what the trial covered.
7. `/api/speak` makes and saves the sound; the words come from the existing `/api/transcribe`.

Found on the way: 8. *Save* in the lab fails for a story with a spec, because `/api/scripts` wants a spec to be JSON. Repaired in TS1.2c, where the same line must let a script through.

## Review
<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

### Round 1 (2026-12-14): 11 findings, all fixed

| # | Finding | State |
|---|---|---|
| 1 | After *No* to the question about an own recording, or with a server that can't be reached, the text counted as saved and was dropped without *Leave this text?* | Fixed: it counts only once its voice is made |
| 2 | The list showed *New script* while the panel kept the name of a story, so a new text could go out under that name; after a failed first voice the list stayed old | Fixed: the name is always shown, with "(not saved yet)"; the list is read again after a failure; the question names the story |
| 3 | A WAV held by another program counted as no recording, and its transcript was deleted | Fixed: only a missing file counts as none, `/api/speak`, `/api/transcribe` and `/api/voice` stop with an error; a write that fails leaves the old sound and its record |
| 4 | When the names could not be read, a new script could take the name of another one | Fixed: *Make voice* ends with the error, and nothing is sent |
| 5 | *Use the lines of "X"* silently replaces a script X that is already saved | Fixed: *Make voice* asks first, unless the text is the same (decided by the product manager) |
| 6 | The test "story changes meanwhile" did not check its claim | Fixed |
| 7 | The test of a segment that was not heard gave it no guessed time | Fixed |
| 8 | After 409 `changed` the panel kept showing the old voice | Fixed: the voice is loaded again |
| 9 | `script-to-draft.md` said 300 words | Fixed: 360 |
| 10 | Feature map: a stray dash, missing tests, word starts | Fixed |
| 11 | Roadmap: states of TS0 and TS1 | Fixed: TS0 `Done` (PR #51), TS1 `InProgress` until it is merged |

### Round 2 (2026-12-14): no blocking findings, 6 nits, all fixed

| # | Nit | Fix |
|---|---|---|
| 1 | Two writes for one story at the same moment could lose a new recording | One queue per story in the store (`replaceVoiceSound` looks and writes as one change; recordings and *Delete* go through it too), and temporary names of their own. It covers one running app, not two copies that share the voices |
| 2 | Cleaning up could fail a save that had worked, and a file held for a moment failed it at once | The new record goes into place before the cleanup, whose errors are ignored; a rename is tried again for about 0.4 s |
| 3 | The voice was loaded again only after 409 `changed` | After every failed speech |
| 4 | A script still loading could land under the name of the voice being made | *Make voice* drops it |
| 5 | No way to repeat a failed load in *Use my script* | Button *Try again* |
| 6 | No tests for a cleanup or a way back that fails | Added |
