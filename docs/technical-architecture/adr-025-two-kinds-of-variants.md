# ADR-025: Two kinds of variants

**Date:** 2026-12-27
**Status:** Accepted
**Deciders:** Product Owner

Module doc: [Variants of a story](../product-modules/story/story-variants.md). Builds on [ADR-016](./adr-016-story-variants.md) and [ADR-017](./adr-017-one-look-for-all-variants.md).

## Context

*New variant* asked for a shape, a start (empty or a copy of the key frames) and a look. In the same shape it proposed the copy. An author who wanted other pictures got a copy without noticing it:

- After a run for one of two scenes the variant showed both: the second was the copied one, in the old style.
- The model saw the copied scene and was asked for the same look, so the new scene looked like the old variant.
- The variant started at `v3`, because version ids count over the whole storyboard.

A tall variant had the opposite problem: it always started from the script alone, although the author wanted the same content on a phone.

## Decision

1. **The author chooses one of two kinds.**

   | | Same content, another format | New visuals |
   |---|---|---|
   | For | The other screen: 9:16 from 16:9, or back | Other pictures for the same script |
   | The model gets | The script, and the key frames of the source variant | The script only. **Nothing of another variant** |
   | Look | That of the source | An own one, which starts as today's and is changed on *Brief* |
   | Starts | Without key frames | Without key frames |

2. **`adaptedFrom` on a variant names its source.** It is optional; without it a variant is made from the script alone. No kind is stored beside it.
3. **The key frames of the source are read at each run**, in their current version, and cut to the scenes that are made. They stand at the end of the request as a reference: keep the key frames, their order, things, texts and tones; lay them out anew for the frame. They are never the base of the run, so nothing of them is held fixed and every picture is checked for its own shape. *Update* does not send them.
4. **Pictures are not converted by code.** ADR-016, point 7, still holds: areas, sizes and line breaks belong to a shape.
5. **A variant counts its versions from v1.** Ids stay unique in the storyboard (ADR-016, point 5), since files, notes and `basedOn` hang on them. They are not shown.
6. **The studio no longer offers the copy.** The server still makes one (`start: 'copy'`), and variants made that way work as before.

## Consequences

- An adapted request is longer than one from the script alone; the estimate counts it.
- When the script has changed since, the scene says so in the request, and its key frames go along without their segments.
- When the source has no key frames any more, the variant is made from the script alone, and *Create* says so.
- A run for some scenes can leave the others in an older style. *Create* now warns and names them. The way back ends at a copy, whose source is in another variant.

## Later: alternatives of one scene

Wanted by the product owner, not built: the model makes several alternatives of the same scene and the author chooses one. It helps most at the start, for the first one or two scenes.

It is not a third kind of variant. An alternative belongs to a version and replaces one scene in it, and the scenes after it follow the one chosen. No field is added for it now. What exists already fits: a run makes single scenes and keeps the rest, `adapted-story.ts` cuts an answer to single scenes, and *Compare* shows scenes side by side. See the [sketch](../product-modules/story/plans/story-variants/master-plan.md#alternatives-of-one-scene).
