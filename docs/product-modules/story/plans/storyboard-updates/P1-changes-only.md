# P1 — Only the changes come back

Master plan: [master-plan.md](./master-plan.md) · Status: in progress

## Context

*Update storyboard* asks the model for the whole storyboard. After this phase it asks for the new and changed entries only, and code merges them into the storyboard the update started from. Checks, stored versions, *Compare*, *Restore* and the page stay as they are.

- Decisions: [ADR-013](../../../../technical-architecture/adr-013-updates-answer-with-changes.md) (1 to 6), [ADR-010](../../../../technical-architecture/adr-010-key-frames-first.md) Decision 4, [ADR-012](../../../../technical-architecture/adr-012-notes-on-parts-of-a-frame.md). Criterion: AC-SB-005-5 in [storyboard-studio.md](../../storyboard-studio.md).
- Rules: root `AGENTS.md`, `packages/story-core/AGENTS.md` (pure, deterministic, no Node or DOM).
- Not touched: the guide `apps/story/mixed/v3/key-frames.md` (creates read it too), creates, `/api/v3-agent`, `/api/mixed-agent`, the client.

Facts checked in the code:

- `readKeyFramesAnswer` demands that snapshots stand in the order of the beats, and that one beat shows each of them. A beat fault stops the assembly.
- A key frame takes over areas it does not write (header, footer), pins and changed `texts` from the frames before it. Tried on the `parcel` fixture: a header changed in `p1` faults the fixed `p2`, `p3` and `p4`. Sending `p2` with its own `header` keeps all three as they were.
- The place of an element in the list only decides which of two overlapping elements of the same kind and level is on top (`Stage.tsx`). Colours do not depend on it (`withElementTones`).
- `answer` and `projectAnswer` of the route: neither the client (`studio-api.ts`) nor the round runner (`scripts/storyboard-round.ts`, `lib/server/storyboard-round*.ts`) reads them for an update. The runner only stores the response and reads `sheet`, `attempts`, `notApplied`, `saved`.
- A prototype of the merge below was run over the seven stored updates: all seven give the same storyboard, in 2 seconds.

## Design

### The merge (`packages/story-core/src/key-frames/merge.ts`)

```ts
export interface MergedUpdate {
  /** The whole storyboard: the base with the changes in it, without `remove`. Null when the changes are not one object. */
  answer: Record<string, unknown> | null;
  /** In words for the model. The answer is merged as far as it goes all the same. */
  faults: string[];
}

/** `base`: a storyboard answer that assembled, without `notApplied`. `changes`: the update answer after `splitUpdateAnswer`. Pure; never changes its inputs. */
export function mergeUpdateAnswer(base: unknown, changes: unknown): MergedUpdate;
```

| In the changes | What happens |
|---|---|
| Not an object | `{ answer: null, faults: ['The answer is not one JSON object.'] }` |
| A field that is `null` or missing | Counts as left out |
| `elements`, `snapshots`, `keyVisuals`, `scenes` | By `id`: replaced in place, new ones added at the end in the order sent |
| `templates`, `icons`, `palette` | By key: `{ ...base, ...sent }`. A value is not judged here; the checks do that, as today |
| `remove` | Ids taken out of `snapshots`, `elements`, `keyVisuals`. Never part of the merged answer |
| Any other field (`title`, `transitions`, unknown ones) | Replaces the base's. So today's checks still see it: `transitions` stays a fault, an unknown field is ignored as today |

Last, `snapshots` are sorted by the first beat that shows them (`shownBeats` of the merged answer). Those no beat shows go to the end in their old order, so `readKeyFramesAnswer` gives today's fault ("Key frame "p9" is shown by no beat …").

Not handled by the merge, because an existing check names it (all tried):

| Case | Fault that comes today |
|---|---|
| A removed key frame that a beat still shows | `Beat "b3" shows "p3", which is no snapshot.` |
| A removed element that a frame still places | `Snapshot "p3": contents.main names elements that do not exist: house.` |
| A child of a panel or template sent as an element | `Invalid project: element id "brief--label" is repeated` |
| An entry that is not complete | The fault of the missing part, such as `Key frame "p3" has no "hint" …` |

