# Storyboard studio (SB): master plan

Plan folder: `docs/product-modules/story/plans/storyboard-studio/` (this file is `master-plan.md`)
Status: done
Auto-merge: yes, all phases (product owner, 2026-12-19): squash-merge after green CI on a branch synced with the latest `dev`; stop only for blocking questions

## Context

Today an author gets an animated story in the Script lab: *Use my script* → *Draft animation* sends the whole script to one model call, which answers with every picture and every move at once (one pass). The lab still drafts in spec v2 (`/api/spec-agent`, revisions through `/api/revise-agent`); spec v3 with frame areas (`/api/v3-agent`, guide `apps/story/mixed/v3/core.md`) is the format that replaces it (FA5), but is reachable only from the runner `scripts/v3-run.ts`, and has no revise path yet. The studio builds on v3 only.

What exists to reuse: guide slots `{{STYLE}}`, `{{PACE}}`, `{{COLOURS}}`, `{{AUTHOR}}` and `GuideSettings` (`lib/server/mixed-guide.ts`, exposed only in API bodies and CLI flags); `Theme` (palette by tone role, background, font) and `stageLook` (`story-core/theme.ts`); scene notes (`voice/scene-notes.ts`: `scenePlan`, `sceneRequest`, already passed to `v3-agent` as `scenes`); the v3 answer (one whole story: elements, snapshots, transitions, scenes with beats; `templates` and own `icons` already let one design recur); `checkV3Answer` (`lib/server/v3-story.ts`); the lab's per-frame review (`Storyboard`, `StoryboardFrame`, `lab/review.ts`, approve or note) and still rendering (`KeyStills`, `keyStillsOf`, `StoryboardSheet`); the record of what a version was made from (`lib/server/generation-input.ts`, `v3Input`). What does not exist: a prose transition hint, any labelled key visual, a v3 revise path, a saved "project" with its settings. The lab is a developer tool: style, pace and colours are guide parts chosen per run on the command line (`mixed-run --pace`, `GUIDE_PARTS` in `apps/story/src/lib/server/mixed-guide.ts`), not by the author; a scene is written as `# title` / `> what it shows` lines inside the script (`voice/scene-notes.ts`); revision is "notes on pictures, then *Revise with notes*".

The business-set plan (`plans/mixed-mode/business-set-plan.md` §3, step BZ.5 "Key frames first: a plan of its own") recommended a cheaper, steerable path: **key frames first, approved by the author, then animation**. This plan builds that as an author-facing flow, the **Storyboard studio**: settings → scenes and script → key frames (static, with transition hints and key visuals) → feedback and update. Animating approved scenes is the next, separate plan.

Outcome: a business user, without touching JSON or the command line, picks a look, writes or pastes their scenes, gets a reviewable storyboard in about a minute at a fraction of a full draft's cost, steers it with notes, and can still ask for today's one-pass animated draft.

## The flow, from the author's side (recommended)

A new page `/create`, first entry *Storyboard studio* of the top bar's *Make* area (`components/site-areas.ts`), with a left stepper and one main view per step. Every step autosaves; the author can go back to any earlier step. The Script lab stays as the developer tool.

### Step 1 · Brief and look

