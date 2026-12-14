# TS2: Pictures that stay while the speech goes on

Master plan: [master-plan.md](./master-plan.md) · Status: in review

## Context

Today a picture has exactly one spoken line: the next line always brings the next picture. After this phase a picture can stay while the speaker goes on for more **speech segments**. Something is shown during the first segment; during the others nothing moves.

Covers UC-VOICE-005, 006 and 007 ([cases](../../use-cases/voice.md#uc-voice-005-the-speech-goes-on-while-the-picture-stays), [criteria](../../use-cases/acceptance/voice.md#uc-voice-005)). There is nothing new for the AI yet: that is TS3.

Read first: [ADR-006](../../../../technical-architecture/adr-006-script-to-draft.md) (rows *Several segments per frame* and *When things move*), [voice.md](../../voice.md), [storyline-playback.md](../../storyline-playback.md) (from *Outline* to *Captions*), root `AGENTS.md`, `packages/story-core/AGENTS.md`.

**Rules for every step**

1. **A beat with one segment plays exactly as today.** No expected value of an existing test changes, above all in the timeline, voice, outline, caption, spec and `replay` tests. New fields are *left out* (not `undefined`, not `[]`) when a beat has one segment, so `toEqual` still holds. An existing test may only change where a step names it.
2. No test and no agent calls a real service, reads `.env*`, or opens, lists or searches a `*.voice.*` file (recordings of the user, also in other checkouts). In `apps/story/scripts/` never search with `*.json`: name `*.script.json`. For word times use the invented data sets in `packages/story-core/src/fixtures/data-sets/`.
3. No `*.voice.wav` or `*.voice.json` is committed. Never `git add -A` in `apps/story/scripts/`. The repository is public.
4. `story-core` stays pure: no React, DOM, Node or clock. Everything public goes through `src/index.ts`.
5. Immutable updates, functions under 50 lines, files under 400 lines where possible (800 at most; `types.ts` has 737, so keep comments there short). No new package.

## Design

### Words used

| Word | Meaning |
|---|---|
| First segment | `Beat.speechSegmentId`, as today. The picture arrives during it |
| Further segment | One of `Beat.moreSegmentIds`. Spoken while the picture stays |
| Line | One text in a script or spec. It may hold several segments, with a line break between them |

### Model (`types.ts`)

```ts
export interface Beat {
  id: string;
  snapshotId: string;
  speechSegmentId: string;
  /** Further speech segments, in order, spoken while the picture stays. Left out when there are none. */
  moreSegmentIds?: string[];
}

export interface HoldSegment {
  // … as today, plus both or none of:
  moreSegmentIds?: string[];
  /** Start of each further segment, in seconds of the story. Same length as `moreSegmentIds`. */
  moreStartSeconds?: number[];
}

/** A further segment of a beat, as it was said. */
export interface VoicePart {
  startSeconds: number;
  /** `index` counts the words of this segment only. Left out: not heard. */
  words?: VoiceWord[];
}

export interface VoiceBeat {
  // … as today; `words` and `cues` are those of the first segment
  /** One per further segment, in order. */
  more?: VoicePart[];
}
```

A beat still gives **one** hold, not one per segment. That is why step mode stops once and nothing in the player, the strip or the export has to learn about segments.

No new schema version: the field is optional, and old documents stay valid. `Project.voice` is computed when a story is opened and not saved by the lab, so there is nothing to migrate.

**Validation** (`validate.ts`). In the `beat` schema: `moreSegmentIds: z.array(id).min(1).optional()` (without it Zod would silently drop the field). In `referenceIssues`, for a beat with the field:

| Case | Message |
|---|---|
| Unknown id | `beat "b": unknown speech segment "x"` (the text of today) |
| An id twice in the beat, the first segment counted too | `beat "b": speech segment "x" is listed twice` |
| A segment without words, also the first one | `beat "b": speech segment "x" has no words; a beat with several segments needs words in each` |

Two different beats may still share a segment, as today. A beat that joins two scenes (same picture as the beat before the scene change) is not spoken, as today; that holds for all its segments.

### The shared reader (`speech.ts`)

```ts
/** What says which segments are spoken: a beat, or its hold. */
export interface SpokenSegments { speechSegmentId: string; moreSegmentIds?: readonly string[] }

/** The ids of everything that is said, in order. Never empty. */
export function segmentIdsOf(spoken: SpokenSegments): string[];
/** Looks the segments up. An unknown id gives `{ id, text: '' }`. */
export function speechReader(speech: Speech): (spoken: SpokenSegments) => SpeechSegment[];
/** The segments of a line: cut at line breaks, trimmed, blank ones left out. A line without a break comes back as it is, also ''. Never empty. */
export function lineSegments(line: string): string[];
/** Several lines as one. Without a line break in any of them: joined with a space, as before. Else with a line break, so that no segment is merged with another. */
export function joinLines(lines: readonly string[]): string;
```

`lineSegments` cuts at `\r\n`, `\n`, `\r`, U+2028 and U+2029, like `splitSegments` in `voice/narration.ts` (rule "a line break always starts a new segment"). `narration.ts` has a `LINE_BREAK` constant for this; move it to `speech.ts`, export it there (not from `index.ts`) and import it in both. `splitSegments` keeps its behaviour. `lineSegments` does **not** cut sentences.

**Every file that reads `speechSegmentId`** (checked by search; fixtures, tests and `sequence.ts` only *write* it and stay):

| File | Reads it for | Step |
|---|---|---|
| `packages/story-core/src/timeline.ts` | length of a hold, `speechAt`, `orderedBeats`, `holdSegment` | TS2.1a |
| `validate.ts` | unknown segments | TS2.1a |
| `motion-lint.ts` (`silences`) | whether a hold speaks: any of its segments has words | TS2.1a |
| `voice/lines.ts` (`storyLines`) | lines to read | TS2.1a |
| `voice/captions.ts` (`lineTexts`) | words of a caption | TS2.1a, TS2.1b |
| `voice/match.ts`, `voice/cues.ts`, `voice/project-voice.ts` | matching, names, word counts | TS2.1b |
| `apps/web/src/components/dev/StorylineTree.tsx` | text of a beat (dev page) | TS2.1a |
| `apps/story/src/components/lab/Storyboard.tsx` (`beatLines`) | text of a frame | TS2.3 |
| `verbs/builder.ts` (`addBeat`) | writes it | TS2.2a |

After TS2.3, `grep -rn speechSegmentId packages apps --include=*.ts --include=*.tsx` shows no other reader outside tests. Readers use `segmentIdsOf` or `speechReader`, never `moreSegmentIds` directly, except `timeline.ts`, `validate.ts`, `retime.ts` and `builder.ts`, which copy or check the field.

### Timing on estimated time

- The length of a hold is the sum of `segmentSeconds` of its segments. Each has its own minimum of 1.5 s.
- `moreStartSeconds[i]` = start of the hold plus the lengths of the segments before it.
- Moves come before the hold, as today, so they are over when the first segment starts.
- **Typing and counting run over the first segment.** In `boxesAt` the progress of a hold is replaced, for `letters` and `counted` only, by:

```ts
/** How much of the first segment has passed. Without further segments: the progress of the hold, unchanged. */
function firstSegmentProgress({ segment, progress }: LocatedHold, time: number): number
// more === undefined → progress; length = more[0] - segment.startSeconds; length <= 0 → 1; else min(1, (time - segment.startSeconds) / length)
```

  (`LocatedHold`: the located segment of kind `hold`.) `TYPING_SHARE` and `COUNTING_SHARE` stay, so a text is typed after 85% and a number counted after 60% of the first segment.
- `speechAt`: in a hold the last segment whose start is not after the time; during a move the first segment of the next hold, as today.

### Timing with a voice

**Matching (`voice/match.ts`).** The words are aligned with one line *per segment*, not per hold. The listed beats become a flat list of listed **parts**:

```ts
/** A segment that gets a start: the first one of a beat with its moves, or a further one. "Natural" is the length on estimated time. */
interface ListedPart {
  beatId: string;
  /** A further segment: nothing moves, the picture stays. */
  isFurther: boolean;
  isSpoken: boolean;
  line: AlignedLine;
  /** Natural seconds of the moves before it. 0 for a further segment. */
  moves: number;
  /** Natural seconds of this segment. */
  hold: number;
}
```

- A hold is listed under the same conditions as today; a hold with further segments always has words, so it is always listed. It gives one part per segment, in order.
- `ownStarts`: unchanged for a first segment (its first word minus `LEAD_SECONDS`, without a lead for the first heard one, 0 for the very first part of the story). **A further segment starts exactly on its first word**: nothing moves, so there is no lead.
- `gapStart`, `sharedStarts` and the rule "starts never go down, and stay within the sound" work on the parts as they are written.
- The parts are put together again: the first one gives `VoiceBeat.startSeconds` and `words`, the others `more`. Gaps between words are closed within a part (`withClosedGaps` per part), never between two.

**A segment that was not heard** then needs no rule of its own:

| Not heard | What happens |
|---|---|
| First segment, but a further one was heard | The picture gets its time in the gap before the further segment, as a picture between two heard lines does today, and is complete before that segment starts |
| A further segment | It gets a place in the gap. The picture stays, and there is no caption |
| All segments of a beat | As a line that was not heard today |

**Report.** One `LineReport` per segment with words; `number` counts segments through the story. A further segment has `continues: true` (new optional field: "The picture stays while this is said"); it is left out otherwise.

**Timeline (`voice/retime.ts`).** A block still lasts from the start of its beat to the start of the next one. New: the **end of the first segment** = `more[0].startSeconds` of its `VoiceBeat`, kept within the block; without `more` it is the end of the block.

- `timedBlock`: the moves take at most `MOVE_SHARE` (0.9) of the time up to the end of the first segment, not of the block. So also a silent camera move before a picture is over by then.
- `withCues`: `stretched` gets the end of the first segment as `endSeconds`, so every waiting item is there, and its lines are drawn, before the second segment. The hold after it still runs to the end of the block.
- The hold gets `moreStartSeconds` from `more`, each at least the start of the hold and at most the end of the block. A hold in the `front` of a block (the voice does not list it) keeps its `moreStartSeconds` in proportion, like its own start.
- When a hand-made voice lacks `more` for a hold that has `moreSegmentIds`, all its further segments start at the end of the block. Nothing throws; `voiceIssues` names the fault.

**Items that wait for their word (`voice/cues.ts`).** Only the text and the words of the *first* segment count, and the limit of an arrival (`endSeconds` of `WaitingBeat`) is the end of the first segment: `hold.moreStartSeconds?.[0]`, else the start of the next block as today. From this follow:

- two items named in the first segment arrive on their words;
- an item first named in a later segment counts as *not named*: it comes with the others of the first segment, and alone it never makes anything wait;
- an item that is never named is there when the first segment ends.

**`voice/project-voice.ts`.** Schema: `more: z.array(voicePart).min(1).optional()`; the three word rules of today apply to every part; a part cannot start before its beat or before the part before it; the next beat cannot start before the last part of the one before; a part starts within the sound. `voiceIssues`: `voice: beat "b" has 2 further segments and 1 time for them` when the lengths differ (0 counts too), and the check of word numbers per part against its own segment.

**Outline (`outline.ts`).** One hold, so one stop. `restSeconds` is the end of the hold, which is now the end of the last segment. `voiceStopsOf` asks whether something was heard, and until when; it must look at all parts. Add to `voice/project-voice.ts`:

```ts
/** Every heard word of a beat, also those of its further segments, in order. `index` is the one within its segment. */
export function heardWords(beat: VoiceBeat | undefined): VoiceWord[];
```

On **estimated time** a step rests at the end of the hold too when the beat has several segments; a beat with one segment keeps resting at the start of its hold, as today. So AC-VOICE-005-4 also holds there (AC-VOICE-005-6). Changed in TS2.fix.

### Captions (`voice/captions.ts`)

`lineTexts` gives `Map<beatId, string[]>`, one text per segment, and `captionParts` is called **per segment**. So no caption can hold words of two segments.

- With a voice: each segment is handled like a line today, with the words and start of its part. A segment that was not heard gives an empty caption from its start, but not while the one before it is still spoken.
- On estimated time: the parts of a segment share the time of *that* segment by their number of words. The move before the hold shows the first part of the first segment, as today.

### Lines to read (`voice/lines.ts`)

`storyLines` gives one `StoryLine` **per segment**; segments of one beat repeat its `beatId`. `StoryLine` stays `{ beatId, text }`. The comment changes: "one per speech segment of every hold". The lab then records, prints and compares segments without a change:

- *4 · Voice* lists every segment to read, and the numbers are the same as in the notices and in *Use my script*.
- `storyChange` (`apps/story/src/lib/voice-change.ts`) compares lines by count and words. Moving a segment from one picture to another changes neither, so a recording still fits after such a change.

### Script: a line break in a line

In every spoken field of a script (`line`, each of `lines`, `opening`, `start.line`, `return.line`) a line break starts a further segment:

```json
{ "verb": "place", "picture": { "…": "…" }, "lines": ["The new checkout had the biggest effect.\nBefore, one in three customers left without paying.\nNow it is one in five."] }
```

It is the rule of TS1 ("a line break always starts a new segment"). Every verb ends in `addBeat` of `verbs/builder.ts`, so only this function cuts, and no verb and no schema changes. All counts of lines per item stay: a line with breaks is one line. None of the 51 saved `*.script.json` files and no fixture has a line break today, so nothing changes its meaning.

`addBeat(draft, sceneId, snapshotId, line, hold?)`: `const [text, ...more] = lineSegments(line)`. Ids as today for the first segment (`<id>-seg-<count>`) and the beat; the further ones get `<id>-seg-<count + 1>` and so on, and the beat gets `moreSegmentIds`. The next beat's `count` is then higher by that number, so ids stay unique. `hold` (a given length) belongs to the first segment.

### Spec text: `+` continues a line

```
### Key snapshot: checkout
- layout: center · items: Checkout (shopping-cart)
- say:
  - The new checkout had the biggest effect.
  + Before, one in three customers left without paying.
  + Now it is one in five.
```

`-` is a line: something new is shown. `+` says: *the picture stays while this is said*. In `SpecKeySnapshot.say` the three rows are **one** string with two line breaks, so every rule that counts lines ("one say line per new item", `hasMoveLine`) works as it is.

| Rule | |
|---|---|
| Reading | While a `say` field is open, a row whose trimmed text matches `/^\+\s+(.+)$/` continues the line before it, with or without indentation. It also works after `- say: X` on one row |
| `+` before any line of this `say` | `line 7: "+" goes on with the say line before it, and there is none; start with "- "` |
| `+` with nothing after it | `line 7: "+" needs the words that are said while the picture stays` |
| `+` when no `say` field is open | `line 7: "+" belongs under "say:"` |
| `+5 percent` (no space) | No continuation; the message of today ("expected a "- field: value" line") |
| Writing | One line without a break: `- say: X`, as today. Else the list form; a line with breaks gives `  - ` and one `  + ` row per further segment (`lineSegments`) |

Today every row that starts with `+` is an error, so no existing spec changes its meaning. `parse(format(spec))` gives back the spec, also for a segment that itself starts with `- ` or `+ `. Rejected: deeper indentation (authors and models indent unevenly), a ` / ` inside the line (needs escaping), nested lists in `say` (touches every function that reads it).

**During a camera move.** The line for the move is the first one, as today, and may be continued the same way:

```
- via: zoom into Shelves · items: One order
- say:
  - and to see what we found there,
  + and what it costs us every day,
  - let's walk through one single order.
```

The camera moves during the first segment. Then the view it arrived at rests while the others are said, and the new item comes with the next `-` line (AC-VOICE-007-3). This follows from the rule "moves happen within the first segment" (ADR-006).

**Compiling (`from-spec.ts`).** Lines are passed on as they are, breaks included. Four places glue lines together with a space and would merge segments; they use `joinLines`: `zoomAlone` and `landingLines` in `from-spec.ts`, `withJoinedLines` in `spec-tidy.ts` (two joins), `tidyHighlight` in `features/highlight.ts`. Lines without breaks give the same string as today.

**Checks and comparison.** `spec-check.ts` and `spec-compare.ts` need **no change**: a continued line is one line, and a changed, added or removed break is a changed `say`. They get tests.

**Answers of a model.**

- A new draft (`checkSpecDraft(…, 'draft')`) still refuses a line break, with the message of today: before TS3 a model has no way to mean one.
- A revision (`'revision'`) accepts it, else no story with a resting picture could be revised. `normaliseDraft` writes such a line as `lineSegments(line).join('\n')`; a line without a break is trimmed as today.
- `MAX_LINE` (240) counts **per segment** in `specDraftSchema` (reading). `specDraftJsonSchema` stays byte for byte the same: it is part of the fingerprint of the guide. `revisionDraftJsonSchema` has no limit for a say line (TS2.fix): a model bound to the schema would cut a line with breaks.
- `revisionRequest` adds one sentence, only when a say line of the spec has a break: `A line break inside a say line means that the picture stays while the next part is said. Keep these breaks where they are, unless a note asks for another picture there.` Otherwise the request is the same as today.
- [`storyboard-spec-guide.md`](../../storyboard-spec-guide.md) is the prompt of the model and stays unchanged until TS3.2.

### Lab

**Texts of a frame.** New file `apps/story/src/components/lab/beat-lines.ts`:

```ts
/** Each beat's spoken words as one text, its segments joined with a space. */
export function beatLines(project: Project): Record<string, string>;   // moved from Storyboard.tsx
/** A segment as the voice panel numbers it. `number` is null for a beat that joins two scenes: it is not spoken again. */
export interface FrameSegment { number: number | null; text: string }
/** Each beat's segments with words, by beat id. Null when no beat of the story has more than one. */
export function beatSegments(project: Project): Record<string, FrameSegment[]> | null;
```

Numbers are positions among the `storyLines` with words, from 1. `beatLines` still serves everything that needs one short text: thumbnails (`FrameStrip`), the contact sheet, the captions of test-run stills, and the `line` of a review entry, which goes into the revision prompt.

**Storyboard.** `Storyboard` computes `beatSegments` once and passes it through `StoryboardSection` to `StoryboardFrame` as an optional prop `segments`. When it is there, the frame shows, in place of its text, a list of the segments of the beat that is shown (the key frame, or the step chosen in the strip):

```
2.1  4  The new checkout had the biggest effect.
     5  Before, one in three customers left without paying.
     6  Now it is one in five.
```

An `<ol aria-label="Speech segments">`, one `<li>` per segment; the number in small grey digits (`text-xs text-slate-400`), as in `LineList`. No number when it is null. "(kept from the last section)" stays after the last segment. A story without continued lines looks exactly as today. The print view renders the same component.

**Voice notice (`voice-notice-text.ts`).** Every segment is named by its number and words already, because the report has one row per segment. Only the sentence about pictures is wrong for a further segment, whose picture is on screen anyway. `unheardText` counts only missing lines **without** `continues`:

| Missing first segments | Sentence after the list |
|---|---|
| 1 and nothing else is missing | `Its picture shows between its neighbours.` (today) |
| several and nothing else is missing | `Their pictures show between their neighbours.` (today) |
| none | no sentence |
| some, and further segments too | `The picture of 5 shows between its neighbours.` / `The pictures of 5 and 8 show between their neighbours.` |

### Data sets, demos, variants

All words and numbers are invented; `isSample: true`. Times are computed once by this rule, by hand or with a throw-away script that is not committed, and rounded to 0.01 s: the first word starts at 0.4; a word lasts 0.14 s plus 0.045 s per letter or digit; 0.04 s to the next word, 0.2 s after a comma inside a segment; between two segments the pause of the table. Columns, form and `note` as in `voice-quick-list.json`; `line` is the number of the segment.

**`voice-still-picture`**, one reading that serves UC-VOICE-005 and UC-VOICE-006:

| # | Segment | Pause after it |
|---|---|---|
| 1 | Three things made the difference. | 0.5 |
| 2 | The new checkout had the biggest effect. | 0.35 |
| 3 | Before, one in three customers left without paying. | 0.4 |
| 4 | Now it is one in five. | 0.7 |
| 5 | The partner program came second. | 0.35 |
| 6 | Twelve shops now sell our products, | 0.3 |
| 7 | and each of them brings customers we never met before. | 0.8 |
| 8 | Faster support was the third. | 0.35 |
| 9 | Most questions get an answer within two hours. | 0.9 |
| 10 | So we have one priority for the last quarter. | 0.4 |
| 11 | The mobile app comes first, and everything else waits. | (end) |

Awkward values for the `note`: pauses of 0.3 s inside a sentence (6 to 7), long rests (4, 7, 9), an icon that is never named, a short segment (4).

**`voice-across-scenes`**, for UC-VOICE-007:

| # | Segment | Pause after it |
|---|---|---|
| 1 | Every morning, our warehouse in Basel sends out about 900 parcels. | 0.4 |
| 2 | Packing them takes two hours. | 0.4 |
| 3 | Finding the right items takes five. | 0.45 |
| 4 | That's why we looked at the shelves first, | 0.12 |
| 5 | and to see what we found there, | 0.12 |
| 6 | let's walk through one single order. | 0.5 |
| 7 | It has three items: a lamp, a cable and a box of screws. | (end) |

Awkward values: one sentence over segments 4 to 6 with almost no pause, so the move starts before the last word of the segment before it has ended.

**Demos** in `apps/story/scripts/`. These pictures were compiled with one segment per line: no overlap, no crossing, no empty view, no silence over 2.5 s. `N–M` stands for the texts of those segments joined with `\n`. Icons need the `lucide:` prefix.

| Demo | Elements | Scenes and steps |
|---|---|---|
| `uc-voice-005`, "What made the difference" | `heading`: text "Quarter review", tone `primary`; `growth`: icon `trending-up`, tone `positive`; `app`: card `icon-top`, surface `none`, icon `smartphone`, title "Mobile app" | **The third quarter:** `place`, `opening: ""`, `pace: quick`, title `[heading]`, body `center` `[growth]` size `hero`, lines `[1–9]`. **What comes next:** `place`, `pace: quick`, title `[heading]`, body `center` `[app]` size `hero`, lines `[10–11]` |
| `uc-voice-006`, "Three things, one by one" | `heading` and `app` as above; cards `icon-top`: `checkout` (`shopping-cart`, "Checkout"), `partners` (`handshake`, "Partners"), `support` (`headphones`, "Support") | **The third quarter:** `place`, `opening`: 1, `keys: last`, title `[heading]`, body `row` `[checkout, partners, support]`, lines `[2–4, 5–7, 8–9]`. **What comes next:** as in 005 |
| `uc-voice-007`, "One order in the warehouse" | cards `icon-top`, surface `none`: `parcels` (`package`, "Parcels"), `shelves` (`warehouse`, "Shelves"), `order` (`clipboard-list`, "One order") | **The warehouse:** `place`, body `center` `[parcels]` size `hero`, lines `[1–2]`; `place`, `pace: quick`, body `row` `[parcels, shelves]` size `hero`, lines `[3–4]`. **One order:** `zoom` into `shelves`, `fill: 0.5`, `fadeFirst: true`, `interim: true`, line 5; `place`, `pace: quick`, title `[shelves]`, body `center` `[order]` size `hero`, lines `[6–7]` |

**Variants** are built inside the tests, with `compileScript`:

| Criterion | Story | Words |
|---|---|---|
| 005-7, typing | `place` title `[heading]`, line 1; `place` with `typing: true`, title `[heading]`, body `center` `[typed]` size `large` (text "The biggest effect"), lines `[2–4]`; the last step of 005 with 5–11 | `voice-still-picture` |
| 005-7, counting | The same with `counting: true` and `share`: stat `value: 20, suffix: "%", label: "leave without paying"` | `voice-still-picture` |
| 005-8 | Demo `uc-voice-003` with its second and third step as one: the second step, its line continued with the line of the third | `voice-quick-list` |
| 005-9 | `place` title `[heading]`, lines `[1–5]`; `place`, `pace: quick`, `reveal: together`, title `[heading]`, body `row` of two cards `shops` (`store`, "Shops") and `support` ("Support"), lines `[6–9]` ("Support" is first said in the third segment); the last step of 005 | `voice-still-picture` |
| 007-3 | Demo 007 with segment 4 in the line of the `zoom`: `[1–2]`, `[3]`, `zoom` 4–5, `[6–7]` | `voice-across-scenes` |

### Will TS3 fit on top?

Yes, without rework. An answer such as `say: [[3], [4, 5]]` becomes two lines: the text of segment 3, and the texts of 4 and 5 joined with `\n`. The numbers are the positions in `storyLines`, so reading a spec back and counting its segments gives the numbers again for a revision. One point for TS3's plan: where a picture takes one line but the model gives several, TS3 must join them with `\n`, not with a space; `joinLines` does so only when one of the lines already has a break.

## Steps

### [x] TS2.1a Several segments per beat, on estimated time
- Files in `packages/story-core/src/`:
  - `types.ts` (change): `Beat.moreSegmentIds`, `HoldSegment.moreSegmentIds` and `moreStartSeconds`. (`VoicePart` and `VoiceBeat.more` come in TS2.1b)
  - `speech.ts` (change): `SpokenSegments`, `segmentIdsOf`, `speechReader`, `LINE_BREAK`. `index.ts` exports the two functions and the type
  - `voice/narration.ts` (change): imports `LINE_BREAK`
  - `validate.ts` (change): schema and the three checks
  - `timeline.ts` (change): `OrderedBeat.moreSegmentIds`, length of the hold, `holdSegment` with `moreStartSeconds`, `firstSegmentProgress`, `speechAt`. An unknown segment still throws as today, also a further one
  - `motion-lint.ts`, `voice/lines.ts` (change): as in the table of readers
  - `voice/captions.ts` (change): `lineTexts` per segment; `estimatedCaptions` per segment; `spokenCaptions` keeps using the first segment until TS2.1b
  - `apps/web/src/components/dev/StorylineTree.tsx` (change): all segments of a beat, joined with a space, in the same quotes
- Tests in `src/__tests__/`:
  - `several-segments.test.ts` (create). Story: `testStory` with beats whose further segments are added by a new helper in `voice-helpers.ts`, `withSegments(project: Project, beatId: string, texts: readonly string[], seconds?: number): Project` (ids `s-<beat>-2`, `-3`, …; `seconds` becomes `durationSeconds`). Cases: the hold is as long as its segments, with the minimum of 1.5 s each; `moreStartSeconds`; the next beat starts after it; `speechAt` in a move, at the exact start of each segment, just before it and at the end; a beat without further segments has neither field (`not.toHaveProperty`); typing done at 85% and counting at 60% of the first segment and unchanged afterwards; a first segment with `durationSeconds: 0` shows the text whole; `silences` (a beat with several segments speaks); a joined beat with further segments adds no time and no line; `storyLines` gives one per segment, with the beat id repeated
  - `speech.test.ts` (create): `segmentIdsOf`, `speechReader` with an unknown id
  - `validate.test.ts` (add): valid; each message of the table; an empty list; the field survives `validateProject` and `loadProject`
  - `voice-captions.test.ts` (add): on estimated time no caption holds words of two segments (a segment of 15 words between two short ones); each segment starts its own caption at its start; the move shows the first part of the first segment
- Docs: `model.md`: rows *Beat* and *Speech segment*, and *Snapshot vs. beat* ("the speech can go on while the picture stays"); `storyline-playback.md`: *Estimated speech timing*, *Captions*; `packages/story-core/AGENTS.md`: rows `speech.ts` and `voice/` (`storyLines`: one per segment). ADR-006, row *Several segments per frame*: the name of the field
- Acceptance: `pnpm check` passes; no existing test changed except for the additions named here
- Parallel: no

### [x] TS2.1b Several segments per beat, with a voice
- Files in `packages/story-core/src/`:
  - `types.ts`: `VoicePart`, `VoiceBeat.more`; `index.ts` exports the type
  - `voice/match.ts`: `ListedPart`, `LineReport.continues`
  - `voice/retime.ts`: end of the first segment, `moreStartSeconds`
  - `voice/cues.ts`: limit and words of the first segment
  - `voice/project-voice.ts`: schema, `voiceIssues`, `heardWords`
  - `voice/captions.ts`: `spokenCaptions` per segment
  - `outline.ts`: `heardWords` in `voiceStopsOf`
- Tests in `src/__tests__/`:
  - `voice-several-segments.test.ts` (create), with `testStory`, `withSegments` and `spokenLine`: a further segment starts exactly on its first word, the next beat 0.2 s before its own; the move ends within 90% of the first segment, also when that is short and the rest of the beat long; a silent `via` move and a silent interim still before the picture end there too; **not heard:** the first segment, a further one, the last one of the story, two in a row across a change of picture, all of one beat: starts never go down, the picture is complete before the first heard segment, the others keep their times; words outside the story between two segments; `LineReport`: numbers through all segments, `continues` only on further ones; a picture without words after a beat with several segments takes its time from the last segment only; the first beat of the story with several segments starts at 0
  - `voice-cues.test.ts` (add): two names in the first segment wait for their words, and an item that is not named is complete before the second segment; names in the first and in the third segment: nothing waits; a waiting item with a new connector: the line is drawn before the second segment starts
  - `voice-timeline.test.ts` (add): hand-made voices: without `more`, with starts outside the block: no throw, finite times, one hold per beat
  - `voice-project.test.ts` (add): each rule of the schema for `more`, the new message, a word number that exists only in the other segment
  - `voice-outline.test.ts` (add): one stop, resting 0.05 s before the next move; a picture without words right after the last segment is still the stop instead, when the last segment runs into it; a first segment that was not heard does not make the picture count as silent
  - `voice-captions.test.ts` (add): per segment with a voice: the marked word is right in each; a segment that was not heard has no caption, and the one before it stays until it has been said
- Docs: `voice.md`: *How the beats get their times* (further segments start on their word, no lead; what happens when one is not heard) and *How items follow their words* (only the first segment counts); `storyline-playback.md`: *Timing from a voice*, *Step mode*, *Captions*; `model.md`: row *Voice*; `AGENTS.md` of story-core: `heardWords`
- Acceptance: `pnpm check` passes; the existing `voice-*.test.ts`, `acceptance/voice-00*.test.ts` and `outline.test.ts` cases are unchanged
- Parallel: no (needs TS2.1a)

### [x] TS2.2a Scripts: a line break starts a further segment
- Files in `packages/story-core/src/`:
  - `speech.ts`: `lineSegments`, `joinLines`; exported from `index.ts`
  - `verbs/builder.ts`: `addBeat`
- Tests in `src/__tests__/`:
  - `speech.test.ts` (add): `lineSegments`: no break (the same string, spaces kept), `\n`, `\r\n`, `\r`, blank rows between, only breaks (`['']`), `''`; `joinLines`: none, one, several without a break (a space), with a break in one of them
  - `line-breaks.test.ts` (create): one `place` with one continued line: one beat, one hold, ids `seg-1`, `seg-2`, … without repeats through the whole story; the number of lines a verb asks for does not change; `opening`, the line of `zoom`, `travel`, `back` and of a `zoom` with `return`, and `lines` of `explain`, `boxes` and `grow`: each gives further segments; `rest` and other given lengths stay with the first segment; a script without breaks gives the same project as before (`toEqual` on `uc-voice-001`, compiled, against the ids and texts written out in the test for its first three beats)
- Docs: `motion-verbs.md`: one paragraph after the list of verbs, *A picture that stays while the speech goes on*, with the JSON example; `script-authoring-guide.md` is a model prompt and stays unchanged
- Acceptance: `pnpm check` passes; `replay.test.ts` and all `verbs-*.test.ts` unchanged
- Parallel: no (needs TS2.1a)

### [x] TS2.2b Spec text: `+` continues a line
- Files in `packages/story-core/src/`:
  - `storyboard-spec.ts`: `parseLine`, `formatSnapshot`, comment of `say` ("a line break starts a further segment")
  - `verbs/from-spec.ts`, `verbs/spec-tidy.ts`, `verbs/features/highlight.ts`: `joinLines` in the named places
  - `spec-draft.ts`: limit per segment when reading, `normaliseDraft`
  - `verbs/generate-spec.ts`: `checkSpecDraft` refuses line breaks in say lines only for `'draft'`
  - `verbs/revise-spec.ts`: the sentence in `revisionRequest`
- Tests in `src/__tests__/`:
  - `spec-text.test.ts` (add): the example; after `- say: X`; without indentation; tabs; `\r\n`; the three messages with their line numbers; `+5 percent`; round trips: one continued line alone, the second of three, a segment that starts with `- ` or `+ `; a single line without a break is still written as `- say: X`
  - `several-segments-spec.test.ts` (create): compiles to the beats and segments expected for: one item; one line per item, with the second one continued; `reveal: together`; a move line with two segments before a `zoom into`, a `move on` that takes something along, one that takes nothing along (with and without a title), and `back`: the segments of the move stay on the camera beat or the opening, and the new item comes with the line after them; a `zoom into` that is the whole picture; `others: dim`; a line too many is still refused with the message of today
  - `spec-compare-layout.test.ts` (add): two specs that differ only in a break are not the same; equal ones are; `pictureChanges` of a key snapshot with a moved break names `say`
  - `spec-draft.test.ts` (add): a line of three segments of 200 letters is read, a segment of 241 is refused; `toDraft` and `toSpec` keep breaks; both JSON schemas are what they were (`maxLength` 240 for a say line)
  - `generate-spec.test.ts`: the existing refusal stays. `revise-spec.test.ts` (add): an answer with a break is accepted and kept; a spec with breaks puts the sentence in the request, one without gives the request without it; an approved key snapshot whose break was dropped is refused like any other change to it
- Docs: `plans/key-snapshot-layouts/vocabulary.md`, section 4 *Say lines and opening*: `+`, the example, the move line. `script-to-draft.md`: the rule in one sentence under *Words used*, row *Key frame*
- Acceptance: `pnpm check` passes; `replay.test.ts` unchanged; `git diff` shows no change in `storyboard-spec-guide.md`, `spec-check.ts` and `spec-compare.ts`
- Parallel: no (needs TS2.2a)

### [x] TS2.3 Lab: the storyboard and the notices name all segments
- Files in `apps/story/src/components/lab/`:
  - `beat-lines.ts` (create): `beatLines` (moved), `FrameSegment`, `beatSegments`
  - `Storyboard.tsx`, `StoryboardSheet.tsx`, `StoryboardSection.tsx`, `StoryboardFrame.tsx` (change): imports and the prop `segments`
  - `voice-notice-text.ts` (change): `unheardText`
- Tests in `lab/__tests__/`:
  - `beat-lines.test.ts` (create): `beatLines` as before for one segment, joined with a space for several; `beatSegments` is null without continued lines; numbers run through the story and skip beats without words; a joined beat has null numbers; they equal the numbers of `matchVoice(…).lines`
  - `storyboard-segments.test.ts` (create, jsdom, `Stage` mocked as in the other lab tests): a key frame with three segments shows a list with their numbers; choosing a step in the strip shows the segments of that step; a story without continued lines renders no such list; the `line` of a review entry is the whole text joined with spaces; a read-only board (no `onReview`, as in the print view) shows the list too
  - `voice-notice-text.test.ts` (add): every row of the table of sentences; `weak` unchanged
  - `use-lab-voice.test.ts` (add): a record whose lines are the segments of a story with continued lines fits it; after a segment has moved to the next picture it still fits
- Docs: `voice.md`, *What the user does in the lab* (a missing segment while the picture stays); `authoring-experience.md`, where the storyboard is described: a frame lists its numbered segments; `motion-verbs.md`, *Script lab*
- Acceptance: `pnpm check` passes. By hand, with `pnpm dev:story` on a free port (do not stop a server you did not start): `/lab`, paste a spec with a `+` line, press *Draft animation*; the frame lists its numbered segments, and the thumbnails and print view look right
- Parallel: no (needs TS2.1b and TS2.2b)

### [x] TS2.4 Data sets, demos, one test per criterion
- Files:
  - `packages/story-core/src/fixtures/data-sets/voice-still-picture.json`, `voice-across-scenes.json` (create), `index.ts` (change: import and `RAW_DATA_SETS`)
  - `apps/story/scripts/uc-voice-005.script.json`, `uc-voice-006.script.json`, `uc-voice-007.script.json` (create)
  - `apps/story/src/components/voice-demos.ts` (change): a data set can serve several stories: `const SCRIPTS = new Map<string, readonly { id: string }[]>` and `voiceDemo(setId: string, scriptId?: string)`, default the first one; an unknown script throws `No demo story "x" for the data set "y"`
  - `apps/story/src/components/Player.tsx` (change): the three ids in `FixtureId`, `FIXTURES` (labels "Picture stays, speech goes on", "Grows in steps", "Sentence across scenes") and the group *Voice*
- Tests:
  - `packages/story-core/src/__tests__/acceptance/demo-scripts.ts` (change): the three demos; `linesOf` gives segments (`flatMap(lineSegments)`). `common.test.ts` (change): AC-COMMON-1 compares the texts of *all* segments of each spoken hold (`speechReader`). Nothing else in it changes, and it then runs for the three demos too
  - `acceptance/voice-helpers.ts` (add): `segmentStart(said, n)` and `segmentEnd(said, n)` only if `lineStart` and `lineEnd` do not serve (they count by `line`, so they should); `pictureAt(project, seconds)`: boxes, opacity, letters, counted and camera, rounded, moved here from `voice-003.test.ts`; `expectNoChange(project, from, to)`: 60 looks between two times are equal to the first
  - `acceptance/voice-005.test.ts` (create), tests named with the whole ID: `AC-VOICE-005-1` (opacity 1, letters and count complete just before segment 2; the icon's name is in no line), `-2` (from the start of segment 2 to the end of segment 9), `-3` (0 to 0.3 s before segment 10), `-4` (one stop among the beats of the picture; `stopTime` lies between the last word of segment 9 and the start of the next move), `-5` (at the middle of every word the caption is part of one segment, and it holds that word), `-6` (1, 2 and 5 with `withoutVoice`), `-7` (typing and counting, `it.each`, both with the voice and on estimated time), `-8` (each named card starts 0 to 0.3 s before its word, and all four are complete before the next segment), `-9` (both cards are complete before segment 7, and the voice has no cues)
  - `acceptance/voice-006.test.ts` (create): `-1` (for each card: starts not before 0.3 s before its segment, complete before the next one), `-2`, `-3` (boxes of the cards on screen are equal from their arrival to the end of segment 9), `-4`
  - `acceptance/voice-007.test.ts` (create): `-1` (first change of the camera 0 to 0.3 s before segment 5, and the segment starts with a small letter), `-2` (each of segments 4 to 6 has its own start; every word is shown by `captionAt` while it is said), `-3` (the variant: the camera starts with segment 4 and stands still from the start of segment 5 until the lead of segment 6; `order` is invisible until then)
  - `packages/story-core/src/__tests__/data-sets.test.ts` (add): both sets: times rise, `line` runs from 1 to the last segment, the words of each line are the text of that segment of the demo
  - `voice-word-units.test.ts` (add both ids to the list of valid transcripts). `VOICE_SETS` stays as it is: it means the two readings of *Local AI Media Library*
  - `apps/story/src/components/__tests__/voice-demos.test.ts` (add): the three demos are valid, one data set gives two stories, an unknown script
- Docs:
  - `use-cases/voice.md`: UC-VOICE-005 to 007: `Demo: script:uc-voice-00N`; `Gaps`: "The *eye* criteria are not judged yet"; `Engine` stays `NotYet` until the product manager has accepted them, as for UC-VOICE-001 to 003. `use-cases/acceptance/voice.md`: `Data` of the three sections (`voice-still-picture` for 005 and 006, plus `voice-quick-list` for 005; `voice-across-scenes` for 007), and the sentences "The data set comes in TS2 …" go. Then the checker with `--compile --write-index`
  - `script-to-draft.md` (status text, use cases), `voice.md` (*Use cases*, built so far), `roadmap.md` (TS2), README of the story module, root `AGENTS.md` Feature map (rows *Story voice* and, if TS1 added it, *Story script to draft*)
- Acceptance: `pnpm check` passes, with every *auto* criterion of 005 to 007 covered by a test of its name. By hand in the player (`/`, group *Voice*), without sound: the picture of 005 rests from segment 2 on; in 006 the cards come one by one; in 007 the camera moves while the sentence goes on
- Parallel: no (needs TS2.1b and TS2.2a; after TS2.3 because of the docs)

## Risks and edge cases

- **A changed test of today's timing** is the sign of a mistake in this phase, not of an old expectation. Stop and report instead of adjusting it.
- **Criteria 2 and 3 of UC-VOICE-005 pull in opposite directions when there is no pause.** The next picture starts 0.2 s before its first word; when the speaker does not pause that long, it starts over the last word of the segment before. That is today's behaviour and right for UC-VOICE-007. The set `voice-still-picture` pauses 0.3 s or more, so both criteria can be tested.
- **A long move and a very short first segment** ("Yes."): the move is squeezed into 90% of it. Better a fast move than one that runs into the rest. TS3.2 tells the model how much fits.
- **A picture that stands still for 30 s** may feel stuck (AC-VOICE-005-10, *eye*). It can only be judged with a real voice: in TS3.6, or before with a generated one.
- **During several segments on one camera move** the arrived view can be almost empty when the camera takes nothing along. The existing rule "land on something" (`landsOnNothing`) puts the line on the title or the first item instead.
- **Recordings made before this phase** keep fitting: the lines of a story without continued lines do not change.
- **Ids of segments shift** when an author adds a break (`seg-5` becomes `seg-6`). Nothing stores them outside the compiled project.
- **A model drops a break in a revision** before TS3.3 (segment numbers). The added sentence asks to keep it, and code puts the old line back when only white space differs (`withOldLines`, TS2.fix). The other side of it: a break that a revision only adds to a line goes away too, until TS3.3.

## Deviations from the master plan

1. **TS2.1 is split** into TS2.1a (model, reader, estimated time) and TS2.1b (voice), and **TS2.2** into TS2.2a (scripts) and TS2.2b (spec text). Each is one commit.
2. **`verbs/script.ts`, `spec-check.ts` and `spec-compare.ts` do not change.** A continued line is one string with line breaks, so counting and comparing work as they are; `builder.ts` cuts in one place for all verbs. The last two get tests.
3. **Added files:** `spec-tidy.ts` and `features/highlight.ts` join lines with a space and would merge segments. `spec-draft.ts`, `generate-spec.ts` and `revise-spec.ts`: without a small change *Revise with notes* would refuse every story with a resting picture, because it refuses line breaks.
4. **One data set serves two cases:** `voice-still-picture` is read for UC-VOICE-005 and for UC-VOICE-006. The master plan names two sets for three cases and does not say which.
5. **Step mode** rests at the end of the last segment when the story has a voice. Since TS2.fix it does so on estimated time too, for a picture with several segments, and criterion 6 names criterion 4. Pictures with one segment rest at their start there, as before.
6. **"Two segments are spoken during one camera move" (007-3)** is built as ADR-006 says: the camera moves during the first one, then the arrived view rests during the second, and the new picture comes with the segment after them. It does not stretch the move over both.

## Review
<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

### Round 1 (2026-12-14): 3 plan findings and 2 nits, all done in TS2.fix

| # | Kind | Finding | Done |
|---|---|---|---|
| 1 | plan | On estimated time a step rested 0.05 s into the hold, so on a picture with several segments the next step first played the rest of it: 23.9 s without movement in `uc-voice-005` | Such a picture rests at the end of its hold, as with a voice (`estimatedTimesOf` in `outline.ts`). A story that starts with one still opens at its start, and the first step leaves it at once. AC-VOICE-005-6 now covers criterion 4 |
| 2 | plan | The JSON schema of a revision limited a whole say line to 240 letters, though the limit is per segment: a local model bound to the schema cuts the text without a word | No limit in `revisionDraftJsonSchema`; `specDraftSchema` still checks 240 per segment. The schema of a new draft is the same |
| 3 | plan | "Nothing changes" left open whether ambient motion may go on | It may: AC-VOICE-005-2, AC-VOICE-006-2 and `motion-verbs.md` say so. No code |
| 4 | nit | A break that a revision drops merges two segments | `withOldLines` (`revised-lines.ts`): a line that differs from the old one only in white space becomes the old line again |
| 5 | nit | The status of this file still said todo | In review |