Odd entries in the base's own lists: a base that assembled can only have them in `keyVisuals` (their faults do not stop the assembly). A base entry without an id is left out: it was never read, and the model could not name it to repair it. When an id stands twice in the base, sending it replaces the first and drops the rest, and removing it drops all.

Faults, each worded exactly so (`<Name>` is `Element`, `Key frame`, `Key visual` or `Scene`; `<name>` the same in lower case):

| Case | Text | What is merged |
|---|---|---|
| A list field that is no list | `"snapshots" is a list of entries, each complete with its "id".` | The base's list |
| An entry that is no object, or whose `id` is no string or empty | `Entry 2 of "snapshots" has no "id".` (its position in the list as sent) | Without it |
| An id sent twice | `<Name> "p2" is sent twice: send one complete entry.` (once per id) | The last one |
| `templates`, `icons` or `palette` that is no object | `"icons" is an object with one complete entry per name.` | The base's |
| `remove` that is no object; in it, an unknown field that is not empty, a value that is no list, or an entry that is no string | `"remove" is { "snapshots": [], "elements": [], "keyVisuals": [] }: lists of the ids to take out.` (once) | The lists that read |
| An id to remove that the base does not have | `"remove" names the <name> "x", which is not in the storyboard you are updating.` For an element that is a part inside an element of the base (a child of a panel), also ` Take it out of "remove": a part of a panel goes when you send the panel without it.` | Nothing removed |
| An id sent and removed | `<Name> "x" is sent and also in "remove": do one of the two.` | The one sent |

`null` and `[]` inside `remove` are fine under any name. An id listed twice in one list of `remove` counts once.

**A merge fault does not stop the build.** It is treated like a fault of `notApplied` today: sent back to the model with all other faults, and an answer that still has one after the third round can be kept. Reason: the usual case is harmless (a retry that "removes" an element of its own faulty answer). A change that a correction drops is caught only when it leaves a fault or a noted key frame untouched; no check compares two answers. The retry note therefore asks for all changes again, and the trial (P4.2) compares the answers of a run for such losses.

### What the model reads (`key-frames/update.ts`)

Whole request for the fixture `KEY_FRAMES_UPDATE_FIXTURE`; ★ marks new or changed lines. Every line is one string, without the marks.

```
  Update the storyboard of your answer above. Carry out each note below and change nothing the notes do not ask for.

  Notes of the author:
  - N1 · … (unchanged)

★ Fixed: these must look exactly as in the storyboard you are updating. Leave them out of your answer, unless a line below says to send one.
  - Key frames: p1 (1.1, approved), p2 (1.2, approved). … (unchanged)
★ - A key frame also shows what it takes over from the key frames before it: a header or footer it does not write itself, a pinned element, a changed text. So a change in one key frame can show in a later fixed one. Then send that fixed key frame too, complete, with what keeps it looking the same written in it, such as its own "header" in "contents". Send it too when its hint no longer fits the key frame before it.
  - Key visuals: … (unchanged)
  - Your own icons … (unchanged)
★ - Numbers side by side … set those values on it and send that element.

  How to carry out the notes:
★ - A note on a key frame changes that frame; it may add a key frame next to it, or remove it. The segments of a removed key frame go to a key frame next to it that is not fixed. The beats say which key frames are shown and in which order, so send the scene too when you add one. To remove one, put its id in "remove" and send its scene without its beat.
  - A note on a scene … (unchanged)
  - A note on a key visual … (unchanged)
  - A note on a building block … (unchanged)
★ - An entry you send takes the place of the one with the same id, so keep the ids; a new key frame, element or key visual gets a new id.
  - The words are the author's … (unchanged)
  - Never make a different change … (unchanged)
  (PART_LINE and EXAMPLE_LINE as today)

★ Answer with your changes only: one JSON object with the fields of a storyboard, holding just the entries that are new or changed. Everything you leave out stays as it is in the storyboard you are updating. A correction is again all your changes to that storyboard, not only what you corrected, and never the whole JSON, whatever is said above.
★ { "elements": [ … ], "snapshots": [ … ], "remove": { "snapshots": [], "elements": [], "keyVisuals": [] }, "notApplied": [{ "note": "N2", "partly": false, "reason": "…" }] }
★ - "elements", "snapshots", "keyVisuals" and "scenes" are lists of complete entries: send the whole entry even when one field changes, a panel with all its children, a scene with all its beats.
★ - "templates", "icons" and "palette" are objects: send only the names that are new or changed, each complete. Send "title" only when it changes.
★ - "remove" lists the ids to take out, such as elements that no key frame shows any more. Leaving an entry out does not take it out. Leave "remove" out when nothing goes.
★ - "notApplied" is [] when every note was carried out.
```

