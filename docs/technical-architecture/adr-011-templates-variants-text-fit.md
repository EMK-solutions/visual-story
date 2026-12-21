# ADR-011: Element templates, variants and text fit

**Date:** 2026-12-20
**Status:** Proposed
**Deciders:** Product Owner

Module docs: [Text and fonts](../product-modules/story/text-and-fonts.md), [Element library](../product-modules/story/element-library.md). Plan: [templates, text and building blocks](../product-modules/story/plans/templates-and-text/master-plan.md).

## Context

The first storyboard-update test (`sb-round-1-hiring-steps`, v1 to v3) showed four gaps in how a model controls text and repeated elements:

- **Copies forget their template.** `expandTemplates` (`free/templates.ts`) builds each copy and drops the link. So "Team session" shrinks on its own and the step cards end up with different font sizes.
- **Line spacing is fixed.** A style has one spacing (1.15 for box-scaled text, 1.35 for `body`); the model cannot ask for another.
- **Fit is one rule.** A label that does not fit shrinks alone (`shrunkLabels`, `areas/overflow.ts`). Nothing says that labels of one template part should share a size, or should never shrink.
- **A look cannot change per frame.** The model drew the "active step" border as a separate element on top of the card.

## Options considered

| Option | For | Against |
|---|---|---|
| **A. Prose only**: tell the model to give copies equal boxes and draw overlays | No engine change | Copies still shrink apart; overlays do not move with the card; spacing stays fixed |
| **B. Template link, `fit`, keyword `lineHeight`, variants** | The engine can share one size across copies; looks switch per frame like a CSS state; the model chooses from short lists | A new field on elements and texts; the guide grows |
| **C. Free number for `lineHeight`** | Most freedom | Models write odd values; the contrast with the style table is lost; every number needs a check |

## Decision

Option B.

1. **Copies keep their template.** After expansion, each copy and its children carry `template: { id, part? }`; the link is kept through assembly and stored stories.
2. **`fit` on a text:** `shrink` (each label on its own, today's rule), `same` (all copies of one template part in a snapshot take one size as seen, the smallest box height × share among them, each share measured with its own `lines`; never below 56 as seen, and a copy whose words need less keeps its own; changed from one share to one size after the TT test round), `none` (full size, cut with "…"). Labels of template copies default to `same`; other labels default to `shrink`, so stories without templates do not change.
3. **`lineHeight` on a text takes only the Tailwind `leading-*` keywords:** `none` 1, `tight` 1.25, `snug` 1.375, `normal` 1.5, `relaxed` 1.625, `loose` 2. No custom number. With no value, a style keeps its own spacing: a legacy rule that lives in the engine and the docs only, and is never told to the model. Editing it by hand in the inspector is a later plan.
4. **Variants.** A template or element names variants, each a set of overrides of `look` and `tone` only (border, fill, corners, shadow; not content, size or position). A snapshot picks one per element (`variants: { <element>: <name> }`); elements not named keep their base look. The engine stores the look in the snapshot state and moves between looks (colours mixed, widths and strengths interpolated).
5. **Building blocks are derived by code** from the answer and the project: templates and their copies, elements seen in two or more key frames, drawings and icons. The model's `keyVisuals` only give names and roles and an order; nothing depends on them.

Built-in transitions between template copies (a travelling border), and copies as clickable menu items in slide mode, build on variants and are in the [roadmap](../product-modules/story/roadmap.md), not decided here.

## Consequences

- story-core types and schema gain `Element.template`, `fit` and `lineHeight`, and the variant types (`ElementVariant`, `StateLook`). Elements do not store their variants: they are read from the answer while it is assembled, and only `ElementState.look`, written from the chosen variant, is stored (TT P5).
- `shrunkLabels` groups labels by template id and part within a snapshot; the measurers and `textFont` take the line height.
- The v3 and key-frames guides gain the new fields, so the guide's version hash changes. The guide says nothing about leaving `lineHeight` out.
- Stories with no templates and no `lineHeight` render as before; demos that use templates may need golden values updated.
- The Review step of the storyboard studio can show building blocks instead of crops of one frame.
