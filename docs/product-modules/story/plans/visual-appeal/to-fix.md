# Visual appeal: to fix

> **Status:** `InProgress`. Found in [Phase 1](../../test-plans/visual-appeal-phase1.md), the author's feedback of 2026-12-15 and the G1 marks of the [pattern gallery](../pattern-gallery/gallery.md). The items marked **GR** are being fixed in the phase [GR](../pattern-gallery/master-plan.md#gr-rework-before-the-next-review).

**Source:** *A* = the author, *M* = measured, *S* = seen in the player.

## Pictures

| # | What is wrong | Source | Where to look | Size |
|---|---|---|---|---|
| P1 | Pictures with one or two small things in a large empty frame: a lone item in `center`, a zoom into one item, a `ring`, and the interim pictures between them | A, S | Sizes in `verbs/place-size.ts`, `place-layouts.ts`; layout entries in `layouts/entries/` | Medium |
| P2 | An `icon-top` icon is 2–3% of the frame even at `size: hero`; text is 10%; a number on a card is 46%. Icons and text should grow with the size | M | `verbs/place-size.ts`, `stat-size.ts`, `icon-top-text.ts` | Small |
| P3 | A main item in the middle with arrows out to its parts (`ring` with `main`) looks poor. It is rarely the right picture | A | `verbs/place-ring.ts` | Medium, not urgent |
| P4 | **GR** Arrow ends: the arrow heads don't meet the items cleanly, and show a dot | A | `stroke.ts`, `apps/story/src/components/Strokes.tsx` | Small |
| P5 | **GR** A counting number is always drawn on a white card (`stat`). Allow one that stands freely on the stage | M | `apps/story/src/components/SlotFace.tsx`, `kinds.ts` | Small |
| P6 | **GR** Line colour and width are fixed (`#7dd3fc`, 10 px) | M | `Strokes.tsx` | Small |
| P7 | An element's tone can't change over time | M | `types.ts`, `timeline.ts` | Medium |

## Motion

| # | What is wrong | Source | Where to look | Size |
|---|---|---|---|---|
| M1 | **GR** A number that counts up shows its 0 for a long time first, and its speed changes from story to story. It should not be seen until it counts, then count quickly at one speed and show its final value. Probable cause: during the entering move the count stands at 0, and it counts only in the first 60% of the hold after it | A | `timeline.ts` (line ~319), `frame-sample.ts` (`COUNTING_SHARE`) | Small |
| M2 | A zoom into an item that already stands alone moves the camera by under 1%: nothing is seen | M | `verbs/from-spec.ts` (`zoomAlone`), `verbs/zoom.ts` | Small |
| M3 | A spec can't say that a number changes (400 → 40): it makes two elements and swaps them | M | `verbs/spec-cast.ts`, `spec-elements.ts`, `from-spec.ts` (`count`) | Medium |
| M4 | A spec can't open a card into its parts (`decompose`) | M | `from-spec.ts`, `verbs/decompose.ts` | Medium |
| M5 | A spec can't set entrances, exits, speed or a curved path | M | `from-spec.ts`, `verbs/common.ts` | Medium |
| M6 | No verb or layout for amounts as units (one icon for 10), for one element turning into another, or for a place with a route through it. The gold version needed all three | M | new verbs; see `fixtures/gold-warehouse.ts` | Large |
| M7 | In the gold version, the 90 parcels pass each other on the way to their places (217 motion faults) | M | `fixtures/gold-warehouse.ts` | Small |

## From the G1 marks

Each fault below came back in two or more of the author's notes; the [master plan](../pattern-gallery/master-plan.md#lessons) counts them.

| # | What is wrong | Source | Where to look | Size |
|---|---|---|---|---|
| C1 | **GR** The second line of a card (its label under the title or the number) sits too close to the first | A | `apps/story/src/components/SlotFace.tsx`, card faces | Small |
| C2 | **GR** Card paper looks flat: no shadow, glow or outline to choose | A | `SlotFace.tsx`, `kinds.ts` | Small |
| C3 | **GR** Text and icons too small, and nothing tells the model | A | a new picture check in `lint.ts`, fed back by the free loop | Small |
| C4 | **GR** Large empty parts of the frame | A | a new picture check; the judge | Medium |
| C5 | **GR** An element changes size between neighbouring pictures without reason | A | a new picture check | Small |
| C6 | **GR** Interim snapshots have no mark on the player's ruler | A | `apps/story/src/components/Player.tsx` | Small |
| C7 | A picture does not match the words, or shows more text than can be read; things appear at once while the words name them one by one | A | the judge; the guide | Medium |
| C8 | Colour without meaning (red reads as a problem, green as a success) | A | the guide; the spec's tone choice in `verbs/spec-cast.ts` | Small |
| C9 | An icon in the title above icons in the picture | A | layout entries with a title icon in `layouts/entries/` | Small |
| C10 | An item on its way to its place passes through the middle first | A | `verbs/place-*.ts` (derived motion) | Medium |
| C11 | Through the spec, a model can only use cards, icons with labels and short text. **The main finding of G1** | A | the free level, [ADR-007](../../../../technical-architecture/adr-007-free-pictures.md) | Large |

## Measuring

| # | What is wrong | Source | Where to look | Size |
|---|---|---|---|---|
| X1 | The scorecard sum weighs motion too much against the stills. It ranked the spec-only warehouse above Sol's draft; the author found it the worst | A | `visual-standard.md`; see [next rounds](./next-rounds.md) | Small |
| X2 | `variety` does not count lines that draw themselves or countries that rise. It calls a zoom from one map into the next *replace*, and a lone small card *leads* | M | `verbs/variety-*.ts` | Small |
| X3 | `use-animation-draft.test.ts` (*the voice … is made for a new script*) failed once in a full `pnpm check` and passed on the next run: probably a race under load | M | `apps/story/src/components/lab/__tests__/use-animation-draft.test.ts` | Small |