- The line on what a key frame takes over (`TAKES_OVER_LINE`) comes only when some key frame is fixed.
- The line "Numbers side by side …" keeps today's text and only gets the words ` and send that element` before the last full stop.
- No line says where a new element goes in the list: see Risks.

### Fault texts that say "return it" (`key-frames/compare.ts`)

With partial answers, "Return it exactly as it was" would make the model send the old entry again, which does not help when the change was taken over from another frame. Only updates use these texts.

| Today | New |
|---|---|
| `… but is missing. Return it exactly as it was.` | `… but is missing. Keep it, and the beat that shows it.` |
| `… but changed: <parts>. Return it exactly as it was.` | `… but changed: <parts>. It must look exactly as it was.` |
| `Key visual … changed: its name, role or element changed. Return it as it was.` | `… changed. Keep it as it was.` |
| `Key visual … its element "x" looks different. Return it as it was.` | `… looks different. It must look as it was.` |

The start of each text stays: `isFixedFault` (`storyboard-round-report.ts`) reads it.

### Faults that give a position

`Invalid project: story.elements.5.content.parts.0.attrs.fill: …` counts in the list the engine made (its own backdrops first, templates and panels opened), so the number is not even the position in a whole answer. `assembleFreeProject` has that list and can name the entry: `Invalid project: story.elements["brief--icon"].content.parts.0.attrs.fill: …`. Done for every caller, not only updates: an option would have to pass through four functions, and the id helps creates and `/api/v3-agent` and `/api/mixed-agent` as much. Their retry text does not change.

`Key visual 3: …` (`read.ts`) becomes `Key visual "truck": …` when the entry has a string id.

Other faults with a number (`arrange 2`, `beat`, `parts.0`) count inside an entry the model wrote itself, and stay.

### Rounds and retry (`lib/server/agent-rounds.ts`)

```ts
/** The user turn after an answer with faults. */
export type RetryNote = (faults: readonly string[]) => string;
export interface RoundOptions { /** Omitted: `retryNote`. */ retry?: RetryNote }

chatRoundsFrom<T>(chat, messages, check, options: RoundOptions = {})
answerRounds<T>(answers, check, options: RoundOptions = {})
```

An options object, because P3 adds `onRound` to it. `chatRounds` stays as it is. `updateRetryNote(faults)` is in `lib/server/storyboard-update.ts`, full text (lines joined with `\n`):

```
## Faults of your last answer

<faults, one per line>

Nothing of your last answer was taken over. Fix the faults and send all your changes to the storyboard you are updating again, also those without a fault: the new and changed entries only, each complete, "remove" when something goes, and "notApplied". A fault can name an entry you did not send: then change what causes it, or send that entry too. Answer with the JSON object, nothing else.
```

The server keeps no state: each round merges into `plan.base`.

### Wiring

- `readUpdate`: `parseAnswer` → `splitUpdateAnswer` → `mergeUpdateAnswer(parseAnswer(plan.base.answerText), split.answer)` → `checkKeyFramesValue` on the merged answer → the rest as now. The merge faults are added after `split.faults`, into the same list. `answer: null` is `{ kind: 'unread', faults }`.
- `isStop`, `stoppedNotApplied`, `ignoredNotes`, `notesToCheck` and `withoutFreeChanges` do not change; they compare assembled storyboards. So:

| Update answer | Result |
|---|---|
| Nothing sent, every note listed | The run stops, nothing kept, reasons shown |
| Nothing sent, nothing listed (also `{}`) | The fault "Nothing changed …" |
| Nothing sent, some notes listed | The fault of each other note, and `NOTHING_TO_KEEP` |
| All notes listed, but with a merge fault | No stop: the fault goes back |

- `writtenAlike(base, merged)` instead of `(base, answer)`: an element that was not sent counts as written as before, which is right.
- `UpdateResult.answerText: string` is `JSON.stringify(merged.answer)`, without `notApplied` (the update record has it). `Built.answer` stays the text of the model.
- `newUpdateVersionOf` stores `answer: built.value.answerText`.
- Route: `projectAnswer` is `built.value.answerText` for an update (`''` when nothing was built), through `spec.extra`, which is spread after the default. `answer` stays the last text of the model. For creates nothing changes.
- The answer schema: an update uses the schema of `key-frames` today, which **requires** `keyVisuals`, `elements`, `snapshots` and `scenes`. Gemini and Ollama are held to it, so they would have to send all four lists. An update gets its own schema.

## Steps

### [x] P1.1 The merge

- Files:
  - `packages/story-core/src/key-frames/merge.ts` (create): `mergeUpdateAnswer`, `MergedUpdate`, as designed. Header comment as in the sibling files. Small helpers (one per row group of the table), functions under 50 lines, no `any`. Look fields up in arrays or with `Object.hasOwn`, so a field called `constructor` is no list field
  - `packages/story-core/src/key-frames/read.ts` (change): export `shownBeats` (and `ShownBeat`) for the merge; not in the index
  - `packages/story-core/src/index.ts` (change): export `mergeUpdateAnswer` and the type `MergedUpdate`, beside `update.ts`
  - `packages/story-core/src/fixtures/key-frames.ts` (change): `KeyFramesUpdateFixture` gets `changes: Record<string, unknown>`: the same update as `answer`, as changes: the element `truck`, the complete snapshot `p3`, `remove: { elements: ['house'] }`, the same `notApplied`. Build both from the same parts, so they cannot drift apart
- Tests: `packages/story-core/src/__tests__/key-frames-merge.test.ts` (create), on `KEY_FRAMES_FIXTURES.parcel` and `KEY_FRAMES_UPDATE_FIXTURE`:
  - an element and a snapshot replaced in place; the other entries and their order unchanged
  - a new element goes to the end; a removed one is gone
  - a new key frame between two others: `p3b` and the changed scene sent, `p3` removed; the order is `p1, p2, p3b, p4`, and it assembles without faults
  - snapshots sent in the wrong order come out in the order of the beats
  - `templates`, `icons` and `palette` by key: one changed, one new, the rest kept; also when the base has no such field
  - `title` replaced; `title: null` and `elements: null` leave the base as it is; `transitions` and an unknown field are passed on
  - each fault of the table, word for word, with what is merged in that case; two faults in one answer are both given; `remove: { scenes: [] }` and `remove: { elements: null }` give none
  - a key frame no beat shows is kept at the end, and `readKeyFramesAnswer` gives its fault; a removed one that a beat still shows gives the beat's fault
  - a base with a key visual without an id, and with one id twice
  - a whole answer (`KEY_FRAMES_UPDATE_FIXTURE.answer` without `notApplied`), and `changes`: `compareKeyFrames` of each merged result with the assembled `answer` finds every frame `same`. With the whole answer `house` stays in `elements`, unused
  - `{}` gives an equal of the base; a string, `null` and a list give `answer: null`
  - inputs never changed: deep-frozen base and changes, for a call that replaces, adds, removes and sorts
  - `key-frames-fixtures.test.ts`: `changes` merged into the base assembles without faults
