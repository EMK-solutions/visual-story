# P1 — Drawing ink fix (bug)

Master plan: [master-plan.md](./master-plan.md) (lands with P0) · Status: done

## Context

In a drawing (ADR-007) the colour `tone:ink` is the palette's `ink`, the colour of words on light paper (`#0f172a` in Midnight). Text the model draws with it on the dark stage can't be seen: hiring-steps v3 frames 1.4 ("Manager", "Candidate"), 1.5 ("Half day") and 1.6 ("Usually within a week"). The model's update reported these notes as applied, because nothing checks that the text can be seen.

The first version of this phase (P1.1 to P1.3) made the code repaint `tone:ink` as "the colour of words where the drawing stands". That imposed a rule on what the model chose: the warehouse doors (`fill: tone:ink`) turned near-white. P1.4 and P1.5 replace it. **The model decides the colours; the code only checks; the theme's colours are always respected.**

Branch `fix/story-drawing-ink`, worktree `../VisualStory-drawing-ink`, independent of the other phases. Do not touch `master-plan.md` here (P0 adds it).

## Design

- `tone:ink` is the palette's ink again, and `surface` its paper: no code remaps a colour. They stay valid as old names, but the guide no longer teaches them for drawings.
- Three new theme colours for a drawing, accepted wherever a drawing takes a `tone:<role>` (fills, strokes, gradient stops): `tone:light` (the theme's near-white: the palette's `surface`), `tone:dark` (its near-black: the palette's `ink`), `tone:stage` (the stage background, `DEFAULT_BACKGROUND` when the theme has none). `drawingToneColour` (`theme.ts`) resolves them for `DrawingFace` (prop `stage`) and for the check. Every preset has them, since each has a `surface` and an `ink`; no theme field was added.
- Check (`drawing-contrast.ts`, `drawing-paint.ts`, part of `designFaults`; **bare stage only** since P1.11, user decision 2026-12-20 after review round 5): a WCAG ratio under 3 is a fault, but a word is judged only when its letters sit straight on the stage, clear of everything. The word: a `text` with a plain hex or tone fill, no stroke, no transform on it or a group, no faded group, its own opacity at least 0.98, a font size (own or its group's), the drawing fully drawn and opaque in that picture, and the picture's frame holding its letters. The letters box: from the anchor and `textAnchor`, width = the engine's text measurer (`estimateMeasurer`, the one the layout uses) for the text at its font size, times 1.1, from one font size above the baseline to 0.3 below, plus 0.1 x font size all round. It must overlap the conservative box of no other painted part of the drawing: other words (their own letters box) and parts drawn after it included; a stroke widens its box by twice its width (mitres) and 2; a path takes the box of all its control points (those implied by `S` and `T` too) and of each arc: its ends and the points where its ellipse is widest or tallest that the arc passes (centre and sweep as SVG F.6.5, radii as F.6.6; until the P6 round, end points ± 2R, which hid "Manager" and "Candidate" under the person icons), and everywhere when unreadable. Placement is as Stage does it: the drawing is fitted (meet) in its resting box, the first picture where it shows, then stretched to the picture's box; with a map in the story nothing is judged. The mapped letters box must lie over no other element's box (grown by 40 px for shadows and glows): shapes, tints, plates, panels, cards, other drawings and texts all skip the word. Nothing is blended and no ground is guessed. Every tone is resolved, `tone:ink` too. One fault line per drawing, listing its words once.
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

### [x] P1.8 The check skips grounds it cannot outline and blends tints
- Files: `drawing-cover.ts` (new: what a shape covers; `in`, `out` or `maybe`), `drawing-contrast.ts` (blending of shapes, group opacity, Stage's tints behind the drawing), `ContrastWarnings.tsx` (new)
- Tests: `drawing-contrast.test.ts` (pie slice, `S`/`T` curves, relative arc, rounded corners, polyline, nonzero rule, stroke, outside the frame, blended tints, plate and group tints), `storyboard-run.test.ts` (a light stage)
- Acceptance: tests pass; `pnpm check` passes; the stored storyboards keep their true faults (tone:ink on 15% tints, on a 13% neutral rect).
- Parallel: no

### [x] P1.9 The check judges only whitelisted grounds

- Files: `drawing-paint.ts` (new: the parts in drawn order with inherited fill, stroke and fade, and conservative boxes), `drawing-contrast.ts` (rewritten as the whitelist), `drawing-cover.ts` (deleted)
- Tests: `drawing-contrast.test.ts` (shape whitelist, bare ground, the round-4 probes as no-fault cases: arc with small unequal radii, group opacity, donut ring, thick line, stroked rect, paperless group on Daylight, palette `white`, odd polygon)
- Acceptance: tests pass; `pnpm check` passes; true faults (dark words straight on the Midnight stage, light words on a light solid rect) stay.
- Parallel: no

### [x] P1.10 Arcs and smooth curves cover only their reach

- Files: `drawing-paint.ts` (arcs read with their flags, radii scaled as SVG F.6.6, box of the end points widened by 2R; `S` and `T` add the reflected control point)
- Tests: `drawing-contrast.test.ts` (person icons of the hiring steps leave "Half day" judged; the small-unequal-radius arc still covers; S and T chains covered, far words judged; unreadable arcs cover everywhere)
- Acceptance: tests pass; `pnpm check` passes; hiring-steps "Half day" is faulted again.
- Parallel: no

### [x] P1.11 The check judges only words on the bare stage

- Files: `drawing-contrast.ts` (shape and tint grounds and blending removed; letters box, placement as Stage does it, other elements as the only test of what is behind), `drawing-paint.ts` (`lettersBox`, `overlaps`, words count as paint, mitre padding)
- Tests: `drawing-contrast.test.ts` (miter chevron, letters near a shape, a big text, a stretched drawing, tints and plates skip; dark words on the bare Midnight stage fault; a meaning tone warns)
- Acceptance: tests pass; `pnpm check` passes.
- Parallel: no

### [x] P1.12 Letters box from the text measurer

- Files: `drawing-paint.ts` (`lettersBox` sized by `estimateMeasurer.lineWidth`, not 0.7 em a letter)
- Tests: `drawing-contrast.test.ts` (the hiring-steps "Usually within a week" beside its icons faults; glow test moved)
- Acceptance: tests pass; `pnpm turbo run lint typecheck test` passes; hiring-steps "Half day" faults again in the stored scan.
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
- Round 3: a curved path's box was too small (a large arc reaches twice its radius; `S`/`T` imply control points), a filled `polyline` was ignored, and `fill-opacity` and `opacity` of a group were not inherited; tints were treated as the stage instead of being blended. Fixed in P1.8: what cannot be outlined exactly is skipped, and what can be computed (tints, translucent shapes, translucent words) is blended and judged.
- Round 4: six more false faults found by probes: an arc with small unequal radii (SVG scales them up), the opacity of a group (one layer, not per child), shape strokes (donut ring, thick line, outline), a group without paper drawn as a tint (Stage draws it clear), a palette colour that is not hex falling back to the stage, an odd count of polygon points. Fixing geometry case by case did not converge; P1.9 turns the check into a whitelist of sure grounds and drops the exact-outline code.
- Round 5: still rare false faults: a mitre reaches twice the stroke width, text was never counted as paint (a word over a big numeral), the check fitted the drawing with `meet` per picture while Stage stretches the resting box, tint boxes have rounded corners, and only the anchor was judged. User decision 2026-12-20: bare stage only. P1.11 drops the shape and tint grounds.
