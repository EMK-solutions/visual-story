# Frame areas: versions and migration

> **Status:** `ToDo`. The marks below are proposals, for the product owner to confirm or change per row.
> **Concept:** [README.md](./README.md) · **Decision:** [ADR-008](../../../technical-architecture/adr-008-frame-areas.md)

## Versions

![Versions](./diagrams/06-versions.svg)

| Version | What | From now on |
|---|---|---|
| **Spec v2** | Title and body regions, 13 layouts, `via`, `others`; compiled by `place` (`verbs/place*.ts`, `layouts/`) | Frozen: no new fields. Stored specs keep compiling; `replay.test.ts` and the spec tests keep running. The code stays where it is until v3 has replaced it in the lab and the runners; it may then move to `src/legacy/` in one commit of its own |
| **Free answer v1** | Free scenes: boxes in world units, `arrange`, `reveal` (was `build`), `slots` (was `fill`), `stagger`, templates, looks, drawings (`packages/story-core/src/free/` since FA P2; the old names still read) | Valid spec v3 (a picture without areas). The helpers move into story-core; their answers keep working |
| **Mixed answer** | Scenes in `layouts` or `free` mode, joined in code (`mixed-story.ts`) | Kept for old runs. New drafts use spec v3, where one picture can be both |
| **Spec v3** | Areas, roles, placement, move presets ([README](./README.md)) | The format for all new work |
| **Project** (what plays) | Snapshots with boxes, transitions, speech | Unchanged, plus two optional fields: `Snapshot.areas`, `Element.anchor` |

Nothing that is compiled breaks: the player reads boxes. Migration means writing a story's **source** in spec v3: by hand (a gold version) or by a model from the same words. The first stories to migrate are the tests of v3.

## Marks

| Mark | Meaning |
|---|---|
| **Keep** | Stays as it is. It plays, and it tests the engine, not an authoring format |
| **Valid v3** | Already a v3 picture without areas (a free answer). Nothing to do; it is regression data for v3 |
| **Migrate 1** | First wave: written in v3 as a reference, by hand and by a model. Each one exercises a role, a template, a diagram or a move preset |
| **Migrate 2** | Later wave, once the first passes |
| **Regenerate** | The words stay; v3 drafts replace the old versions |
| **Retire** | Leaves the player and the gallery. A spec that a test replays stays in `fixtures/` |
| **?** | Needs the product owner's call |

## First wave: the v3 reference set (proposed)

Twelve stories that together cover every role, the common templates, the main diagrams and the move presets. Each gets a hand-made v3 source (the "ideal") and a model's v3 draft from the same words, compared in the gallery.

