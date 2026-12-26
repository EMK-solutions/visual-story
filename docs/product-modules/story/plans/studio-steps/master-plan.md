# Studio steps 1 to 3 and creation scene by scene (SS): master plan

Plan folder: `docs/product-modules/story/plans/studio-steps/` (this file is `master-plan.md`)
Status: done (open: the product owner's look at new scenes)
Auto-merge: automatically (product owner, 2026-12-22): each of the two pull requests merges after syncing `origin/dev`, `pnpm check` and green CI

## Context

Step 4 of the Storyboard studio (*Review*) was rebuilt as a clean page with one top row. Steps 1 to 3 are still the first versions: everything is open at once, and the header is another one. Also, *Create* always makes the whole storyboard, although authors often write a few scenes first and add more later.

The product owner chose **option B, revised** (2026-12-22):

- Mockups: https://claude.ai/artifact/B55RWvCtSTW2TFfidhXFa1, page *Option B, revised* (private to the product owner).
- The same boards are in [`mockups/`](./mockups/). To look at them: `node mockups/view.mjs mockups` from this folder, then `http://localhost:4599/R` (Brief), `R-colours`, `R-style`, `R-script`, `R-create`, `R-more`, `R-review`. `R-parts` and `R-animate` show later work.

The mockups decide layout and wording. Goal texts, scenes 3 and 4 and the estimates in them are invented.

## Scope

| In scope | Later, not in this plan |
|---|---|
| Review's top row on every step; names **Brief, Script, Create, Review** | Descriptions in parts (a scene as a list of parts, each with words and a description) |
| Brief: the selected options are the page; *Change* opens one section | A default look from the user's settings or last use |
| **New, better sample pictures for Colours and Style** | Colour samples per style; an expandable explanation of what each colour means |
| Script: words and description side by side | Animation scene by scene (`R-animate`) |
| Create: a list of scenes to tick | Italic text in stories (the stage has no italic font files) |
| Key frames for some scenes, the rest kept; markers in Review | A shorter guide, cheaper storyboards (roadmap) |

## Design

### Pages

1. **One top row.** `StudioHead` keeps only its compact form, for all steps: back, name, steps, save state, then the step's action on the right (*Next: Script*, *Next: Create*; in Review its own controls). `StepNav` goes. The page fills the window height as Review does; panels scroll, not the page, except in Brief.
2. **Brief.** *Goal* shows Audience, What it is for, The one takeaway; empty fields are not shown, and an empty goal is one line with *Add a goal*. *Look* shows Colours (two pictures, full width), then Font, Style and Pace in one row, each with what it means. *Change* opens all options of that section in place, *Done* closes it; one section is open at a time. "Your default look" is the look of a new storyboard; after a change it says so, with *Back to default*. Own style and pace texts stay, behind *Edit the style instructions*. The rest (model) is under *Advanced*.
3. **Script.** Scenes on the left (can be collapsed to numbers), the scene on the page: "What is said" beside "What the picture shows". Duplicate, delete and move are in the scene's menu; import, copy and examples behind *Import or copy the script*. Under about 900 px the two columns stack.
4. **Create.** The scenes in the middle, one action with time and cost on the right; the animated draft under *Other options*.

The order of the goal fields changes on the page only, not in the request to the model.

### Sample pictures

5. **Real snapshots, not drawings for the page.** Each sample is a small story project with one still, drawn by the player's `Stage` in the chosen theme and font. So a sample shows exactly the colours a story gets, and changes with every choice.
6. **Six samples**, all using theme tones only:

   | Sample | Today's mockup | Wanted |
   |---|---|---|
   | Colours 1 and 2 | *From order to delivery*, *April was the best month* | A **neutral subject**, not a typical business slide, that anyone understands at once (a trip, a day, a garden, a city). Together they show all six meaning colours, the stage, a light card and text. More attractive than now |
   | Style: Business presentation | A Kanban board | Better: clean shapes and icons, one thing leads, polished |
   | Style: Explainer | A sketch of a web page | Better: one well-drawn object that opens or shows how it works, in rounded flat forms |
   | Style: Editorial, Data story | As in the mockup | Liked: keep the design, rebuild as real snapshots |

   Each style sample follows its style's instruction file in `apps/story/mixed/l0/parts/style/`, so that it promises only what the model is asked for.
7. **The product owner chooses.** For the four new pictures there are two or three candidates each, on the canvas, in a dark and a light theme.

### Creation scene by scene

8. **A version knows its scenes.** A new field `scenes` in the version record: per scene in it, the document's scene id, the title, words and description it was made from, and the scene id in the answer. Versions stored before have none: it is worked out from their stored script and scene notes, matched to the document by words.
9. **State of a scene**, worked out, never stored:

   | State | When |
   |---|---|
   | *No words yet* | Nothing to speak; cannot be ticked |
   | *No key frames yet* | Not in the current storyboard version |
   | *Script changed* | Its words or description differ from the version's (a new title alone does not count) |
   | *Needs review* / *All approved* | From the approvals of its frames |

10. **What a run does.** Ticked scenes are made new from the script as it is now. All other scenes with key frames are kept as they are, with the words they were made from. Scenes with no key frames that are not ticked are left out, as are scenes deleted from the script. Order: as in the script. The base is the storyboard version shown in Review, or the newest one when an animated draft is shown.
11. **How.** Code takes the ticked and deleted scenes out of the base answer and gives the speech segments of the kept scenes their new numbers (`s1`, `s2` are positions, so they shift). The model gets the script, this reduced storyboard and the scenes to make, with the key visuals to reuse, and answers with new and changed entries only. The rest is the update path that exists ([ADR-013](../../../../technical-architecture/adr-013-updates-answer-with-changes.md)): `mergeUpdateAnswer`, all checks on the merged storyboard, `fixedFrameFaults` for kept frames, a retry that asks for all changes again.
12. **At the joints.** The hint into the first kept frame after a new scene may change (hints are free in fixed frames today); code removes ids from its `keeps` that are no longer seen before it.
13. **Notes and approvals** of kept frames are copied to the new version, open notes too. Those of a scene made again stay with the old version; the page says so before the run. Ticking a scene with approved frames gives a warning.
14. **The first run** with only some scenes ticked is an ordinary create of those scenes; the model gets the titles of the others for context.
15. **Updates with notes** take the words from the version's scenes instead of the document. So notes on scene 1 can be carried out while scene 2 has a changed script; today that is refused.
16. **One place for paid runs of scenes.** *Create this scene*, *Create again* and "3 scenes need key frames" in Review open Create with those scenes ticked. *Update storyboard* stays in Review.

**Alternatives for 11**

| Option | For | Against |
|---|---|---|
| A. Make the whole storyboard again, ask to keep the rest | No new code | Slow, costs the full price, kept scenes change |
| **B. New scenes merged into the kept storyboard** (chosen) | Pays for new scenes only; the checks prove that kept frames did not change; long stories can grow | Numbers of segments must be shifted; joints need care |
| C. One storyboard per scene, joined by code | Simplest runs | Scenes would share no key visuals and drift apart in look |

**Look changed after key frames exist.** Colours and font are applied by code, so the next run gives them to the whole new version. Without a run, ***Apply new look*** makes a new version of the current storyboard in the chosen colours and font, with no model call and no cost: same answer, assembled and themed again, all notes and approvals copied. A new font changes text widths, so faults found when assembling again are shown with the version. Style and pace only affect new scenes; Create says so when they changed, and *All scenes* can be ticked. When the model chose the colours and the base has a palette, that palette is kept.

## Execution

- Base: `dev`
- Two pull requests, each with its own branch and worktree from `origin/dev`:
  - **PR 1, the pages (P0 to P4):** `feat/studio-steps`, `../VisualStory-studio-steps`; `feat(story): studio steps 1 to 3 in the layout of the review (SS)`
  - **PR 2, scene by scene (P5 to P7):** `feat/studio-scene-runs`, `../VisualStory-studio-scene-runs`, after PR 1 is merged; `feat(story): key frames scene by scene (SS)`
- `apps/story/storyboards/` is git-ignored: copy it into the worktree for checks and the trial
- Check: `pnpm check` · Commits: local, one per step: `type(story): <what> (SS P<n>.<k>)`
- End of each phase: `pnpm check` → review → fixes
- Checkpoints: the choice of sample pictures (P1), the paid trial (P7), blocking findings. P2 to P4 go on while P1 waits; only P2.3 needs the chosen pictures
- Release: to `main` is a separate request

## Phases

### P0 — Decisions

- Status: done · Detail: ready · Review: verify-only · Implementer: sonnet

Steps:
- P0.1 This plan and its mockups committed. ADR-014 "Key frames scene by scene" (design 8 to 16, the alternatives), its line in `architecture-decisions.md`, a pointer in ADR-010 and ADR-013.
- P0.2 `storyboard-studio.md`: the steps' new names and pages, the criteria below. Roadmap: this plan in progress; *Scenes during creation* points here; new rows for descriptions in parts, default look, colour samples per style and explanation of colours, italic.

New criteria:

| ID | Criterion | Check |
|---|---|---|
| AC-SB-001-5 | Brief shows the chosen goal, colours, font, style and pace without opening anything; all options of a section show only after *Change* | auto |
| AC-SB-001-6 | The colour samples show all six meaning colours in the chosen theme and font; I find the samples attractive and true to what I get | auto, eye |
| AC-SB-002-5 | A scene shows its words and its description side by side | eye |
| AC-SB-003-8 | I can create key frames for the scenes I tick; every other key frame, its approvals and its notes stay | auto, trial |
| AC-SB-003-9 | Create and Review show which scenes have no key frames and which have a changed script | auto |
| AC-SB-003-10 | A scene added between two others gets key frames, in the order of the script | auto, trial |
| AC-SB-001-7 | New colours or a new font can be given to an existing storyboard without a model call; content, notes and approvals stay | auto |
| AC-SB-005-8 | Notes can be carried out while the script of another scene has changed | auto |

### P1 — Sample pictures

- Status: done · Phase file: [P1-sample-pictures.md](./P1-sample-pictures.md) · Detail: ready · Review: opus · Implementer: opus
- Checkpoint: the product owner chooses the pictures (from drafts on the canvas, page *Sample pictures*; only the chosen ones are built)

Steps:
- P1.1 `packages/story-core/src/fixtures/style-samples/` (or `apps/story`, the phase file decides): the format of a sample (one still, theme tones only), Editorial and Data story rebuilt from the mockup. Tests: every sample assembles without faults; the two colour samples together use all six tones; no hex colours; words pass `drawingContrast` in all six themes.
- P1.2 Two or three candidates each for the two colour samples, *Business presentation* and *Explainer*, put on the canvas in *Midnight* and *Daylight*. **The product owner chooses.** One more round is planned for.
- P1.3 The chosen ones finished; `StyleSample.tsx` draws one with `Stage` for a theme and font. Checked in all six themes and as a thumbnail.

### P2 — Top row and Brief

- Status: done · Phase file: [P2-top-row-and-brief.md](./P2-top-row-and-brief.md) · Detail: ready · Review: opus · Implementer: opus

Steps:
- P2.1 `studio-steps.ts` (names), `StudioHead`, `StudioStepper`, `StudioWorkspace`: one row and the height of Review on all steps; `StepNav` removed, its action in the row. Tests: `studio-steps.test.ts`, `storyboard-studio.test.ts`.
- P2.2 `BriefStep` with a section component (chosen view, *Change*, all options, *Done*); `GoalFields`, `StylePicker`, `PacePicker`, `ThemePicker` and the font picker as its options; font sample (large, text, small, bold). Descriptions of style and pace say what they mean (`guide-presets.ts`).
- P2.3 The samples in Colours and Style; default look and *Back to default*, which asks first when own texts would be lost.
- P2.4 Tests in `brief-step.test.ts`: nothing open at first, one section at a time, keyboard and focus after *Done*, empty goal, own texts kept, "Let the model choose".

### P3 — Script

- Status: done · Phase file: [P3-script.md](./P3-script.md) · Detail: ready · Review: opus · Implementer: sonnet

Steps:
- P3.1 Scene list on the left: titles, seconds, add, collapse, selection kept; reorder by menu and keyboard.
- P3.2 The page of one scene: title, words and description side by side, limits and warnings as today. `SceneCard` goes when nothing uses it.
- P3.3 Import, copy and examples in one place; an empty storyboard offers them at once. Tests in `scenes-step.test.ts`: no feature of today is lost (the list of features is in the phase file).

### P4 — Create page

- Status: done · Phase file: [P4-create-page.md](./P4-create-page.md) · Detail: ready · Review: opus · Implementer: sonnet

Steps:
- P4.1 The scenes on the page (first words, still of the current storyboard), still the whole story, without ticks.
- P4.2 The action panel with estimate, look and *Other options*; progress takes its place during a run.
- P4.3 Browser check of steps 1 to 4 at 1440 × 900 and 1280 × 720; module docs, status, Feature map. **PR 1.**

### P5 — Scene by scene, engine and server

- Status: done · Phase file: [P5-scene-runs.md](./P5-scene-runs.md) · Detail: ready · Review: opus · Implementer: opus

Steps:
- P5.1 The version record knows its scenes (`scenes`, `kept`, modes `scenes` and `look`); `scenesOfVersion(version, project)`, `matchScenes`, `sceneStates`.
- P5.2 Engine: scenes out of a storyboard, segments renumbered, headers written in at the joints, new scenes merged in, hints settled.
- P5.3 Engine: request and retry text for new scenes.
- P5.4 Updates take their words from the version (design 15).
- P5.5 The run of scenes on the server: plan, refusals, check, version, theme rule, earlier notes.
- P5.6 Route: `sceneIds` and `basedOn`; notes and approvals copied inside the save queue.
- P5.7 Estimate for the ticked scenes.
- P5.8 *Apply new look* on the server; ADR-014, module docs, Feature map.

### P6 — Scene by scene, pages

- Status: done · Phase file: [P6-scene-pages.md](./P6-scene-pages.md) · Detail: ready · Review: opus · Implementer: opus

Steps:
- P6.0 `onKept` in `StudioWorkspace` adds `withNotesOf` (else the next autosave deletes the copied notes); `sceneStates` replaces the matching in `createSceneRows`.
- P6.1 Create: ticks and states; new and changed scenes ticked at first; *New and changed*, *All*, *None*; what is kept, the warning for approved scenes and for open notes.
- P6.2 Review: scenes without key frames as dashed places, *Script changed* with *Show the change*, *Removed from the script*, "n scenes need key frames"; the ways into Create with scenes ticked.
- P6.3 *Apply new look*: offered in Create and Review when the colours or font chosen differ from those of the shown storyboard version. The page part; the server part is P5.8. Tests: nothing but tones and font changes, approvals and notes kept, not offered when the look is the same, a base whose colours the model chose.
- P6.4 *Compare* and *Restore* with versions that hold different scenes. Tests: `create-step.test.ts`, `scene-list.test.ts`, `review-step.test.ts`, `storyboard-compare.test.ts`.

### P7 — Trial and close

- Status: done (open: the product owner's look) · Detail: ready · Review: verify-only · Implementer: sonnet
- Checkpoint: paid model calls, at most USD 1.50 (product owner, 2026-12-22)

Steps:
- P7.1 Trial on copies of stored storyboards: (a) create 1 of 3 scenes, then the other two; (b) add a scene between two approved ones; (c) change the words of one scene and make it again; (d) carry out a note while another scene is changed.
- P7.2 Texts that this plan makes wrong, corrected (found in P0):
  - `storyboard-studio.md`: AC-SB-003-1 speaks of every scene *of the version*; new versions from *Create* carry notes and approvals of kept scenes; an update works after a script change; "approved work is locked" holds for updates and kept scenes, a ticked scene is made again after a warning; AC-SB-001-3 holds from the next run or *Apply new look*.
  - `storyboard-review.md`: section 6 (updates after a script change); the notes on the page width and the header (these two already in P4.3).
  - ADR-013: "Creates are unchanged" holds for the create of a whole storyboard.
- P7.3 Report in `test-plans/`, ADR-014 *Accepted*, criteria, statuses, roadmap, Feature map. **PR 2.**

**The trial passes** when all runs are kept, no kept frame changed, the order is the script's, and the product owner finds that new scenes look like the same story. If it fails, the wording is adjusted once within the budget; after that I stop and ask.

## Verification

- `pnpm check` at the end of each phase.
- In the browser (`/create`, port 3001), from an empty storyboard: goal, another look, two scenes, create, approve, add a third scene, create only that one, change the words of the second, update the first with a note, *Compare*, *Restore*.
- Keyboard only: open and close a section, tick scenes, collapse the list.

## Risks

| Risk | Answer |
|---|---|
| A new scene changes a kept one through a shared element or a header taken over from an earlier frame | `fixedFrameFaults` finds it and the model corrects it, as for updates |
| New scenes do not look like the old ones | The kept storyboard and its key visuals go along; the trial looks for it |
| Several samples drawn by `Stage` make Brief slow (six themes, four styles) | Options are drawn only when a section is open; measured in P1.3, stored pictures if needed |
| Old versions match the wrong scene | Matched by words; when unsure, the scene counts as *Script changed*, which loses nothing |
| A feature of today's Script page gets lost | P3 starts from a list of its features |

## Open questions

None that block the start.

Open after the [trial](../../test-plans/studio-steps-trial.md): the product owner's own look at whether new scenes look like the same story.

## Progress log

<!-- one line per phase event -->
- 2026-12-22: plan written from the agreed mockups; proposed.
- 2026-12-22: approved by the product owner with *Apply new look* added; merge automatically; trial up to USD 1.50. P0 started.
- 2026-12-22: P0 done (714fafcc, 5973a960), checked by the lead; the places where older documents now contradict the plan are listed in P7.2. P1 to P4 being planned.
- 2026-12-22: P2, P3 and P4 planned; their deviations accepted by the lead (default look before the pictures, P4.1 split in two). P2 being built.
- 2026-12-22: P1.1 built (46a469d7); twelve drafts of pictures wait for the choice. P2.1, P2.2 and P2.4 built (39058f00, 4377d42b, 7f031baf), in review; P2.3 waits for the pictures. P3 being built. Data story: "/8" goes back to the smaller size of the mockup (with P1.4).
- 2026-12-22: P5 planned, eight steps; its deviations accepted. P5.2 and P5.3 touch only the engine and start before PR 1, on `feat/studio-scene-runs` from `origin/dev`; the branch takes in `dev` again after PR 1.
- 2026-12-22: P2 to P4 built and reviewed except P2.3. The product owner chose the tea flask for Explainer and asked for new pictures for Colours and Business presentation; round 2 is on the canvas. P5 built on `feat/studio-scene-runs`, last review running.
- 2026-12-22: the product owner chose T1 (words) and P1 (money flow) for Colours and B2 (dashboard) for Business presentation; P3 (rings), B1 (big number) and B3 (plan) stay as spare pictures. P1 and P2.3 built.
- 2026-12-22: P5 and P6 done. P7: trial run, all runs kept and no kept frame changed, USD 0.265 of 1.50 ([report](../../test-plans/studio-steps-trial.md)); ADR-014 accepted; texts and statuses corrected. Open: the product owner's look.
