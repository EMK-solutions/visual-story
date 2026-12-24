# P6: The pictures know the voice's timing, and the close

Master plan: [master-plan.md](./master-plan.md) · Status: todo

## Context

After this phase a request for pictures names the seconds that the voice really takes for each segment, and *Review* opens a long story without a noticeable wait. Then the whole plan is checked against its criteria and merged into `dev` with one pull request.

Criteria: US-SN-105 in [studio-voice.md](../../studio-voice.md), and a last look at all criteria of US-SN-101 to 104.

| Criterion | Steps |
|---|---|
| US-SN-105 AC-1 With a voice, a request has the real seconds of each segment | SN6.2, SN6.3 |
| US-SN-105 AC-2 Without a voice, requests are unchanged | SN6.2, SN6.3 |
| Finding N6 of P2: long scripts freeze the page | SN6.1 |
| All of US-SN-101 to 105 | SN6.6, SN6.7 |

Read before a step: this file, [ADR-018](../../../../technical-architecture/adr-018-recordings-and-scene-parts.md), root `AGENTS.md`; for SN6.1 also `packages/story-core/AGENTS.md`.

**Before SN6.4 the phases P3, P4 and P5 must be `done`.** SN6.1 to SN6.3 share no file with them and can be built while they are finished.

**Built already, used here**

| From | What |
|---|---|
| `@visual-flow/story-core` | `joinVoice`, `segmentTimes`, `estimateSpeechSeconds`, `Transcript` |
| `lib/story-voice.ts` | `partsInUse`, `VoiceView`, `EMPTY_VOICE` |
| `lib/server/story-voices.ts` | `readVoiceView(storyboardId)` |
| `lib/server/storyboard-run.ts` | `StoryboardRun`, `storyboardPrompt` (every request for pictures of the studio goes through it) |

What does not change: the guides of the models, all stored forms, the matching rules and their results, what counts as *Script changed*, the pages.

**No drawing model and no scene-proposal model is called.** Tests use invented answers. Paid: speech only, in SN6.6, about $0.02.

**Paths.** `lib/` is `apps/story/src/lib/`, `app/` is `apps/story/src/app/`, `create/` is `apps/story/src/components/create/`.

**Commands.** `core <file>` stands for `pnpm --filter @visual-flow/story-core exec vitest run src/__tests__/<file>`, `story <file>` for `pnpm --filter @visual-flow/story exec vitest run <file>` (paths from `apps/story/`), run in `C:\EMK-Dev\VisualStory-studio-voice`. SN6.1 to SN6.3 also run the `typecheck` of the package they touch.

**Rules for all steps**: as in P2 to P5 (files under 400 lines, functions under 50, no `any`, immutable updates, named exports; US English in short plain sentences).

## Design

### 1. Real seconds in a request

Today each line of the script in a request has an estimate. With a voice it has the measured time, and the word "about" is left out:

```
without a voice   s1 (about 2.4 s) Every order starts in our warehouse.
with a voice      s1 (3.4 s) Every order starts in our warehouse.
```

The Script lab writes it the same way (`segmentRow` in `verbs/generate-narration.ts`). The guides need no change: they say *each with the seconds it is spoken*. Nothing else is said in the request.

**How the seconds are found**, scene by scene, because the parts of a scene are known:

```
 scene ─▶ partsInUse ─▶ joinVoice (this scene alone) ─▶ segmentTimes(its segments) ─▶ end − start of each
```

- The time of a segment goes from its first word to the first word of the next one, so its pause is included. The last one of a scene goes to the end of the scene's voice. That is how long it is spoken, its pause included; silence or words before the first script word of a scene, and the 0.5 s between recordings, belong to no segment, so a picture can stand longer in *Review*.
- A segment is **measured** when `segmentTimes` found it (`found` or `weak`) and it takes at least 0.05 s. Every other one keeps the estimate: a scene without a voice, a recording whose words are not known, a segment that was not heard. So a request can have both kinds of lines.
- A voice that is out of date or differs is used all the same, segment by segment: it is what plays.

New file `lib/server/run-seconds.ts`:

```ts
/** A scene of a run: which scene of the document it is, and its segments, from 1, both included. */
export type SpokenScene = Pick<VersionScene, 'sceneId' | 'first' | 'last'>;

/** How long the voice takes for each segment; null: not measured. Undefined when none is. Pure. */
export function voiceSeconds(segments: readonly string[], scenes: readonly SpokenScene[], view: VoiceView): (number | null)[] | undefined;

/**
 * The run with the seconds of the voice its scenes have now; the same object when nothing was measured.
 * `scenes`: omitted, those of the run by its `sceneIds`. Never rejects: a voice that cannot be read counts as none.
 */
export function withVoiceSeconds(run: StoryboardRun, storyboardId: string, scenes?: readonly SpokenScene[]): Promise<StoryboardRun>;
```

Changed signatures. The new parameter is the last one everywhere, so all other callers stay as they are:

```ts
// lib/server/storyboard-run.ts, StoryboardRun
/** Spoken seconds of each segment; null: estimated. Omitted: no voice, all are estimated. */
seconds?: readonly (number | null)[];

// lib/server/v3-guide.ts
export function v3ScriptRequest(segments, style?, scenes = [], lead = V3_REQUEST_LEAD, seconds?: readonly (number | null)[]): string;
// lib/server/key-frames-guide.ts
export function keyFramesRequest(segments, style?, scenes = [], leftOut = [], seconds?: readonly (number | null)[]): string;
```

`storyboardPrompt(run)` hands `run.seconds` to both.

**Which runs.** All that are made from a storyboard, in all three ways of asking (`model`, `prompt`, `answers`):

| Run | Scenes the seconds belong to |
|---|---|
| Storyboard of all or of ticked scenes (`runCreate`, `key-frames`) | `run.sceneIds` with `run.scenes` |
| Animated draft (`runCreate`, `animated`) | the same |
| Ticked scenes, others kept (`runScenes`) | `plan.scenes`, kept ones too, with the words they were made from |
| Update (`runUpdate`) | `plan.scenes`: the words of the version, the voice of now |

A run given inline (no `storyboardId`) has no voice, and nothing is read for it. `/api/v3-agent` and the runners stay as they are.

In `app/api/storyboard-agent/route.ts` one helper takes the place of the three calls of `storyboardPrompt(…).catch(() => null)`:

```ts
/** The prompt of a run, with the times of the storyboard's voice; null when the guide cannot be loaded. */
const promptOf = async (run: StoryboardRun, open: Open | null, scenes?: readonly SpokenScene[]): Promise<StoryboardPrompt | null>;
```

**What a version records.** Nothing new: the request is kept word for word with the version (`prompt.user`), so its seconds can be read there. The times for playing are worked out anew each time (ADR-018, point 6).

**A new voice is no change of a scene.** `sceneStates` compares words, description, layout and shape, and never reads the voice. So a voice that was made after the pictures does not say *Script changed*: the pictures follow it when they play. Nothing to build.

**The estimate of a run** (`storyboard-estimate.ts`) stays: "about " is six characters a line, at most 120 tokens of 80 segments.

### 2. Long scripts

`matchVoice` spends nearly all its time in `alignWords` (`voice/align.ts`): it compares every word of the script with every word that was said, letter by letter. A text repeats its words: 3,000 words have about 900 different ones.

**The fix: each pair of different words is compared once.** `word-differences.ts` does the same since P1. The score of two units depends on their keys only, so **the result is the same by construction**, and `assignRecordings` and `segmentTimes` get faster too.

```ts
/** The scores of a story unit against all spoken ones. Comparing two words is slow and texts repeat their words, so each pair of keys is compared once. */
function scoresAgainst(spoken: readonly WordUnit[]): (unit: WordUnit) => Int8Array;
```

- It lists the different keys of `spoken`, and for each spoken position the place of its key in that list. For a story unit it scores the different keys once, spreads the scores over the positions, and remembers that row by the key of the unit.
- `fillTable` makes one such function, takes the row of the story unit once per outer turn, and reads `scores[j - 1]` where it called `score(…)`. Nothing else in the file changes. All scores fit in an `Int8Array` (0 to 30).

Measured with this change in a copy of the engine (Node, this computer, English prose from the docs, 6% other words):

| Words | `matchVoice` now | With the fix |
|---|---|---|
| 1,500 | 0.23 s | 0.08 s |
| 3,000 | 0.92 s | 0.21 s |
| 6,000 | 3.5 s | 0.54 s |
| 3,000, few different words and many numbers (`alignWords`) | 3.6 s | 0.11 s |

300 random texts of 20 to 170 words, a quarter of the words changed or left out, numbers and contractions mixed in: the same result for each.

