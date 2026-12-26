# ADR-017: One look for all variants

**Date:** 2026-12-24
**Status:** Accepted
**Deciders:** Product Owner

Module doc: [Variants of a story](../product-modules/story/story-variants.md). Changes point 1 of [ADR-016](./adr-016-story-variants.md).

## Context

Each variant had a copy of the look (style, pace, colours, font). Most variants differ only in their format, so colours changed in the wide story stayed old in the tall one, and nothing said so.

## Options considered

| Option | For | Against |
|---|---|---|
| **A. One shared look, and an own one where wanted** | One source, so shared looks cannot drift apart. "Same look" is a fact, not a comparison | The stored format changes |
| B. Copies, and a mark when they are equal | No new format | A change must be made in every variant; equal by chance looks the same as meant to be equal |
| C. Copies, and a button *Apply to all variants* | Little work | Easy to forget; the author keeps the looks in step by hand |
| D. An own value for each single field (colours shared, font own) | Finest choice | Hard to say in one line what a variant shares |

## Decision

Option A.

1. **The storyboard holds the look; a variant may hold a whole one of its own.** Without it, it uses the shared one. Format and model stay own to each variant.
2. **`editionDoc` still gives complete settings**, so runs, estimates, scene states and Review do not know the difference.
3. **An own look starts as the shared one, and going back drops it.** The page asks first when the two differ.
4. **A save says which kind of look the page had** (`hasOwnLook`). When the variant has the other kind by now, the look is left out of that save. So an autosave that was under way cannot write an own look over the shared one.
5. **Nothing is drawn again by itself.** Key frames made in another look are marked; the author applies the look or starts a run.

## Consequences

- Stored form: schema 3. A document of schema 2 is read with the look most active variants have as the shared one (a tie: that of the first), and any other as an own look, so no variant changes. The file before is kept once as `storyboard.schema2.json`, as `storyboard.schema1.json` was.
- An older version of the app cannot read a storyboard of schema 3.
- When a variant is made with the shared look and no active one uses it, the look of the variant it is made from becomes the shared one. Archived variants keep the one before as their own.
- With *Let the model choose*, variants share the choice, not the colours: each run picks them.
- Two pages open on one storyboard: the last save of the shared look wins, as for the script.