| Field | Control | Editable text? | Default |
|---|---|---|---|
| **Goal** (optional) | three short fields: *Audience*, *The one takeaway*, *What it is for* (free text) | yes, it is text | empty |
| **Style** | cards: *Business presentation*, *Explainer* (friendly, drawn objects), *Editorial* (calm, type-led, few shapes), *Data story* (numbers and charts lead) | **yes**: *Customise* opens the preset's instructions in a text box; edited = "Custom (from Business)", *Reset* | Business |
| **Pace** | segmented: *Calm*, *Balanced (by content)*, *Lively*, each with a one-line description | **yes, under *Advanced***: same as style | Balanced |
| **Colour theme** | 6 swatch cards (background + the 8 tone roles): *Midnight* (today's dark stage), *Daylight*, *Slate*, *Ocean*, *Forest*, *Sunset*; plus *Let the model choose* | **no** in v1 (brand kit later) | Midnight |
| **Font** | dropdown from `FONT_CATALOGUE` with a sample line | no | Inter |
| Frame | 16:9 shown, disabled (other ratios come with TM reflow) | no | 16:9 |
| Model | in *Advanced*, existing `ModelPicker` | — | GPT-6.2 Sol |

Why this split: what changes *meaning or tone* (goal, style, pace) is text the model reads, so the author may edit it; what is *visual identity* (colours, font) is applied by code, so it is a pick that can never come out wrong. Voice is not asked here: key frames need no voice; it is chosen when animating.

### Step 2 · Scenes and script

- A list of **scene cards**: title, *What it shows* (optional, never spoken: today's `>` lines), and the *Speech* for that scene. Add, delete, duplicate, Move up / Move down.
- Each card shows words, estimated seconds (150 words/min) and its speech segments as the engine will cut them (`splitSegments`), so the author sees what one picture can cover.
- *Paste a whole script* imports the existing `# title` / `> note` / speech format (`scenePlan`) into cards; *Copy as text* exports it back. Existing `*.narration.md` scripts open the same way.
- Totals bar: scenes, words, about how long; a soft warning above the voice limit (360 words).
- *Start from an example* fills the step from one of the business set (`apps/story/gallery/business/*/words.scenes.md`).

### Step 3 · Create

Two buttons, side by side, with time and cost estimates under each:

- **Create storyboard** (primary, new): static key frames per scene, the *key visuals* sheet, and a transition hint into every frame. About one fifth of the cost of a full draft.
- **Create animated draft** (today's mode, one pass): every picture and every move. Opens in the player as today.

Progress shows per scene as answers are checked and assembled (the existing `DraftProgress` pattern).

**What the storyboard holds** (the model's answer, checked by code):
- **Key visuals**: the elements that recur across frames — an id, a name, a role in the story ("the warehouse", "a parcel", "the price tag"), its look (icon, own drawing, card, stat, panel), and the frames it appears in. Shown as a strip above the storyboard. Built once, referenced by id in every frame, so they look the same everywhere and the later animation pass can move them.
- **Key frames**: per scene 1 to N pictures in spec v3 (areas or free), each with the speech segments it covers.
- **Transition hint** into each frame after the first: one to three move words from a small vocabulary (`cut`, `fade`, `move`, `build`, `zoom-in`, `zoom-out`, `pan`, `count`, `morph`, `replace`) plus one plain sentence ("the parcel travels from the warehouse to the house; the figure counts up"), and which key visuals stay.

**Recommended addition: rough play.** Because frames share element ids, code can play the storyboard with default moves (what stays moves, what is new fades in, what leaves fades out; camera eases) at no model cost. The author sees the storyboard as a sheet *and* can press play for a rough motion preview. This is the "rough animation first" alternative from BZ §3 for free, and it shows where real animation work is needed.

### Step 4 · Review and update

- The storyboard as a **classic storyboard sheet**: one row per key frame — picture | the words it covers | transition hint — grouped by scene (like Boords or StudioBinder). A toggle to a grid of thumbnails, and *Rough play*.
- Per frame: *Approve* (locks it), or a **note** ("make the price tag larger", "use a map here"). Per scene: a note. Per story: a note (e.g. "fewer cards, more drawings"). Notes on a key visual change it everywhere.
- **Update storyboard** sends only what has notes; approved frames and key visuals not named in a note are fixed input the model may not change (checked by code: same ids, same boxes).
- Every create and update is a **version**: a version list with *Compare* (before | after, frames side by side, changed frames marked) and *Restore*.
- From here: *Animate* (greyed, "next plan") for a run of consecutive approved scenes.

### Better-flow recommendations taken into the plan

From tools in this space (Gamma, Tome, Pitch, Canva Magic Design, Synthesia, Descript, Boords, Storyboarder) and the repo's own lessons:
1. **Words are the source of truth**, visuals follow them (Descript, Synthesia): frames are tied to speech segments; editing words never silently breaks frames.
2. **Cheap before expensive, approve between** (already the repo's authoring principle): settings → script → storyboard → animation.
3. **Presets first, customise behind one click** (progressive disclosure, Canva/Gamma).
4. **Scoped regeneration and locks**: a frame, a scene or a key visual — never "regenerate everything" as the only option.
5. **Non-destructive**: versions, compare, restore; autosave.
6. **Show progress per scene** and the cost/time before an expensive action.
7. Later: **variants** (2–3 directions with one hero frame, BZ §3), **direct edits** on a frame for small fixes (text, icon) instead of prompting, **brand kit** from themes and an approved key-visual sheet.

## Scope

- In scope: the `/create` page with steps 1–4; style, pace and colour presets; the storyboard document and its storage; the key-frames mode (guide, schema, checks, assembly, rough play); today's one-pass draft reachable from the same page; feedback, update, versions; a test round; docs and roadmap notes.
- Out of scope (roadmap notes written in P0): animating selected consecutive scenes (next plan); adding/editing scenes after the storyboard with incremental generation; AI scene breakdown from a description; variants/directions; direct edits on frames; voice in the studio; storage in Supabase (M5); other aspect ratios.

## Execution

- Base: `dev`
- Branch: `feat/storyboard-studio` (P0), then `feat/storyboard-studio-p<n>` per phase from the updated `dev`
- Worktree: yes, `../VisualStory-storyboard-studio`
- Check: `pnpm check`
- Commits: Conventional Commits, `type(story): <what> (SB P<n>.<step>)`, body says why; attribution lines as the session requires
- Pull requests: title from the phase name; body: summary, changes, test plan; `gh pr create --base dev` (`ship-to-dev` is user-invoked only, so the defaults apply)
- Merge: squash after green CI on a branch synced with the latest `origin/dev` and `pnpm check` re-run; delete the branch, sync `dev`
- Checkpoints: blocking findings only; merges are automatic (see Auto-merge)
- Release: `dev` to `main` is a separate request

## Phases

### P0 — Product doc, ADR, roadmap

- Status: done (#77)
- Phase file: none (docs only)
- Delivery: branch `feat/storyboard-studio`, plan worktree, PR "docs(story): storyboard studio concept (SB P0)", one commit per step
- Detail: ready · Review: verify-only · Implementer: lead
- Blocking questions: none

Steps:
- P0.1 `docs/product-modules/story/storyboard-studio.md`: the flow above, user stories US-SB-001…006 with status `ToDo`, wireframe sketches (ASCII) of the four steps
- P0.2 ADR-010 "Key frames first" (`docs/technical-architecture/adr-010-key-frames-first.md`): the storyboard answer (spec v3 key pictures + key visuals + hints), code-made rough motion, fixed input for updates and the later animation pass; index in `architecture-decisions.md`
- P0.3 Roadmap: new row SB; section *Storyboard studio, later* with: scenes added and edited during creation (incremental generation of one scene against the fixed key visuals), AI scene breakdown from a description of the sections, animate selected consecutive scenes (next plan), directions/variants, direct edits, brand kit; BZ.5 in the business-set plan points here; `authoring-experience.md` steps 1–4 link the studio; this master plan in the plan folder; Feature map row in `AGENTS.md`

### P1 — Settings, presets and the storyboard document

- Status: done (#79)
- Phase file: `P1-settings.md`
- Delivery: branch `feat/storyboard-studio-p1`, PR "feat(story): storyboard settings and presets (SB P1)"
- Detail: needed · Review: opus · Implementer: sonnet
- Blocking questions: none. Answered 2026-12-19: storyboards are files under `apps/story/storyboards/<id>/` through an API route, not committed (like `test-runs/`); Supabase comes with M5

Steps:
- P1.1 Theme presets in story-core (`theme-presets.ts`: six `Theme`s with palette and background, contrast checked against `stageLook`), exported; tests
- P1.2 Style and pace presets: extend the existing guide parts (`apps/story/mixed/l0/parts/`, `GUIDE_PARTS` and `composeL0Guide` in `lib/server/mixed-guide.ts`) with a title and one-line description per part and the three new styles (*Explainer*, *Editorial*, *Data story*); `GuideSettings` gains the author's edited text of a part, which replaces the part's file text in `{{STYLE}}` / `{{PACE}}`; the goal goes into `{{AUTHOR}}`; `{{COLOURS}}` is written from the chosen theme (stage dark or light via `stageLook`, the tone names and what they mean), and the fixed "the stage is dark navy" line of `mixed/v3/core.md` follows it; `guideSettingsField` (`lib/server/agent-fields.ts`) accepts the new fields; tests
- P1.3 `StoryboardDoc` type and zod schema (`apps/story/src/lib/storyboard-doc.ts`): settings (goal, style {presetId, text}, pace {presetId, text}, themeId, font, model), scenes [{id, title, shows, speech}], versions (each with its `generation-input` record), notes; conversion to and from the `# / >` script text (reusing `scenePlan`, `splitSegments`); tests
- P1.4 Storage: `apps/story/storyboards/` (git-ignored), `lib/server/storyboards.ts` + `app/api/storyboards/` (list, read, write, new version), and `GET /api/storyboard-presets` (style and pace texts for *Customise*), Zod at the boundary; route tests

### P2 — Create page: brief, look, scenes

- Status: done (#80)
- Phase file: `P2-create-page.md`
- Delivery: branch `feat/storyboard-studio-p2`, PR "feat(story): create page, brief and scenes (SB P2)"
- Detail: needed · Review: opus · Implementer: sonnet
- Blocking questions: none

Steps:
- P2.1 The page `/create`, *Storyboard studio* first in *Make*, the storyboard list, the stepper, autosave (800 ms, never `currentVersionId`), save status
- P2.2 Step 1: goal fields, style cards with *Customise*/*Reset*, pace with *Advanced* text, theme swatches, font picker, model in *Advanced*
- P2.3 Step 2: scene cards (add, duplicate, delete, *Move up*/*Move down* and Alt+arrows), words, seconds and segments per scene, totals
- P2.4 Paste a whole script, *Copy as text*, *Start from an example* (read-only route `GET /api/storyboard-examples`)
- P2.5 Preview in the browser pane with screenshots, fixes, docs and statuses

### P3 — Key-frames mode in the engine and the route

- Status: done (#81)
- Phase file: `P3-key-frames-mode.md`
- Delivery: branch `feat/storyboard-studio-p3`, PR "feat(story): key frames first, engine and route (SB P3)". Independent of P2 (no shared files): may run in parallel, own worktree `../VisualStory-sb-key-frames`
- Detail: needed · Review: opus · Implementer: opus
- Blocking questions: none. Answered 2026-12-19: option A, a hint of move words from a small vocabulary + one sentence + `keeps` ids, with **several move words allowed** in one hint

Steps:
- P3.1 Answer format in story-core (`key-frames/`): spec v3 answer with key pictures only, `keyVisuals`, a hint `{ moves (1 to 3 words), text, keeps }` per key picture after the first, combination rules; reader and transitions from the move words; ADR-010 and product doc updated
- P3.2 Checks (`keyFrameFaults`: key visuals in two frames, `keeps` in both, camera and count words fit), a `stills` fault scope, `assembleKeyFrames`, `keyFramesSheet`, two fixtures
- P3.3 Rough timing from the move words (`roughTiming`); play tests. Parallel with P3.4
- P3.4 The key-frames guide as an overlay of `core.md`, `checkKeyFramesAnswer`, generation record format `key-frames`
- P3.5 Store fixes from the P1 review, `POST /api/storyboard-agent` (modes `key-frames` | `animated`; storyboard id or inline settings); route tests
- P3.6 Runner `mixed-run --format v3 --mode key-frames`, docs, statuses, Feature map

### P4 — Storyboard view and create actions

- Status: done (#83)
- Phase file: `P4-storyboard-view.md`
- Delivery: branch `feat/storyboard-studio-p4`, PR "feat(story): storyboard view (SB P4)"; after P2 and P3
- Detail: needed · Review: opus · Implementer: sonnet
- Blocking questions: none

Steps:
- P4.1 Estimates and the studio's calls: estimate module and read-only route `GET /api/storyboards/<id>/estimate` (last run, else measured numbers, else "not measured yet"), `fetchEstimates`, `createVersion`, `readVersion`
- P4.2 Step 3: *Create storyboard* and *Create animated draft* with estimates and honest progress (elapsed while waiting; answers, faults and frames per scene once the route answers); both through `/api/storyboard-agent`
- P4.3 Step 4: view-only version picker, storyboard sheet (picture | words | hint) by scene, grid toggle, key-visuals strip with close-ups (still rendering reused, not the lab components)
- P4.4 *Rough play* of the kept project and the animated draft in `StoryViewer`
- P4.5 Long pastes in scene fields: a counter near the limit and a note when a paste is cut (PL1 from P2)
- P4.6 Preview in the browser pane without a paid model call (a long paste included); docs, statuses, Feature map

### P5 — Feedback, update and versions

- Status: done (#84)
- Phase file: `P5-feedback-update.md`
- Delivery: branch `feat/storyboard-studio-p5`, PR "feat(story): storyboard notes and update (SB P5)"
- Detail: needed · Review: opus · Implementer: opus
- Blocking questions: none

Steps:
- P5.1 Notes and approvals in the document: `approvals`, notes per version, the `update` record on a version, `lib/storyboard-notes.ts`; `addVersion` carries approvals of fixed frames to an update
- P5.2 Notes and approvals in step 4: *Approve* or a note per frame, notes per scene, key visual and story; grid marks
- P5.3 Engine (`key-frames/compare.ts`, `update.ts`): what is fixed (approved or not named by a note), `fixedFrameFaults` (same ids, elements, boxes within 0.5 px, camera), the update request, `notApplied` faults; fixture
- P5.4 The route's `update` mode: one chat with the base answer, faults back up to three answers, an update that still breaks fixed frames is not kept; same words as the base required
- P5.5 *Update storyboard*, the notes of an update (applied, not applied, partly), *Restore* in the version bar (no confirm)
- P5.6 *Compare*: the shown version beside another, frames marked Changed, Same, New or Gone
- P5.7 Preview in the browser pane without a paid call; docs, statuses, Feature map

### P6 — Test round and status

- Status: done (#86)
- Phase file: `P6-test-round.md`
- Delivery: branch `feat/storyboard-studio-p6`, PR "feat(story): storyboard studio test round (SB P6)"
- Detail: needed · Review: verify-only · Implementer: sonnet
- Blocking questions:
  1. Budget and set. Recommended: six business stories × (key frames, one update with notes, animated draft) on GPT-6.2 Sol, judged with `judge-run`; about USD 3.

Steps:
- P6.1 The judge on a storyboard version (`/api/judge` with `{ storyboardId, versionId }`, still page with `?storyboard=&version=`)
- P6.2 Round brief (six business stories, scenes, fixed notes) and the spending guard (`lib/server/storyboard-round.ts`: ledger, USD 3 cap with reserves per step)
- P6.3 Round tables (`lib/server/storyboard-round-report.ts`)
- P6.4 Runner `scripts/storyboard-round.ts` and a free dry run (`run: 'prompt'`)
- P6.5 The paid round (only paid step, capped at USD 3); fill `ESTIMATE_BASIS['key-frames']` from the measured medians
- P6.6 Report `test-plans/storyboard-studio-round1.md` with criteria R1–R6 and *Changes since the approved plan*
- P6.7 Doc status, roadmap, Feature map, ADR-010 status

## Open questions

None.

## Decisions

Product owner, 2026-12-19:
- The two actions are *Create storyboard* (static key frames with transition hints) and *Create animated draft* (today's one-pass mode).
- The elements that recur across frames are *key visuals* (not "cast": spec v2 code already uses that word in `spec-cast.ts`).
- Storyboards are files under `apps/story/storyboards/<id>/`, written through an API route, not committed.
- A transition hint lists one or more move words (not a single word), one sentence, and the key visuals that stay.
- Scenes are reordered with *Move up* / *Move down* (and Alt+arrows) in P2; drag can come later.
- Every phase's pull request merges automatically after green CI.
- A late autosave must never change which version is current: the autosave PUT has no `currentVersionId`; only a new version or *Restore* (its own route, `POST /api/storyboards/[id]/restore`, UI in P5) changes it.

## Progress log

<!-- one line per phase event: date, phase, status, commits, PR, review result -->
- 2026-12-19 · plan approved; worktree `../VisualStory-storyboard-studio`, branch `feat/storyboard-studio` from `origin/dev`
- 2026-12-19 · P0 done: commits be03fa3, 6836188, 5b93aeb; PR #77 squash-merged (cab72bb) after green CI; review verify-only
- 2026-12-19 · P1 phase file written; deviations approved by the product owner (presets route, `{{STAGE}}` slot, guide text and hash change, `sceneBlocks`); P1 in progress
- 2026-12-19 · P1 steps committed (8c5be78, 75296b6, 51fd827, 093940b); `pnpm check` green (one earlier run failed in @visual-flow/story tests, not reproduced); P1 in review
- 2026-12-19 · P1 review round 1: 2 blocking (version cap, folder id) and flake sources fixed in 04c3609; plan finding (late autosave resets the current version) decided by the product owner, fixed in 382adec; re-review: no blocking, nits recorded in the phase file. `pnpm check` green; one run timed out in the existing `gallery-entries.test.ts` (5 s under load, not touched by P1)
- 2026-12-19 · P1 done: PR #79 squash-merged (58e2651) after green CI
- 2026-12-19 · P2 and P3 started in parallel (P2 in the plan worktree, P3 in `../VisualStory-sb-key-frames`); planners writing the phase files
- 2026-12-19 · P2 phase file approved with its deviations (five steps, examples route, *Move up*/*Move down* instead of drag, user-event); P2 in progress. P3 approved with its deviations (six steps, extra checks, P1 store nits fixed in P3.5, route with storyboard id or inline settings); hint takes several move words; P3 phase file being revised
- 2026-12-19 · P2 in review: steps 08950c3, 39684d0, 37fed5d, 88dce94, 4ac8ba9, 5b4dcc6; review round 1: 2 blocking (CRLF preset text, autosave test timeout) fixed in 07a8bf6; round 2: no blocking, one-line nits fixed in 1276f78; plan finding PL1 (scene field cuts a paste) to the product owner
- 2026-12-19 · P2 done: PR #80 squash-merged (83cd8bd) after green CI
- 2026-12-19 · P3 in review: steps ef32fe3, 278c928, 29c5cc0, 236fc98, 6b6eeaa, 875ebdb; review round 1: 1 blocking (lines drawn before their ends under build) and 5 nits fixed in d9124b9; round 2: engine-timed diagram lines still early, fixed in 68a5a19; round 3: no blocking, test nit fixed in 58a11ca; origin/dev (P2, TM P6) merged in 0a56c97, conflicts in AGENTS.md files and the product doc resolved; `pnpm check` green
- 2026-12-19 · P3 done: PR #81 squash-merged (8efa55f) after green CI (one re-run: `script-lab-narration.test.ts` failed once in CI on a story-switch race, not touched by P3, passed 3× locally and on the re-run)
- 2026-12-19 · P4 started on `feat/storyboard-studio-p4` in the plan worktree; planner writing the phase file
- 2026-12-19 · P4 phase file approved with its deviations (estimate route, honest progress, animated draft through `/api/storyboard-agent`, still rendering instead of the lab components, view-only version picker, small changes to P1–P3 code); PL1 decided: count and note, step P4.5; P6.1 fills the key-frames estimate
- 2026-12-19 · P4 in review: steps bbfb6d6, cf778ea, cb87b0e, ac29f06, f664ba7, ace058e (browser walk-through by the lead, label fix); review round 1: 1 blocking (cut paste not normalised) and 10 nits fixed in 09a63f4; round 2: no blocking, leftovers fixed in b577413
- 2026-12-19 · P4 done: PR #83 squash-merged (dfe1798) after green CI
- 2026-12-19 · P5 started on `feat/storyboard-studio-p5` in the plan worktree; planner writing the phase file
- 2026-12-19 · P5 phase file approved with its deviations (seven steps; notes and approvals per version; route mode `update`; strict fixed input: only frames named by a note may change, decided by the product owner; an update that still breaks fixed frames after three answers is not kept; same words as the base; no update of animated drafts; no estimate for updates until P6; Restore without confirm)
- 2026-12-19 · P5 in review: steps ac3a42b, f145381, d63ae2d, 3fee2ee, e4124de, 9c72243, c7d77e2 (walk-through by the lead found a dev bug since P3: blank scene notes stopped versions from saving; fixed); opus review: round 1 no blocking, two plan findings decided by the product owner (own icons and palette in the fixed check; ignored notes shown not applied) + nits, fixed 0424888; round 2 three blocking (order check, hint-only updates, engine-numbered ids) + plan (no-op update stops and shows reasons) + card warning only with a note, fixed 06718ca; round 3 no blocking, plan (toneless elements coloured by position: tone at key-frames assembly, by the product owner's standing instruction to take recommendations) + nits, fixed eeedf3e; round 4 three small gaps (plates, drawing tones, numbers advice), fixed 34eb9e9
- 2026-12-19 · P5 done: PR #84 squash-merged (8a1f82d) after green CI
- 2026-12-19 · P6 started on `feat/storyboard-studio-p6`; budget about USD 3 (the plan's recommendation, taken under the product owner's standing instruction); planner writing the phase file
- 2026-12-19 · P6 phase file approved with its deviations under the standing instruction (seven steps; judge reads storyboard versions; business-set runner; update cost reported, not estimated in code; ADR-010 status follows the round; AC-SB-003-6 proposed by the implementer, confirmed by the lead); planner expects AC-SB-003-5 ("at most a third of the cost") to fail: prompts are about the same size, so a storyboard saves only output tokens
- 2026-12-19 · P6 in review: steps b128c8b, d4cddc5, 41d27f5, ef599b2 (free dry run), eeb23aa (paid round: USD 2.89 of 3.00; the cap cut the set to 3 complete stories), ce82e42 (report), 67af70e (statuses); result: storyboard 1.14x an animated draft (R2 fail), median 182 s (R3 fail), updates 4/4, R4 confirmed by the lead; US-SB-003 stays InProgress, ADR-010 Proposed; five roadmap follow-ups; review verify-only by the lead (pnpm check passes)
- 2026-12-19 · P6 done: PR #86 squash-merged (a8aa116) after green CI
- 2026-12-19 · Plan done: P0–P6 merged (#77, #79, #80, #81, #83, #84, #86). Open follow-ups in the roadmap (storyboards cheaper and faster, round 2, update estimate, contrast check, animated estimate); animating approved scenes is the next plan

## Verification

- `pnpm check` per phase; story-core tests for the answer, checks, assembly and fixed-input faults; route tests with a mocked model.
- Browser pane on `pnpm dev:story` (http://localhost:3001/create): steps 1–4 walked with an example from the business set, screenshots in each UI phase.
- P6 test round with real model calls and the judge.