P2 measured 1.8 s for 3,000 words, twice the time here. **Target: 0.3 s in Node, and no more than 0.5 s that the page stands still when *Review* opens a story of 3,000 words** (about 20 minutes, the 200 segments a story can have). 6,000 words are more than a story can hold at the usual length of a sentence.

## Steps

SN6.1 and SN6.2 at once (disjoint files). The rest in order. The review of the phase comes after SN6.4.

### [x] SN6.1 Compare each pair of words once
- Files: `packages/story-core/src/voice/align.ts` (change, section 2): `scoresAgainst`, used by `fillTable`
- Tests: `packages/story-core/src/__tests__/voice-align.test.ts` (add):
  - 3,000 words out of 30 different ones, a third of them number words, in lines of 15, all said: every line is found, each word at its place, within 1.5 s (3.6 s before the change)
  - all other tests of the voice pass **unchanged**
- By hand: before the commit, a throwaway script in the scratchpad compares the old and the new `alignWords` (the old file from `git show HEAD:…`) on all voice data sets and 300 random texts: the same JSON
- Acceptance: `core voice` (all files that start so) and `core acceptance/voice`; `story src/lib/__tests__/voiced-version.test.ts src/lib/__tests__/version-voice.test.ts`
- Commit: `perf(story): compare each pair of words once when matching a voice (SN6.1)`
- Parallel: yes

### [x] SN6.2 The seconds of a voice in the text of a request
- Files: `lib/server/run-seconds.ts` (create, section 1); `lib/server/v3-guide.ts`, `lib/server/key-frames-guide.ts`, `lib/server/storyboard-run.ts` (change: the parameter, the field, `storyboardPrompt`)
- Tests:
  - `lib/server/__tests__/run-seconds.test.ts` (create), with the four parcel segments and `transcriptOf` of `create/__tests__/voiced-parcel.ts` (0.4 s a word, 1 s after each line); numbers with `toBeCloseTo`:
    - one recording over two scenes, cut at 7.1 s: 3.4, 3.7, 3.4, 4.2
    - the two scenes in the other order in the run: each has its own seconds, 3.4, 4.2, 3.4, 3.7
    - only the second scene has a voice: null, null, 3.4, 4.2
    - a scene of two parts from two recordings, one segment each: the pause of 0.5 s between them counts for the first
    - a segment with quite other words than the voice: null for it, a number for its neighbour
    - the kind in use only, before and after a switch from generated to own
    - words of the recording not known; `sceneId` null; a scene the voice document does not have; a segment without length: null
    - nothing measured, no scenes: undefined
    - `withVoiceSeconds` (`readVoiceView` mocked): takes the scenes of the run by `sceneIds`; given scenes win; no `sceneIds` and no scenes given, no voice, a storyboard that is not there, a read that rejects: the same object
  - `lib/server/__tests__/v3-guide.test.ts` and `key-frames-guide.test.ts` (add): seconds 3.4 and null: `s1 (3.4 s) …`, `s2 (about 3.2 s) …`, the rest of the text the same; without the parameter the text as before
  - `lib/server/__tests__/storyboard-run.test.ts` (add): `storyboardPrompt` with `seconds`, both modes; the system message is the same as without
- Acceptance: `story src/lib/server/__tests__/run-seconds.test.ts src/lib/server/__tests__/v3-guide.test.ts src/lib/server/__tests__/key-frames-guide.test.ts src/lib/server/__tests__/storyboard-run.test.ts src/lib/server/__tests__/plain-requests.test.ts`; `git diff origin/dev --stat -- "apps/story/src/lib/server/__tests__/__snapshots__"` is empty
- Commit: `feat(story): the seconds of a voice in the request for pictures (SN6.2)`
- Parallel: yes

### [x] SN6.3 All runs of a storyboard use them
- Files: `app/api/storyboard-agent/route.ts` (change): `promptOf` as in section 1; `runCreate` gives `open`, `runScenes` and `runUpdate` also `plan.scenes`
- Tests: `app/api/storyboard-agent/__tests__/voice.test.ts` (create), mocks as in `scenes.test.ts`, plus `@/lib/server/story-voices` with `readVoiceView`:
  - `run: 'prompt'`, a voice for all scenes: the user message has the measured rows, for a storyboard of all scenes, of one ticked scene, and an animated draft
  - a run of scenes that keeps two: a voice for the made scene only: its two rows are measured, those of the kept ones have "about"
  - an update: the rows of the version's words with the voice of now
  - for each of the four: with `EMPTY_VOICE` and with a read that rejects, `system` and `user` are exactly those of a storyboard without a voice, status 200
  - run `model` (invented answer): the model gets the measured rows, and the version saved has them in `prompt.user`; its `input` is the same as without a voice (but for the time of the run)
  - given inline: `readVoiceView` is not called
  - all other tests of the route pass unchanged
