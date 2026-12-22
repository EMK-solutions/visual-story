# P2 — Earlier notes go along

Master plan: [master-plan.md](./master-plan.md) · Status: in review

## Context

An update tells the model only the new notes, so it can undo what the author asked for earlier. After this phase the request also lists the earlier notes that were carried out, and the summary before the update says how many go along.

- Decisions: [ADR-013](../../../../technical-architecture/adr-013-updates-answer-with-changes.md) (7), [ADR-012](../../../../technical-architecture/adr-012-notes-on-parts-of-a-frame.md) (`on`). Criterion: AC-SB-005-6 in [storyboard-studio.md](../../storyboard-studio.md).
- Rules: root `AGENTS.md`, `packages/story-core/AGENTS.md` (pure, deterministic).
- Builds on [P1](./P1-changes-only.md): its request text is the starting point. P1 must be committed first.
- Not touched: the guide, `/api/storyboard-agent`, the stored document (`storyboard-doc.ts`), checks, merge, retry. The stored prompt (`updatePromptRecord`) holds the new section by itself.

Facts checked in the code:

- Each version of mode `update` has `basedOn`, and the document schema demands that it names a version earlier in the list. *Restore* only sets `currentVersionId`; it makes no version.
- `version.update` is optional: older documents can lack it. `toCheck` is optional too.
- `update.notes` holds copies of the notes as they were sent, in handle order (story, scenes, frames, …), not in the order written. Each has `at`.
- `fixedInputOf(sheet, { notes: [note], approved: [] }).frames` is every key frame that this one note does **not** reach. For a target that is not in the sheet that is every frame. So one call answers both "does the place exist" and "what does it reach", for all five scopes.
- Tried on the stored storyboards: warehouse v4 has the chain v1 > v3 > v4 and five notes (one partly applied) that reach a free frame; hiring v3 does not see the notes of v2, its sibling.

## Design

### Which notes (`apps/story/src/lib/storyboard-notes.ts`)

```ts
/** What became of a note of an update. */
export type NoteOutcome = 'not-applied' | 'partly' | 'check' | 'applied';
export function noteOutcome(update: VersionUpdate, noteId: string): NoteOutcome;

export const MAX_EARLIER_NOTES = 20;

/** The notes carried out on the way to `versionId` that a new update should keep in mind, oldest first. */
export function earlierNotes(
  versions: readonly StoryboardVersion[],
  versionId: string,
  sheet: KeyFramesSheet,
  sent: { request: UpdateRequest; fixed: FixedInput },
): EarlierNote[];
```

`NoteOutcome` and the rule of `outcomeOf` move here from `components/create/update-report.ts`, which keeps only the words. So the *Update* tab and the request cannot disagree.

In this order:

1. **The chain.** Start at `versionId`, take its `update.notes`, go on to `basedOn`, until a version has none. A version without an `update` record gives no notes, and the chain goes on. A version that is not in the list ends it. Look for each `basedOn` only among the versions before the current one, so the walk always ends.
2. **Order.** Oldest version first; within one update by `at`, equal times in stored order.
3. **Outcome** `applied` or `partly` only.
4. **Reach.** Some key frame that the note reaches (see the facts above) is not in `sent.fixed.frames`.
5. **Repeats.** A note goes out when a later one of the list, or a new note in `sent.request.notes`, has the same scope, target, part (`on.part`: kind and id, a text without its `--text-<n>`) and trimmed text. `on.frameId` does not count.
6. The **last 20** of what is left.

| Case | Decision | Why |
|---|---|---|
| Marked *Check* | Does not count as applied | Nobody knows whether it was carried out, and the *Update* tab does not say *Applied* either. Telling the model that something is in its answer that is not there is worse than leaving it out. The author can write the note again |
| Frame, scene, block or key visual is gone | Left out | Step 4: it reaches nothing |
| A block or key visual seen in no key frame | Left out | Same |
| Only the part (`on.part`) is gone | Kept, and the line says so | The note may be why it is gone ("remove this"), and that is worth keeping |
| The example frame of a scene or story note is gone | Kept, without the example | Its place is the scene or the story |
| Repeated word for word by a new note | The earlier one is left out | The author asks again because it is not right yet. "Already carried out" beside it would contradict that |
| Long text | Sent whole, on one line | Half a wish can mean something else. The worst case is 20 × 2,000 characters, about 10,000 tokens; real notes have 50 to 160 characters |

