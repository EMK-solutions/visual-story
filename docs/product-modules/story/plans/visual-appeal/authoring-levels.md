# Do the verbs limit the model? Authoring levels

> **Status:** `ToDo` (analysis and proposal, 2026-12-15). The decision follows the experiment in [gallery phase G1](../pattern-gallery/master-plan.md); it then gets an ADR.

## Short answer

**Yes.** Each layer the model writes through can say less than the one below it. The gold warehouse needed the engine directly. But the layers also protect a lot: the words, the timing with the voice, readable sizes, and no overlaps.

So the right answer is not "verbs or free" but **several levels, chosen per scene**. The free level is the new one, and the gallery will show whether models can use it well.

## What each layer can say today

| Level | The model writes | It can say | It can't say |
|---|---|---|---|
| **1. Spec** (`storyboard-spec`) | Key pictures as layouts: 13 layouts, 10 looks, 4 sizes | Rows, grids, rings, steps, timelines, compare; a zoom, move on, back; spotlight; count up from 0 | 15 of the 19 verbs; free places; a number that changes; a card that opens; entrances and speed; maps |
| **2. Story script** (`verbs/`) | Steps with verbs: 12 of the 19 verbs are offered to a model | Growth, reshape, explain, focus, decompose, count, connect, regroup; entrances, exits, speed, curves | Free places; amounts as units; one thing turning into another; a route through a place. `place`, `back` and the map verbs are not offered to a model |
| **3. Project** (the engine) | Every element's box in every picture, the camera, the timing of each move | Everything the gold version does, and custom icons as stroked SVG paths | Filled or multi-colour drawings; photos other than in maps; an element's colour changing over time |

The spec compiler writes only 4 verbs: `place`, `zoom`, `travel` and `back`.

## What the layers buy

| The layer gives | How | What it means without it |
|---|---|---|
| The words never change, and each picture keeps its speech segments | Code keeps the segments; the model names them by number | The model could drop or reword a sentence; the voice would no longer match |
| Text fits and is readable | Layouts are measured, with minimum sizes | Text that is cut off or too small |
| No overlaps, nothing cut off by the frame | Layouts place things; lint checks | A model is poor at coordinates; it needs a check and a second try |
| A short answer | A 40 s spec is a few thousand characters | The gold version as a project is **100 KB: 143 elements and 1,026 boxes**. A model would need minutes and many output tokens |
| Small revisions | "Make the second picture a timeline" changes a few lines | A change moves many boxes in many pictures |

## Is the free level only for some styles?

Roughly, yes:

| Motion style | Enough with |
|---|---|
| **Calm** | Level 1, once its pictures [look better](./to-fix.md) |
| **Guided** | Level 2, or level 1 once it can say a changing number and an opening card |
| **Cinematic** | Level 3 today: units, things that turn into others, routes, a world the camera travels through |

A Calm story may still need one special picture, for example a diagram of the customer's own process. So the level is best chosen **per scene**, not per story.

## Proposal: three levels, chosen per scene

1. **Who chooses:** the model proposes a level for each scene, with a reason, and code accepts it only where it is needed. The author can override it later.
2. **A free scene keeps the script's segments.** Code fixes which segment belongs to which picture, as it does today. So the voice, captions and revision tools keep working.
3. **A loop of checks, as I used it for the gold version:**
   1. The model writes the scene.
   2. Code checks it for overlaps, cut-offs, readable sizes, crossings in moves, words that changed, and long silences.
   3. The model gets the faults back and fixes them, for up to two rounds.
   4. Later, a vision model may also look at the stills.
4. **The format of a free scene is open, and decided after G1.** Three options:
   - **The project format itself.** Fine for small scenes; too large for a gold-sized one.
   - **A compact free-scene format with helpers** ("10 × 9 grid of this icon", "a path through these points", "the same as picture 3, but…"), turned into a project by code. **My preference.**
   - **Code that the model writes and we run.** It is short and strong; I wrote the gold version this way. But running a model's code on our server is a security risk, so **not without a sandbox**.
5. **Drawings:**
   - **Today:** custom icons are stroked SVG paths. Models draw simple icons fairly well, so a free scene may bring its own (`assets.icons`).
   - **Not yet:** filled, coloured illustrations would need an engine change and cleaning of the SVG (no scripts, a size limit). Models are much weaker at them. I'd measure the icons first.

## How we find out: the gallery

Gallery phase G1 gives four of its patterns a variant **D: free, written by a model** at level 3, beside:
- **A:** Sol's draft through the spec;
- **B:** my best through the spec or a script;
- **C:** my free version.

For each we measure the faults before and after the fix loop, the answer's size, time and cost, and the author's mark. If D gets near C on the author's marks, we build level 3 (an ADR, then a plan). If it doesn't, we bring the strong free patterns into level 2 as new verbs, one at a time.