- Acceptance: `story src/app/api/storyboard-agent src/app/api/storyboards src/lib/server/__tests__/plain-requests.test.ts`
- Commit: `feat(story): pictures are asked for with the real times of the voice (SN6.3)`
- Parallel: no

### [x] SN6.4 Docs of the timing
- Files, docs only:
  - `docs/product-modules/story/studio-voice.md`: US-SN-105 `InProgress`; a section *What the model is told* (measured seconds, which runs, when a segment keeps the estimate, that a new voice alone does not make a scene *Script changed*); in *Limits* how long *Review* takes to open a long story
  - `docs/product-modules/story/storyboard-studio.md`: Step 3 and the row of `POST /api/storyboard-agent`: seconds of the voice where there is one
  - `docs/technical-architecture/adr-018-recordings-and-scene-parts.md`, *Consequences*: a request for pictures has the measured seconds of the voice at that moment; the version keeps them only as part of that request
  - `packages/story-core/AGENTS.md`: only if it says how `align.ts` compares words
  - root `AGENTS.md`, Feature map, row *Story voice in the studio*: `lib/server/run-seconds.ts` and its tests
- Acceptance: links resolve; `pnpm check` green. Then the lead starts the review of SN6.1 to SN6.4 and has its findings fixed (`SN6.fix`)
- Commit: `docs(story): requests with the times of the voice (SN6.4)`
- Parallel: no

### [x] SN6.5 Bring in `dev`
- Only when P1 to P5 are `done` and the tree is clean.
- `git fetch origin`, `git log --oneline HEAD..origin/dev`. Nothing new: go on. Else `git merge origin/dev`, conflicts solved by hand: in `AGENTS.md` keep both rows, in code read the other change first. `pnpm install --frozen-lockfile`, then `pnpm check`
- A conflict in the behavior of *Script*, *Review* or the storyboard store is told to the lead before it is solved
- Acceptance: `pnpm check` green on the merge commit; the snapshots of `plain-requests` are those of `origin/dev`
- Parallel: no

### [x] SN6.6 Every criterion in the running app
**Paid: speech only, about $0.02.** In the start with keys nobody presses *Create*, *Create animated draft*, *Start update* or *Propose scenes*.

**How versions are made without a drawing model**: `POST /api/storyboard-agent` with `run: 'answers'`, `source: 'agent'` and the stored parcel answer (`KEY_FRAMES_FIXTURES.parcel`) keeps a version and asks no model. **How a request is looked at**: the same route with `run: 'prompt'`.

1. **Start without keys** (`STORY_ENV_FILE` as in SN5.7, with its stand-in for Ollama). Storyboard A, made only on the page: *Start from recordings* with two files that hold the sound of `uc-voice-001` and `script-warehouse` (words put in by the script, as in SN4.10), *Propose scenes* from the stand-in, one change by hand, *Make scenes*. Then *Import or copy the script* with a pasted text: *Split into scenes*.
2. Storyboard B, the parcel story in two scenes with an own recording whose words are invented (as in SN4.10, point 6). `run: 'prompt'` for a storyboard, one ticked scene, an animated draft, and an update of the version with one note: the rows have the measured seconds. Take the voice of scene 2 away: its rows say "about". Take both away: the text equals that of a copy of the storyboard that never had a voice (compare by script).
3. Give the voice back. *Create* and the scene list do not say *Script changed*; *Review* plays version and animated draft with the voice.
4. Storyboard C, 3,000 words in 200 segments and 20 scenes, with recordings of up to 15 minutes, invented words and a tone as sound, and a version made by the script (`addVersion`): note how long the page stands still when *Review* opens, and when *Script* opens. Target: 0.5 s for *Review*.
5. **Start with keys** (`story-voice`, port 3031). Storyboard D, three short scenes: *Generate voice*, change a word, make that scene again; two variants show the same voice. **Paid.** One real recording added by *Add files* and transcribed. **Paid.** One scene goes back to its generated voice.
6. *Review* of D with a version as above: play all from beginning to end, once as a storyboard and once as an animated draft.
7. A storyboard from before this plan and one without a voice: *Script*, *Create* and *Review* as before. The Script lab plays a story with a recording.
8. 1280 × 800 and 800 px width; no error in the console.

