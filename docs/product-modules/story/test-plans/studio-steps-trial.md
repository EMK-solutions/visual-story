# Trial: key frames scene by scene

Status: `Done` (SS P7, 2026-12-22). Plan: [studio steps](../plans/studio-steps/master-plan.md), decision: [ADR-014](../../../technical-architecture/adr-014-key-frames-scene-by-scene.md).

## Result

**All runs kept, no kept frame changed, no fault left.** Six runs on a real model. Total USD 0.265 of the 1.50 allowed. No second wording round was needed. By eye (lead), new scenes look like the same story: same header, warehouse, panels, row of steps. **The product owner's own look is still open.**

## Setup

GPT-6.2 Sol (`gpt-6.2-sol`), the real route, on copies of the stored storyboards `weekly-warehouse-status` (from an empty copy, Daylight) and `hiring-steps` (v3, Midnight); 2026-12-22. Raw results are git-ignored.

## Runs

| Case | Base | Answers | Seconds | Cost, USD | Result |
|---|---|---|---|---|---|
| a1: only scene 1 of 3 | none | 1 | 47 | 0.0645 | 3 frames |
| a2: the other two scenes | a1, all frames approved | 2 (first: a text too small) | 56 | 0.0555 | 3 new frames, 3 kept |
| b: new scene between two approved ones | a2, all approved | 1 | 24 | 0.0303 | 2 new, 6 kept, in script order |
| c: words of scene 2 changed, made again | a2, all approved | 2 (first: two texts too small) | 38 | 0.0433 | 2 new, 4 kept; the second exception of the new words is in the picture |
| d: a note on frame 1.1 while the script of scene 2 has changed | a2, others approved | 1 | 8 | 0.0144 | update kept, note applied, 5 fixed frames unchanged, scene 2 still marked *Script changed* |
| e: new scene between two approved ones, where a row of five steps stands in every frame | `hiring-steps` v3 | 1 | 24 | 0.0569 | 2 new, 7 kept; the new frames keep the row of steps in its place |

For comparison: the stored v1 of the warehouse storyboard, all scenes in one run, took 166 s and USD 0.245. It was priced with the old price of cached input, so the costs do not compare directly.

## Kept frames

- Compared in code (boxes, contents, camera, theme of the stored projects): no difference in any run.
- Approvals of all kept frames carried over.

## Browser check of the pages

Done by the lead for [P6](../plans/studio-steps/P6-scene-pages.md), at 1440 × 900 and 880 × 800:

- Seen: ticks and states; dashed places with *Esc* and focus; the yellow bar and *Show the change*; *Apply new look* (Midnight to Daylight, approvals kept, own ticks kept); *Compare* with the line of colours.
- Not checked in a browser: reopening a page during a run (covered by tests), the update menu on a slow network, *Restore*, playing across a changed scene, a pass with the keyboard alone.

## Not tried

- A base in the model's own colours.
- An update in a preset look on such a base (the palette question in the risks of [P6](../plans/studio-steps/P6-scene-pages.md#risks-and-edge-cases)).
- Storyboards longer than 9 frames.
- Other models.
