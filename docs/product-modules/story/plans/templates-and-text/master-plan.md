# Templates, text and building blocks (TT): master plan

Plan folder: `docs/product-modules/story/plans/templates-and-text/` (this file is `master-plan.md`)
Status: done
Auto-merge: all automatically (user, 2026-12-20): each PR merges after syncing `origin/dev`, `pnpm check` and green CI

## Context

The first storyboard-update test (`sb-round-1-hiring-steps`, v1→v3) worked, but showed five problems:

- Labels the model draws inside a drawing (`tone:ink`) can't be seen on the dark stage. This is a bug (frame 1.4 "Manager"/"Candidate", 1.5 "Half day", 1.6 "Usually within a week").
- The model can't set line spacing.
- Copies of one element template lose their link to the template once built. So "Team session" shrinks on its own and the step cards end up with different font sizes.
- An element can't change its look in one frame. The model drew the "active step" border as a separate element placed on top of the card.
- The *Key visuals* strip shows crops of frame 1.1 for five copies of one card.

This plan fixes the first and closes the other four, in that order. The centring of frame 1.1 (centred in the frame, not in the main panel) is out of scope and goes in the roadmap.

## Answers to the questions in the request

**What a label is in this engine.** A label is a text child of a panel (card) in one of the styles `title`, `caption` or `statement` (`isLabel`, `areas/overflow.ts`).
- Its box is fixed: the template or panel sets it, and it never grows.
- Its font size is never written down. It follows the box height: 0.52 × height for one line, divided by 1.5 for `lines: 2` (`textFont`, `text-styles.ts`).
- `lines` is 1 (the default) or 2. With 2, the words wrap, the lines are balanced, and anything past the second line is cut with "…".
- When the words don't fit, the engine lowers the box about its middle in 5% steps, down to 70% (never below 56 px as seen; `shrunkLabels`). A lower box means a smaller font. Past 70% the words are cut with "…" and a check names the text.
- A card can hold several labels. In the step card, "04" is a `caption` label and "Team session" is a `title` label.
- `body` text has a fixed size (30) and never shrinks.

**What "the smallest size" means.**
1. Each copy of a template part (e.g. `milestone/label`) first works out its own share: how far it would shrink to fit. It uses its own `lines`, so with `lines: 2` the share is measured over two lines. "Team session" would then fit on two lines at 100% and not shrink at all.
2. The copies then all take the smallest share among them. One font size for all copies, still with the 70% floor, then "…".

**Ways a label can fit.** A new field `fit` on a text:
- `"shrink"`: each label on its own. This is what happens today.
- `"same"`: all copies of one template part share one size.
- `"none"`: full size always, and cut with "…".

`lines` (1 or 2) works with any of them. "Box grows to fit its words" (the card grows too) is a fourth mode; it goes in the roadmap because it changes the layout around the card.

