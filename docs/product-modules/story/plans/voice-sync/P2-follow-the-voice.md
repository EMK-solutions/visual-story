# VS2 — Pictures and captions follow the voice

Master plan: [master-plan.md](./master-plan.md) · Status: in progress

## Context

After this phase a user presses *Play* in the Script lab and hears the recording. Each picture starts to move as its line is spoken, a pause holds the picture, and the sentence shows below the picture with the current word marked. The player also gets two demos without sound, timed by the test transcripts.

VS1 gave us: `SpokenWord`, `Transcript`, `transcriptSchema`, `storyLines` (`packages/story-core/src/voice/`), `VoiceRecord` (`apps/story/src/lib/voice-record.ts`), the routes `/api/voice` and `/api/transcribe`, and the panel *4 · Voice*.

Read first: [ADR-005](../../../../technical-architecture/adr-005-voice-drives-the-story.md), the accepted criteria in [acceptance/voice.md](../../use-cases/acceptance/voice.md) (the contract of this phase), the [spoken texts](./P0-use-cases.md#spoken-texts), [voice.md](../../voice.md), root `AGENTS.md`, `packages/story-core/AGENTS.md`.

**Rules for every step**

1. No test and no agent calls a paid service, reads `.env*`, or opens a recording of the user (`*.voice.wav`, `*.voice.json` in `apps/story/scripts/`). No such file is ever committed.
2. `story-core` stays pure: no React, DOM, Node or clock. Everything public goes through `src/index.ts`.
3. A project without `voice` gives exactly the same result as before this phase. Existing tests are not changed to make them pass.
4. A voice never changes snapshots, scenes, lines or transitions.
5. Functions under 50 lines, files under 400 where possible.

**The steps are built in the order of this file**, not in the order of their numbers. The demos come before the screen work, so that every screen step has something to look at.

## Design

### Where things live

| Part | File |
|---|---|
| Words made comparable | `packages/story-core/src/voice/word-units.ts` |
| Matcher: words to lines | `voice/align.ts` (same folder) |
| From matched words to beat times | `voice/match.ts` |
| Types and schema of `Project.voice` | `types.ts`, `voice/project-voice.ts`, `validate.ts` |
| Beat times to timeline | `voice/retime.ts`, called by `resolveTimeline` |
| Captions | `voice/captions.ts` |
| Data sets as `Transcript` | `fixtures/data-sets/voice.ts` |
| Sound as the clock | `apps/story/src/components/use-media-playhead.ts`, `use-story-clock.ts` |
| Caption band, switch | `apps/story/src/components/Captions.tsx`, `TimingSwitch.tsx` |
| Lab | `apps/story/src/components/lab/use-lab-voice.ts`, `VoiceNotice.tsx`; `apps/story/src/lib/voice-change.ts` |

### Comparing words (`voice/word-units.ts`)

One word can be several to compare ("it's" is "it is"), and several can be one ("twenty six" is one number). So both sides become a list of **units**.

```ts
export interface WordUnit { key: string; isNumber: boolean; from: number; to: number; part: number; parts: number }
/** The words of a line as captions and `VoiceWord.index` count them: split at white space. */
export function lineWords(text: string): string[];
export function wordUnits(words: readonly string[]): WordUnit[];
export function isFiller(key: string): boolean; // um, uh, er, erm, ah, hm, hmm, mm
export function hasSameWords(a: string, b: string): boolean; // equal unit keys, in order
```

`from` and `to` are positions in `words`. `part` of `parts` says which piece of one word the unit is.

Making a word comparable, in this order:

1. Remove accents (NFKD), lower case, curly apostrophes to `'`.
2. `&` becomes "and", `%` "percent", `$5` "5 dollars"; commas inside numbers go.
3. Split at spaces, hyphens, dashes and slashes; remove punctuation at both ends.
4. Contractions: `can't`, `cannot` → can not; `won't` → will not; `gonna` → going to; `…n't` → … not; `'re` are, `'ve` have, `'ll` will, `'d` would, `'m` am, `'s` is.
5. Keep only letters and digits ("A.I." → `ai`), but a decimal number keeps its point. A token with nothing left (a lone dash) gives no unit.

Numbers: neighbouring number units (digits, zero to nineteen, the tens, hundred, thousand, million, billion, and "point" between two numbers) become one unit with `isNumber`.

They never join over a word that ends in `. ? ! … , ; :`, nor over a silence of more than 0.3 s. Without either ("…in twenty twenty-six three things…"), the matcher cuts a joined number where its two parts have the values of the last number of one line and the first number of the next (`voice/number-value.ts`). `hasSameWords` compares the keys in a row, so a comma between two numbers is still no change.

Example: `It’s about 20% or $5 A.I. twenty-six — Photos/Videos` gives `it, is, about, 20, percent, or, 5, dollars, ai, twenty six, photos, videos`.

### The matcher (`voice/align.ts`)

```ts
export type LineStatus = 'found' | 'weak' | 'missing';
export interface AlignedWord { index: number; startSeconds: number; endSeconds: number } // index in lineWords(line)
export interface AlignedLine { status: LineStatus; words: AlignedWord[] }               // a line without words: 'found', []
export interface Alignment {
  lines: AlignedLine[];          // one per input line, in order
  lineOfWord: (number | null)[]; // one per spoken word: position of its line, or null
}
export function alignWords(lines: readonly string[], words: readonly SpokenWord[]): Alignment;
```

It finds the best common sequence of all story units and all spoken units, in order, with one table (dynamic programming). This is what makes skipped lines, added sentences and repeated words harmless.

| Rule | Value |
|---|---|
| Same key | 3, or 2 when it has at most 3 letters |
| Number and number | 3 when the same, else 2.4 (the time matters, not the value) |
| Nearly the same word: both at least 4 letters, at most 1 letter wrong, missing, added or swapped (2 from 8 letters) | 2.4 |
| Anything else | no match |
| Starting a run. A run is a row of matches with no unmatched unit between them, on either side | −2.5, so a lone small word ("the") is never matched |
| Going on with a run inside the same line, instead of across the end of a line | +0.1, only to break ties: a line keeps its last word when a sentence added after it ends with the same word |

With equal scores, take the **latest** spoken copy: trace back from the end, and skip a spoken unit only when that loses nothing. In "and then, then search it" the second "then" is the story's word.

Then:

1. **Share found** per line: a unit weighs 1 when it is a number or has more than 3 letters, else 0.5. Below 1/3 the line is **missing**: drop its matches and fill the table once more without the missing lines, so their words are free for the others. Lines that fall below 1/3 in this second run are missing too. There is no third run.
2. Below 2/3 the line is **weak**. It is still timed by its words, and reported.
3. **Misheard words:** between two neighbouring matches (or an end), when the unmatched story units and the unmatched spoken units without fillers are equally many, and at most 3, pair them in order. These pairs give times, but do not count for the share.
4. A story word lasts from the first to the last spoken word of its units. When one spoken word covers several story words ("it's" for "It is"), its time is split evenly between them.

Export the constants for the tests: `MISSING_SHARE = 1 / 3`, `WEAK_SHARE = 2 / 3`.

A prototype with these values gave the exact `line` column of all three data sets. With any one line, or any two, removed, it reported exactly those. Five added sentences full of the story's own words, at each of 13 places, matched nothing wrongly. 840 by 840 words took 0.3 s.

Not handled on purpose: one word against two ("setup", "set up"), changed word order, a line said in completely different words (it becomes missing).

### `Project.voice`

```ts
// types.ts
export interface VoiceWord { index: number; startSeconds: number; endSeconds: number }
export interface VoiceBeat { beatId: string; startSeconds: number; words?: VoiceWord[] }
export interface ProjectVoice { durationSeconds: number; beats: VoiceBeat[] }
// Project gains: voice?: ProjectVoice
// voice/project-voice.ts
export const projectVoiceSchema: z.ZodType<ProjectVoice>;
export function withoutVoice(project: Project): Project; // the same object when it has no voice
```

- `startSeconds`: when the beat's move starts, lead included. `durationSeconds`: length of the sound. `VoiceWord.index`: position in `lineWords` of the beat's line. VS3 adds cues.
- A beat that has a hold but is **not listed** belongs to the move into the next listed beat.
- `projectSchema` (`validate.ts`) must name `voice`, because Zod drops unknown keys. The schema checks: numbers finite and not negative; starts of beats never go down and are at most the length; within a beat the indexes rise, `end >= start`, and a word starts at or after the end of the word before.
- Reference issues: a `beatId` that does not exist, is listed twice, is out of playing order, or is a scene join (it has no hold of its own); a word index past the end of the line.
- The format version does not change. `resolveTimeline` never throws because of a voice: it skips what it does not know.

### From words to beat times (`voice/match.ts`)

```ts
/** number: counts spoken lines only, from 1, as the voice panel shows them. */
export interface LineReport { beatId: string; number: number; text: string; status: LineStatus }
export interface VoiceMatch { voice: ProjectVoice; lines: LineReport[] }
/** null when no line at all was found. */
export function matchVoice(project: Project, transcript: Transcript): VoiceMatch | null;
```

It works on `resolveTimeline(withoutVoice(project))`; "natural" below means the lengths of that timeline. `LEAD_SECONDS = 0.2`. `MOVE_SHARE = 0.9` is exported from `voice/retime.ts`.

**Which beats are listed.** Go through the holds in order:

| Beat | Listed? |
|---|---|
| The first of the story | Always, with start 0 |
| With words | Yes, also when its line is missing |
| Without words, and its snapshot is interim or its natural hold is 0 | No: a step on the way to the next picture (`place`, `zoom` and `travel` make such stills). When nothing listed follows it, it is listed after all |
| Without words, a key snapshot with a hold | Yes: a picture of its own |

The **moves** of a listed beat are all natural seconds between the hold of the listed beat before it and its own hold: transitions, `via` legs and unlisted holds.

**Where a listed beat starts**

1. A found or weak line: start of its first word − 0.2 s. The first found line of the story gets no lead, so nothing moves before the speaker starts (AC-VOICE-001-5). The first beat of the story always starts at 0.
2. Beats without a time of their own (silent pictures and missing lines, also several in a row) share the time between A, the timed beat before them, and C, the start of the next found line, or the end of the sound when none follows.
   - They start when the last matched word of A ends. When the first of them is a missing line, and words outside the story were spoken between that word and C, they start at the first of those − 0.2 s instead, but not before the last word of A ends: it is probably the line in other words.
   - There must be time for their moves: `need = sum of their moves / 0.9`. In a shorter gap they start earlier, at `max(C − need, middle between the start of A and C)`. So they take time from the end of A, at most half of it. This is the case "no pause before the last line".
   - Without A (the story opens with such beats) they start at 0.
   - Several beats share the time in proportion to their natural length, moves and hold.
3. At the end, every start is raised to at least the start before it, and cut at the length of the sound.

**Words.** `VoiceBeat.words` are the matched words of the line. When the next word of the same line starts at most 0.3 s after a word ends, the word's end moves to that start, so the mark does not flicker. Not when words outside the story lie in between.

Beat starts this must give for *Local AI Media Library* (from a prototype, ±0.01):

| Beat | `voice-clean-read` | `voice-pauses` |
|---|---|---|
| Line 1 | 0.40 | 2.00 |
| Line 5 | 20.85 | 28.68 |
| Line 7 | 27.37 | 40.30 |
| Line 8 | 30.98, its moves shortened from 1.40 to 1.28 | 45.54, not shortened |
| Line 11 | 40.50 | 57.76 |
| Silent picture | 41.62 | 59.10 |
| Line 12 | 43.42 | 61.40 |
| End | 47.49 | 66.16 |

### Timeline (`voice/retime.ts`)

```ts
export function retimed(segments: readonly TimelineSegment[], voice: ProjectVoice): Timeline;
```

`resolveTimeline` computes its segments as today. It returns them unchanged, or `retimed(segments, project.voice)` when there is a voice. Number, kind and order of the segments stay the same; only `startSeconds` and `durationSeconds` change.

- Cut the segments into one **block** per listed beat, each ending with that beat's hold. Transitions and unlisted holds before it are the front of the block. A block lasts from its beat's start to the next listed beat's start, the last one to `voice.durationSeconds`.
- `factor = min(1, 0.9 × block length / front length)`, 1 when there is no front. Every front segment is multiplied by it, and the hold takes the rest. So a move always ends before the next one starts, and a short line still has a moment of rest.
- `TransitionSegment.timing` holds shares of the move, so it needs no change. A transition used by two beats gets a length per use, because segments are per use.
- Tolerant cases: unknown or repeated ids are skipped; the first hold counts as listed with start 0; when the last hold is not listed, it counts as listed with the sound's length as start; a block of length 0 is allowed. A hold's length is the end of its block minus its start, so rounding leaves no gaps.

Seeking equals playing without extra work, because everything still comes from `resolveTimeline` and `stateAt(t)`. Typed text and counting numbers take their share of the hold, as today.

`silences` and `motionIssues` are checks for a story without a voice: run them on `withoutVoice(project)`, and say so in their comments.

### Step mode with a voice (`outline.ts`)

With a voice the line is spoken *while* the picture moves. A step that stops when the hold begins would cut the sentence. So with a voice **a step ends when its line's time ends**: one step, one line.

`OutlineBeat` gets two optional fields, set only when the project has a voice. A joined beat reports those of the hold it shares.
- `enterSeconds`: start of the beat's block.
- `restSeconds`: end of the hold − `min(0.05, hold / 2)`; for the last hold of the story exactly its end.

`isStop` with a voice: only beats that the voice lists, and the last hold of the story. Not a beat whose spoken words last longer than its hold while the next listed picture has no words (no pause): the step plays on and rests on that picture.

`stopTime(stop)` returns `restSeconds` when present. `previousStop` counts the story as held on a stop when the time is before the end of its hold, as today, **or** equals its `stopTime` within 1e-6; otherwise ← would not work at the end of the story. `nextStop` stays as it is.

### Captions (`voice/captions.ts`)

```ts
export interface Caption { beatId: string; words: string[]; current: number | null } // current: position in words
export const MAX_CAPTION_WORDS = 12;
export function captionParts(text: string): string[][];
export function captionAt(project: Project, timeSeconds: number): Caption | null;
```

**Splitting a line.** Up to 12 words: one part. More: the split with the lowest total cost. Each part costs 2, plus:

| What | Cost |
|---|---|
| It ends with `.` `?` `!` `…`, or with the line | 0 |
| It ends with `,` `;` `:` or a dash | 1 |
| The next word is one of *and or but so because while when where which that who if as than then to for with from by in on at of* | 3 |
| Any other break | 8 |
| It has fewer than 3 words | 4 |
| Uneven parts | 0.05 × (words − average)², average = words of the line / fewest possible parts |

Closing quotes and brackets are skipped when looking at the last character. Expected:

| Line | Parts |
|---|---|
| 2 | "Can your PC do what Google Photos and Apple Photos do," / "while keeping your data fully private?" |
| 4 | "Detect faces automatically," / "and recognize family and friends in both photos and videos." |
| 9 | "That's the challenge I took on a few months ago," / "as a proof of concept." |

**With a voice.** The text is always the story's own line, so "um", repeated words and "analyse" never show.
- A part shows from the start of its first timed word until the next caption starts. It stays during a pause and during a silent picture. A part without any timed word starts at the end of the last timed word before it in its line.
- A missing line has no caption. It ends the caption before it when its beat starts, but not before the last word of that caption is said.
- Nothing shows before the first found line starts.
- `current` is the word whose time contains `t` (start included, end not), else `null`.

**Without a voice.** The parts share the hold in proportion to their words. The segment right before the hold shows the first part, as `speechAt` does today. `current` is always `null`.

The computed parts and times are kept per project object in a `WeakMap`, because a project is never changed in place.

### The sound as the clock

```ts
// use-media-playhead.ts: the same `Playhead` interface as usePlayhead
export function useMediaPlayhead(media: HTMLMediaElement | null, durationSeconds: number, startSeconds?: number): Playhead;
// use-story-clock.ts: always calls both hooks; answers with the media one when `media` is not null
export function useStoryClock(media: HTMLMediaElement | null, durationSeconds: number, startSeconds: number): Playhead;
```

`media` can be any media element, so a video can be the clock later. While playing, a `requestAnimationFrame` loop reads `media.currentTime`. `timeupdate` does the same, because a hidden tab has no animation frames. While paused, the time last asked for counts, not what the element rounds it to: the viewer compares stop times to 1e-6.

| Situation | Behaviour |
|---|---|
| `playTo(x)` | Plays. At the first reading ≥ x it pauses and sets the time to exactly x, also in the element |
| `setTimeSeconds` while playing | Jumps and goes on playing; an earlier `playTo` is forgotten. Same as `usePlayhead` |
| Seek, then play in the same call (*Restart*) | Works: the time is kept in a ref and goes to the element before `play()` |
| `ended`, or a reading ≥ `durationSeconds` | Paused, time = `durationSeconds`. A sound slightly shorter or longer than the voice is no problem |
| `play()` refused by the browser | Not playing. An `AbortError` after our own pause is ignored |
| Paused or started from outside (media keys) | `playing` follows; a start from outside forgets an earlier `playTo` |
| Metadata not loaded yet | Seeking and play work; the element catches up |
| `media` is `null` | Seeking works, play does nothing |
| Another element, or unmounted | The old element is paused, `playing` is false, the time stays |

### The viewer

`StoryViewer({ project, soundUrl }: { project: Project; soundUrl?: string | null })`. The sound is a hidden `<audio preload="auto">` inside the viewer.

- `TimingSwitch` shows only when `project.voice` exists: two buttons with `aria-pressed`, *Estimated* and *My voice*. Without `soundUrl` (the demos) the second is called *Voice (no sound)*. It starts on the voice.
- *Estimated* plays `withoutVoice(project)` silently, with `usePlayhead`.
- `SoundSwitch` turns the sound off and on (asked for by the product manager on 2026-12-13). It shows only when there is a `soundUrl` and the timing is *My voice*. It sets `muted` on the element and nothing else: the element stays the clock, so timing, captions and steps are the same with and without sound, also when it is switched while playing. On at first; the choice stays when another story is opened, until the page is reloaded.
- Switching pauses and goes to `stopTime` of the same beat in the other timing. "The same beat" is the last one, joins left out, whose `enterSeconds ?? startSeconds` is ≤ the time.
- With a voice a story starts, and restarts, at 0.
- A jump on the strip goes to `stopTime`, as today. With *Play all* on and a voice it goes to `enterSeconds`, so that *Play* gives that line from its first word.
- Captions are on at first when the project has a voice, else off as today.

`Captions({ caption }: { caption: Caption | null })` stands directly below the stage, above the strip. It replaces the paragraph with `data-testid="speech"` and keeps that test id. While captions are on, the band is always two rows high, also when empty, so nothing below it moves. Text is centred with balanced wrapping (`text-balance`). Each word is a `<span>`; the marked one has `data-current`. The mark changes only colours, never weight, size, padding or border, so the text can't re-wrap. It is not an `aria-live` region: a screen reader would talk over the voice.

### The lab

`useSavedVoice` moves up from `VoicePanel` to `ScriptLab`, because the Play tab needs the sound and the words too. It loads when the voice section is opened **or** the Play tab is shown. `ScriptLab` is not remounted per story, so the hook keeps its state together with the story's name: values of another name read as empty, and late answers for another name are dropped. `VoicePanel` gets `saved: SavedVoice` as a prop and keeps its `key`.

```ts
// lib/voice-change.ts
export type StoryChange = { kind: 'lines'; numbers: number[] } | { kind: 'count'; before: number; now: number };
export function storyChange(recorded: readonly string[], current: readonly string[]): StoryChange | null;
// components/lab/use-lab-voice.ts; `project` is the compiled one
export interface LabVoice { project: Project | null; match: VoiceMatch | null; change: StoryChange | null; isUnmatched: boolean }
export function useLabVoice(project: Project | null, saved: SavedVoice): LabVoice;
```

- `storyChange` leaves out lines without words on both sides and compares with `hasSameWords`. So a corrected comma or a new silent picture is not a change. **An empty `recorded` list means "not known", not "changed"**: the answer is `null`, and the story is matched as usual.
- What the Play tab gets:

| State | Project |
|---|---|
| No transcribed record | Without a voice, no notice |
| Record, story not changed | `{ ...project, voice }` from `matchVoice`, with the sound |
| `matchVoice` gives `null` | Without a voice; `isUnmatched` |
| Story changed | Without a voice (estimated time); the notice offers *Match again* |

- *Match again* writes the current lines into the record (`PATCH /api/voice`). Then nothing counts as changed, and the match runs. Sound and words stay.
- The *Storyboard* tab, the review and everything that is saved keep the project without a voice. The voice is never written into the script.
- `VoiceNotice` stands on the Play tab, above the stage. Built before VS2.5b, after the first preview (the product manager saw no voice and no reason): no recording, not transcribed, not loaded, story changed, does not fit, unsaved story, with a button that opens the recorder. VS2.5b adds *Match again* and the exact lines:

| State | Text |
|---|---|
| Lines changed | "Line 3 changed since the recording, so the story plays on estimated time." With several: "Lines 3 and 5 changed …". With another count: "The story had 12 lines when you recorded it and has 13 now, so it plays on estimated time." Button *Match again* |
| Nothing found | "The recording does not fit this story. Record it again." |
| Lines missing | "Not heard in the recording: 5 · Find similar images. Its picture shows between its neighbours." |
| Lines weak | "Only partly heard: 4 · Detect faces automatically, …" |

- One sound at a time: when a media element on the page starts, the others pause. Starting a recording pauses all.

### The demo story

One script, `apps/story/scripts/uc-voice-001.script.json`, for both demos: `uc-voice-001` with `voice-clean-read`, `uc-voice-002` with `voice-pauses`. Existing verbs can make all pictures. This was tried: 61.3 s without a voice, no overlap or cut-off in any still, nothing crosses, no silence over 2.5 s, something visible at every moment. Write it exactly like this.

`id` `uc-voice-001`, `title` `Local AI Media Library`, `intent` "Show that a local AI can run a private photo and video library". No `start`.

Elements, in this order:

| id | Content |
|---|---|
| `photo`, `video` | icon `lucide:image`, `lucide:video`; tone `primary` |
| `question` | icon `lucide:circle-question-mark`; tone `warning` |
| `search`, `faces`, `similar`, `extract`, `speech`, `more` | card, `variant: icon-top`, `surface: none`. Icon and title: `lucide:search` "Search"; `lucide:scan-face` "Recognize"; `lucide:images` "Find similar"; `lucide:receipt-text` "Extract data"; `lucide:audio-lines` "Transcribe"; `lucide:ellipsis` "And more" |
| `faces-label` | text "Recognize" |
| `hub` | group, `layout: column` |
| `check` | `parentId: hub`, icon `lucide:check` (its backdrop is the circle), tone `positive` |
| `name` | `parentId: hub`, text "Local AI Media Library", `lines: 2` |

Steps, all `place` except the last. `six` is `["search", "similar", "faces", "extract", "speech", "more"]`, the order around the ring. It matters: in most other orders icons cross, or the last zoom cuts one off. `RING` is the picture with body `{ layout: "ring", main: "hub", items: six, size: "large", connect: false }` and `as: "icon"` for each of the six.

| Scene | Line | Step |
|---|---|---|
| The question | 1 | body `{ layout: "sidebar", widths: [50, 50], main: "photo", items: ["video"], size: "hero", mainScale: 2 }`, `opening: ""` (the photo is there first, the video comes with the line) |
| | 2 | `pace: quick`, body `{ layout: "row", items: ["photo", "question", "video"], widths: [22, 56, 22], size: "hero", bigger: "question" }` |
| What it does | 3 | `pace: steady`, body `{ layout: "center", items: ["search"], size: "hero" }` |
| | 4 to 8 | `pace: quick`, `title: { items: [the cards shown so far] }`, `titleSize: "new"`, body `center` with the new card, `size: "hero"`. New cards in the order `faces`, `similar`, `extract`, `speech`, `more` |
| Proof of concept | 9 | `pace: quick`, `RING` |
| | 10 | the same, and `dimmed: six` in the picture |
| | 11 | as 9, and `inside: { hub: ["check"] }` in the body |
| | – | as 9, but `connect: true`; `lines: []`, `rest: 0.1`, `seconds: 0.8` |
| Face detection | 12 | `zoom`, `into: "faces-icon"`, `reveal: ["faces-label"]`, `seconds: 0.9` |

The lines are those of [P0](./P0-use-cases.md#spoken-texts), word for word.

### Lines that draw one after another

P0 wants the lines to the six icons "one after another". Today `place` draws all its lines together, in the last 40% of the move. The change in `verbs/place.ts` is only for a picture that brings **nothing but** engine lines: no new body items, no settle still, nothing entering, leaving, moving, dimming or crossing, and at least two lines that were not drawn before. These lines then get the windows of `staggerWindows(ids, { from: 0, to: 1 })` in the order of `plan.links`. Timing given by the step already wins over `linkTiming` in `builder.ts`. All other pictures keep today's windows.

## Steps

### [x] VS2.1a Comparable words, data sets as transcripts
- Files, in `packages/story-core/src/`:
  - `voice/word-units.ts` (create)
  - `fixtures/data-sets/voice.ts` (create): `voiceTranscript(id: string): Transcript`, length = end of the last word + 1 s; throws for an unknown set and for one without the columns `word`, `start`, `end`. `VOICE_SETS = ['voice-clean-read', 'voice-pauses']`
  - `index.ts` (change): export `lineWords`, `hasSameWords`, `voiceTranscript`
- Tests: `src/__tests__/voice-word-units.test.ts`
  - the example in Design, with `from` and `to`; every contraction and special form; accents; "2,400"; "2.4"; "two point four million" is one number; "point" alone is a word; a lone dash; empty text
  - `hasSameWords` ignores case, commas and curly apostrophes, accepts "it's" for "it is", and sees one changed word
  - `voiceTranscript`: all three sets pass `transcriptSchema`; lengths 47.49 and 66.16; an unknown set and a set without words throw
- Docs: `packages/story-core/AGENTS.md`, row `voice/`
- Acceptance: `pnpm check` passes
- Parallel: no

### [x] VS2.1b The matcher
- Files: `voice/align.ts` (create), `index.ts` (change): export `alignWords` and its types
- Tests: `src/__tests__/voice-align.test.ts`. The texts of the two stories are constants in the test, copied from P0
  - each of the three data sets: `lineOfWord` equals the `line` column (minus 1) for every word; all lines `found`; "Analyse" belongs to "Analyze"
  - `voice-clean-read` without line *n*, for each *n*: exactly that line is `missing`, the other words as before. The same without lines 4 and 5
  - an added sentence that uses the story's words ("And then I thought it worked but it was not as easy as that.") before line 1, between 5 and 6, and after 12: its words are `null`, the rest as before
  - in `voice-pauses` the second "then" is matched, the first and "um" are not; a whole line said twice: the second one counts
  - "We grew 20% to $2.4 million in 2026." against "we grew twenty percent to two point four million dollars in twenty twenty-six"; "It is not easy" against "It's not easy", with the time of "It's" split evenly
  - one misheard first word ("Protect faces…"): the line still starts at it. Half the words of a line different: `weak`. Four of five different: `missing`
  - no words; no lines; only empty lines; nothing in common (all `missing`); a line of one short word: no exception
  - times rise within each line
- Docs: none
- Acceptance: `pnpm check` passes; this test file runs in under 2 s
- Parallel: no

### [x] VS2.2a `Project.voice` and the timeline
- Files: `types.ts`, `validate.ts` (change); `voice/project-voice.ts`, `voice/retime.ts` (create); `timeline.ts` (change: the end of `resolveTimeline`); `motion-lint.ts` (comments only); `index.ts` (change)
- Tests:
  - `src/__tests__/voice-project.test.ts`: `validateProject` and `loadProject` keep the voice; each case the schema refuses; each reference issue; `withoutVoice`
  - `src/__tests__/voice-timeline.test.ts`, with small scripts and voices written by hand:
    - without `voice` the result is the same; with one, kinds, ids and order of the segments are the same
    - a scene join; the same snapshot twice in a row (a block without a move); a return to an earlier snapshot; one transition used twice, with a different length each time; a `via` move of several legs, scaled together; an unlisted silent still goes into the next block
    - a move longer than its beat ends at 90% of it; a beat of length 0
    - unknown and repeated ids; first or last hold not listed; `beats: []`
    - segments touch without gaps and end exactly at `durationSeconds`
    - `stateAt` in random order equals the same times in order; a second voice in place of the first gives the result of the second alone
- Docs: `docs/product-modules/story/model.md` (the optional `voice`), `storyline-playback.md` (new section *Timing from a voice*), `packages/story-core/AGENTS.md`
- Acceptance: `pnpm check` passes; no expectation in an existing test changed
- Parallel: no

### [x] VS2.2b Step mode with a voice
- Files: `outline.ts` (change)
- Tests: `src/__tests__/voice-outline.test.ts`: no new fields without a voice; `stopTime` at the end of the line, the last one exactly at the end; a joined beat; → from 0 visits every stop once; ← from the end, from a stop, and from the middle of a line; a hold shorter than 0.1 s
- Docs: `storyline-playback.md`: where a step rests with a voice, and why
- Acceptance: `pnpm check` passes; `outline.test.ts` unchanged
- Parallel: no

### [x] VS2.2c From a transcript to `Project.voice`
- Files: `voice/match.ts` (create), `index.ts` (change): `matchVoice`, `VoiceMatch`, `LineReport`
- Tests: `src/__tests__/voice-match.test.ts`, with small scripts and made-up transcripts (a helper: lines, seconds per word, pauses)
  - which beats are listed: each row of the table, with `place` and `zoom` steps, and a story that ends with an interim still
  - lead 0.2 s; none for the first found line, also when line 1 is missing; the first beat starts at 0
  - a silent picture with a long pause, with a pause just long enough, and without one (it starts early, takes at most half of the beat before, and the lines around it start on their words); as first beat; as last; two in a row
  - a missing line: between its neighbours; first; last; next to a silent picture; with other words spoken in its place (starts with them)
  - a sentence added between two lines: the picture before it holds
  - starts never go down, also for very short lines spoken quickly; none is after the end
  - numbers in the report count spoken lines only
  - ends of words: a gap of 0.2 s is closed, 0.4 s is not, one with "um" in it is not
  - nothing found, or a story without any words, gives `null`
  - the result passes `validateProject`; the project passed in is unchanged; a project that already has a voice gives the same result as without it
- Docs: `voice.md`: how beats get their times, in short. ADR-005, rows *Timeline* and *Beats without words*: the refinements 2 to 5 under [Deviations](#deviations-from-the-master-plan)
- Acceptance: `pnpm check` passes
- Parallel: no

### [x] VS2.3a Captions in the engine
- Files: `voice/captions.ts` (create), `index.ts` (change)
- Tests: `src/__tests__/voice-captions.test.ts`
  - the three splits in Design; 12 and 13 words; 14 words without punctuation (7 and 7); a closing quote after a full stop; one word; empty; the parts joined give the line
  - with a voice: `null` before the first word; the last caption stays during a pause and a silent picture, without a mark; a missing line has none; a part without timed words; no mark while "um" is said
  - without a voice: parts by share of words, no mark; the move shows the first part; a silent beat gives `null`
- Docs: `storyline-playback.md`, paragraph on captions; `packages/story-core/AGENTS.md`
- Acceptance: `pnpm check` passes
- Parallel: no

### [x] VS2.6a Lines that draw one after another
- Files: `packages/story-core/src/verbs/place.ts` (change), as in Design
- Tests: `src/__tests__/place.test.ts` (add): a ring, then the same ring with lines: the windows start one after the other in item order, the first at 0, the last ends at 1, all lines are drawn at the end. As today: a single new line; a new item together with its line; an item that moves in the same step
- Docs: `docs/product-modules/story/motion-verbs.md`, section on `place`: one sentence
- Acceptance: `pnpm check` passes with **no existing expectation changed**. If the timing of a stored demo changes, stop and report
- Parallel: yes (shares no file with VS2.1a to VS2.3a and VS2.4a)

### [x] VS2.6b The demo script and the accepted criteria
- Files:
  - `apps/story/scripts/uc-voice-001.script.json` (create): as in Design
  - in `packages/story-core/src/__tests__/acceptance/`:
    - `demo-scripts.ts` (create): `DEMO_SCRIPTS`, `DEMO_IDS`, `DemoId` and `demo` move here from `maps-helpers.ts`, and the voice demo is added. `maps-helpers.ts` and `maps.test.ts` change their imports
    - `common.test.ts` (change): the file check covers `uc-map-*` and `uc-voice-*`. AC-COMMON-1 compares the lines that have words, taken from `start?.line`, `step.line` and `step.lines`
    - `voice-helpers.ts` (create): the compiled story, the story with the voice of a data set, start and end of a line from the `line` column, changed transcripts for the variants
    - `voice-001.test.ts`, `voice-002.test.ts` (create)
- Tests: at least one per *auto* criterion, with the whole ID in its name: AC-VOICE-001-1 to -10 and -15, AC-VOICE-002-1 to -6. All run over `VOICE_SETS`, so a set added in VS2.7 is tested too. Notes:
  - 001-2: the move is the first transition of the line's block
  - 001-3: the end of each block's last transition against the next block's start, for every beat
  - 001-5: `stateAt` in steps of 1/60 s through both pauses
  - 001-7: the same `snapshots`, and the same picture at the end of every hold
  - 001-8: `resolveTimeline(withoutVoice(voiced))` equals that of the story
  - 002-1: the middle of every word whose `line` is not null. 002-2: steps of 1/60 s inside every gap over 0.3 s
  - 002-2 and 001-15: the cases under [Two criteria added](#two-criteria-added)
- Docs: `use-cases/voice.md`: `Demo` of cases 001 and 002 is `script:uc-voice-001`. `Engine` stays `NotYet` until VS2.7. Index regenerated: `pnpm --filter @visual-flow/story-core check-use-cases --write-index`
- Acceptance: `pnpm check` passes. By hand: `/lab?script=uc-voice-001` shows the 13 key pictures as described in P0; the question mark is about twice as big as its neighbours; the lines draw one after another
- Parallel: no

### [x] VS2.6c The two demos in the player
- Files, in `apps/story/src/components/`:
  - `voice-demos.ts` (create): `voiceDemo(setId: string): Project`: compiles the script, runs `matchVoice`, adds the voice; throws when nothing is found
  - `Player.tsx` (change): `uc-voice-001` "Follow the voice", `uc-voice-002` "Follow the voice, with pauses"; section *Use cases*, new group *Voice*
- Tests: `__tests__/voice-demos.test.ts`: both build, pass `validateProject`, last 47.49 and 66.16 s, and have the same snapshots
- Docs: `AGENTS.md`, Feature map row *Story voice*: files and tests so far
- Acceptance: `pnpm check` passes. By hand on `/`: both demos play on the voice's timing, without sound
- Parallel: no

### [x] VS2.3b Captions in the player
- Files: `apps/story/src/components/Captions.tsx` (create), `StoryViewer.tsx` (change)
- Tests, in `apps/story/src/components/__tests__/`: `captions.test.ts` (`renderToStaticMarkup`): all words, with spaces between them; one marked word; none; the empty band has the same height class. `story-viewer-captions.test.ts` (jsdom): on at first with a voice, off without; the checkbox removes the band
- Docs: `storyline-playback.md`
- Preview: [part A](#checks-for-the-preview), together with part B after VS2.5a
- Acceptance: `pnpm check` passes, the agent's list is done
- Parallel: no

### [x] VS2.4a The sound as the clock
- Files: `apps/story/src/components/use-media-playhead.ts`, `use-story-clock.ts` (create)
- Tests: `__tests__/use-media-playhead.test.ts` (jsdom), with a stand-in element: an `EventTarget` with `currentTime`, `duration`, `paused`, `play` and `pause`; the test moves time and frames. One case per row of the table in Design. Also: the stop is exact when the element rounds `currentTime`; a stop with `timeupdate` only; no listeners and frames left after unmount. `useStoryClock`: which clock answers, also when `media` appears later
- Docs: none
- Acceptance: `pnpm check` passes
- Parallel: yes (two new files; needs nothing from this phase)

### [x] VS2.4b The viewer with sound and the switches
- Files, in `apps/story/src/components/`:
  - `TimingSwitch.tsx` (create): `TimingSwitch({ source, hasSound, onChange }: { source: TimingSource; hasSound: boolean; onChange: (source: TimingSource) => void })`, `type TimingSource = 'voice' | 'estimated'`
  - `SoundSwitch.tsx` (create): `SoundSwitch({ isOn, onChange }: { isOn: boolean; onChange: (isOn: boolean) => void })`, one button *Sound* with `aria-pressed`
  - `viewer-time.ts` (create): `timeInOther(from: StorylineOutline, to: StorylineOutline, seconds: number): number`; `jumpTime(stop: OutlineBeat, isPlayAll: boolean): number`
  - `StoryViewer.tsx` (change): `soundUrl`, the audio element, `useStoryClock`, the switch, start at 0, jumps
  - `ViewerControls.tsx` (create): the row of controls moves there unchanged, because `StoryViewer.tsx` would grow past 300 lines
- Tests, in `__tests__/`:
  - `viewer-time.test.ts`: both ways for a held line, a moving line, the start, the end, a joined beat; `jumpTime` with and without a voice
  - `story-viewer-voice.test.ts` (jsdom, `play` and `pause` of `HTMLMediaElement.prototype` replaced): no switch without a voice; its names with and without sound; switching pauses and keeps the beat; *Restart* goes to 0; → stops at the end of line 1. The sound switch: not there without sound or with *Estimated*; it mutes the element while playing and does not pause, seek or change the time. `map-loading.test.ts` passes unchanged
- Docs: `storyline-playback.md`: the switch, the clock, steps and jumps with sound
- Preview: [part B](#checks-for-the-preview), after VS2.5a, so that it has sound
- Acceptance: `pnpm check` passes, the agent's list is done
- Parallel: no

### [x] VS2.5a The lab plays the story with the recording ⏸ preview with sound
- Files, in `apps/story/src/`:
  - `components/lab/use-saved-voice.ts` (change): state kept with the story's name; the second argument becomes `isWanted`
  - `components/lab/VoicePanel.tsx` (change): prop `saved`; starting a recording pauses all sounds
  - `components/single-sound.ts` (create): `pauseOtherSounds(root: ParentNode, playing: EventTarget | null): void`
  - `lib/voice-change.ts`, `components/lab/use-lab-voice.ts` (create)
  - `components/lab/ScriptLab.tsx` (change): both hooks; a `play` listener on `document` (capture phase, removed on unmount); `StoryViewer` with the voiced project and the sound's URL. Its `key` also changes when the voice appears, goes away or is replaced
- Tests:
  - `lib/__tests__/voice-change.test.ts`: `[]` gives `null`; the same lines; a comma; case; one word changed (number of the spoken line); two lines; a line added; a silent beat added or removed
  - `components/lab/__tests__/use-saved-voice.test.ts`: loads when wanted, once per story; a late answer for story A does not show on story B; a failed load can be tried again. The `voice-panel*.test.ts` files are adapted to the new prop, with the same expectations
  - `components/lab/__tests__/use-lab-voice.test.ts`: each row of the table in Design; a new record; the script edited; the compiled project itself never gets a voice
  - `components/__tests__/single-sound.test.ts`
- Docs: `voice.md`, step 4 of *What the user does in the lab*
- Acceptance: `pnpm check` passes. By hand: a story without a recording plays as before. Then the product manager previews captions, player and sound with their own recording (parts A and B); VS2.5b starts after their yes, and what they want changed becomes a fix commit
- Parallel: no

### [x] VS2.5b Story changed, lines not heard ⏸ preview before the commit
- Files, in `apps/story/src/`:
  - `lib/server/scripts-store.ts` (change): `updateVoiceLines(name: string, lines: readonly string[]): Promise<VoiceRecord | null>`, `null` when there is no transcribed record
  - `app/api/voice/route.ts` (change): `PATCH ?name=` with JSON `{ lines }` (limits as for `PUT`) answers `{ record }`. `devOnly()`; 400 for a bad name or body; 404 "There is no transcript for this story."
  - `components/lab/voice-api.ts` (change): `saveVoiceLines(name: string, lines: readonly string[]): Promise<VoiceRecord>`; `use-saved-voice.ts` (change): `matchAgain(lines: readonly string[]): Promise<void>`
  - `components/lab/VoiceNotice.tsx`, `voice-notice-text.ts` (create); `ScriptLab.tsx` (change); `voice-text.ts` (change): the panel's meta says "story changed"
- Tests: store and route tests extended (the transcript stays the same; 404 outside development; nothing written on an error). `voice-notice-text.test.ts`: every row of the table, with one and several lines. `voice-notice.test.ts` (jsdom): *Match again* sends the current lines and the notice goes; on an error the message shows and the notice stays
- Docs: `voice.md`, step 5; `motion-verbs.md#script-lab`: one sentence
- Preview: [part C](#checks-for-the-preview). Commit after the product manager agrees
- Acceptance: `pnpm check` passes, the agent's list is done, the product manager has agreed
- Parallel: no

### [ ] VS2.7 ⏸ Test round of the product manager

**Moved:** one round for VS2 and VS3 comes after VS3, see the phase file of VS3 (VS3.4).

- Before: the agent starts the app and sends the address with the [instructions](#instructions-for-the-test-round)
- Files: `docs/product-modules/story/plans/voice-sync/tests/vs2-follow-the-voice.md` (create): date, pace, length, lines found, weak or missing; every *eye* criterion with yes, no and remark; what to change; the decision about VS3. No recording, and nothing that was said outside the script
- After a yes: `use-cases/voice.md`, cases 001 and 002: `Engine` `Supported`, `Gaps` `—`, `Verbs` `place`, `zoom`, `Elements` `icon`, `card`, `text`, `group`, `connector` (`planned:caption` goes); index regenerated. `roadmap.md` row VS2 `Done`; `voice.md`; `docs/product-modules/story/README.md`; `AGENTS.md` Feature map
- A finding that only changes a constant (lead, share of the move) is fixed here; a number that is in the criteria is changed there first. Anything larger becomes a step of its own
- Optional, only when the product manager agrees: real transcripts as data sets. `apps/story/scripts/voice-to-data-set.ts <story> <data-set-id>` is written here and tested with an invented record; **the product manager runs it** (`pnpm --filter @visual-flow/story exec tsx scripts/voice-to-data-set.ts …`). It writes the words, their times and the matched `line`. The product manager checks the `line` column by hand before the commit, because it comes from the matcher that it will test. Then the id goes into the imports of `fixtures/data-sets/index.ts` and into `VOICE_SETS`
- Acceptance: `pnpm check` passes with both cases `Supported`; every *eye* criterion is answered
- Parallel: no

## Checks for the preview

Another checkout may already use port 3001. Leave it alone and start this one with `pnpm --filter @visual-flow/story exec next dev -p 3002 --webpack`.

Parts A and B are one preview for the product manager, after VS2.5a: in the lab, on `uc-voice-001`, with their own recording and sound.

**A. Captions (VS2.3b)**, demo *Follow the voice, with pauses*
- Agent, at 1280 and 1920 px: screenshots at 1 s (empty band), in both parts of line 2, at 23 s ("um": no mark), at 38 s (pause: text, no mark). Stage and controls stand at the same place in all of them
- Product manager: size, place and colour of the mark; do the breaks read well?

**B. Player (VS2.4b)**; the agent uses both demos (no sound) and, for sound, the copy with a tone of part C
- Agent: *Play all*, pause, slider back, → and ← through the whole story, jumps with *Play all* on and off, the switch in the middle of line 6 both ways, *Restart*. A demo without a voice (*Quarterly review*) and a map story in the lab are as before
- Product manager: does a step that ends with its line feel right? Are the names on the switch clear? Do pictures and voice fit, with the sound on and off?

**C. Lab (VS2.5b)**
- Agent, never with a real recording: a copy of the demo script named `agent-voice-check`, with an invented tone as sound and the words of `voice-clean-read` as record, written by a script in the scratch folder. Checks: the story follows the sound; pause, seek, steps, end; each notice; *Match again*; another story opened while loading; panel and story never sound at once. Afterwards delete the three files; `git status` is clean
- Product manager, with your own recording: the story plays with your voice. Change a word in line 3, and press *Match again*

## Instructions for the test round

1. Open `http://localhost:3002/lab?script=uc-voice-001` and unfold *4 · Voice*.
2. Press *Record*. Read the 12 lines at your normal pace. Wait about two seconds before line 12. Press *Stop*, listen, press *Transcribe* (costs less than one cent).
3. Open the *Play* tab, *My voice*, *Play all* on. Play once to the end. Then pause and go on three times, and jump to three places. Then step through the story with *Play all* off.
4. Answer yes or no, with a remark:
   - Are pictures and voice in sync from the first line to the last (001-11), also after pausing and jumping (001-12)?
   - Does the zoom into the face fit "Let's start with face detection" (001-13)?
   - Are the captions readable, without covering the picture (002-7)? Does the text stay still while the mark moves (002-8)? Do long lines break where a reader would pause (002-9)?
   - Do short lines ("And even more.") look rushed?
5. Record again, clearly slower, with longer pauses and one "um". Is it in sync without any change (001-14)? This **replaces** the first recording. To keep both, first save the story under another name (*3 · Script*) and record there.
6. Decide: go on with VS3 as planned, or change something first. For the open question of VS3: in this demo the photo icon is on screen before line 1.

## Two criteria added

Agreed by the product manager on 2026-12-13 and written into [acceptance/voice.md](../../use-cases/acceptance/voice.md):
- AC-VOICE-002-2 also says: no word is marked while a word outside the script is spoken. Test: "um" and the first "then" in `voice-pauses`.
- AC-VOICE-001-15, variant: no pause after line 11. Test: `voice-clean-read` with line 12 spoken 1.9 s earlier.

## Risks and edge cases

| Risk | Handling |
|---|---|
| On short lines the move takes almost the whole line. Line 8: 1.28 of 1.42 s, so the picture rests only 0.14 s | Allowed by the criteria; judged in VS2.7. `MOVE_SHARE` is one constant |
| No pause before line 12: line 11 and the silent picture get about 0.5 s each | Both still show and the lines stay on time, but it looks quick. The instructions ask for the pause |
| Several words at the start of a line are misheard: the line starts a little late | Equal counts of up to three words are paired. Otherwise the line starts at its first recognised word |
| A line said in other words | Counts as missing, starts with those words, and is reported |
| A slow machine | The sound is the clock: the picture skips frames, but never falls behind |
| In a hidden tab a step stops up to 0.25 s late | The time is set back to the exact stop |
| The timeline is computed several times per frame, now with one more pass | One loop over the segments; captions are kept per project |
| Typed text and counting numbers follow the length of the hold, so a long pause slows them down | Same rule as today. The demo has none |
| The change in `place` alters a stored story | VS2.6a stops and reports when an existing expectation changes |
| The maps plan changes the same files (`types.ts`, `validate.ts`, `index.ts`, `roadmap.md`) | Small additions; update from `dev` before the pull request |

## Deviations from the master plan

Confirmed by the lead on 2026-12-13; none changes the scope. Number 6 changes what the audience sees, so the product manager judges it in preview B.

1. **Order and size of the steps.** VS2.1 to VS2.6 are split, and the demo is built before the screens. VS2.4b and VS2.5b also get a preview before the commit.
2. **No lead for the first spoken line.** With 0.2 s the picture would move before the speaker starts, against AC-VOICE-001-5.
3. **A move takes at most 90% of its beat.** The plan says only "shortened".
4. **Two kinds of silent beats.** In-between stills that the verbs create belong to the move into the next line. Only a key snapshot without words is a picture in the gap. The ADR treats all alike, which would start half of a move during the pause before its line.
5. **Missing lines** are timed by the same rule as silent pictures.
6. **With a voice, a step rests at the end of its line**, not at the start of the hold. Otherwise every step would cut its sentence.
7. ***Match again* saves the current lines in the record**, through a new `PATCH /api/voice`. Otherwise the notice would come back after every reload.
8. **`useSavedVoice` moves to `ScriptLab`**, because the Play tab needs it too.
9. **A small change in `place`**: lines draw one after another when a picture brings only lines (P0 asks for it). Existing verbs can make everything else in the story.
10. One demo script serves both cases, and the shared acceptance tests (`common.test.ts`) now cover voice demos.

## Review

<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

### Round 1 (2026-12-13): 2 blocking, 3 nits, 1 plan question

All fixed in the `VS2.fix` commit.

| Finding | Kind | Result |
|---|---|---|
| Spoken numbers were joined over the end of a line: "…in 2026. / Three things…" became one number, and line 2, its picture and its caption came up to 4 s early, with both lines reported as found | blocking | No joining over a mark at the end of a word or a pause over 0.3 s. Without both, a number is cut where its parts are the numbers on the two sides of a line's end |
| A silent `zoom` or `travel` was still a stop with a voice, so a step rested in the middle of the next line | blocking | With a voice only listed beats and the story's last hold are stops |
| A line followed by a picture without words, with no pause between them: the step rested before its last word | plan | Decided by the lead: such a line is no stop, and the step rests on the picture after it. With a pause nothing changes |
| The Play tab said "Press Transcribe" while the transcription was running | nit | "Transcribing your recording…", without a button |
| After a jump with *Play all* on, the strip marked the picture before | nit | With a voice the current stop counts from `enterSeconds` |
| `motion-verbs.md`: lines draw one after another also in a `place` with a spoken line | nit | Corrected |

Left as it is: where the next thing after a line is another spoken line and the speaker makes no pause, a step ends up to 0.25 s before the last word does, because the next picture starts 0.2 s before its first word. A number that is read with a pause or a comma inside ("one thousand, two hundred") is matched as two numbers; at the very start of a line the picture then starts on the second one.

### Round 2 (2026-12-13): no blocking findings, 4 nits

| Finding | Result |
|---|---|
| N4. Numbers side by side in one line ("Three, two, one.") were only partly matched when the transcript has no commas, and the notice said "Only partly heard" | Fixed: a joined number is cut between any two neighbouring numbers of the story, and where only one side fits when both don't |
| N5. The same over the end of a line, when one of the two numbers is heard differently | Fixed by the same change |
| N6. When a line was not heard and its still is interim, the step before it can end before its own last word | Accepted: the notice names the missing line. The other choice would play several lines in one step |
| N7. Deleting a recording that has no transcript shows "Transcribing your recording…" for a moment | Accepted: harmless |