- Docs: `packages/story-core/AGENTS.md`, row `key-frames/`: `merge.ts` (`mergeUpdateAnswer`: the changes of an update merged into its base by id, snapshots put in the order of the beats)
- Acceptance: `pnpm --filter @visual-flow/story-core test`, `typecheck` and `lint` pass. By hand, the check on the stored updates:
  1. Write a throwaway script `check.ts` in a scratch folder **outside the repository**. It imports from `file:///C:/EMK-Dev/VisualStory-storyboard-updates/packages/story-core/src/index.ts`. Run it from the worktree with `packages/story-core/node_modules/.bin/tsx <scratch>/check.ts`. It only reads; no model call.
  2. For each folder in `apps/story/storyboards/`, for each version with `mode: 'update'` in `storyboard.json`: read `<basedOn>.answer.json` (base) and `<id>.answer.json` (after) with `parseAnswer`, take `notApplied` off.
  3. Cut `after` down: per list, the entries that are new or not deep-equal to the base's; per map, the same by key; `title` when it changed; ids that are gone into `remove`.
  4. Merge, then assemble `after`, the merged answer, and `after` merged as a whole answer, with `assembleKeyFrames(answer, segments, 'key-frames', { font })`: segments `s1…` from `version.input.script.segments`, font from `settings.font`.
  5. Expected for all **seven** (hiring v2 and v3, planning board v3, project status v3, roadmap v2, warehouse v3 and v4): no merge faults, the same entries per id, the same assembly faults, and `keyFramesChanged(compareKeyFrames(after, merged, { palette: true }))` false for both merges. Print the share of characters sent; the prototype gave 17% to 62%. Takes about 2 seconds. Delete the script afterwards.
- Parallel: no

### [x] P1.2 The request asks for changes

- Files:
  - `packages/story-core/src/key-frames/update.ts` (change): `ANSWER_LINES`, the "Fixed" heading, `TAKES_OVER_LINE` in `fixedLines`, the end of `NUMBERS_LINE`, lines 1 and 5 of `HOW_TO`; texts exactly as in the design. Header comment: the answer holds changes
  - `packages/story-core/src/key-frames/compare.ts` (change): the four fault endings, and `writtenAlike` with the template (deviation 4). The comment of `FixedInput` ("must return as it was") becomes "must keep as it was"
  - `packages/story-core/src/key-frames/read.ts` (change): `keyVisualEntry` names an entry by its string id, else by its position
  - `packages/story-core/src/free/assemble.ts` (change): `issueById(issue, piece)`, not exported: the start `story.<elements|snapshots|transitions>.<n>` of an issue, followed by `.` or `:`, becomes `story.<list>["<id>"]` when that entry has a string id; anything else stays. Used where `Invalid project: ` is written
- Tests:
  - `key-frames-update.test.ts`: the whole request of the fixture, word for word (`HOW_TO_AND_ANSWER` updated); nothing fixed → `Fixed: …\n- Key frames: none.\n- Key visuals: none.\n- Your own icons`, so no line on taking over; the line is there when one frame is fixed; the tests on `PART_LINE` and `EXAMPLE_LINE` look for the new first answer line
  - `key-frames-compare.test.ts`: the new endings. New case: a header changed in `p1` (a second text beside the title) with `p2` to `p4` fixed faults all three though none was sent; with `p2` sent, holding `"header": { "ids": ["title"] }`, there is no fault. Build both with `mergeUpdateAnswer`
  - `key-frames-read.test.ts`: the two rows that expect `Key visual 1: …` for an entry with an id; one row without an id that keeps the position
  - `free-assemble.test.ts`: an element after a template copy or in a panel with a bad colour is named by its id; an entry without an id keeps its position. Update the exact texts in `free-malformed.test.ts` (6) and `measure-seam.test.ts` (2)
  - `apps/story/src/components/create/__tests__/update-run.test.ts`: `P2_FAULT` gets the new ending
- Docs: none here (the module doc follows in P1.4)
- Acceptance: tests, typecheck and lint of story-core pass, and `pnpm --filter @visual-flow/story test`. Read the request of the fixture once as a whole: nothing asks for the whole storyboard, and nothing says to return a fixed frame
- Parallel: no

### [x] P1.3 The retry asks for all changes again

- Files:
  - `apps/story/src/lib/server/agent-rounds.ts` (change): `RetryNote`, `RoundOptions`, the last argument of `chatRoundsFrom` and `answerRounds`
  - `apps/story/src/lib/server/storyboard-update.ts` (change): `updateRetryNote`
  - `apps/story/src/app/api/storyboard-agent/route.ts` (change): `RunSpec.retry?: RetryNote`; `askModel` and `checkAnswers` pass `{ retry: spec.retry }`; `runUpdate` sets `updateRetryNote`, `runCreate` sets nothing. `retry: undefined` must give the default (destructure with a default value)
