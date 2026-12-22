# ADR-010: Key frames first

**Date:** 2026-12-19
**Status:** Proposed
**Deciders:** Product Owner

Module doc: [Storyboard studio](../product-modules/story/storyboard-studio.md). Plan: [storyboard studio](../product-modules/story/plans/storyboard-studio/master-plan.md).

## Context

A story is drafted in one model call: the answer holds every element, every picture (key and interim), every move and the scenes (spec v3, [ADR-008](./adr-008-frame-areas.md); spec v2 in the Script lab). One pass is quick when the draft is close. When the direction is wrong, every note sends the whole story back, and each round costs as much as the first.

The business-set plan (`plans/mixed-mode/business-set-plan.md` §3) advised a pass the author approves before motion is made. Two more needs point the same way:

- **Consistency.** A thing that recurs ("the warehouse") is often drawn anew in each picture. Nothing in an answer says that two elements are the same thing.
- **Steering.** An author can judge a still in seconds and a motion only by playing it. Notes on stills are cheaper to give and to apply.

## Options considered

| Option | For | Against |
|---|---|---|
| **A. One pass only** (today), revise the whole story by notes | One call; works when the draft is close | Every round costs a full draft; a wrong direction is found late; nothing locks good frames |
| **B. Key frames first**: an answer with the key pictures, the elements that recur and a hint for each move; motion later, with the key frames as fixed input | Cheap first round; frames can be approved and locked; the hints are a plan the author reads; code can play the frames roughly | Two or more calls for a finished story; a second format to check |
| **C. Directions first**: two or three looks, one hero frame each, then B | Steers the look before any frame | Adds a round before the storyboard; worth it only when the look is the open question |
| **D. Rough motion only**: code animates the key frames and nothing else | No second model call | Code-made motion is plain; the moves that carry meaning (a tile opens into its parts) need the model |

## Decision

Option B, with D as its preview. C stays in the roadmap.

1. **The storyboard answer** is a spec v3 answer restricted to key pictures, plus two fields:
   - `keyVisuals`: `[{ id, name, role, elementId }]`. A key visual is an ordinary element of the story, named and given a role. It must appear in at least two key frames.
   - a **hint** on every key picture after the first: `{ moves, text, keeps }`. `moves` holds one to three words of a small vocabulary (`cut`, `fade`, `move`, `build`, `zoom-in`, `zoom-out`, `pan`, `count`, `morph`, `replace`) that together say the move, each once: `cut` stands alone, at most one camera word (`zoom-in`, `zoom-out`, `pan`), `fade` only with a camera word (product owner, 2026-12-19: a hint is not limited to one word, so `["move", "count"]` says that a parcel goes on while a share counts); `text` one sentence; `keeps` the ids that stay, which must be in both pictures.
   No `transitions`, no interim pictures. Beats, speech segments and scenes are as in spec v3: every segment once, in order.