Each row of the table below gets a result. What SN2.15, SN3.15, SN4.10 or SN5.7 has shown is looked at once more in short, because `dev` was merged since.

| Criterion | Tests | In the browser |
|---|---|---|
| 101 AC-1 All scenes, above 360 words | `lib/server/__tests__/voice-run.test.ts`, `lib/__tests__/speech-pieces.test.ts`, `create/__tests__/voice-panel.test.ts` | 5 (above 360 words by tests only) |
| 101 AC-2 Only what changed | `lib/__tests__/voice-needs.test.ts`, `voice-panel.test.ts` | 5 |
| 101 AC-3 Review with voice and captions | `lib/__tests__/voiced-version.test.ts`, `create/__tests__/review-voice.test.ts`, `animated-draft-voice.test.ts` | 3, 6 |
| 101 AC-4 Silent for its estimated time | `voiced-version.test.ts`, `review-voice.test.ts` | 2: play B with one voice taken away |
| 101 AC-5 Move and delete | `lib/__tests__/version-voice.test.ts`, `story-voice.test.ts` | 5: move a scene, delete another |
| 101 AC-6 All variants | `app/api/storyboards/__tests__/voice.test.ts`; if no test has two variants: add one there | 5 |
| 102 AC-1 Record, several files | `record-page.test.ts`, `use-adding.test.ts`, `use-recordings.test.ts` | 5: two files at once; recording as in SN3.15 |
| 102 AC-2 Each scene its part | `voice-assign.test.ts` (engine), `voice-recordings-flow.test.ts` | 5 |
| 102 AC-3 Seen before it is kept | `recording-ticks.test.ts`, `voice-recordings-flow.test.ts` | 5 |
| 102 AC-4 Words that differ | `word-differences.test.ts`, `scenes-step.test.ts` | 5 |
| 102 AC-5 Generated and own, and back | `scene-voice-menu.test.ts` | 5 |
| 103 AC-1 Sentences to play | `voice-scene-breaks.test.ts` (engine), `draft-page.test.ts`, `draft-scenes.test.ts` | 1 |
| 103 AC-2 Start, join, correct | `lib/__tests__/scene-draft.test.ts`, `draft-scenes.test.ts`, `sentence-editor.test.ts` | 1 |
| 103 AC-3 Nothing before *Make scenes* | `use-scene-draft.test.ts`, `draft-flow.test.ts` | 1 |
| 103 AC-4 Each sentence once, in order | `scene-draft.test.ts`, `voice-scene-breaks.test.ts` | 1: words compared by script |
| 104 AC-1 Title and start, no word changes | `lib/server/__tests__/scene-proposal.test.ts`, `lib/__tests__/scene-proposal-draft.test.ts` | 1 |
| 104 AC-2 Change it first | `propose-scenes.test.ts` | 1 |
| 104 AC-3 A pasted script | `script-split.test.ts` | 1 |
| 105 AC-1 Real seconds | `run-seconds.test.ts`, `app/api/storyboard-agent/__tests__/voice.test.ts` | 2 |
| 105 AC-2 Unchanged without a voice | `plain-requests.test.ts` and its snapshot, `voice.test.ts` of the agent | 2 |

- A test that is named here and has another name by then is corrected in the table; a criterion without a test gets one before SN6.7
- What was found, the times and the cost go under *Review*. A criterion that does not hold is fixed (`SN6.fix`) and looked at again
- Then: the storyboards of the check are deleted, the programs started for it are stopped
- Acceptance: every row holds
- Commit: `docs(story): every criterion of the studio's voice in the browser (SN6.6)`
- Parallel: no

