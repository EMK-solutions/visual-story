# VS3 — Items follow words inside a sentence

Master plan: [master-plan.md](./master-plan.md) · Status: in progress

## Context

After this phase a sentence that names several new items shows each one on its own word. "The work covers checkout, refunds and fraud": three cards, one after another, as the speaker says them. Everything else plays as in VS2.

VS2 gave us `Project.voice` with a start per beat and a time per word, `matchVoice`, `retimed` (called by `resolveTimeline`), captions, the sound as the clock, and the lab that plays a story with its recording. The lab calls `matchVoice` each time, so it needs no change here: old recordings get the new behaviour without being transcribed again.

Read first: [ADR-005](../../../../technical-architecture/adr-005-voice-drives-the-story.md), UC-VOICE-003 in [voice.md](../../use-cases/voice.md#uc-voice-003-items-appear-as-they-are-named) and its [criteria](../../use-cases/acceptance/voice.md#uc-voice-003), the [spoken texts](./P0-use-cases.md#spoken-texts), [P2](./P2-follow-the-voice.md), root `AGENTS.md`, `packages/story-core/AGENTS.md`.

**Rules for every step**

1. No test and no agent calls a paid service, reads `.env*`, or opens a recording of the user (`*.voice.wav`, `*.voice.json` in `apps/story/scripts/`). Never search that folder with `*.json`: name `*.script.json`. No recording is ever committed, and never use `git add -A` there.
2. `story-core` stays pure: no React, DOM, Node or clock. Everything public goes through `src/index.ts`.
3. A project without a voice, and a voiced line without cues, give exactly the same result as before. Except where a step says so, existing tests are not changed.
4. A voice never changes snapshots, scenes, lines or transitions.
5. Functions under 50 lines, files under 400 where possible. No new package.
6. There are no approval stops. What needs the product manager goes into the [test round](#test-round-of-the-product-manager).

**The steps are built in the order of this file.** Small fixes to VS2 may still come in, so read the code as it stands; this file names functions, not line numbers.

## The rule, in plain words

Decided on 2026-12-13 (option A): items wait for their word only when **one line names two or more new items of the same kind**. Otherwise everything arrives with the line, as in VS2.

| In the demo *Local AI Media Library* | What happens |
|---|---|
| **Line 1, photo and video** | Nothing changes. The photo is on screen before the speaker starts, so only the video is new in this line. One new item does not wait: the video starts with the first word ("Can", 0.4 s) and is complete at 1.4 s. The word "video" comes at 2.7 s |
| Line 4, the face | Comes with its line (starts at 15.3 s, complete at 15.9 s), not on "recognize" (17.1 s) |
| All other lines | No line brings two new items, so the whole demo plays as in VS2, with both test voices |

So only the second story, *Payments first*, shows the new behaviour.

## Design

### Where things live

All in `packages/story-core/src/`.

| Part | File |
|---|---|
| Type and schema of a cue | `types.ts`, `voice/project-voice.ts` |
| The times of this phase, in one place | `voice/pacing.ts` |
| Which items are new in a move and may wait | `voice/arrivals.ts` |
| The move stretched over the line | `voice/stretch.ts`, called by `voice/retime.ts` |
| Which word names which item, and the cues | `voice/item-names.ts`, `voice/cues.ts`, called by `voice/match.ts` |

### A cue

```ts
// types.ts
/** The time in which one new element of a beat's picture arrives. It says when, not why. */
export interface VoiceCue { elementId: string; startSeconds: number; endSeconds: number }
// VoiceBeat gains: cues?: VoiceCue[]   (left out when nothing waits)
```

Times are seconds from the start of the sound, like all others in `Project.voice`.

**Room for cues set by the author.** Later the author wants to say which part of the animation plays during which words. Nothing of it is built now. Only these choices keep the way open:

- A cue has a start **and** an end ("during these words"), and the timeline follows it without asking where it comes from. Option A is known to `cues.ts` only, so an author can later cue a single item too.
- There is one cue per element and beat. A cue of the author replaces the matched cue of the same element; the others stay.
- `matchVoice` makes its cues anew for each recording. So the author's choice will not be stored in `Project.voice`. It belongs to the story, as words of a line, and becomes a `VoiceCue` when the voice is matched.

Write this down in ADR-005. Add no field, function or option for it.

### Times (`voice/pacing.ts`)

| Constant | Seconds | Meaning |
|---|---|---|
| `LEAD_SECONDS` | 0.2 | An item starts this long before its word. Moved here from `match.ts`, same value |
| `ARRIVAL_SECONDS` | 0.6 | How long an item takes to arrive, so it is complete 0.4 s after its word starts |
| `SHORTEST_ARRIVAL_SECONDS` | 0.25 | When the line ends too soon |
| `NAME_STEP_SECONDS` | 0.1 | At least this between the starts of two named items |
| `UNNAMED_STEP_SECONDS` | 0.2 | Items after the last named one start at least this much later |
| `LINE_DRAW_SECONDS` | 0.3 | A connecting line draws this long, after both its ends are there |
| `CUE_REST_SECONDS` | 0.05 | The picture is complete this long before the next beat starts |

`MOVE_SHARE` stays in `retime.ts`.

### Which items may wait (`voice/arrivals.ts`)

```ts
export interface PictureMove { fromSnapshotId: string; toSnapshotId: string; timing?: Record<string, TimingWindow> }
/** `lastSnapshotId`: the picture held by the listed beat before this one. */
export function arrivingItems(project: Project, move: PictureMove, lastSnapshotId: string): Element[];
```

`move` is the last move before the beat's hold. The answer is in story order. An element is **new** when all of this is true (world boxes from `resolveWorldStates`):

- it shows at the end of the move, and shows neither at its start nor in `lastSnapshotId`. The second check matters: in the demo, icons fade out and come back in the row above within one line, and must not count as new. "Shows" means opacity above 0.01 and a box that lies at least partly in the camera window, because an element that slides in waits outside the window at full opacity;
- none of its ancestors is new: a card brings its own parts, a box its children;
- it is not a `connector` or `path`, and not a `map`, `region`, `marker` or `legend`, nor inside a map, region or marker.

The answer is empty (the whole move plays as in VS2) when:

- the camera is not at the same place at both ends (tolerance 1e-6);
- a window of the move has `only`, as moves on a map have;
- an element starts `typing` or `counting` in this picture: letters and numbers run during the hold, which is short after a stretched move, so the box would stand empty;
- one of the three snapshots is unknown.

### The stretched move (`voice/stretch.ts`)

```ts
export interface CuedMove { project: Project; move: TransitionSegment; cues: readonly VoiceCue[]; lastSnapshotId: string; endSeconds: number }
/** The same segment object when no cue applies. `endSeconds`: end of the beat's block. */
export function stretched(cued: CuedMove): TransitionSegment;
// retime.ts
export function retimed(segments: readonly TimelineSegment[], voice: ProjectVoice, project: Project): Timeline;
```

`timedBlock` works out the front exactly as today, with the 90% limit. Then, only when the beat has cues and the last front segment is a transition, that segment is replaced by `stretched(…)`, and the hold takes what is left of the block.

In `stretched`, with the move lasting from `S` for `D` seconds:

1. Keep the cues of elements in `arrivingItems`. None left, or no time: return `move`.
2. Lines: a connector that is not drawn at the start and is drawn at the end, with an end that is a cued item or inside one, gets `[ready, ready + LINE_DRAW_SECONDS]`. `ready` is the latest end of the cues of its two ends.
3. `E = min(max(S + D, endSeconds − CUE_REST_SECONDS), max(S + D, all ends from 1 and 2))`, so a moment of hold is always left, whatever the cues say. The move now lasts from `S` to `E`.
4. Windows, as shares of the new length, limited to 0…1: cued items and their lines get their own times. **Every other element of both snapshots gets its old window times `D / (E − S)`**, where no window means 0 to 1. So everything else moves at the same second and in the same way as in VS2.

The camera stands still, so its progress does not matter. The parts of a cued card need no special care: their boxes are relative to the card, and their opacity is multiplied by the card's.

Never throws. Unknown elements, and cues for something that is not new, are ignored.

### Which word names which item (`voice/item-names.ts`)

```ts
/** Element id → when its name is said. Items that the line does not name, or whose name was not heard, are left out. */
export function namedItems(elements: readonly Element[], items: readonly Element[], line: string, words: readonly VoiceWord[]): Map<string, number>;
```

It searches the **story's line**, not the transcript. "Refund" said for "refunds" is already solved by the matcher of VS2, which gives the story's word its time.

- **Name of an item:** `elementTitle` (`verbs/element-parts.ts`). An icon alone has no words, and its title is a reference with a colon; it has two names, tried in this order: its element id, then the icon's name without the prefix (`lucide:video` → "video"). Other elements without a title have no name.
- **Words to compare:** `wordUnits(lineWords(…))` on both sides, without the small words *a an the and or of to in on for with by at from as is are your our*.
- **Same word:** equal keys; or, from 3 letters, one is the other with *s* or *es* added, or with *y* changed to *ies*. Two numbers are the same when they have the same value (`numberValue`): "Phase 1" is "phase one".
- **Capitals:** a word of a name that is written with 2 or 3 capital letters (IT, HR, US) is only said by a word that the line writes in capitals too, so "it" does not name the IT card.

1. Whole names first, items with the most words first, then story order: the first place in the line where all words of the name stand in a row, first with the small words ("On time" is not "this time"), then without them. A word of the line is used once, so *Google Photos* and *Photos* do not share one.
2. Then, for items without a match: the first single word of the name (no number, more than 3 letters) that the line still has free, and that is in no other item's name. So "Churn to 3%" is found in "churn down to three percent".
3. The time is the start of the first of these words that has a time in `words`. When none has one, the item counts as not named.

### From names to cues (`voice/cues.ts`)

```ts
/** Beat id → its cues. `voice` has no cues yet. */
export function matchedCues(project: Project, voice: ProjectVoice): Map<string, VoiceCue[]>;
```

It reads `resolveTimeline({ ...project, voice })`, the timeline of VS2. `matchVoice` calls it last and adds `cues` to the beats that have some. For each listed beat with words, after the first, whose hold follows a transition:

1. `items = arrivingItems(…)`, `names = namedItems(…)`, called once per content kind: an icon and its label can have the same name, and then they get the same cue.
2. A content kind (`card`, `icon`, `text`, …) **waits** when at least two of its items are named, at two different times. No kind waits: no cues. All items of a waiting kind get a cue, also those not named. **Exception, the title:** a `text` that is not named and arrives in VS2 before every named text gets no cue. It comes with the line, and counts as something that shows in point 6. Items of other kinds arrive with the line.
3. `free` = the moment the first of the waiting items starts in VS2: start of the move + the smallest window start × its length. No cue starts before it, because until then the old picture is still leaving.
4. `limit` = start of the next listed beat (or the end of the sound) − `CUE_REST_SECONDS`, and also − `LINE_DRAW_SECONDS` when a connector of the story has a waiting item at one end.
5. A cue that should start at `x`: `start = max(free, x)`, `end = min(start + ARRIVAL_SECONDS, limit)`. Is it shorter than `SHORTEST_ARRIVAL_SECONDS`, `start` moves back to `end − SHORTEST_ARRIVAL_SECONDS`, but not before `free`. `end` is never before `start`.
6. **Named items**, in spoken order: `x` = time of the name − `LEAD_SECONDS`, and at least `NAME_STEP_SECONDS` after the start before. **Exception:** when nothing else would show (at the end of the move every visible element, lines left out, is a waiting item or inside one), the first named item gets `x = free`. Otherwise the stage would be empty until the first name.
7. **Items not named**, in the order in which they arrive in VS2 (window start, then story order): each gets the cue of the next named item after it. Those after the last named one get `x = max(end of the line's last heard word − ARRIVAL_SECONDS, start of the last named cue + UNNAMED_STEP_SECONDS)`.

Cues are listed in VS2 arrival order.

### Checked with a throwaway prototype

Outside the repository, on a copy of this branch, 2026-12-13.

| Question | Result |
|---|---|
| Names 0.4 s apart (`voice-quick-list`) | Words at 3.98, 4.38, 4.78. Cues: Checkout 3.78–4.38, Refunds 4.18–4.78, Fraud 4.58–5.18. Two cards overlap for 0.2 s, and they read one after another |
| An item never named | Invoices 6.37–6.97; the line ends at 6.97 and the next beat starts at 7.27 |
| Line 3 follows without a pause | Invoices 6.37–6.72: complete before line 3 moves |
| "refund" not heard at all | Refunds arrives with Fraud, the next named card |
| Only "checkout" heard | One name is not enough: all cards come with the line |
| The last word is a name, and the next line follows at once (0.25 s per word) | Word at 3.45, card 3.20–3.45 |
| A name before the move has started ("Checkout, refunds and fraud get …", pace `quick`) | The card starts at 3.09, 0.29 s **after** its word (2.80), because the old picture needs that time. With the normal pace and nothing to rearrange: on time |
| Ring with lines to the hub | Each line draws in the 0.3 s after its card |
| All 35 stories at hand (scripts, demos), 505 lines, with invented voices of 0.16 to 0.6 s per word | 11 lines get cues, all of them lists such as "invoices, tax rules and payouts". In those lines everything else stands exactly where it does in VS2 at every moment. The other 494 lines are identical |
| Map stories (11 scripts) | No cues, identical timeline |
| Existing tests of story-core with the prototype | All pass |
| Time of `resolveTimeline` | 0.02 ms instead of 0.004 ms |

### The demo story

`apps/story/scripts/uc-voice-003.script.json`. It compiles, has no overlap, no crossing and no silence over 2.5 s. Write it exactly like this: `id` `uc-voice-003`, `title` `Payments first`, `intent` "Show which payment topics come first this quarter".

| Element | Content |
|---|---|
| `heading` | text "Payments", tone `primary` |
| `checkout`, `refunds`, `fraud`, `invoices` | card, `variant: icon-top`; `lucide:shopping-cart` "Checkout", `lucide:undo-2` "Refunds", `lucide:shield-alert` "Fraud", `lucide:file-text` "Invoices" |

One scene, *Payments first*, three `place` steps with the lines of [P0](./P0-use-cases.md#payments-first-uc-voice-003-about-12-s), word for word. `ROW` is `title: { items: ["heading"] }` and `body: { layout: "row", items: ["checkout", "refunds", "fraud", "invoices"] }`.

| Line | Step |
|---|---|
| 1 | picture with `title: { items: ["heading"] }` only |
| 2 | `pace: quick`, `reveal: together`, `ROW` |
| 3 | `pace: quick`, `ROW` |

### One criterion added

Into [acceptance/voice.md](../../use-cases/acceptance/voice.md), section UC-VOICE-003, data `voice-clean-read` (add it to the *Data* line):

> AC-VOICE-003-11 | An item that is alone in its line does not wait for its word. In line 4 of *Local AI Media Library*, read as `voice-clean-read`, the face icon is fully visible at most 1 s after the line starts, and before "recognize" is said | auto

In the paragraph under *Terms used in the criteria*, say that VS3 added it with the product manager's choice of option A.

## Steps

### [x] VS3.1a Cues in the format, and which items are new
- Files, in `packages/story-core/src/`:
  - `types.ts` (change): `VoiceCue`, `VoiceBeat.cues`
  - `voice/pacing.ts` (create): the constants above. `match.ts` (change): imports `LEAD_SECONDS` from it
  - `voice/arrivals.ts` (create): `PictureMove`, `arrivingItems`
  - `voice/project-voice.ts` (change). Schema: `cues` optional; in one beat each element once, `end >= start`, no cue before the beat's start. Reference issues in `voiceIssues`: an unknown element; an element that is not in `arrivingItems` of the beat's last move (also for a beat without a move)
  - `index.ts` (change): export `VoiceCue`, as `VoiceBeat` is
- Tests:
  - `src/__tests__/voice-arrivals.test.ts`, with small scripts (`compileScript`): four new cards; a card brings its parts, a box its children; a new child of a box that stays; a card that slides in from the left; a camera that moves gives none; typing and counting give none; new lines are left out; a map with markers, and a zoom into a country (`uc-map-012`, `uc-map-003`): none for every move. In `uc-voice-001` no move has two new items of one kind, although icons come back in the row (lines 6 to 8)
  - `src/__tests__/voice-project.test.ts` (add): `loadProject` keeps the cues; each case the schema refuses; each reference issue
- Docs: `docs/product-modules/story/model.md`, row *Voice*: cues
- Acceptance: `pnpm check` passes; nothing plays differently yet
- Parallel: no

### [x] VS3.2 The stretched move
- Files: `voice/stretch.ts` (create); `voice/retime.ts`, `timeline.ts` (change: `retimed` gets the project)
- Tests: `src/__tests__/voice-stretch.test.ts`, with small scripts and cues written by hand:
  - each cued card has opacity 0 until its start, and 1 from its end; a card cued before another arrives first, whatever the story order
  - other elements of the same move (one that moves, one that leaves, a new one of another kind) have the same box and opacity as without cues, at steps of 1/60 s through the whole beat, tolerance 1e-6; the camera is the same
  - lines from a hub to the cards: not drawn before the card is complete, all complete at the end of the move
  - segments touch without gaps; number, kind, ids and order stay; the following beats are unchanged
  - a beat with a fade or settle still before the last move: only the last move is stretched
  - cues past the end of the beat are cut; a cue before the move starts; unknown element; element that is not new; a moving camera; a beat of length 0: no exception, finite numbers
  - cues `[]` or left out: the timeline equals that of VS2
  - `stateAt` in random order equals the same times in order
  - step mode: a step rests at the end of the line, with every card complete
- Docs: `storyline-playback.md`, *Timing from a voice*: one paragraph. `packages/story-core/AGENTS.md`, row `voice/`: new files
- Acceptance: `pnpm check` passes, `voice-timeline.test.ts` unchanged
- Parallel: no

### [x] VS3.1b Words name items, and `matchVoice` gives cues
- Files: `voice/item-names.ts`, `voice/cues.ts` (create); `voice/match.ts` (change)
- Tests:
  - `src/__tests__/voice-item-names.test.ts`: one case per rule: singular and plural both ways ("category" and "categories", "box" and "boxes"), "process" and "processes"; two words in a row, with a small word between them; the first mention counts; *Google Photos* and *Photos*; a single word of a longer name; not when another item has that word too; a name with a number; an icon found by its id and by its icon's name; a name that was not heard; a name that is heard only from its second word on
  - `src/__tests__/voice-cues.test.ts`, with the demo's four cards and made-up transcripts:
    - every row of the [prototype table](#checked-with-a-throwaway-prototype) up to the ring, values ±0.01
    - another spoken order than the cards have: they arrive as spoken
    - a card not named before a named one arrives with it
    - no name, one name, two names of different kinds: no `cues`, and the timeline equals `retimed` without cues
    - two kinds in one move, only one of them named twice: the other arrives with the line
    - nothing else on screen: the first card comes with the line, and something shows at every moment from its natural start on
    - the first picture of the story has no cues
    - the result passes `validateProject`; the project passed in is unchanged
  - `src/__tests__/voice-cues-everywhere.test.ts`: all `*.script.json` that git tracks in `apps/story/scripts` (`import.meta.glob` with the pattern `*.script.json` only; a script that does not compile is skipped), each with an invented voice of 0.36 s per word and 0.5 s between lines: all beats without cues have the same segments as in the same voice without any cues. The map scripts have no cue at all
- Docs:
  - ADR-005, row *Items inside a sentence*: "No new kind of motion. When one line names two or more new items of the same kind, the move into the picture is stretched over the sentence, and each of these items gets its own window around its word, using the existing `TransitionSegment.timing`. An item of that kind that is not named arrives with the next named one, or at the end of the line. Otherwise everything arrives with the line. Only when the camera stands still." Add the three points of [Room for cues set by the author](#a-cue)
  - `voice.md`, new section *How items follow their words*, in plain language
- Acceptance: `pnpm check` passes; `voice-001.test.ts` and `voice-002.test.ts` unchanged
- Parallel: no

### [x] VS3.3a The demo story and the criteria as tests
- Files:
  - `apps/story/scripts/uc-voice-003.script.json` (create), as in Design
  - in `packages/story-core/src/__tests__/acceptance/`: `demo-scripts.ts` (change: the demo in `DEMO_SCRIPTS`); `voice-helpers.ts` (change): `voiced(said, project = story)`, so that another story can be used; `voice-003.test.ts` (create)
  - `docs/product-modules/story/use-cases/acceptance/voice.md` (change): the [added criterion](#one-criterion-added)
- Tests: one per *auto* criterion, with the whole ID in its name. "Item starts" and "fully visible" are read from `stateAt` in steps of 0.005 s:
  - 003-1 and 003-4: for each of the three cards against the start of its own word in the data set
  - 003-2: the word in the data set is "refund", and no word is "refunds"
  - 003-5: against the start of Fraud, and the end of the last word of line 2
  - 003-6: each card's box from the moment it is fully visible to the end of the story; the camera in all of line 2
  - 003-7: the picture from the end of line 2 to the end of the story does not change
  - 003-8: a copy of the script whose line 2 is "The work covers a few topics this quarter.", with words for it; no cues, and the cards arrive in the windows that the story's transition has
  - 003-11: with `uc-voice-001` and `voice-clean-read`
- Docs: `use-cases/voice.md`: `Demo` of UC-VOICE-003 is `script:uc-voice-003`; `Engine` stays `NotYet`. Index regenerated: `pnpm --filter @visual-flow/story-core check-use-cases --write-index`
- Acceptance: `pnpm check` passes, including `common.test.ts` for the new demo
- Parallel: no

### [x] VS3.3b The demo in the player, and the agent's checks
- Files:
  - `apps/story/src/components/voice-demos.ts` (change): the script follows from the data set: both readings use `uc-voice-001`, `voice-quick-list` uses `uc-voice-003`. An unknown data set throws
  - `apps/story/src/components/Player.tsx` (change): `uc-voice-003` "Items follow their words", group *Voice*
- Tests: `apps/story/src/components/__tests__/voice-demos.test.ts`: the new demo is valid and lasts 12.44 s. The test that refuses `voice-quick-list` now uses an unknown set: this data set has its own story now
- Docs: `voice.md` (built so far), `docs/product-modules/story/README.md`, `AGENTS.md` (Feature map row *Story voice*), `roadmap.md`: VS3 `InProgress`, and in *Voice, later* the row *Choose what plays during which words*: a script can already bring several pictures in one line (`reveal: together`), and they follow their words when the line names two of them; choosing the words is what is missing
- Acceptance: `pnpm check` passes, and the [checks in the browser](#checks-by-the-agent) are done, with their result in the [Review](#review) section
- Parallel: no

After this step the phase is reviewed and its pull request merged. The next two steps wait for the product manager and come in a small pull request of their own: `docs(story): voice test round (VS3)`.

### [ ] VS3.4 Test round of the product manager
- Before: the agent prepares it, see [below](#before-the-round-the-agent)
- Files: `docs/product-modules/story/plans/voice-sync/tests/vs3-voice-test-round.md` (create): date, pace, lengths, lines found, weak or missing; each question with yes, no and remark; what to change. No recording, and nothing that was said outside the script
- A finding that only changes a constant in `pacing.ts` or `MOVE_SHARE` is fixed here. A number that is in the criteria is changed there first. Anything larger becomes a step of its own
- For each case whose questions are all answered with yes: `Engine` `Supported`, `Gaps` `—`, in `use-cases/voice.md`. 001 and 002 get the other fields as [P2, VS2.7](./P2-follow-the-voice.md) says; 003: `Verbs` `place`, `Elements` `card`, `text`. Index regenerated; `roadmap.md` rows VS2 and VS3 `Done`; `voice.md`, story `README.md`, `AGENTS.md`
- Optional, only after a separate yes: real transcripts as data sets, as P2, VS2.7 describes
- Acceptance: `pnpm check` passes; every *eye* criterion of the three cases has an answer
- Parallel: no

### [ ] VS3.5 Findings
- Files: `tests/vs3-voice-test-round.md` (change), section *What we learned*: what worked; which further use cases are needed (the product manager's wish to choose the words is one); what text to speech can reuse: `Project.voice` from words with times, `matchVoice`, cues, captions, the sound as the clock
- Docs: `roadmap.md`, *Voice, later*: order and notes from the findings
- Acceptance: the lead can start the next plan from this report alone
- Parallel: no

## Checks by the agent

In the browser, at the address the lead gives. Start, restart and stop no server. Never with a real recording.

**Invented sound.** A script in the scratch folder writes three files named `agent-voice-check`: a copy of the demo script with that `id`; a WAV (16 kHz, mono, 12.44 s), silent except for a short beep at the start of "checkout", "refund" and "fraud"; a record (`VoiceRecord`: service `agent-check`, the three lines, `voiceTranscript('voice-quick-list')`). Afterwards delete exactly these three files; `git status` shows no trace of them.

1. Lab, `agent-voice-check`, *Play*, *My voice*. While it plays, note `currentTime` of the sound when each card first shows. Expected 3.78, 4.18, 4.58, 6.37, each within 0.05 s.
2. Paused, with the slider, screenshots at 3.7 (no card), 4.4 (Checkout), 4.8 (and Refunds), 5.2 (and Fraud), 6.3 (the same three) and 7.0 s (all four). The same pictures after jumping back and forth.
3. → from the start: the second step rests with all four cards and the whole line said.
4. *Estimated*: the cards come quickly one after another at the start of the line, as without a voice.
5. Demo *Items follow their words* at 1280 and 1920 px: captions and cards agree.
6. Demo *Follow the voice*: line 4 as in VS2. One map story and one without a voice (*Quarterly review*): as before.

## Test round of the product manager

This one round covers VS2 and VS3. It replaces the round planned as VS2.7.

### Before the round (the agent)

- Copies of the demo scripts with their own `id`, not committed: `test-voice-normal` and `test-voice-slow` (from `uc-voice-001`), `test-quick-list` (from `uc-voice-003`). So no recording you already have is replaced.
- The lead sees to it that the app runs, and puts the real address into the three links below.
- Afterwards the copies and recordings stay until the product manager says they can go.

### What you do (about 10 minutes)

You need a microphone and a quiet room. You read three short texts aloud; they are on the screen. Each transcription sends your recording to Google and costs less than one cent.

**1. Your normal pace (4 minutes)**

1. Open `http://localhost:3002/lab?script=test-voice-normal` and click *4 · Voice*.
2. Click *Record*. Read the 12 lines as you would in a talk. Before the last line ("Let's start with face detection …") wait two seconds. Click *Stop*, then *Transcribe*.
3. Open the *Play* tab, choose *My voice*, switch *Play all* on, and click *Play*. Watch it to the end.
4. Pause and go on once or twice, and drag the time slider to another place. Then switch *Play all* off and click → a few times.

**2. Slowly (3 minutes)**

5. Open `http://localhost:3002/lab?script=test-voice-slow`. Record the same text clearly slower, with longer pauses and one "um". *Transcribe*, then watch it once.

**3. A quick list (2 minutes)**

6. Open `http://localhost:3002/lab?script=test-quick-list`. Record the three lines. Say "checkout, refunds and fraud" quickly, as in normal speech. *Transcribe*, then watch it twice.

**4. Your answers (1 minute)**

Yes or no is enough. Add a word when something feels wrong.

| | Question | Criterion |
|---|---|---|
| 1 | Normal pace: do pictures and voice fit together from start to end? | 001-11 |
| 2 | Still after pausing and after jumping? | 001-12 |
| 3 | Does the zoom into the face fit "Let's start with face detection"? | 001-13 |
| 4 | Slow reading: does it fit without changing anything? | 001-14 |
| 5 | Can you read the captions well, and do they leave the picture free? | 002-7 |
| 6 | Does the caption text stay still while the marked word moves on? | 002-8 |
| 7 | Do long sentences break where you would pause? | 002-9 |
| 8 | Quick list: does each card come as you name it? | 003-9 |
| 9 | The fourth card, *Invoices*, is never named and comes at the end of the sentence. Does that look intended? | 003-10 |
| 10 | Do short lines ("And even more.") look rushed? | pacing |
| 11 | With →, each step shows one picture with its whole sentence. Is that what you expect? | step mode |
| 12 | In the first line the photo is there from the start, and the video comes as you begin to speak, not on the word "video". Is that fine? | option A |
| 13 | `test-icons-first`, no recording needed: photo, video and question all come during the first phrase and stay during the second. Is this what you meant? | the product manager's example |

When something does not work, stop there and say what you saw. Nothing can break.

## Risks and edge cases

| Risk | Handling |
|---|---|
| A name is the first word of its line | The card can start up to about 0.3 s after the word with pace `quick`. When the picture rearranges first (a settle still of up to 1.2 s), all names spoken until then come right after it, 0.1 s apart. Never earlier than in VS2, because the old picture is still there |
| Nothing else on screen | The first card comes with the line, before its name. The other choice is an empty stage, up to several seconds |
| Very fast speech (below 0.25 s per word) | Arrivals shrink to 0.25 s. Only when the next beat starts before the old picture has left, less is left for them, down to nothing: the item is then there at once. Not seen in any story at hand, from 0.16 to 0.6 s per word |
| A long line after the last name | Cards that are not named come at its end, also when that is many seconds later. This is what the case asks for; question 9 |
| A wrong match: an ordinary word of the line is also a name ("plan", "act") | Needs two names of one kind in one line, so it is rare; the result is a card on another word of the same line |
| Two texts of one kind that are not a list, such as a heading and an item | They follow their words, in the order they are said. Seen once in 505 lines ("On the downside, there are delivery costs") |
| Numbers that count up, and typed texts | The whole move plays as in VS2, see *Which items may wait* |
| Children named while their box is new too | They come with the box. A box that is already on screen brings its children on their words |
| The first picture of a story | Has no move into it, so its items are there from the start. To let them arrive, the story opens with `opening: ""`, as the demo does |
| `resolveTimeline` runs several times per frame | Extra work only for a beat with cues, 0.02 ms |

## Deviations from the master plan

1. **Option A** replaces the rule of VS3.1 ("every new item waits"), as decided.
2. **VS3.1 and VS3.3 are split, and VS3.2 comes before VS3.1b**, so that each commit can be tested alone.
3. **No preview before the commit of VS3.3.** The agent checks with invented sound, and the product manager judges in the round.
4. **The round covers VS2.7 too, and comes after the merge** of this phase. VS3.4 and VS3.5 get a small pull request of their own.
5. **Limits the plan did not name:** the first item comes with the line when the stage would be empty; moves with typed text or counting numbers stay as in VS2; an item is never earlier than the old picture allows.
6. **A criterion is added:** AC-VOICE-003-11.

Deviations from this file, found while building:

7. **Time kept for connecting lines** (`LINE_DRAW_SECONDS`): a line that ends inside a waiting item counts too, not only one that ends at the item itself. The stretched move draws lines by the same rule.
8. **An arrival can have length 0**, when the next beat starts before the old picture has left (see [Risks](#risks-and-edge-cases)). The formula for a cue says so; the risk table said "never to nothing".

## Review

<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit; and the agent's checks in the browser -->

### Round 1 (2026-12-14): no blocking finding, 6 nits, 1 point about the plan

| Finding | Kind | Result |
|---|---|---|
| N1. A name in capitals matched small words: the IT card came on "It", the US on "Let us" | nit | Fixed: 2 or 3 capital letters need a word in capitals |
| N2. Items of different kinds competed for one word: the icons waited, and their labels came with the line | nit | Fixed: names are searched once per kind. An icon and a label with the same name come together |
| N3. A hold of 0 in a very short line whose items have connecting lines | nit | Fixed in `stretch.ts`: 0.05 s of the line are always kept, also for cues an author may set later. Two expectations of `voice-stretch.test.ts` changed (8 → 7.95 and 7.975) |
| N4. With a voice, the dot on the storyline stood at the end of the stretched move, up to 4 s after the place a click with *Play all* goes to | nit | Fixed: dots and ticks stand where their line starts. A still that is only passed on the way starts with the next line, so its tick stays where it is held. Nothing changes without a voice |
| N5. Small words were dropped also when they carry the name: "On time" came on "this time" | nit | Fixed: the whole name first, then without small words |
| N6. "Phase 1" was not found in "phase one" | nit | Fixed: numbers are compared by value |
| P1. A new title waited with the items of its list | plan | Decided: it comes with the line, see point 2 of [From names to cues](#from-names-to-cues-voicecuests). The VS2 order tells which text is the title: in a `place` picture its window starts before the items', or with them in a `steady` change of picture, where the story order decides |

Checked again: the cues of the demo, all acceptance tests, and 101 stories (scripts and replay specs) at 0.16 to 0.6 s per word. 40 lines get cues, all the same as before the fixes.

### Checks in the browser (agent, 2026-12-13, invented sound)

- Lab: at 3.7, 4.4, 4.8, 5.2, 6.3 and 7.0 s the slider shows exactly the expected cards, also when jumping back. The second step rests at 7.22 s with all four cards and the whole line.
- Demos *Items follow their words*, *Follow the voice* and *Quarterly review* play as they should; *Play* stays on the screen at 1280 x 800 (772 px).
- **Not measured:** when the cards appear while the sound plays at real speed. The browser pane was hidden and drew about one picture a second. The cards came in the right order; how exact it looks is question 8 of the test round. Not looked at in 1920 px.
