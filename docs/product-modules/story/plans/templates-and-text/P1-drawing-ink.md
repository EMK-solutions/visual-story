# P1 — Drawing ink fix (bug)

Master plan: [master-plan.md](./master-plan.md) (lands with P0) · Status: in progress

## Context

In a drawing (ADR-007) the colour `tone:ink` is the palette's `ink`, the colour of words on light paper (`#0f172a` in Midnight). Text the model draws with it on the dark stage can't be seen: hiring-steps v3 frames 1.4 ("Manager", "Candidate"), 1.5 ("Half day") and 1.6 ("Usually within a week"). The model's update reported these notes as applied, because nothing checks that the text can be seen.

The first version of this phase (P1.1 to P1.3) made the code repaint `tone:ink` as "the colour of words where the drawing stands". That imposed a rule on what the model chose: the warehouse doors (`fill: tone:ink`) turned near-white. P1.4 and P1.5 replace it. **The model decides the colours; the code only checks; the theme's colours are always respected.**

Branch `fix/story-drawing-ink`, worktree `../VisualStory-drawing-ink`, independent of the other phases. Do not touch `master-plan.md` here (P0 adds it).

## Design

- `tone:ink` is the palette's ink again, and `surface` its paper: no code remaps a colour. They stay valid as old names, but the guide no longer teaches them for drawings.
- Three new theme colours for a drawing, accepted wherever a drawing takes a `tone:<role>` (fills, strokes, gradient stops): `tone:light` (the theme's near-white: the palette's `surface`), `tone:dark` (its near-black: the palette's `ink`), `tone:stage` (the stage background, `DEFAULT_BACKGROUND` when the theme has none). `drawingToneColour` (`theme.ts`) resolves them for `DrawingFace` (prop `stage`) and for the check. Every preset has them, since each has a `surface` and an `ink`; no theme field was added.
- Check (`drawing-contrast.ts`, part of `designFaults`; rewritten in P1.6): a WCAG ratio under 3 is a fault, but **only where the ground is sure**. Sure: an opaque (95% or more), untransformed rect, circle, ellipse, polygon or straight path of the same drawing that contains the word's anchor (exact containment), a plain hex or tone fill; or the bare stage: no shape of the drawing under the anchor and no other element of the key picture (a wider drawing, a plate, a card, the drawing's parent) under it. A tint under 60% of a shape, and a lane, a group or a panel whose fill is under 60%, count as the stage. Everything else is skipped: transforms, shapes 60 to 95% opaque, gradients, colours with alpha, curves and arcs whose box holds the word, another element beneath. Every tone is resolved, `tone:ink` too. One fault line per drawing, listing its words once.
- A word in one of the theme's meaning tones (`primary` to `negative`) is never a fault: `drawingContrast(project)` returns `{ faults, warnings }`, and the warnings are kept with the version (`input.run.warnings`) and shown in the version bar as a "N contrast warnings" disclosure. The model never sees them.
- The studio checks an answer before its theme is applied, so the run's theme goes into the check (`FreeStoryOptions.theme`, set by `storyboard-run.ts` and `storyboard-update.ts`): a Daylight run is judged on its light stage.
- The guides (`mixed/v3/core.md`, `mixed/l0/core.md`, `gallery/free-scene-guide.md`, and `guide-theme.ts` for a chosen theme) teach the model the three colours and tell it to choose words that show on what is behind them: on a colour `tone:light` or `tone:dark`, whichever shows on it; for a chosen theme, the one that shows on that theme's stage.

## Steps

### [x] P1.1 `tone:ink` follows what the drawing stands on (undone in P1.4)
- Files: `apps/story/src/components/DrawingFace.tsx` (change), `apps/story/src/components/Stage.tsx` (change)
- Tests: `apps/story/src/components/__tests__/drawing-face.test.ts`: `tone:ink` with an `ink` prop uses it; without it, the palette; other tones unchanged. A Stage-level or helper test that a drawing on the stage gets the light ink in Midnight and the dark ink in Daylight, and a drawing in a light panel gets the dark ink.
- Acceptance: tests pass; hiring-steps v3 frames 1.4–1.6 show light labels (checked by the lead).
- Parallel: no

