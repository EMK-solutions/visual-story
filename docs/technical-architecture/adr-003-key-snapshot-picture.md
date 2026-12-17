# ADR-003: Key snapshot as a picture: regions, layouts, derived motion

**Date:** 2026-12-11
**Status:** Accepted. [ADR-008](./adr-008-frame-areas.md) (Proposed) would replace its regions and layout catalogue; derived motion stays
**Deciders:** Product Owner

## Context

The storyboard spec (KS3–KS6) lets a model pick one of 10 patterns per key snapshot. Code places and animates the elements from the pattern. That split works: in [KS6 round 1](../product-modules/story/test-plans/ks6-openai-round1.md), the drafts compile, mostly on the first try.

The same round shows where the spec stops. Most failures are not the model's. The spec cannot say what people ask for:

- a title on or off, or a title kept larger than its items;
- three or more columns, or column widths such as 20% and 80%;
- a position on the frame ("top-left", quadrants);
- arrows between steps, big numbers, a caption under a name.

Elements from an earlier picture also stay on screen and overlap the next one. In c02, the scene 1 icons overlap the scene 2 org chart by up to 71%, and the spec still compiles "ok".

The root cause is that each pattern bundles three decisions into one name:

1. **where** things go (the layout);
2. **how we get there** from the previous picture (camera, what stays, what leaves);
3. **how it builds** (reveal, lines).

`rail-detail` is a camera move, an icon moved to a rail, a list on the right and a reveal. None of these parts can be used alone or combined with another pattern.

The engine already has the pieces. `measureLayout` (`layout.ts`) solves grid and flex stills with `fr` tracks. `explain` has ring, below and sides layouts. There are camera verbs (`zoom`, `travel`, `focus`), the stat, list, chip and card kinds, arrow connectors and elbow lines. The spec just does not expose them.

## Options considered

### A. More patterns

Add `process`, `timeline`, `org-chart`, `quadrants`, `funnel` and so on.

Quick to ship, one pattern at a time. But the names multiply, nothing combines, and every new request becomes a new pattern. A note such as "make the left column narrower" still has no field to change.

### B. The model writes boxes or a script

Let the model write element boxes or a story script, as the `story-agent` skill does.

Flexible: any picture is possible. But it breaks KS Direction 1 (code computes all geometry and motion). Drafts are less reliable, and a review note cannot target a field, because there are no fields.

### C. The picture, with derived motion (chosen)

A key snapshot describes the picture. Code works out the motion.

## Decision

Option C.

- **A key snapshot is the whole picture.** It has two regions, `title` and `body`. Each region is a layout with items. What it lists is on screen; what it does not list leaves.
- **Motion is derived** by comparing the picture with the previous one:
  - listed and already on screen → the element moves, and may change its look;
  - listed and new → it enters;
  - not listed → it leaves by default; `others: keep` keeps it in place, `others: dim` keeps it at low opacity.
- **The camera move is a separate atom, `via`:** `in place`, `zoom into X`, `move on`, `back`.
- **Reveal is unchanged.** One say line per new item when one by one, one line when together. Code derives the interim snapshots.
- **Sizes are percentages** (`widths`, `heights`), mapped to `fr` tracks. Positions are **named cells** (`at: Marketing top-left`).
- **Layout names describe geometry in plain words** (`center`, `row`, `columns`, `grid`, `sidebar`, `ring`, …). Each layout lists the brief words that map to it.
- **The spec compiles to a new engine verb, `place`.** It takes the regions, measures them into boxes and emits the moves, entrances and exits.
- **Old pattern names are dropped** (user decision, 2026-12-11; an earlier draft kept them as presets). `pattern:` is no longer read; the checker names the layout that replaces it. `zoom-into` and `rail-detail` went last, with `via` (KL3.4): both are gone.

The full grammar is in the [vocabulary](../product-modules/story/plans/key-snapshot-layouts/vocabulary.md). The phases are in the [key-snapshot layouts master plan](../product-modules/story/plans/key-snapshot-layouts/master-plan.md).

## Consequences

- Fields combine, and a review note can target one ("drop the title", "three columns", "make the left strip wider"). `notApplied` keeps reporting what the fields cannot do.
- Leftovers are fixed by default: unlisted elements leave, so c02's overlap cannot happen without `others: keep`.
- Committed specs are rewritten to v2. Spec text from earlier test runs can't be recompiled; the numbers in their reports and the scripts stored in the runs remain. The briefs can always be run again.
- An overlap lint runs in the generate → check loop, so a draft that overlaps no longer passes as "ok".
- The [storyboard spec guide](../product-modules/story/storyboard-spec-guide.md) and the pattern catalogue are rewritten around layouts, fields and brief words.
- The compiler gets more complex: it diffs pictures instead of running one fixed recipe per pattern.
- story-core still imports no deck types ([ADR-002](./adr-002-story-engine.md)).

## Out of scope

These stay on the roadmap (KL7):

- a footer region (it will use the same region mechanism);
- free placement by coordinates;
- nested title regions;
- a sidebar on the right;
- `via: back` with a new title;
- enter and exit styles, and pacing in the spec;
- bars, funnel, badges.