| # | Story | Exercises | Today | v3 by hand | v3 draft |
|---|---|---|---|---|---|
| 1 | Agenda (`kl5-14-bullets-agenda`) | `header-main`, `column`, `reveal` | spec v2 | `fa-agenda`, P4 | not drafted (it is the guide's one complete example) |
| 2 | Quarterly results (`c05-quarterly-kpis`) | `header-main`, `row` of numbers, counting | spec v2, mixed v2 | `fa-quarterly-results`, P4 | `v3-sol` |
| 3 | Now, next, later (`kl2-06-columns-now-next-later`) | `header-columns`, sections, `stagger` between columns | mixed v2 | `fa-now-next-later`, P4 | `v3-opus` |
| 4 | Four-corner assessment (`kl2-13-grid-quadrants`) | `grid` with cells by name | spec v2, mixed v2 | `fa-four-corners`, P4 | `v3-sol` |
| 5 | Zoom into Genetics (`kl3-04-zoom-sidebar-biology`) | `aside-main`, `walkthrough`, camera `zoom` | spec v2, mixed v2 | `fa-genetics`, P5 | `v3-opus` |
| 6 | Goal stays visible (`kl3-06-move-on-keep-goal`) and Logo in the corner (`kl2-17-leftovers-logo-corner`), as one | `pin`, `footer`, view anchor while the camera moves | mixed v2 | `fa-keep-goal`, P5 | `v3-sol` |
| 7 | Old and new (`kl5-08-compare-old-new`) | `compare` template, divider | spec v2, mixed v2 | `fa-old-new`, P4 | `v3-opus` |
| 8 | Food bank history (`kl5-02-timeline-history`, v1 marked Best) | diagram `timeline` in `main` | spec v2 (Best), mixed v2 | `fa-food-bank-history`, P5 | `v3-opus` |
| 9 | Org chart (`kl5-04-tree-org-chart`) | diagram `tree`, nesting (a team opens into a 2 × 2 grid) | spec v2, mixed v2 | `fa-org-chart`, P5 | `v3-sol` |
| 10 | Chapters with a rail (`chapters-rail`, *Stories* section) | `nav-main`, lit current entry | hand-written preset | `fa-launch-review`, P5 | not drafted (its words and `nav` preset are outside the guide) |
| 11 | Monthly planning board (gallery *Business*) | `header-columns`, `slots`, items moving between columns, 3 levels | free (mixed) | `fa-planning-board`, P4 | `v3-sol` |
| 12 | Place with a route (gallery *Cinematic*) | a free picture without areas; then the same with a `header` that stays | spec drafts only | `fa-place-route`, P5 | `v3-opus` |

The *Exercises* column is the proposal. Two rows were written differently in P4 ([P4-reference-set.md](../plans/frame-areas/P4-reference-set.md#deviations-from-the-master-plan)):

- **Row 3** has no `stagger`: its words bring one item per segment, so no move has several groups. `stagger` is exercised by rows 2 and 11 instead. Its grid is written by hand (`header header header` over `now next later`), as `header-columns` names its columns `a`, `b`, `c` (gap G5).
- **Row 4** has no `grid … at`: its four cells are named areas of the grid (`strengths`, `weaknesses`, `opportunities`, `threats`), which is how v3 names cells. Whether `at` is needed at all is for P5.

Rows of P5 that differ from the proposal ([P5-diagrams-moves.md](../plans/frame-areas/P5-diagrams-moves.md#decisions)):

- **Row 6** is one story with the words of `kl3-06-move-on-keep-goal` (F12): the goal is pinned to the footer, then the camera moves from source to source while the header and the footer stand still. The corner pin of `kl2-17-leftovers-logo-corner` is covered by unit tests; the story's player group lists both old use cases.
- **Row 9** has no nested 2 × 2 team (F14): its words have no segment for it. Nesting is exercised by rows 3, 4, 7 and 11.
- **Row 10** speaks new words written for it (F13), `apps/story/frame-areas/fa-launch-review.narration.md`, from the content of the launch review fixture; the demo words of `chapters-rail` describe the demo. It has no gallery version.
- **Row 12** is a story of free pictures (F15): three without areas, then a hall written in world boxes that the camera tours under a header that stays, on a backdrop, anchored to the view. The person walks the route through interim pictures at its corners.
- **Row 5** writes its camera by hand: the camera `zoom` preset is not built.

The twelve stories are in the player's parked section *Static-slide presets*, one group per story, beside the kept v1 of its old use case and, all but row 10, in the gallery as version `v3-hand` of their pattern.

## Inventory

### Player: *Storylines*

| Story | Mark | Note |
|---|---|---|
| Beyond slides (`beyond-slides`) | Keep | Hand-made project. The base of the [product story](../roadmap.md#product-story) |
| Warehouse, gold (`gold-warehouse`) | Keep | Hand-made reference for the visual appeal work |
| Quarterly review, script (`quarterly-review`) | ? | A story script; keep only if it still teaches something |
| Motion verbs in one story (`verbs-demo`) | Keep | Engine verbs |
| Camera moves (`camera-moves`) | Keep | Engine camera |

### Player: *Use cases*

| Group | Stories | Mark | Note |
|---|---|---|---|---|
| Whole stories | `c01-media-library`, `c02-departments-org` | Regenerate | v1 already left the player; v3 drafts replace the mixed v2 |
| Arrange | `kl2-06`, `kl2-13`, `kl2-17` | Migrate 1 | Rows 3, 4 and 6 above |
| Move | `kl3-04`, `kl3-06` | Migrate 1 | Rows 5 and 6 |
| Move | `kl3-10-back-saas-whole` | Migrate 2 | Zoom into one part and back |
| Numbers and emphasis | `c05` | Migrate 1 | Row 2 |
| Numbers and emphasis | `kl4-05-workstream-status-risk`, `kl4-11-keep-pro-bright` | Migrate 2 | Status and `dim` |
| Steps and time | `kl5-02` | Migrate 1 | Row 8 |
| Steps and time | `c03-onboarding-steps`, `kl5-16-cycle-feedback` | Migrate 2 | Diagrams `flow` and `cycle` |
| Structure | `kl5-04`, `kl5-08`, `kl5-14` | Migrate 1 | Rows 9, 7 and 1 |
| Structure | `kl5-10-sides-pricing-engine` | Migrate 2 | Diagram `in-out` |
| Voice | `uc-voice-001` to `-007` | Keep | Their v1 sources play on their recordings. Regenerate in v3 when the voice work needs it |
| All spec v2 versions (v1) | — | Retire from the player once the v3 version exists | Specs stay for `replay.test.ts` |

### Player: engine demos

| Section | Mark | Note |
|---|---|---|
| *Motion verbs* (build up, change the picture, camera, maps) | Keep | They test verbs, not formats |
| The box demos, *Patterns / Containers* (`boxes-*`) | Valid v3 | Free answers. `boxes-open` shows the hand-written opening that replaced the `open` helper |
| *Camera*, *Paths*, *Growth* | Keep | Engine demos |
| *Stories: Cards* (`four-cards`, `slide-on`, `gather`, `two-scenes`) | Retire? | Early card demos from before the element library |
| *Stories: Topics* (`shrink-rail`, `shrink-rail-next`, `shrink-rail-swap`, `shrink-rail-swap-next`) | Keep one, retire three? | Keep one as the hand-made model for `walkthrough` |
| *Stories: Chapters* (`chapters`, `chapters-rail`, `points`) | `chapters-rail`: Migrate 1; the others: ? | Row 10 |

### Gallery (`apps/story/gallery/`)

| Group | Mark | Note |
|---|---|---|
| Patterns (`comparison`, `emphasis`, `lists`, `numbers-and-data`, `overview-and-details`, `process-and-flow`, `structure`): spec versions `a.spec.md`, `b.spec.md` | Retire? | Spec v2 route; the author's marks stay in `marks.json` |
| Patterns: free versions `c`, `d`, `e` | Valid v3 | Comparison base for v3 drafts |
| `cinematic/place-with-route` | Migrate 1 | Row 12 |
| `business/*` (19 stories, words and scenes) | Regenerate | The words are the business test set. Run v3 on them; keep the free versions for comparison |
| `use-cases/*` (mixed v2 versions) | Regenerate | v3 drafts from the same words |
| `use-cases-l0/*` (new words) | Regenerate | Same |

### Engine fixtures and tests

| What | Mark | Note |
|---|---|---|
| `fixtures/replay-specs/` (KS6 and KL rounds), `fixtures/specs.ts`, spec tests | Keep, frozen | Regression for spec v2 |
| `fixtures/use-case-demos.ts` (18 player demos from replay specs) | Retire one by one | As each gets a v3 version |
| Map, voice and verb fixtures | Keep | Engine level |

## Order of work (proposal)

1. **FA1, engine areas.** Types, template parser, resolver, roles, `Element.anchor`; arrangements moved into story-core. Tests on hand-written pictures.
2. **FA2, first wave by hand.** The twelve reference stories in v3, written by hand. They are the acceptance tests of FA1. Done: part 1 (rows 1, 2, 3, 4, 7, 11) in P4, part 2 (rows 5, 6, 8, 9, 10, 12) in P5.
3. **FA3, diagrams and move presets.** `timeline`, `tree`, `flow`, `walkthrough`, `pin`, `dim`. Each kept only if a reference story needs it.
4. **FA4, guide and runs.** The spec v3 guide; model drafts of the twelve; then the business set. Gallery and judge compare them with the free versions. First round done (P6): ten drafts, five by each model, judged against `v3-hand`; see [the report](../test-plans/frame-areas-v3-drafts.md).
5. **FA5, retire.** Spec v2 versions leave the player and the gallery; the mixed route closes for new work.

## P8: panel types

TM P8 ([phase file](../plans/text-measure/P8-panel-size.md), D2 and D11) gives every panel of a spec v3 answer a required `type`: `card`, `tile`, `bar`, `note`, `badge` or `generic`. The type and the panel's area decide its size on screen. The stored answers were typed by `apps/story/scripts/panel-types.ts`, from the table in `apps/story/src/lib/server/panel-type-table.ts`. The test `panel-types-stored.test.ts` checks the files against it.

**The rule used.** An item with an icon and words is a `card`. A number is a `tile`. A strip read left to right (aspect 4 or more) is a `bar`. A `body` is a `note`. A short tag is a `badge`. The rest is `generic`.

| Answer | Panel (template or element id) | Type |
|---|---|---|
| fa-agenda | `topic` | bar |
| fa-food-bank-history | `stop` | card |
| fa-four-corners | `point` | card |
| fa-genetics | `topic`; `point` | card; bar |
| fa-keep-goal | `goal`, `source` | card |
| fa-launch-review | `chapter`, `note` | card |
| fa-now-next-later | `plan` | card |
| fa-old-new | `way` | bar |
| fa-org-chart | `lead`, `person` | card |
| fa-planning-board | `tile`, `part` | card |
| food-bank-history.opus | `year`; `milestone` | badge; card |
| four-corners.sol | `quadrant` | card |
| genetics.opus | `unit`; `topic` | card; bar |
| keep-goal.sol | `goal` (element); `funding-card` | tile; card |
| now-next-later.opus | `event` | card |
| old-new.opus | `step` | bar |
| org-chart.sol | `dana` (element), `team-member` | card |
| place-route.opus | `order` (element) | generic |
| quarterly-results.sol | `metric` | tile |
| long-text fixture | `team`; `note`; `note-long`, `quote` (elements) | card; note; tile (since P8.12, so the fixture shows a cut body), generic |

*Place and route* and *Quarterly results* (by hand) and the *Planning board* draft have no panels.

**The drafts' types were added by this migration, not by the model.** What the model wrote is kept in the gallery's `.input.json` and `.prompt.json` (unchanged) and in the git history. The drafts are migrated rather than kept untyped, because the browser's *Measured here* and `v3-story.test.ts` assemble them as spec v3, which requires a type from P8.7 on. Their gallery projects are written by `apps/story/scripts/v3-drafts.ts`, the hand projects by `scripts/frame-areas.ts`.