### [x] P1.2 Contrast check of drawing text
- Files: `packages/story-core/src/free/design-faults.ts` (change) or a new `packages/story-core/src/drawing-contrast.ts` used from there; export what the tests need.
- Tests: `packages/story-core/src/__tests__/free-design-faults.test.ts` (or a new `drawing-contrast.test.ts`): dark hex text on the Midnight stage faults; `tone:ink` never faults; light text on the stage passes; text nested in a `g` is found; a drawing with no text has no fault.
- Acceptance: tests pass.
- Parallel: no

### [x] P1.3 Guide line and docs (replaced in P1.5)
- Files: `apps/story/mixed/v3/key-frames.md` and `apps/story/mixed/v3/core.md` where drawing colours (`tone:<role>`) are described: one line, "`tone:ink` is the colour of words where the drawing stands (light on a dark stage, dark on light paper); use it for words in a drawing". Update tests that pin the guide's text or version if any fail. `docs/product-modules/story/` doc of drawings (ADR-007 section in `visual-standard.md` or wherever `tone:` colours of drawings are documented): the same rule. `AGENTS.md` feature map if a new file was added.
- Acceptance: `pnpm check` passes.
- Parallel: no

### [x] P1.4 Theme colours light, dark and stage; the check judges what is behind the words
- Files: undo the remapping (`DrawingFace.tsx`, `Stage.tsx`, `label-color.ts`); `theme.ts` (`drawingToneColour`), `drawing.ts`, `drawing-contrast.ts`, `free/design-faults.ts`, `free/story.ts`, `key-frames-story.ts`, `v3-story.ts`, `storyboard-run.ts`, `storyboard-update.ts`
- Tests: `drawing-contrast.test.ts`, `drawing-face.test.ts`, `storyboard-run.test.ts` (Daylight: `#0f172a` passes, `#f8fafc` faults)
- Acceptance: tests pass; the warehouse doors render as on dev.
- Parallel: no

### [x] P1.5 Guides and docs
- Files: the three guides and `guide-theme.ts`; this file, ADR-007, `vocabulary-and-theme.md`, `AGENTS.md`
- Tests: `guide-theme.test.ts`
- Acceptance: tests pass; `pnpm check` passes.
- Parallel: no

### [x] P1.6 The check faults only where the ground is sure; meaning-tone contrast becomes warnings
- Files: `drawing-contrast.ts` (`drawingContrast` returns `{ faults, warnings }`; per key picture, with the other elements as possible ground), `free/design-faults.ts`, `drawing.ts` (`tone:surface`), `theme.ts` (`DrawingTone`), `generation-input.ts` (`run.warnings`), `storyboard-run.ts`, `VersionBar.tsx`, `storyboard-view.ts`, `v3-agent/route.ts` (the guide's theme goes into the check)
- Tests: `drawing-contrast.test.ts`, `storyboard-run.test.ts`, `storyboard-view.test.ts`, `version-bar-warnings.test.ts`
- Acceptance: tests pass; the stored storyboards keep their true faults (dark words straight on the stage or on a tint under 60%) and the gallery's light boards give none.
- Parallel: no

### [x] P1.7 Guides name what shows, not a stage they may not have
- Files: the three guides, `guide-theme.ts`
- Tests: `guide-theme.test.ts`
- Acceptance: tests pass; `pnpm check` passes.
- Parallel: no

## Risks and edge cases

- A shape the check cannot read (a transform, a gradient, an unreadable path) is no ground: such words are skipped, never faulted.
- Words on a panel's paper with no shape under them are not judged.

## Deviations from the master plan

- user, 2026-12-20: remapping replaced by theme colours light/dark/stage; the model chooses, code checks.
- user, 2026-12-20 (round 3): "only when sure": a word is faulted only where its ground is certain, and everything uncertain is skipped; a word in a theme meaning tone is never a fault but a warning shown to the author in review, kept with the version, never sent to the model. Per the user, after some hand-made presentations the warnings are reviewed and the rule decided.
- `light` and `dark` are the palette's `surface` and `ink` under drawing names, not new theme fields.

## Review

- Round 1: the first reviewer found that `tone:ink` repainted what the model chose (the warehouse doors turned near-white) and that the check was run before the theme was applied. Fixed in P1.4 and P1.5.
- Round 2: words in a drawing on another element (a light board, a plate, a card) were judged against the stage; ground the check could not read (transforms, translucent fills, arcs, the inside of an ellipse's box) fell back to the stage; the guide's "warning badge" example failed the check in four themes, and "on the dark stage" named a stage that light themes do not have. Fixed in P1.6 and P1.7.
