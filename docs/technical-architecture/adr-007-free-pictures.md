# ADR-007: Free pictures: a model writes the whole picture, including its own drawings

**Date:** 2026-12-15
**Status:** Proposed. [ADR-008](./adr-008-frame-areas.md) (Proposed) would make a free picture a picture of spec v3 without areas
**Deciders:** Product Owner

## Context

A draft animation today goes through the storyboard spec ([ADR-003](./adr-003-key-snapshot-picture.md), [ADR-006](./adr-006-script-to-draft.md)). The model picks a layout and names items, and the engine places them. The [pattern gallery](../product-modules/story/plans/pattern-gallery/master-plan.md) compared four versions of each pattern with the same words, and the author marked them in G1:

- **Through the spec (version A):** never the best, and bad three times out of eight. In the author's words, the model looks forced to use a few plain parts: cards, icons with labels, short text.
- **Free (versions C and D):** the project is written directly: every box in every picture, the camera, the moves. These versions were the best for five of the five patterns that had one. D was written by `gpt-6.2-sol` in 1 or 2 rounds for about 5 cents each.

The free versions are still limited by the parts the engine can draw. Text is one line. A number always sits on a white card. Cards are flat. A custom icon is a stroked outline. There is no way to draw a shelf, a chart or a little scene.

## Decision

1. **The free level is the main way to make a draft.** The model writes the project, the engine checks it, and the faults go back to the model for up to three rounds. The spec stays for *Calm* stories and for authors who want to steer layouts by name.
2. **A new kind, `drawing`:** a picture that the model draws itself as SVG.
   - **Format:** a JSON tree of SVG nodes, not markup. Example: `{ "tag": "rect", "attrs": { "x": 0, "y": 0, "width": 40, "height": 20, "fill": "url(#g1)" } }`.
   - **Allowed tags:** `g`, `path`, `rect`, `circle`, `ellipse`, `line`, `polyline`, `polygon`, `text`, `defs`, `linearGradient`, `radialGradient` and `stop`.
   - **Allowed attributes:** an allow-list per tag. Colours and lengths have limits, and the only links allowed are to gradients in the same drawing.
   - **Checking:** the tree is checked with Zod when a project is loaded. Anything not on the list makes the project invalid; nothing is dropped silently.
   - **Rendering:** with `React.createElement`, never as HTML. Gradient ids get the element's id as a prefix, so two drawings can't clash.
   - **Motion:** the drawing moves and scales with its box like any element. Its state `draw` (0 to 1) brings its top-level parts in one after another: lines draw themselves, and fills fade in.
   - **Colours:** the model chooses every colour; the code repaints none. Besides the eight roles a drawing may use `tone:light` (the theme's near-white), `tone:dark` (its near-black) and `tone:stage` (the stage colour), in fills, strokes and gradient stops. A check (`drawingContrast`, its faults among the design faults) names words whose colour hardly shows (contrast under 3) and goes back to the model, but only where the ground is sure: a whitelist: a word is judged only against a plain solid rect, circle or ellipse of the drawing that holds it, or against the bare stage or one flat tint of it when no part of the drawing may paint there; anything else (a curve, an arc, a stroke, a transform, a fade, paper or another drawing behind) is skipped. A word in one of the theme's meaning tones is never a fault: it is a warning for the author's review, kept with the version and never sent to the model.
3. **Richer looks for the parts we have:**
   - card surfaces (shadow, soft glow, outline);
   - a number without its card;
   - text with weight, several lines and its own colour;
   - lines with their own colour and width.
4. **Picture checks for the model,** in the same loop: text too small, large empty parts of the frame, an element whose size jumps between neighbouring pictures, and more words on screen than can be read in the time.
5. **A judge model** looks at the drawn stills before the author does. It is a vision model with a rubric taken from the author's marks.

## Options considered

| Option | Verdict |
|---|---|
| More layouts and verbs for the spec | Each new picture needs new code, and the gallery shows the spec's limit is its narrow vocabulary. Kept for *Calm* only |
| SVG markup from the model, drawn with `dangerouslySetInnerHTML` | No: scripts, links and styles can hide in markup, and a sanitiser is one more thing to trust |
| SVG markup, parsed into the tree on load | Possible later as a convenience; models write the JSON tree well, so not needed now |
| **JSON tree of SVG nodes with an allow-list** | **Chosen:** safe by construction, checked by Zod, rendered by React, easy to animate part by part |
| Raster images made by an image model | Later, maybe: not editable, slow, costly, and the letters often come out wrong |

## Consequences

- A story can show things that are not cards: shelves, charts, scenes, diagrams with their own shapes.
- Projects get larger. A drawing is typically 1k to 5k characters, so a model answer is 10k to 40k characters.
- The engine can't place, measure or check inside a drawing. Lint sees only its box, and the judge sees the picture.
- The checks and the judge stand in for the safety a layout catalogue gave.
- `kinds.ts` gets one entry, `drawing`. Its face is in `apps/story/src/components/DrawingFace.tsx`, and the tree's schema is in `packages/story-core/src/drawing.ts`.
