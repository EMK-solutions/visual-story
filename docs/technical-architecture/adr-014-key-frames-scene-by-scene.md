# ADR-014: Key frames scene by scene

**Date:** 2026-12-22
**Status:** Accepted
**Deciders:** Product Owner

Module docs: [Storyboard studio](../product-modules/story/storyboard-studio.md), [Storyboard review](../product-modules/story/storyboard-review.md). Plan: [studio steps and creation scene by scene](../product-modules/story/plans/studio-steps/master-plan.md) (phases P5 and P6 build this; P7 tries it).

## Context

*Create storyboard* always makes the whole storyboard ([ADR-010](./adr-010-key-frames-first.md)). Authors often write a few scenes first and add more later. Today a new or changed scene means paying for every scene again, and every frame can change. Approvals and notes do not carry over to the new version.

An update cannot help. It keeps the words of its base version, so it is refused when the script of any scene has changed ([ADR-013](./adr-013-updates-answer-with-changes.md) sends the changed entries only, for notes). The colours and the font of a storyboard can also only change through a new run.

## Options considered

| Option | For | Against |
|---|---|---|
| **A. Make the whole storyboard again**, ask to keep the rest | No new code | Slow, costs the full price, kept scenes change |
| **B. New scenes merged into the kept storyboard** | Pays for new scenes only; the checks prove that kept frames did not change; long stories can grow | Numbers of segments must be shifted; joints need care |
| **C. One storyboard per scene**, joined by code | Simplest runs | Scenes would share no key visuals and drift apart in look |

## Decision

Option B.

1. **A version knows its scenes.** The version record gets a new field, `scenes`. For each scene in the version it holds the document's scene id, the title, words and description it was made from, and the scene id in the answer. Versions stored before have no such field. It is worked out from their stored script and scene notes, matched to the document by words.
2. **The state of a scene** is worked out, never stored:

   | State | When |
   |---|---|
   | *No words yet* | Nothing to speak; cannot be ticked |
   | *No key frames yet* | Not in the current storyboard version |
   | *Script changed* | Its words or description differ from the version's (a new title alone does not count) |
   | *Needs review* / *All approved* | From the approvals of its frames |

3. **What a run does.** Ticked scenes are made new from the script as it is now. All other scenes with key frames are kept as they are, with the words they were made from. Scenes with no key frames that are not ticked are left out, as are scenes deleted from the script. The order is that of the script. The base is the storyboard version shown in Review, or the newest one when an animated draft is shown.
4. **How.** Code takes the ticked and deleted scenes out of the base answer. It gives the speech segments of the kept scenes their new numbers (`s1`, `s2` are positions, so they shift). The model gets the script, this reduced storyboard and the scenes to make, with the key visuals to reuse. It answers with new and changed entries only. The rest is the update path of [ADR-013](./adr-013-updates-answer-with-changes.md): `mergeUpdateAnswer`, all checks on the merged storyboard, `fixedFrameFaults` for kept frames, and a retry that asks for all changes again.
5. **At the joints.** The hint into the first kept frame after a new scene may change (hints are free in fixed frames today). Code removes ids from its `keeps` that are no longer seen before it.
6. **Notes and approvals** of kept frames are copied to the new version, open notes too. Those of a scene made again stay with the old version, and the page says so before the run. Ticking a scene with approved frames gives a warning.
7. **The first run** with only some scenes ticked is an ordinary create of those scenes. The model gets the titles of the others for context.
8. **Updates with notes** take the words from the version's scenes instead of the document. So notes on scene 1 can be carried out while scene 2 has a changed script. Today that is refused.
9. **One place for paid runs of scenes.** *Create this scene*, *Create again* and "3 scenes need key frames" in Review open Create with those scenes ticked. *Update storyboard* stays in Review.

### Look changed after key frames exist

Colours and font are applied by code, so the next run gives them to the whole new version.

**Apply new look** does it without a run. It makes a new version of the current storyboard in the chosen colours and font, with no model call and no cost: the same answer, assembled and themed again, with all notes and approvals copied. A new font changes text widths, so faults found when assembling again are shown with the version. When the model chose the colours and the base has a palette, that palette is kept.

Style and pace only affect new scenes. Create says so when they changed, and *All scenes* can be ticked.

### Settled in P5

1. A version has one of five modes: `storyboard`, `animated`, `update`, `scenes`, `look`. The last three name their base in `basedOn`; `scenes` also says in `kept` which scenes and key frames it took over.
2. New hints for kept key frames come in a field of their own, `hints`. Code writes a hint the model leaves out.
3. Kept key frames are held to the base as it was assembled, not to the reduced storyboard. Kept scenes and fixed key visuals are restored by code.
4. Areas, pins and panel types that a kept key frame took over from a scene that goes are written into it at the joint.
5. With *Let the model choose*, a run that keeps scenes stays in the theme the base was drawn in, and so does an update. A run of scenes keeps the base's palette in its answer.
6. A kept scene that cannot stay exactly is refused before the model is asked, with the scene to tick.
7. Faults the kept key frames already had are counted in the version and never sent to the model.
8. Notes and approvals of what was kept are copied to the new version with new note ids, in the save queue. The base keeps its own. An approval is copied only when the key frame looks as in the stored project.
9. The request field is `sceneIds`, as `scenes` has another meaning in the route.
10. A new look is **the stored project drawn in the new theme and font**, not assembled again. When the colours change, it is refused for a version without a guide record; the font of such a version can change.

### Settled in P6

1. A save names the newest version the page knows (`knownVersionId`). The server keeps the stored notes and approvals of later versions. Without this, a page reopened during a run deleted the copies with its next autosave.
2. **Nearby frames** (product owner, 2026-12-22): approved and other fixed frames never change, also next to a changed one. The transition adapts, and in an update the model gives its reason in `notApplied`. There are no jump warnings and no extra buttons.

## Consequences

- The version schema gains an optional `scenes`, so stored versions still read. Every new version writes it.
- story-core gains `key-frames/scene-run.ts`: take scenes out of an answer, shift its segment ids, clean `keeps`. `apps/story` gains the request and the run for new scenes, and `scenes: [ids]` on the route for mode `key-frames`.
- One answer holds 16,000 tokens. The page advises fewer scenes above about 20 ticked segments. A storyboard can grow beyond one answer, scene by scene.
- The mode of a version made this way, whether it carries `basedOn`, and the record of *Apply new look* are settled in the plan of phase P5. Earlier notes must still be found through `basedOn`.
- Risks. A new scene can change a kept one through a shared element or a header taken over from an earlier frame; the fixed-input check finds it and the model corrects it, as for updates. New scenes may not look like the old ones; the kept storyboard and its key visuals go along, and the trial (P7) looks for it. An old version can be matched to the wrong scene; when unsure, the scene counts as *Script changed*, which loses nothing.

## Results

Trial of 2026-12-22 (GPT-6.2 Sol): six runs, all kept, no kept frame changed, no fault left, USD 0.265. A base in the model's own colours was not tried. The product owner's own look at the new scenes is still open. Report: [trial](../product-modules/story/test-plans/studio-steps-trial.md).