### What the model reads (`packages/story-core/src/key-frames/update.ts`)

```ts
/** A note of an earlier update that was carried out. It has no handle, so the model cannot report on it. */
export interface EarlierNote extends Omit<UpdateNote, 'handle'> {
  /** Only a part of it was carried out. */
  partly: boolean;
}
export interface UpdateRequest { /* … */ earlier?: readonly EarlierNote[] }
```

The section stands between the notes and *Fixed*, with an empty line before and after. Without earlier notes (no field, or an empty list) there is no section and no extra empty line: the request is byte for byte the one of P1.

```
Notes of the author:
- N1 · key frame "p4" (2.2 "…"): …

Earlier notes of the author, oldest first. They are already carried out in the storyboard you are updating: do nothing new for them, only keep what they asked for in what you change now. A note with a number wins over them, and a later one of them over an earlier one. Never list them in "notApplied".
- key frame "p3" (2.1 "To the door"): Show a truck instead of the house.
- scene 2 "On the road" (key frames 2.1, 2.2); carried out only in part, leave the rest as it is: Larger numbers.
- key frame "p3" (2.1 "To the door"), on element "house"; that part is no longer there: Remove this.

Fixed: …
```

- The place is written by `notePlace` as for new notes, with the labels of the base storyboard. `notePlace`, `reachPlace` and the two type guards take a note without a handle (`Omit<UpdateNote, 'handle'>`).
- After the place, in this order: `; that part is no longer there`, `; carried out only in part, leave the rest as it is`. Then `: ` and the text through `oneLine`.
- A part is there when some part of the key frame has the same kind and the same words for the model (`partInAnswer`), not the same id: the engine can number the wordings of a header text differently in each version (`title--text-2`, `title--text-3`, `title`).
- `on` whose key frame is not in the sheet: the place is written without `on`.
- `HOW_TO`, `PART_LINE` and `EXAMPLE_LINE` still look at the new notes only: they say how to carry a note out.
- The model's reason for a partly applied note is not sent: it names frames and approvals of an older version.

### One function, two callers

`planUpdate` (server) and `updateSummary` (page) both call `earlierNotes` with the document's versions, the sheet, the request and the fixed input. So the number in the summary is the number sent.

The sentence, `UpdateSummary.earlier`, null for none:

- `1 earlier note goes along, so that what you asked for before is kept.`
- `2 earlier notes go along, so that what you asked for before is kept.`

It stands directly under the list of notes, before "May change: …". The button still counts the new notes only.

`doc.versions` reaches the summary as a prop: `ReviewTopBar` has it already. It does not go into `ReviewActions`, which many tests build by hand.

## Steps

### [x] P2.1 Which earlier notes go along

- Files:
  - `packages/story-core/src/key-frames/update.ts` (change): `EarlierNote`; `packages/story-core/src/index.ts` (change): export the type
  - `apps/story/src/lib/storyboard-notes.ts` (change): `NoteOutcome`, `noteOutcome`, `MAX_EARLIER_NOTES`, `earlierNotes`. Small helpers for the chain, the reach and the key of a repeat. The result has only the fields of `EarlierNote` (no `id`, `versionId`, `at`; `target` and `on` only when the note has them)
  - `apps/story/src/components/create/update-report.ts` (change): `outcomeOf` uses `noteOutcome`; the type goes. `UpdateTab.tsx` (change): imports `NoteOutcome` from `@/lib/storyboard-notes`