- Tests:
  - `lib/server/__tests__/agent-fields.test.ts`: the text of `retryNote` word for word (no test pins it today)
  - `agent-rounds.test.ts`: with `retry`, the second and third request of `chatRoundsFrom` and `next` of `answerRounds` hold that text; without it, and with `{ retry: undefined }`, `retryNote`. The existing cases stay unchanged
  - `storyboard-update.test.ts`: `updateRetryNote` word for word with two faults
  - `app/api/storyboard-agent/__tests__/update.test.ts`: the second model call ends with `updateRetryNote(faults)`; run `answers` with one faulty answer gives `done: false` and the same text in `next`
  - `route.test.ts`: a create still gets `retryNote`, for the runs `model` and `answers`
- Docs: none
- Acceptance: `pnpm --filter @visual-flow/story test` and `typecheck` pass. `git diff` shows no change in `agent-fields.ts`, `v3-agent/route.ts` and `mixed-agent/route.ts`
- Parallel: no

### [x] P1.4 The merged storyboard is checked, answered and stored

- Files:
  - `apps/story/src/lib/server/storyboard-update.ts` (change): `readUpdate` merges; `UpdateResult.answerText`; `newUpdateVersionOf` stores it; the comments of `readUpdate`, `checkUpdateAnswer` and `newUpdateVersionOf` name the merge
  - `apps/story/src/lib/server/storyboard-run.ts` (change): `ANSWER_SCHEMAS` by `AgentMode`, with `update`: open object, properties `title`, `templates`, `icons`, `palette`, `keyVisuals`, `elements`, `snapshots`, `scenes`, `remove`, `notApplied` with their types, `required: ['notApplied']`, `additionalProperties: true`
  - `apps/story/src/app/api/storyboard-agent/route.ts` (change): `RunSpec.schema: AgentMode`; an update uses `'update'`; `projectAnswer` in the `extra` of the update
- Tests:
  - `storyboard-update.test.ts`:
    - `KEY_FRAMES_UPDATE_FIXTURE.changes` builds: no faults, N2 not applied, four rows; `JSON.parse(value.answerText)` equals the merged answer and has neither `notApplied` nor `remove`
    - a fixed frame changed through a shared element: `{ elements: [the parcel in green] }` → nothing built, the fault names `p2` although `p2` was not sent
    - only a snapshot sent that makes the engine change a number of a fixed frame: the fault says "written as before" (`writtenAlike` on the merged answer). Take the numbers from the case in `key-frames-compare.test.ts` that covers it
    - each row of the table under *Wiring* (nothing sent)
    - a merge fault beside a good change: the value is built and the fault is listed
    - an answer that is JSON but no object → `value: null`, one fault
    - the stored version: `answer` is `answerText`, not the text of the model
    - an update of an update: `newUpdateVersionOf` → its `answer` as the base of a second `planUpdate` with a note on `p4` → changes with `p4` only → the truck of the first update is still in `p3`
    - the existing cases with whole answers stay; those that compare the stored `answer` with `UPDATE` change
  - `update.test.ts` (route): a kept update from `changes`: stored `answer` equals `projectAnswer`, both parse to the whole storyboard, `answer` of the response is the text sent; a faulty round, then `changes`: kept, merged into the base and not into the faulty answer (send a new element in the first answer only; it must not be stored); nothing built → `projectAnswer` is `''`; `createChat` gets the update schema
  - `route.test.ts`: `projectAnswer` of a create is still the text of the model
