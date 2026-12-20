# P1 — Drawing ink fix (bug)

Master plan: [master-plan.md](./master-plan.md) (lands with P0) · Status: in progress

## Context

In a drawing (ADR-007) the colour `tone:ink` is the palette's `ink`, the colour of words on light paper (`#0f172a` in Midnight). Text the model draws with it on the dark stage can't be seen: hiring-steps v3 frames 1.4 ("Manager", "Candidate"), 1.5 ("Half day") and 1.6 ("Usually within a week"). The model's update reported these notes as applied, because nothing checks that the text can be seen.

The first version of this phase (P1.1 to P1.3) made the code repaint `tone:ink` as "the colour of words where the drawing stands". That imposed a rule on what the model chose: the warehouse doors (`fill: tone:ink`) turned near-white. P1.4 and P1.5 replace it. **The model decides the colours; the code only checks; the theme's colours are always respected.**

Branch `fix/story-drawing-ink`, worktree `../VisualStory-drawing-ink`, independent of the other phases. Do not touch `master-plan.md` here (P0 adds it).

## Design

- `tone:ink` is the palette's ink again, and `surface` its paper: no code remaps a colour. They stay valid as old names, but the guide no longer teaches them for drawings.
- Three new theme colours for a drawing, accepted wherever a drawing takes a `tone:<role>` (fills, strokes, gradient stops): `tone:light` (the theme's near-white: the palette's `surface`), `tone:dark` (its near-black: the palette's `ink`), `tone:stage` (the stage background, `DEFAULT_BACKGROUND` when the theme has none). `drawingToneColour` (`theme.ts`) resolves them for `DrawingFace` (prop `stage`) and for the check. Every preset has them, since each has a `surface` and an `ink`; no theme field was added.
- Check (`drawing-contrast.ts`, part of `designFaults`): a WCAG ratio under 3 is a fault. A word is judged against the last filled shape of the same drawing drawn before it that contains its anchor (x, y) (rect, circle, ellipse, polygon, path by their boxes; fill not `none`, opacity at least 0.6; not moved by a transform), skipped when that fill cannot be judged (a gradient); against the stage only when nothing is under it. Every tone is resolved and judged, `tone:ink` too. One fault line per drawing, listing its words. A drawing on a panel's paper is judged only through shapes under its words, since the paper colour is not known in the engine.
- The studio checks an answer before its theme is applied, so the run's theme goes into the check (`FreeStoryOptions.theme`, set by `storyboard-run.ts` and `storyboard-update.ts`): a Daylight run is judged on its light stage.
- The guides (`mixed/v3/core.md`, `mixed/l0/core.md`, `gallery/free-scene-guide.md`, and `guide-theme.ts` for a chosen theme) teach the model the three colours and tell it to choose words that show on what is behind them.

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
- Parallel: no

### [x] P1.5 Guides and docs
- Files: the three guides and `guide-theme.ts`; this file, ADR-007, `vocabulary-and-theme.md`, `AGENTS.md`
- Tests: `guide-theme.test.ts`
- Parallel: no

## Risks and edge cases

- A shape the check cannot read (a transform, a gradient, an unreadable path) is no ground: such words are skipped, never faulted.
- Words on a panel's paper with no shape under them are not judged.

## Deviations from the master plan

- user, 2026-12-20: remapping replaced by theme colours light/dark/stage; the model chooses, code checks.
- `light` and `dark` are the palette's `surface` and `ink` under drawing names, not new theme fields.

## Review