2. **Checks by code** refuse an answer with a scene without key frames, a segment missing or out of order, a frame without a hint, a key visual in fewer than two frames, or a `keeps` id missing from either frame; the still checks of spec v3 apply to every key frame. The model gets the faults and tries again, at most three answers, as in `v3-agent`.
3. **Rough motion by code.** Assembly makes a playable project: one transition per hint, made from the words of its `moves` (what stays moves, what is new fades in, what leaves fades out, `build` brings the new things one after another, a `zoom-in`, `zoom-out` or `pan` moves the camera, `count` counts); a move of several words lasts as long as its longest word. Area pictures keep the moves the engine already derives from roles.
4. **Fixed input.** An update sends the storyboard with the approved frames and the key visuals no note names as fixed. Code compares the answer with them (same ids, same boxes in those frames) and refuses one that changes them. The later animation pass gets the same fixed input and may only add interim pictures, transitions and timing. [ADR-013](./adr-013-updates-answer-with-changes.md) changes what an update answers with, the changed entries only; the checks stay. [ADR-014](./adr-014-key-frames-scene-by-scene.md) (Proposed) makes a storyboard scene by scene and keeps the other key frames as fixed input.

   *Built in SB P5* (`key-frames/compare.ts`, `key-frames/update.ts`; product owner, 2026-12-19: strict). **What may change:** a key frame with a note on it, on its scene, on a key visual seen in it, or any frame when there is a story note; every other key frame is fixed, and an approved key frame is always fixed. A key visual is fixed unless a key-visual note names it. **"The same"** for a fixed frame: still a key frame with the same id and segments; the same elements seen (opacity above 0.01); each seen element's state within 0.5 design px for its box (0.0005 for an attached child's fractions) and 0.001 for other numbers; its element record (content, tone, look, fit, parent; not `focusSnapshotId`, and not `anchor`, which code derives from the camera moves of the whole storyboard; it lifts an element above the world, so leaving it out is a known leak) equal, together with the drawing of every `custom:` icon it uses (`assets.icons`) and, when the theme is the model's (*Let the model choose*), the palette colours of the tones it uses (named, or its kind's default when it names none); the same camera within 0.5 px. Elements the engine numbers in order of first appearance (an area's backdrop by look, `<area>--area-2`; a text's wording, `<id>--text-2`) are matched by their base id and record, so a renumbering caused by another frame is never a difference. Its hint and its title may change. So "same ids, same boxes" also covers the element records, the model's own icons and palette, and the segments, because a text, an icon or a colour can change inside the same box (review rounds 1 and 2). The order of the elements in `story.elements`, which breaks ties of depth on the stage, is not compared: the engine puts its own elements in order of first appearance, so a change in another frame would move them. Because the player colours an element without a tone by that position, a storyboard's assembly gives every coloured element (light panels and list rows included) a tone (its parent's when nested, else `primary`; rounds 3 and 4), so its colour never depends on the list. With the theme by model the `tone:<role>` colours of a drawing count as its tones. A number's width and decimals are shared across the story (`decimals: 0` is compared as none): the request says so, and a fault on a number the model wrote as before says the engine changed it because of another frame and quotes the base's `width` and `decimals` to set (only `decimals`, and else list the note in `notApplied`, when the engine gave it no width). The request says that the own icons and the palette are shared by every key frame. The base side is the base version's answer **assembled again** with the run's segments and font, so an engine change between versions is never blamed on the model. **On a fault:** the faults go back to the model in the same chat (at most three answers); code never puts a fixed frame back, because an element's record is shared by every frame and a pasted frame could contradict the changed ones. An answer that still breaks the fixed input after three answers is **not kept**, and neither is an answer that changed nothing (a new hint or title counts as a change, except in a fixed frame): when it lists every note in `notApplied`, the run stops at once, keeps no version (not even an earlier round's) and shows each note with the model's reason (product owner, 2026-12-19); else it is sent back. Notes the model could not carry out come back in `notApplied` (`{ note, partly, reason }`), as in spec v2; a note it neither carried out nor listed is sent back as a fault, and when the kept answer still ignores it, it is kept as not applied with the reason `Not carried out, and the model gave no reason.`
5. **One-pass stays.** *Create animated draft* is option A in spec v3, with the same settings.

## Consequences

- story-core gains `key-frames/` (answer type and schema, checks, assembly) and a fixed-input check; `apps/story` gains a key-frames guide made from the v3 guide and a route with the two modes and an update mode.
- spec v3 gets a revise path for the first time; spec v2's `revise-spec.ts` is the model for its request and for `notApplied`.
- A storyboard is a document of its own (settings, scenes, versions, notes) kept as files, not a project: projects are made from its versions.
- The animation pass (next plan) is constrained by data, not by prose: its faults are checked against the fixed key frames.
- Cost and time of both modes are measured in a test round before the studio becomes the default way to start.
- **Round 1 (2026-12-19)**, [report](../product-modules/story/test-plans/storyboard-studio-round1.md): a storyboard cost **1.14 times** an animated draft of the same words (3 complete stories of 6; R2 failed) and a *Create storyboard* run took a median of **182 s** (R3 failed); updates were kept with the frame note applied in **4 of 4**, with no fixed-frame fault. R1, R4 to R6 have no formal verdict (only 3 complete stories). The cost premise of this decision ("cheap before expensive") is refuted for now, pending the follow-up on the roadmap (*Make storyboards cheaper and faster*, measured in round 2); the status stays Proposed.