### [x] SN6.7 Docs and statuses
- Files, docs only (skill `feature-docs`):
  - `studio-voice.md`: status `Done`, all criteria that hold ticked, all user stories `Done`; a section *Criteria and tests* with the table of SN6.6; under *Limits* what no one has tried yet: proposals of a real model, files straight from a phone or camera, free speech
  - `docs/product-modules/story/README.md`, `roadmap.md` (row *Voice in the studio*): `Done`; in `roadmap.md`, *Main scenarios* and *Voice, later*, what S1, S2 and S3 now have in the studio, and links to the follow-up plans (the speaker's video, editing recordings)
  - `docs/product-modules/story/voice.md`, `storyboard-studio.md`, `storyboard-review.md`: links and texts of now; in `voice.md` the limits of the first plan stay those of the lab
  - `docs/technical-architecture/architecture-decisions.md`: ADR-018 is there as *Accepted*; correct the title or status if it differs
  - root `AGENTS.md`: the row *Story voice in the studio* says "SN done", with all entry points and tests of P1 to P6 that exist (check each path); the row *Story voice* names the studio; `packages/story-core/AGENTS.md`
  - this plan: P1 to P6 `done`, all steps ticked, *Choices* of P6 in the decisions of the master plan, its status `done`, the progress log. The lead writes `master-plan.md`
- Acceptance: links resolve, checked by a throwaway script over the changed files; no path in the two rows of `AGENTS.md` is missing on disk
- Commit: `docs(story): voice in the studio is done (SN6.7)`
- Parallel: no

### [ ] SN6.8 Check, pull request, merge
1. `git fetch origin`. When `origin/dev` has moved since SN6.5: SN6.5 again, and of SN6.6 what the new commits touch.
2. **Clean up** in the worktree: in `apps/story/storyboards/` only the folders of the checks (`sn2-…`, `sn3-…` and those of SN4.10, SN5.7 and SN6.6). Read the list before anything is deleted; a storyboard nobody of this plan made stays. The scratchpad's test files stay out of the repository.
3. **On the final commit**: stop the dev servers of this worktree (they share `.next` with the build), `pnpm install --frozen-lockfile`, `pnpm check`, `pnpm build`. All green, `git status --short` empty. A commit after that means all again.
4. `git diff origin/dev --stat`: no sound, no video, no `.env`, no storyboard, no `.claude/launch.json`.
5. Pull request by `.claude/skills/ship-to-dev/SKILL.md`, step 3: title `feat(story): voice in the Storyboard studio (SN)`; the body has the five user stories, the new package (Mediabunny, MPL-2.0), what is not tried yet, and a test plan with what was really run.
6. Step 4: wait for CI, then merge. **In a worktree without `--delete-branch`**: `gh pr merge <number> --squash`. With it, `gh` wants to check out `dev` here, which the main checkout has, and fails after the merge. Confirm `MERGED`.
7. Step 5: in the worktree `git switch --detach origin/dev` after `git fetch origin`, then delete the branch at GitHub and here.
8. Step 6, in `C:\EMK-Dev\VisualStory`: `git pull --ff-only origin dev`. Its changed `.claude/launch.json` belongs to the product owner: when git refuses because of it, stop and say so.
9. **The worktree and its line in `launch.json` stay** until the product owner has tested. The report says so, and that storyboards made there are lost when it is deleted.
- Acceptance: CI green, `MERGED`, `dev` in the main checkout is that commit, the branch is gone. Not into `main`
- Parallel: no

## Risks and edge cases

| Risk | Handling |
|---|---|
| Models draw differently when they see real seconds | Not tried: no drawing model may be called. The Script lab has sent measured seconds in this form since TS3, with accepted drafts. The first real run shows it |
| A long pause in a recording counts for the segment before it | True for the picture too: it stands that long |
| The voice is made again while pictures are asked for | The request has the seconds of the moment it was written. They are a guide for the model, not a lock |
| A voice document is damaged | Estimates are sent, and *Script* says that the voice cannot be read |
| Two units with one key, one a number and one not | Cannot be: the key alone decides whether a unit is a number |
| 6,000 words take about 290 MB for a moment | As before; more than a story of 200 segments usually has. Matching scene by scene would lower it |
| Other computers are slower than this one | The test has room of ten times: 0.11 s measured, 1.5 s allowed |
| `dev` changes *Script* or *Review* before the merge | SN6.5, and the short walk again |

## Choices

Taken without asking, for fine-tuning after the test by hand.

| # | Choice | Alternative |
|---|---|---|
| 1 | **All four runs** get the real seconds, updates too | Only new storyboards and drafts; an update would then name other seconds than its base |
| 2 | Measured is told by **leaving out "about"**, as in the lab | A sentence in the request or in the guide, which would be more text for the model |
| 3 | **A new voice does not make a scene *Script changed*** | A hint *Made before the voice* on the scene, with a button to make its pictures again |
| 4 | **A version records nothing new**; the kept request has the seconds | A field for the seconds in the version, shown in *Review* |
| 5 | A voice that is **out of date is used** where its words are found | Estimates until the voice was made again |
| 6 | A voice that cannot be read: **estimates, and the run goes on** | Refuse the run |
| 7 | The page *Create* **says nothing** about the seconds | A line *Pictures are made for the times of your voice* |
| 8 | The worktree **stays** after the merge | Delete it at once |

## Deviations from the master plan

For the lead to confirm.

1. **Matching stays over the whole story, not scene by scene.** Comparing each pair of words once is a change of one function, gives the same results by construction, and reaches the target. Scene by scene needs the borders of the scenes in `matchVoice`, and words said across a border would be matched otherwise than today.
2. **Updates get the real seconds too.** The master plan names requests for key frames and animated drafts.
3. **The fix for long scripts** (SN6.1) is not in the master plan's list for P6; it is finding N6 of the review of P2.
4. **ADR-018 is accepted already.** P6 only adds a consequence.

## Review
<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

**Review of SN6.1 to SN6.3 (2026-12-24, 36bd0930, 0ec7281e, ac139916):** nothing blocking; requests without a voice are the same byte for byte, old and new matching agree on 6,000 random texts. Decisions:

| Finding | Decision |
|---|---|
| plan: the seconds are not always how long the picture stands | The number stays "how long it is spoken", as the guide says and the lab does; the sentences are corrected. Alternative: count the lead-in and the join pause |
| nit: an update misses the voice of a scene whose stored id is empty | Fixed in 0aa5f299 (SN6.fix) |
| nit: notes to a faulty animated draft name estimated times | Accepted: they name the picture too, and whether there is a fault does not depend on them |

**SN6.5 (2026-12-24):** `origin/dev` has nothing new since the branch was made (8074869d); no merge needed.

**SN6.6, the walk through all criteria (2026-12-24, states a33b45a6 and before; speech about $0.03).** The tests of the table all exist and pass.

| Criterion | Seen in the browser |
|---|---|
| 101 AC-1 | Three scenes voiced in one press; above 360 words by tests only |
| 101 AC-2 | After one added sentence: *Voice out of date* on that scene, *Generate voice for 1 scene*, only its voice made again |
| 101 AC-3 | A storyboard and an animated draft play to the end with sound, captions and the spoken word marked; the figure counts while it is spoken |
| 101 AC-4 | By SN2.15 and tests; a scene without a voice is an estimate in the request |
| 101 AC-5 | A scene moved up and another deleted: every voice stayed with its scene |
| 101 AC-6 | A second variant has the same voices in its list and in *Review* |
| 102 AC-1 | Files: here and in SN3.15 (eight files at once); recording: SN3.15, with a sound fed into the page |
| 102 AC-2 | SN3.15 (one M4A over two scenes, ten minutes over ten) |
| 102 AC-3 | *Which scenes this voices*, *The generated voice is kept*, nothing changed before *Use for 1 scene* |
| 102 AC-4 | *1 word differs*, *Use the recorded words* (SN3.15, SN4.10) |
| 102 AC-5 | *Use the generated voice* and *Use my voice* on one scene, both ways |
| 103 AC-1 to AC-4 | SN4.10: sentences, start, join, title, correction, reload; three scenes with exactly their parts |
| 104 AC-1 to AC-3 | SN5.7 with a stand-in for the model: recordings and a pasted script, words unchanged |
| 105 AC-1 | Measured seconds for voiced scenes, "about" for the others |
| 105 AC-2 | After the voice was taken away the request equals, byte for byte, that of a copy that never had one |

**Long story** (3,000 words, 200 segments, 20 scenes, two recordings of 621 s): the longest standstill is 0.32 s in *Review* (target 0.5 s) and 0.06 s in *Script*, development build. After the last fix of the matching (9b18459a): up to 0.47 s, with other checks running beside it.

**A failed save** (PUT answered 500) after *Make scenes*: *Not saved*, and after a reload the corrections are still there.

Not tried by anyone: a real microphone, files straight from a phone or camera, free speech, proposals of a real model, pictures drawn for measured seconds.
