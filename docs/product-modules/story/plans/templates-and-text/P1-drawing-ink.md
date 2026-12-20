# P1 — Drawing ink fix (bug)

Master plan: [master-plan.md](./master-plan.md) (lands with P0) · Status: in progress

## Context

In a drawing (ADR-007) the colour `tone:ink` is the palette's `ink`, the colour of words on light paper (`#0f172a` in Midnight). Text the model draws with it on the dark stage can't be seen: hiring-steps v3 frames 1.4 ("Manager", "Candidate"), 1.5 ("Half day") and 1.6 ("Usually within a week"). The model's update reported these notes as applied, because nothing checks that the text can be seen. This phase makes `tone:ink` mean "the colour of words where the drawing stands", and adds a check.

Branch `fix/story-drawing-ink`, worktree `../VisualStory-drawing-ink`, independent of the other phases. Do not touch `master-plan.md` here (P0 adds it).

## Design

- `apps/story/src/components/theme.ts` already has `stageInk(project)` (words on the stage) and `wordColor` / `boxColors` (words on a panel's paper). `Stage.tsx` line ~337 renders `<DrawingFace … palette=… />`.
- `DrawingFace` gets a new prop `ink?: string`. In `colour()`, the tone `ink` resolves to `ink` when given, otherwise the palette, as today.
- `Stage.tsx` computes the ink the drawing's words would get: a drawing with no parent, or whose parent has no paper (`look.surface === 'none'`), stands on the stage, so `stageInk(project).strong`; a drawing inside a panel takes the word colour SlotFace would use for text on that panel's paper (reuse the existing helper; do not duplicate colour logic).
- Check: a pure function in story-core that, for every drawing element, finds `text` parts (recursively in `g`) whose `fill` resolves to a colour with too little contrast against the background it stands on (the project's stage background from `theme`, or the parent panel's paper colour when that is known in the engine). WCAG contrast ratio < 3 is a fault: `"<element id>: the words \"<text>\" in the drawing hardly show on the <stage|paper> (contrast 1.2); use tone:ink"`. With the fix above, `tone:ink` never faults. Put it where design faults of a free answer are collected (`packages/story-core/src/free/design-faults.ts`), and make sure it reaches the model's retry like the other design faults. If the paper colour is not known in the engine, check only drawings on the stage and say so in the code comment.

## Steps

### [x] P1.1 `tone:ink` follows what the drawing stands on
- Files: `apps/story/src/components/DrawingFace.tsx` (change), `apps/story/src/components/Stage.tsx` (change)
- Tests: `apps/story/src/components/__tests__/drawing-face.test.ts`: `tone:ink` with an `ink` prop uses it; without it, the palette; other tones unchanged. A Stage-level or helper test that a drawing on the stage gets the light ink in Midnight and the dark ink in Daylight, and a drawing in a light panel gets the dark ink.
- Acceptance: tests pass; hiring-steps v3 frames 1.4–1.6 show light labels (checked by the lead).
- Parallel: no

### [x] P1.2 Contrast check of drawing text
- Files: `packages/story-core/src/free/design-faults.ts` (change) or a new `packages/story-core/src/drawing-contrast.ts` used from there; export what the tests need.
- Tests: `packages/story-core/src/__tests__/free-design-faults.test.ts` (or a new `drawing-contrast.test.ts`): dark hex text on the Midnight stage faults; `tone:ink` never faults; light text on the stage passes; text nested in a `g` is found; a drawing with no text has no fault.
- Acceptance: tests pass.
- Parallel: no

### [x] P1.3 Guide line and docs
- Files: `apps/story/mixed/v3/key-frames.md` and `apps/story/mixed/v3/core.md` where drawing colours (`tone:<role>`) are described: one line, "`tone:ink` is the colour of words where the drawing stands (light on a dark stage, dark on light paper); use it for words in a drawing". Update tests that pin the guide's text or version if any fail. `docs/product-modules/story/` doc of drawings (ADR-007 section in `visual-standard.md` or wherever `tone:` colours of drawings are documented): the same rule. `AGENTS.md` feature map if a new file was added.
- Acceptance: `pnpm check` passes.
- Parallel: no

## Risks and edge cases

- Drawings inside a dark panel (`paper: "dark"`) must get light ink.
- Gradients that use `tone:ink` stops resolve the same way.

## Deviations from the master plan

None.

## Review