- Tests: `apps/story/src/lib/__tests__/storyboard-notes.test.ts`, on the parcel storyboard (`p1`, `p2` in scene `warehouse`, `p3`, `p4` in scene `delivery`):
  - a chain v1 > v2 > v3, started from v3: the notes of v2's record, then those of v3's
  - an abandoned branch: v2 and v3 both based on v1, v4 on v3: nothing of v2
  - a version that is no update, and an unknown `versionId`: `[]`
  - v2 without an `update` record: the notes of v3 and of the records before v2 are still there; a `basedOn` that is not in the list ends the chain
  - outcomes: applied and partly applied (`partly: true`) go along; not applied, *Check*, and a note in both `notApplied` and `toCheck` do not
  - within one update by `at`, not in handle order
  - a frame, scene, block and key visual that are gone; a part that is gone and an example frame that is gone (both kept, `on` unchanged)
  - each scope: goes along when one frame it reaches may change, not when all of them are fixed or approved
  - a repeat in a new note, with other spaces around it; a repeat in a later update (only the later one stays); the same text on another part, and on another frame (both stay)
  - 21 notes: the oldest is gone, the rest oldest first; the limit counts after the other rules (21 notes with one not applied gives 20)
  - inputs never changed (deep-frozen)
  - `noteOutcome`: the four outcomes. `update-report.test.ts` stays as it is and passes
- Docs: none
- Acceptance: `pnpm --filter @visual-flow/story test`, `typecheck` and `lint` pass, and `typecheck` of story-core
- Parallel: no

### [x] P2.2 They stand in the request

- Files:
  - `packages/story-core/src/key-frames/update.ts` (change): `UpdateRequest.earlier`, the section in `keyFramesUpdateRequest`, texts exactly as in the design. The header comment names it
  - `apps/story/src/lib/server/storyboard-update.ts` (change): `planUpdate` calls `earlierNotes(doc.versions, basedOn, side.sheet, { request, fixed })` after the last refusal, and sets `request.earlier` only when there are some
- Tests:
  - `packages/story-core/src/__tests__/key-frames-update.test.ts`: the test of the whole fixture request stays unchanged and passes; `earlier: []` gives the same text; the whole section word for word, with a note of each kind: plain, partly, part gone, both, a part that is there, an example, an example frame that is gone, a block, a key visual, a text over several lines; `EXAMPLE_LINE` and `PART_LINE` do not come from earlier notes; `fixedInputOf` is the same with and without `earlier`
  - `apps/story/src/lib/server/__tests__/storyboard-update.test.ts`: an update of v2 (its record from `KEY_FRAMES_UPDATE_FIXTURE`: N1 applied, N2 not) with a story note: `updateText` holds N1's text in the section and not N2's; `plan.notes` and `plan.request.notes` hold the new note only; the version kept from it (`newUpdateVersionOf`) records only the new note in `update.notes`, and its prompt record has the section. With a note on `p4` only, `p3` is fixed, so there is no section and `'earlier' in plan.request` is false. An update of v1 has none
  - `app/api/storyboard-agent/__tests__/update.test.ts`: run `prompt` on a document with v2 gives the section in `update`
- Docs:
  - `docs/product-modules/story/storyboard-studio.md`: in *Update* (the route), after the notes: which earlier notes go along (the rules above in two or three sentences) and that they have no number; AC-SB-005-6 gets its tests and loses **Open**; "Planned … (not built)" no longer names P2
  - `packages/story-core/AGENTS.md`, row `key-frames/`, at `update.ts`: the request can carry `earlier` notes
- Acceptance: tests, typecheck and lint of both packages pass. By hand, no model call: copy the folder `sb-round-1-weekly-warehouse-status-62692d` in `apps/story/storyboards/` under a new id (also `id` in its `storyboard.json`), add a story note on `v4` to `notes`, and `POST /api/storyboard-agent` with `mode: 'update'`, `basedOn: 'v4'`, `run: 'prompt'`. `update` lists five earlier notes: those on `p3` and the threshold chart (from v3), then those on scene `this-week` (only in part), `p2` and `p6` (from v4), in this order. Read the request once as a whole. Delete the copy
- Parallel: no

