# ADR-026: Freestyle, and corrections that send changes only

**Date:** 2026-12-28
**Status:** Accepted
**Deciders:** Product Owner

Module doc: [Storyboard studio](../product-modules/story/storyboard-studio.md). Trial: [Freestyle](../product-modules/story/test-plans/freestyle-trial.md).

## Context

The styles of the studio change the look, but all share one guide. That guide starts from areas (header, main, footer) and shows them in its examples. All 241 pictures stored by the studio used areas and none used a camera, in every style, so results looked like slides.

A run also often cost two or three answers. Of 20 first storyboards 16 needed a correction. Each correction was a whole new answer, some for small mistakes of form or for an empty band in a picture. The texts of the faults were not saved, so nobody could see what a correction was for.

## Decision

**Freestyle**

1. **Freestyle is a fifth style**, chosen on *Brief* like the others. The one limit on the look: no cartoon-like drawings, unless the author asks for them.
2. **It changes the guide, not only the style text.** `mixed/v3/freestyle/` is laid over the guide of key frames and of animated drafts: another start ("one world and a camera, not slides"), another worked example (free pictures, a camera) and other rules for what is good. Areas, panels and helpers stay in the guide as tools. The other styles keep their guide.
3. **The model writes a shot plan first** (`plan`, at the top of its answer). Code does not read it.
4. **The checks are the same** as for the other styles.

**Corrections**

5. **A correction sends only what changes.** It is laid over the last answer, as an update is (ADR-013). A whole new answer is still taken when it does better.
6. **Code puts small mistakes of form right** before the check (`free/mend.ts`): track sizes, names of drawing colours, attribute names, renamed icons, `via` as plain names, a missing `opacity`.
7. **An empty band is advice.** It goes to the model along with other faults, and never costs an answer of its own.
8. **The faults of every answer are kept with the version** and shown in *Review*.

## Consequences

- In the trial a correction took 3 to 17 seconds instead of about 100.
- A version can have an empty band that nobody corrected. *Review* lists it under the things to check.
- Freestyle has guide texts of its own to maintain. A section renamed in the core guide makes the overlay fail in the tests.
- How often the picture changes still follows the speech segments: the engine moves between beats, not during one. Shorter lines in the script give more motion.
