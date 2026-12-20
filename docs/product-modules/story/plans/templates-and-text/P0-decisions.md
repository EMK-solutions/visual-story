# P0 — Decisions and docs

Master plan: [master-plan.md](./master-plan.md) · Status: in progress

## Context

Records the decisions of the TT plan before any code: what a label is, `lineHeight` (keywords only), `fit`, the link between templates and copies, variants, building blocks, and the roadmap items. Later phases link here instead of repeating the rules. Docs only.

## Design

- ADR-011 `docs/technical-architecture/adr-011-templates-variants-text-fit.md`, status Proposed. Decisions:
  1. A copy of a template keeps `template: { id, part? }` after expansion.
  2. A text's `fit` is `shrink` | `same` | `none`; labels of template copies default to `same`, other labels to `shrink`.
  3. A text's `lineHeight` takes only the Tailwind `leading-*` keywords (`none` 1, `tight` 1.25, `snug` 1.375, `normal` 1.5, `relaxed` 1.625, `loose` 2). With no value, a style keeps its own spacing (legacy rule, engine only, never told to the model).
  4. Variants: named overrides of `look` and `tone` on a template or element, picked per snapshot.
  5. Building blocks are derived by code; the model's `keyVisuals` only give names and roles.
- Take the wording of each decision from the master plan's "Answers to the questions in the request".

## Steps

### [x] P0.1 Plan folder and ADR-011
- Files: `docs/product-modules/story/plans/templates-and-text/master-plan.md` (exists, commit it), this file; `docs/technical-architecture/adr-011-templates-variants-text-fit.md` (create); `docs/technical-architecture/architecture-decisions.md` (add the ADR line, same format as ADR-010)
- Docs: as above
- Acceptance: the ADR follows the format of `adr-010-key-frames-first.md`; links resolve.
- Parallel: no

### [ ] P0.2 Product docs and roadmap
- Files: `docs/product-modules/story/text-and-fonts.md`: a section *Labels* (definition, `lines`, shrink, several labels in a card), `lineHeight` (keywords table, legacy rule; status ToDo until P2), `fit` (ToDo until P3). `docs/product-modules/story/element-library.md`: templates (link to copies; ToDo P3) and variants (ToDo P5). `docs/product-modules/story/roadmap.md`: frame 1.1 centring (a row centred in its visible area, not the frame); labels that grow with their words; built-in transitions between template copies, based on variants (travelling border and other candidates, to be defined); template copies as clickable menu items in slide mode (builds on `MenuChoice`); measure whether dropping `keyVisuals` from the guide costs anything. `AGENTS.md` feature map: add the plan folder and ADR-011 to the *Story element library* row.
- Acceptance: `pnpm check` passes (docs only, lint of md if any).
- Parallel: no

## Risks and edge cases

None (docs only).

## Deviations from the master plan

Inspector editing of line height (old P3) was taken out by the user; phases renumbered.

## Review
