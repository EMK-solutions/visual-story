# Variants of a story (SV): implementation plan

Status: `Done` (P0 to P5), accepted by the product owner on 2026-12-23, without a paid trial ([decisions](#decisions))

> Since 2026-12-27 there are two kinds of variants, and versions are numbered per variant: [ADR-025](../../../../technical-architecture/adr-025-two-kinds-of-variants.md). What this plan says of copies and version names is history.

## Goal

One script, several visualisations of it:

1. **Another shape**: a 16:9 and a 9:16 story of the same script.
2. **Another look in the same shape**: other style, pace, colours or font, or with and without a speaker in the picture.
3. **Another language**: not built now, but the stored data must take it without a second migration.

Several alternatives of **one key frame** are a different feature. It is [assessed below](#alternatives-of-one-key-frame), and the advice is to keep it separate.

## Today

A storyboard document (`apps/story/src/lib/storyboard-doc.ts`) has one script, one set of settings, one line of versions and one current version.

- Changing the shape marks every scene as changed, and all must be made again. Going back marks the other set.
- A second storyboard has its own copy of the script, and the two drift apart.
- A scene's layout for the speaker is stored on the scene itself, although it belongs to one visualisation.

## Proposal

**A storyboard holds one script and one or more variants.** The interface says *Variant*. The code says `edition`, because `variant` already means the look of an element (ADR-011).

| Shared by all variants | Own to each variant |
|---|---|
| Name of the storyboard | Name of the variant, such as "Vertical" |
| Goal: audience, takeaway, what it is for | Shape, usual speaker layout, and layouts set for single scenes |
| Scenes: order, title, speech, what the picture shows | Style, pace, colours, font, model |
| | Versions, current version, notes, approvals |

What the author sees:

- **A script edit reaches every variant.** Each shows which of its scenes are out of date, and the author chooses where to make them again.
- **Each variant is made and paid for separately.** A picture is laid out for its shape, so 9:16 cannot be converted from 16:9 (decided for ADR-015).
- **Same shape, only other colours or font: free.** The new variant starts with a copy of the current key frames, and *Apply new look* redraws them without a model.
- A storyboard with one variant looks as it does today, plus a *New variant* button.

### Options considered

| Option | For | Against |
|---|---|---|
| **A. Variants inside the storyboard** (proposed) | One script. Changed scenes are found per variant by code that exists | The stored format changes |
| B. A *Duplicate storyboard* button | Very little work | The scripts drift apart, which is the problem to solve |
| C. A separate script document that storyboards link to | Clean for many languages | Two documents to load, save and keep in step; more than is needed now |
| D. Shape and style as fields of a version | No new level | One version line mixes shapes; settings, scene states and "current" have no clear owner |

## Data

### Stored document, schema 2

```ts
interface StoredStoryboard {
  schema: 2;
  id: string; name: string; createdAt: string; updatedAt: string;
  goal: StoryGoal;                      // moved out of the settings
  scenes: ScriptScene[];                // id, title, shows, speech; no `staging`
  editions: StoryEdition[];             // at least one
  versions: StoredVersion[];            // all variants in one list, each with `editionId`
  notes: StoryboardNote[];              // as today: they name their version
  approvals: StoryboardApproval[];      // as today
}

interface StoryEdition {
  id: string;                           // 'e1', 'e2', …; never used again
  name: string;
  createdAt: string;
  archivedAt?: string;
  settings: EditionSettings;            // today's settings without the goal
  stagings: Record<string, Staging>;    // scene id → its own layout
  currentVersionId: string | null;
}
```

- **Version ids stay unique in the whole storyboard** (`v1`, `v2`, …). So file names, notes, approvals, `basedOn` and the judge's requests keep working.
- `basedOn` never crosses variants. A copied version has the new mode `copy` and names its source in `copiedFrom`.
- The limits of 200 versions, 2,000 notes and 4,000 approvals count **per variant**. A storyboard holds at most 12 variants, archived ones included.
- Variants are **archived, not deleted**. They serve as a backup, and no version id or file is ever reused. The last active variant cannot be archived.

### A variant is read in today's shape

This keeps the change small. 27 studio and server files work with `StoryboardDoc`, and about 80 more use types from its module: scene states, updates, scene runs, estimates, review, comparison. They keep reading it.

```ts
/** One variant as today's document: shared script and goal, its settings, layouts, versions and marks. */
editionDoc(stored: StoredStoryboard, editionId: string): StoryboardDoc

/** An autosave of that document, put back: shared fields to the storyboard, the rest to the variant. */
withEditionEdit(stored: StoredStoryboard, editionId: string, save: StoryboardSave): StoredStoryboard
```

Only the store (`lib/server/storyboards.ts`), the routes and the new interface parts know about schema 2.

### Existing storyboards

A schema 1 document reads as a storyboard with one variant, `e1`, named "Original". It is written as schema 2 at its next change. Before that first write the old file is copied to `storyboard.schema1.json`. No version file changes.

### Languages later: what this leaves ready

The rule of ADR-015 applies: no unused fields now. The decision record keeps this table.

| Later need | Where it goes | Why it fits |
|---|---|---|
| Translated title, speech and description | `translations: { de: { scenes: { <scene id>: … } } }` beside `scenes` | An optional field; scene ids are the link |
| A German vertical variant | `language?: 'de'` on the edition; omitted: the script's own language | Language is one more property of a variant, so only the combinations somebody wants exist |
| Which scenes are out of date in German | Nothing new | A version stores the words it was made from, and `editionDoc` would hand out the German words |
| A translation that is older than its original | A record of the source words beside each translated scene | Independent of variants |
| Same pictures, translated words | A version made from another variant's version, as `copiedFrom` prepares | Longer words need a new text fit, so this needs its own plan |
| Voice | Belongs to script and language, not to the variant | Horizontal and vertical share one recording; each version has its own timing |

For this to hold, **only `editionDoc` decides which words a variant has**. No other code may read `stored.scenes` for a run.

## Studio

```
←  Warehouse update   [ Vertical ▾ ]   Brief  Script  Create  Review        v7 · 2 of 2 ▾
                       ├ Horizontal   16:9 · Business · 3 scenes changed
                       ├ Vertical     9:16 · Business · up to date
                       ├ Bold         16:9 · Editorial · no key frames yet
                       └ + New variant…      Rename   Archive   Archived (1)
```

- **New variant** asks for a name, the shape, and how to start:
  - *Empty*: the settings are copied; the key frames are made in *Create*.
  - *With the current key frames*: same shape only, no model call. Notes and approvals come along. An animated draft is not copied.
- **Brief**: the goal is marked *All variants*, the rest *This variant*. **Script**: the words are marked *All variants*, the scene layout *This variant*. The marks appear only when there are two or more variants.
- **Version names**: ids are unique in the storyboard, so the first version of a second variant can be `v5`. The menu therefore says "v5 · 1 of 1" instead of "Version 1 of 1".
- **During a run** the switcher is disabled and says why. One run at a time, as today.
- **Address**: `/create?id=…&edition=e2&step=4`. Without `edition` the first active variant opens.
- **Compare across variants**: scene by scene, the key frames of both side by side in their own shapes. It gives no "changed" verdict per frame, because the pictures are made independently.

## Alternatives of one scene

Wanted by the product owner on 2026-12-27, not planned in detail: the author ticks one scene, asks for two or three alternatives, sees them side by side and chooses one. It is most useful for the first one or two scenes, because the scenes after them follow their look.

- An alternative belongs to a version and replaces one scene in it. The assessment of single key frames below holds for it too.
- To settle: how many at once and what they cost, how the request makes them differ, and whether the ones not chosen are kept.

## Alternatives of one key frame

**Advice: keep it separate, after *Animate approved scenes*** ([roadmap](../../roadmap.md#storyboard-studio-later)).

- **It is another mechanism.** A variant is a whole visualisation with its own settings. An alternative is a replacement for one picture *inside* a version, which must fit the frames before and after it.
- **Choosing has little effect yet.** *Create animated draft* starts from the script, not from the key frames. A chosen frame matters once approved frames are animated.
- **This plan does not get in its way.** An alternative belongs to a version, and so to a variant.

Sketch for that plan: the model answers with two or three candidates for one frame, each holding only its changes, as an update does (ADR-013). Each is a small file beside the version. *Use this one* merges it with the existing code (`key-frames/merge.ts`) into a new version, without a model call. The others stay as a backup until the author discards them.

Until then an author can make a variant with the current key frames, update the one frame there with a note, and compare.

## Phases

Each phase ends with a green `pnpm check`. Two pull requests: P0 to P2 (nothing visible changes), then P3 to P5.

### P0 — Decision and docs

- ADR-016 *Variants of a story*, with the options and the language table; row in `architecture-decisions.md`.
- Product doc `story-variants.md` with user stories and acceptance criteria; links in the story README, `storyboard-studio.md` and `roadmap.md`.

### P1 — Stored format

1. Record today's behaviour first: the schema 1 documents used as fixtures, and `plain-requests.txt`, which already holds the requests sent to the model.
2. `lib/story-editions.ts`: types, schema 2, reading schema 1, `editionDoc`, `withEditionEdit`.
3. The store reads and writes schema 2 and keeps the backup copy. `addVersion`, `updateStoryboard` and `restoreVersion` work on one variant. `carry` gets that variant's document.
4. Limits per variant; the next version id counts over all variants.
5. **A pasted script keeps scene ids by words, then title, then position.** Today ids stay by position while layouts follow the words (`import-scenes.ts`). With layouts stored by scene id, a reordered script would give other variants the wrong layouts. *Start from an example* gives new ids.

Done when: every schema 1 fixture reads, saves and reads back with the same `StoryboardDoc`; an edit of one variant never changes another's settings, layouts, versions or marks (property test); requests to the model are byte-identical.

### P2 — Routes

1. `edition` on read, save, estimate, new version and `storyboard-agent`. When it is left out: the only variant, or a 400 when there are several. So the batch runner (`scripts/storyboard-round.ts`) stays as it is.
2. *Restore* and *Apply new look* find the variant from the version id.
3. `POST /api/storyboards/<id>/editions` (create, empty or with a copy) and `PATCH …/editions/<e>` (rename, archive, bring back).
4. The version mode `copy`: files duplicated, cost none, notes and approvals copied for the new version.
5. Estimates also use the last measured version of the storyboard's other variants, so a new variant does not start with a rough guess.

Done when: a run started for one variant is kept there although another was edited meanwhile; a copy can be updated, partly made again and given a new look; a copy across shapes is refused.

### P3 — Variants in the studio

1. Switcher, *New variant*, rename, archive. Switching saves first, then loads the other variant.
2. The address, the marks *All variants* / *This variant*, the version names.
3. The list of storyboards shows the names of the variants.

The product owner sees a preview before this phase is committed.

Done when: a storyboard with one variant works as before; a word changed in *Horizontal* shows as *Script changed* in *Vertical*, and only that scene is ticked there.

### P4 — See the variants together

1. In the switcher, how many scenes of each variant are out of date. The server works it out with `sceneStates`, only when the menu opens.
2. *Compare* with another variant.

### P5 — Check and close

No paid model calls. This plan changes how stories are stored, not how they are generated: P1 proves that the requests to the model stay byte-identical, and 9:16 stories were already tried in the [speaker room trial](../../test-plans/speaker-room-trial.md).

1. The whole way in the browser with stored answers (run `answers` of `storyboard-agent`): a storyboard with a 16:9 and a 9:16 variant, a word changed in the script, the marked scene made again in both, a free copy with new colours, *Compare*.
2. Copies of the existing storyboards open, save and open again.
3. Docs, statuses, feature map, ADR-016 accepted.

Result (2026-12-23, copies of three stored storyboards, no model call): a 16:9 story got a 9:16 variant with stored key frames and a free copy with new colours. A word changed in the tall one was counted in all three, and only that scene was ticked in the tall one; settings, versions and marks of the others stayed as they were. *Compare* showed wide beside tall. The two other storyboards opened, saved and opened again the same. Making a scene again was checked with stored answers in tests of the route, not in the browser.

## Risks

- **The document is the author's work.** Hence the backup copy, the read-back check that exists before every write, and a separate first pull request.
- **Two variants of a script may look unrelated**, since each is made from scratch. The author's first real stories will show whether that matters. If it does, the next step is to send the first variant's key visuals along as a guide, not to convert pictures.
- **Two variants in the same shape may look too alike**, since both follow the same description of each scene. The style text is the way to steer that. An own description per variant is the next step if it is not enough.
- **Two browser tabs on the same storyboard**: the last save of the script wins, as today. Variants make it more likely that somebody opens two.
- **Older notes stop at a copy.** An update sends the notes of earlier versions along by following `basedOn`, which ends at the copy.

## Not in this plan

- Building translations; voice in the studio.
- Own words or descriptions per variant, such as a shorter script for vertical. It can be added as an optional field per scene of an edition.
- Making several variants in one go, or runs side by side.
- Moving a variant to another storyboard; deleting for good.
- 1:1 and 4:5; storage in Supabase (M5), where editions become a table between storyboards and versions.

## Decisions

By the product owner, 2026-12-23.

| # | Question | Decision |
|---|---|---|
| 1 | Is the goal (audience, takeaway) shared by all variants? | Yes. Another audience usually needs another script |
| 2 | Is "what the picture shows" shared too? | Yes at first; decide again after the first real use |
| 3 | Archive instead of delete? | Yes |
| 4 | Alternatives of one key frame: separate plan? | Yes, after *Animate approved scenes* |
| 5 | A paid trial? | No. Generation does not change; the product owner judges the variants in normal use |
| 6 | Merge both pull requests into `dev` automatically after a green check, as in earlier plans? | Yes |