**Line spacing (decided).**
- The field is `lineHeight`, the CSS name in the camelCase the answer already uses (`strokeWidth`, `fontSize`).
- It takes only the Tailwind `leading-*` keywords: `none` 1, `tight` 1.25, `snug` 1.375, `normal` 1.5, `relaxed` 1.625, `loose` 2. There is no custom number.
- The guide lists each keyword with its multiple and a plain description (e.g. `tight`: 1.25 × the font size, for headings of two lines). It says nothing about leaving the field out.
- A story with no value (legacy only) keeps today's spacing: 1.15 for box-scaled text, 1.35 for `body`. That fallback lives in the engine and the docs only, so no existing story changes.
- Editing it by hand (a select of the six keywords over the inspector's text edits, `answerTextFields`, `withTextEdits`, `lib/text-edits/edit-store.ts`) is a later plan.

**Per-frame look: template variants (recommended).**
- A template (or any element) names variants: `"variants": { "active": { "look": { "border": { "width": 6, "tone": "warning" } } } }`.
- A frame picks one: `"variants": { "call": "active" }`. Elements not named stay in their base look.
- The engine stores the look in the snapshot state and moves between looks: border colour and width, fill tone and strength.
- It works like a CSS class or `:hover` state: the look is written once and switched per frame.

**Transitions between copies of one template (roadmap, decided).** These build on variants.
- **Built-in transitions.** When one copy loses a variant and another gains it in the next frame, the change can move between them instead of fading out and in: for example a border that travels (today's overlay, done by the engine). Which built-in transitions to offer is still to be defined, so the roadmap lists candidates only: travel, cross-fade, slide of the fill.
- **Slide mode: copies as menu items.** In step (static) mode the engine detects copies of one template whose variant marks the active one across frames, and marks them as clickable menu items: a click shows the frame where that copy is active. This builds on the existing last-frame menu (`MenuChoice`, `types.ts`).

Both are in the roadmap and not built in this plan.

**Building blocks: from code, or from the model?**
- Build them from code, from the answer and the project: templates and their copies, elements seen in two or more key frames, drawings, and icons. This is free and always right.
- The model's `keyVisuals` adds meaning, not structure: a name, a role ("the start of the hiring clock") and which elements matter most. Use them as names and as an order when present, but nothing depends on them.
- No guide change in this plan. Later we can measure whether dropping `keyVisuals` from the guide costs anything.

## Scope

- In scope:
  - The ink fix plus a contrast check.
  - `lineHeight` in the schema, guide, renderer, measurer and checks.
  - The link between templates and copies, plus `fit` (`shrink` / `same` / `none`).
  - Building blocks in the studio's Review step, including notes on a block.
  - Template variants for per-frame looks.
  - Docs, roadmap entries and an ADR.
- Out of scope:
  - Frame 1.1 centring.
  - Labels that grow with their words.
  - Built-in transitions between template copies (the travelling border) and copies as menu items in slide mode (both in the roadmap).
  - `lineHeight` on drawing text and on `copy`/`detail` bodies.
  - Editing line height by hand in the inspector (user, 2026-12-20: a later plan).
  - A paid test round (optional P5).

## Execution

- Base: `dev`
- Branch: `feat/story-templates-text` (P0), then `feat/story-templates-text-p<n>`; P1 on its own branch `fix/story-drawing-ink`
- Worktree: yes, `../VisualStory-templates-text`, made with `git worktree add -b feat/story-templates-text ../VisualStory-templates-text origin/dev`. P1 gets `../VisualStory-drawing-ink` so it can run in parallel.
- Check: `pnpm check` (as AGENTS.md says)
- Commits: Conventional Commits `type(story): <what> (TT P<n>.<k>)`, body says why
- Pull requests: title `feat(story): <phase name> (TT P<n>)`, body: summary, changes, test plan, Claude Code footer; `gh pr create --base dev`
- Merge: sync with `origin/dev` and re-run `pnpm check` before merging (other sessions merge in parallel), green CI, `gh pr merge --squash --delete-branch`
- Checkpoints: blocking findings only
- Release: to `main` is a separate request
- Docs: every phase updates `docs/product-modules/story/` and the AGENTS.md feature map (the AGENTS.md "Before you finish" list)

## Phases

### P0 — Decisions and docs

- Status: done · Phase file: `P0-decisions.md`
- Delivery: branch `feat/story-templates-text`, PR "docs(story): templates, text and building blocks plan (TT P0)"
- Detail: ready · Review: verify-only · Implementer: sonnet
- Blocking questions: none

Steps:
- P0.1 Plan folder with `master-plan.md`. ADR-011 "Element templates, variants and text fit" in `docs/technical-architecture/` plus its line in the ADR index.
- P0.2 `text-and-fonts.md`: definition of a label, `lineHeight`, `fit`. `element-library.md`: templates and variants. `roadmap.md`: frame 1.1 centring, labels that grow, built-in transitions between template copies (travelling border and other candidates, to be defined), template copies as clickable menu items in slide mode, dropping `keyVisuals` from the guide.

### P1 — Drawing ink fix (bug)

- Status: done (PR #92, squash eff6528; design ended as "bare stage only", user decision after six review rounds) · Phase file: `P1-drawing-ink.md`
- Delivery: own branch `fix/story-drawing-ink`, own worktree (independent of P0 and P2–P5), PR "fix(story): ink in drawings follows what they stand on (TT P1)"
- Detail: ready · Review: opus · Implementer: sonnet
- Blocking questions: none

Steps:
- P1.1 `Stage.tsx` passes `DrawingFace` the ink its words would get where it stands. On the stage that is `stageInk(project).strong`; on a panel it is the paper's word colour, the same `wordColor`/`boxColors` path SlotFace uses. `DrawingFace.tsx` resolves `tone:ink` to it, before falling back to the palette. Test: `components/__tests__/drawing-face.test.ts`, for the stage and on paper, in Midnight and Daylight.
- P1.2 Contrast check: drawing `text` whose fill is too close to the background it stands on (stage background or paper) becomes a fault fed back to the model. It goes in `free/design-faults.ts` (or `free/still-faults.ts` if it needs boxes) and reuses the theme's colours. Tests in `free-design-faults.test.ts`.
- P1.3 Guide: in `apps/story/mixed/v3/key-frames.md` (and `core.md` if it lists the drawing tones), one line saying that `tone:ink` is the word colour of what the drawing stands on. Check by hand: the hiring-steps v3 frames 1.4–1.6 at :3012 show the labels (no re-run needed).

### P2 — `lineHeight`

- Status: done · Phase file: `P2-line-height.md`
- Delivery: branch `feat/story-templates-text-p2`, PR "feat(story): line height of texts (TT P2)"
- Detail: needed · Review: opus · Implementer: sonnet
- Blocking questions: none

Steps:
- P2.1 Types, Zod schema (`validate.ts`), `LINE_HEIGHTS` table and `lineHeightOf`, element-field message, exports.
- P2.2 The rule: `twoLineBox`, `textFont(height, lines?, lineHeight?)`, `readableHeight`, measurer and body lines (no value = today's numbers).
- P2.3 Checks: shrink floor, two-line and body cut checks, size faults (parallel after P2.2).
- P2.4 Layout paths that size text boxes (parallel after P2.2).
- P2.5 Renderer: `SlotFace.tsx` CSS line height, `Stage.tsx`, measure probes (parallel after P2.2).
- P2.6 Guide: a *Line height* table in `core.md` (the storyboard guide takes it from there); docs status Done.

### P3 — Template link and `fit`

- Status: done · Phase file: `P3-template-link.md`
- Delivery: branch `feat/story-templates-text-p3`, PR "feat(story): copies know their template, labels fit alike (TT P3)"
- Detail: needed · Review: opus · Implementer: opus
- Blocking questions: answered (user, 2026-12-20): the default `fit` for labels in template copies is `same`. Stories without templates don't change; demos that use templates may need golden values updated, and the phase lists them.

Steps:
- P3.1 Split `types.ts` (797 of 800 lines): content types to `content-types.ts`, re-exported (refactor only).
- P3.2 Copies keep their template: `Element.template { id, part? }` set by `expandTemplates`, stored schema, `templateCopyId`; frame-areas and box-demo projects regenerated (`template` keys only).
- P3.3 `fit` (`shrink` | `same` | `none`, template-copy labels default `same`) in `shrunkLabels`; compact copies grouped apart.
- P3.4 Guide (*Labels of copies* with a step-card example), docs Done, feature map.

### P4 — Building blocks

- Status: done (PR #93, squash f071a215) · Phase file: `P4-building-blocks.md`
- Delivery: branch `feat/story-templates-text-p4`, PR "feat(story): building blocks in the storyboard review (TT P4)"
- Detail: needed · Review: opus · Implementer: sonnet
- Blocking questions: none

Steps:
- P4.1 Engine: `buildingBlocks(answer, project)` in `key-frames/blocks.ts`, carried on the sheet. Groups: templates (copies, frames), recurring elements (in ≥2 key frames, not template copies; drawings and icons seen twice go here), drawings and icons (custom = drawing); block ids `template:<name>` / `element:<id>`; names and roles from `keyVisuals` where ids match. Tests in `key-frames-blocks.test.ts`.
- P4.2 Still: one element drawn alone in the state of its first frame (`keyVisualProject(..., { alone: true })`), not a crop.
- P4.3 Notes on a block: note scope `block` with a block id. `key-frames/update.ts` works out the frames a block reaches (every frame any copy is in). Old `key-visual` notes still read (listed as older notes, not created any more).
- P4.4 UI: `BuildingBlocksPanel.tsx` replaces `KeyVisualsStrip.tsx` on the Review step. Three groups of tiles; each tile has "used by …" or "in frames …" links that scroll to the frame. Preview step before the commit.

### P5 — Template variants (per-frame look)

- Status: done (PR #94, squash 32b899e8) · Phase file: `P5-variants.md`
- Delivery: branch `feat/story-templates-text-p5`, PR "feat(story): variants of a template per frame (TT P5)"
- Detail: needed · Review: opus · Implementer: opus
- Blocking questions: answered (user, 2026-12-20): a variant changes `look` (border, fill, corners, shadow) and `tone` only.

Steps:
- P5.1 Types, schema and the free path: `variants` on a template or element (read at assembly, not stored), `variants: { [id]: name }` on a snapshot, `ElementState.look` written per picture; checks for unknown names, unknown or unseen elements, malformed variants, variants on lines.
- P5.2 Timeline and compare: `stateAt` carries both ends of a look move (`lookMove`); compare reports a look change as its own difference.
- P5.3 Renderer: `paper-look.ts` / `Stage.tsx` mix colours and interpolate widths, strengths and corners; a block's still uses the base look.
- P5.4 Guide (*Variants: one look per picture*, the active-step example instead of an overlay border), docs, hand check of hiring-steps.

### P6 — Test round (optional, paid)

- Status: todo · Detail: ready · Review: verify-only
- Blocking questions:
  1. Budget. Recommended: up to USD 2 (one new storyboard plus two updates of hiring-steps and one other set).

Steps:
- P6.1 Run the updates and record whether the model uses `lineHeight`, `fit` and `variants` unprompted and when asked, in `test-plans/templates-and-text-round.md`.

## Verification

- Each phase: `pnpm check`, plus the named tests.
- P1, P3, P4 and P5 are checked by hand in the studio at :3012 (`/create?id=sb-round-1-hiring-steps-24d229&step=4`) and in the player.
- After P3 and P5, the hiring-steps answer edited by hand (`fit: "same"`, `lines: 2`, a variant in place of `active-border`) shows equal card labels and the active border.

## Open questions

none

## Progress log

- 2026-12-20 plan approved; worktrees `../VisualStory-templates-text` (P0, P2–P5) and `../VisualStory-drawing-ink` (P1) made from `origin/dev` 8c97f73.
- 2026-12-20 P0: steps done (cf497fa, 4d921fa), `pnpm check` green, verify-only review passed; PR next.
- 2026-12-20 P1: in progress in `../VisualStory-drawing-ink`.
- 2026-12-20 P0: merged, PR #89 (4d34aa4).
- 2026-12-20 P1: steps done (7ad4ef3, 809f04d, dc69585), check green; in review.
- 2026-12-20 P2: planning.
- 2026-12-20 P2: phase file written (six steps, same scope: engine step split, guide only in `core.md`); P2.1 started.
- 2026-12-20 P1: review found 2 blocking (contrast check ignores drawn shapes under words; studio checks before the theme is applied) and a product question on `tone:ink`; blocked on the user.
- 2026-12-20 P1: user decided (the model chooses colours, code only checks; theme colours always): remapping undone; new drawing tones `light`, `dark`, `stage`; check judges words against the shape under them or the stage, in the run's theme. Rework 295a5d5, 31ee900; re-review running.
- 2026-12-20 P2: steps P2.1–P2.6 done (359e071, 99958c8, 855c2c6, 30f0b08, 5a4c9a6, aa94981); review round 1: 1 blocking (lone-text floor on the box, not the letters), fixed in 174b717 with nits; the `loose` guide row now "Two short lines, or a short `body`, that should stand apart"; re-review of the fix running.
- 2026-12-20 P2: merged, PR #90 (245e2b3).
- 2026-12-20 P1: user decisions: fault only where the ground is sure; theme meaning tones never faulted, recorded as warnings shown in Review (presets tuned later, after manual trials). Round 3: 98ad114, c4afac1; re-review running.
- 2026-12-20 P3: phase file written (P3.1 types split added; `same` shares a share of the box, equal boxes give equal letters); implementation started.
- 2026-12-20 P3: built (ffc634a, 79b4614, 97aec25, 37265d4); review round 1: 1 blocking (Compare counted the link) + nits, fixed in 1fbe48b; re-review clean; wording nits fixed; PR next.
- 2026-12-20 P3: merged as PR #91 (squash commit a95800f). CI green.
- 2026-12-20 P4: phase file written (2d1b6ea); user accepted its deviations (notes before panel, prefixed block ids, sheet carries blocks, drawings seen twice are recurring); implementation started.
- 2026-12-20 P1: merged as PR #92 (squash eff6528). Design ended as "bare stage only": user decision after six review rounds (the contrast check judges only dark words directly on the bare Midnight stage; rare false flags on other shapes accepted).
- 2026-12-20 P4: merged as PR #93 (squash f071a215) after merging origin/dev (P1) into the branch; AGENTS.md conflict resolved keeping both table rows. Check green; branch deleted.
- 2026-12-20 P5: phase file written (04205dc); user accepted its deviations (checks in P5.1, compare look difference, block still in base look, colours mixed in the renderer, no stored `variants` on elements); implementation started.
- 2026-12-20 P5: merged as PR #94 (squash 32b899e8) after merging origin/dev into the branch; review round 1 blocking fix (variant tone on words) in cdf896e, round 2 clean; CI green; branch deleted.
- 2026-12-21 P6: round run (USD 0.62 of 2: order-to-cash v1, hiring-steps v5, warehouse v4); the model uses variants unprompted, lineHeight and fit when asked; the contrast check missed words under arcs, fixed (exact arc bounds); report in test-plans/templates-and-text-round.md. Plan done.