- Docs: `docs/product-modules/story/storyboard-studio.md`: in *Update* (the route), what the model answers with, the merge and its faults, the retry, that a fixed frame may be sent to keep it, and what is stored; in the paragraph on step 4, "Planned … (not built)" names only P2 and P3; AC-SB-005-5 gets its tests and loses **Open**; `merge.ts` in the code table (rows *Key-frames mode* or *Notes, update, versions*)
- Acceptance: `pnpm check` passes. By hand, no model call: start the story app from the worktree, copy one folder of `apps/story/storyboards/` under a new id (also `id` in its `storyboard.json`), and `POST /api/storyboard-agent` with `mode: 'update'`, `basedOn: 'v1'`, run `prompt`: read `update`, the request as the model gets it. Then run `answers` with `source` and one hand-written answer that changes one free key frame: a new version is kept, its `answer.json` holds all key frames, and `/create` shows it with *Compare* against v1. Delete the copy
- Parallel: no

## Risks and edge cases

- **Between P1.2 and P1.4** the request asks for changes that nothing merges yet. The commits are local and go out together; do not run a real update in between.
- **A new element is drawn above** an older one of the same kind and level where they overlap, because it stands last in the list. The model cannot put it in between. Stated here, not in the request: in the stored updates it made no difference to any check. A backdrop comes from `show` or a drawing, which lies lower anyway.
- **A whole answer that drops an entry** does not remove it: a dropped element stays unused, a dropped key frame gives "is shown by no beat" and a retry. The request says that leaving out does not take out.
- **A new element with an id already in use** replaces the old one without a fault, unless a fixed key frame shows it. The request asks for new ids.
- **New scenes** go to the end. An update never needs one: every segment stays in its scene.
- **Unused templates and icons** of the base stay (`remove` does not take them). They are not checked or shown.
- **Leftover faults of the base** (a version kept after three answers can have some) come back in every update, as today.
- **Known wrong words**, fixed in P1.2 (deviation 4): when only a template changes, the fault for a fixed frame with a copy of it says "written as before", because `writtenAlike` looks at the copy's entry and not at its template.
- `answerChars` in `attempts` now counts the changes only. No reader depends on it; the estimates use creates.

## Deviations from the master plan

None in the steps. Four small additions inside them, confirmed by the lead (2026-12-22):

1. P1.4: an answer schema of its own for updates (Gemini and Ollama are held to the schema, which requires all four lists).
2. P1.2: the endings of the fixed-frame faults in `compare.ts` ("Return it …"), because they tell the model to do what no longer helps.
3. P1.2: entries named by id in "Invalid project" faults, for every caller of `assembleFreeProject`, so creates, `/api/v3-agent` and `/api/mixed-agent` see better fault lines too. Their retry text is unchanged.
4. P1.2: `writtenAlike` (`compare.ts`) counts a copy as written alike only when its template is too, so the fault no longer blames another key frame. With a test: only the template changes, a fixed frame shows a copy, the fault does not say "written as before".

## Review

### Round 1 (2026-12-22)

| Finding | What was done |
|---|---|
| **B1, blocking.** The request said that what is left out stays as in "your answer above", also in a correction. There the nearest answer is the faulty one, so the model could send only the repaired entry and lose its other changes without a fault | The request names the storyboard being updated, as the retry note does, and says that a correction is again all changes. Fixed in this commit |
| **N1.** The request did not say how a key frame is removed | Id in "remove", scene sent without its beat. Fixed in this commit |
| **N2.** "remove" with a child of a panel was only called unknown | The fault says how such a part goes. Fixed in this commit |
| **N3.** A new element with an id in use replaces the old one without a fault | Accepted, named under Risks. Fixed in this commit |
| **N4.** The answer schema of an update left `remove` and the maps without a shape | `remove` holds three lists of ids; templates, icons and palette are open. Fixed in this commit |
| **Plan.** Three documents said a check notices a change lost between two answers. None does | Corrected here, in the master plan (Risks) and in ADR-013; P4.2 compares the answers of a run. Fixed in this commit |

### Round 2 (2026-12-22), the fix commit only

No blocking finding. Nits:

| Finding | What was done |
|---|---|
| The hint about a part of a panel told a model to do what it had just done, when it sent the panel without the part and also named the part in "remove" | The hint says to take the part out of "remove". Fixed |
| The hint is missing when the model uses the engine's id of the part (`card--pic`) | Left: the fault still names the id |
| The route returns only the last answer, so the trial could not see what a correction lost | The trial keeps every answer with a temporary log on the server, not committed |