### [x] P2.3 The summary says so

- Files:
  - `apps/story/src/components/create/update-summary.ts` (change): `UpdateSummary.earlier: string | null`; `updateSummary(board, versions, actions, partsOf)` with `versions: readonly StoryboardVersion[]`, calling `earlierNotes` with the request and fixed input it already has
  - `apps/story/src/components/create/UpdateSummary.tsx` (change): the sentence as the first of the lines under the notes, in their style
  - `UpdateMenuBody.tsx`, `UpdateMenu.tsx`, `ReviewTopBar.tsx` (change): `versions` passed down, and in the `useMemo` list
- Tests:
  - `components/create/__tests__/update-summary.test.ts`: null for v1 and when no earlier note reaches a free frame; the sentence for 1 and for 2, on a board of `updateVersion()` with a story note; the test "makes no claim about how much is sent" also reads `earlier`; in "as the server": for the same document the sentence has the number of `plan.request.earlier`, also with 21 earlier notes (20)
  - `components/create/__tests__/update-run.test.ts`: with v2 shown and a story note on it, the update menu shows "1 earlier note goes along, so that what you asked for before is kept.", and the button still says "1 note"; with v1 shown there is no such line
- Docs: `docs/product-modules/story/storyboard-review.md`, section *6. Update and check*: point 1 names the earlier notes that go along, and that notes not applied or marked *Check* do not; the "Planned, not built" paragraph names only P3
- Acceptance: `pnpm check` passes. By hand on `/create` (port 3001, 1440 × 900 and 1280 × 720), with a copy of the warehouse storyboard: write a story note on v4, open *Update storyboard*: "5 earlier notes go along, …" stands under the notes; start nothing. Delete the copy
- Parallel: no

## Risks and edge cases

- **The opening line** says "Carry out each note below", and the earlier notes are below too. Their section therefore says that nothing is to be done for them. The line itself stays, so that a request without earlier notes does not change.
- **A frame id used again**: when an update removes `p3` and a later one makes a new `p3`, an old note on `p3` goes along with the wrong frame. The request tells the model to give new frames new ids; not handled.
- **Numbered parts that look like wordings**: a repeat is found by the id without `--text-<n>`. A frame shows one wording of a text, but a panel's own children `card--text-2` and `card--text-3` count as one part too. The same words on both in the same frame are then sent once, for the later note. Accepted.
- **An author who changed their mind without a note** (by *Restore*) is covered: the notes of the version left behind are not in the chain.
- **A stored version laid out by an older engine**: the page reads the sheet from the stored project, the server assembles it again. The lines about the frames already have this difference; the earlier notes add none, because whether a part is still there does not decide what is sent.

## Deviations from the master plan

None in the steps. Design 7 leaves open what these three rules settle: a note marked *Check* is not sent, a repeated note is sent once, and a note whose part is gone is still sent.

## Review

### Round 1 (2026-12-22)

| Finding | What was done |
|---|---|
| **B1, blocking.** An earlier note on a header text whose words change (`title--text-2`) said "that part is no longer there" when a later version numbered the wording differently or went back to `title` | The part is looked for by its kind and its words for the model, not by its stored id. Tests: back to `title`, renumbered to `title--text-3`, really gone. Fixed in this commit |
| **N1.** The same note on `title--text-2` and later on `title--text-3` was not seen as a repeat | Text parts are compared without `--text-<n>` (`textVersionBase`). The side effect is named under Risks. Fixed in this commit |
| **N2.** "Fixed: …" and the line of the earlier notes said "in your answer above". In a correction the nearest answer is the faulty one (as B1 of P1) | Both name "the storyboard you are updating". The opening sentence stays: it says which storyboard that is. Fixed in this commit |

### Round 2 (2026-12-22), the fix commit only

No blocking finding. One nit, left: when the text itself has left the storyboard, the earlier note names it with the engine's number (`title--text-2`). The line still says that the part is gone.
