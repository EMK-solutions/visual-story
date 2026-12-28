# ADR-016: Variants of a story

**Date:** 2026-12-23
**Status:** Accepted
**Deciders:** Product Owner

Module doc: [Variants of a story](../product-modules/story/story-variants.md). Plan: [story variants](../product-modules/story/plans/story-variants/master-plan.md).

> Changed by [ADR-017](./adr-017-one-look-for-all-variants.md): the look (style, pace, colours, font) is shared too, unless a variant has its own. This changes point 1 of the decision; the stored form is schema 3.

> Changed by [ADR-025](./adr-025-two-kinds-of-variants.md): a variant is the same content in another format, whose runs get the key frames of its source, or new visuals from the script alone. Versions are shown by their number in the variant.

## Context

Authors want several visualisations of one script: horizontal and vertical, or several looks in the same shape. Translations come later.

A storyboard document had one script, one set of settings and one line of versions. Another shape marked every scene as changed. A second storyboard had its own copy of the script, and the two drifted apart.

## Options considered

| Option | For | Against |
|---|---|---|
| **A. Variants inside the storyboard** | One script. Changed scenes are found per variant by code that exists | The stored format changes |
| B. A *Duplicate storyboard* button | Very little work | The scripts drift apart, which is the problem to solve |
| C. A separate script document that storyboards link to | Clean for many languages | Two documents to load, save and keep in step; more than is needed now |
| D. Shape and style as fields of a version | No new level | One version line mixes shapes; settings, scene states and "current" have no clear owner |

## Decision

Option A.

1. **A storyboard holds one script and one or more variants.** Shared: the name, the goal, and the scenes with title, speech and what the picture shows. Own to a variant: its name, its settings without the goal, the layouts of single scenes, its versions, the current one, notes and approvals.
2. **The studio says *Variant*, the code says `edition`**, because `variant` already means the look of an element (ADR-011).
3. **One variant is read in the shape the document had before** (`editionDoc` gives a `StoryboardDoc`). Runs, estimates, scene states, review and comparison work on it unchanged. Only the store, the routes and the parts of the studio that deal with variants know the stored form (`StoredStoryboard`, schema 2).
4. **Only `editionDoc` decides which words a variant has.** No other code reads the scenes of the stored form for a run.
5. **Version ids are unique in the whole storyboard**, so file names, notes, approvals and `basedOn` need no variant. `basedOn` never crosses variants. A copied version has the mode `copy` and names its source in `copiedFrom`.
6. **Variants are archived, not deleted.** No id and no file is used again, also after all versions of a variant are deleted (*Delete all versions*, 2026-12-25): `lastVersion` keeps the highest number given, and a `copiedFrom` may name a deleted version.
7. **Each variant is generated for itself.** A picture is made for its shape (ADR-015), so 9:16 is not converted from 16:9.

## Languages later

Not built, and no unused fields are added for it.

| What it needs | Where it goes | Why it fits |
|---|---|---|
| Translated title, speech and description | `translations: { de: { scenes: { <scene id>: … } } }` beside `scenes` | An optional field; scene ids are the link |
| A German vertical variant | `language?: 'de'` on the edition; omitted: the script's own language | Only the combinations somebody wants exist |
| Which scenes are out of date in German | Nothing new | A version stores the words it was made from, and `editionDoc` would hand out the German words |
| A translation that is older than its original | A record of the source words beside each translated scene | Independent of variants |
| Same pictures, translated words | A version made from another variant's version, as `copiedFrom` prepares | Longer words need a new text fit, so this needs its own plan |
| Voice | The script and its language, not the variant | Horizontal and vertical share one recording; each version has its own timing |

## Consequences

- A document from before variants reads as one variant, `e1`, named *Original*. It is written in the new form at its next change; before that the old file is copied to `storyboard.schema1.json`. No version file changes.
- Scene ids carry more weight: the layouts of every variant hang on them. A pasted script therefore keeps the id of a scene by its words, then its title, then its place.
- A request without a variant is for a storyboard with one. With several, archived ones included, the server answers 400 instead of guessing: a page that is open while variants come and go must not write into another one. A run is kept in the variant it was planned from.
- Two pages open on one storyboard: the last save of the script wins, as before.
- Alternatives of a single key frame are another mechanism: they belong to a version, not to a variant.
