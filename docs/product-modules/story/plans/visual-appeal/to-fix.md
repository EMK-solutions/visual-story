# Visual appeal: to fix

> **Status:** `ToDo`. Found in [Phase 1](../../test-plans/visual-appeal-phase1.md) and the author's feedback of 2026-12-15. Each item will go into a plan of its own; none is being worked on yet.

**Source:** *A* = the author, *M* = measured, *S* = seen in the player.

## Pictures

| # | What is wrong | Source | Where to look | Size |
|---|---|---|---|---|
| P1 | Pictures with one or two small things in a large empty frame: a lone item in `center`, a zoom into one item, a `ring`, and the interim pictures between them | A, S | Sizes in `verbs/place-size.ts`, `place-layouts.ts`; layout entries in `layouts/entries/` | Medium |
| P2 | An `icon-top` icon is 2–3% of the frame even at `size: hero`; text is 10%; a number on a card is 46%. Icons and text should grow with the size | M | `verbs/place-size.ts`, `stat-size.ts`, `icon-top-text.ts` | Small |
| P3 | A main item in the middle with arrows out to its parts (`ring` with `main`) looks poor. It is rarely the right picture | A | `verbs/place-ring.ts` | Medium, not urgent |
| P4 | Arrow ends in a `sequence`: the arrow heads don't meet the items cleanly | A | `stroke.ts`, `apps/story/src/components/Strokes.tsx` | Small |
| P5 | A counting number is always drawn on a white card (`stat`). Allow one that stands freely on the stage | M | `apps/story/src/components/SlotFace.tsx`, `kinds.ts` | Small |
| P6 | Line colour and width are fixed (`#7dd3fc`, 10 px) | M | `Strokes.tsx` | Small |
| P7 | An element's tone can't change over time | M | `types.ts`, `timeline.ts` | Medium |

## Motion

| # | What is wrong | Source | Where to look | Size |
|---|---|---|---|---|
| M1 | A number that counts up shows its 0 for a long time first. It should not be seen until it counts. Probable cause: during the entering move the count stands at 0, and it counts only in the first 60% of the hold after it | A | `timeline.ts` (line ~319), `frame-sample.ts` (`COUNTING_SHARE`) | Small |
| M2 | A zoom into an item that already stands alone moves the camera by under 1%: nothing is seen | M | `verbs/from-spec.ts` (`zoomAlone`), `verbs/zoom.ts` | Small |
| M3 | A spec can't say that a number changes (400 → 40): it makes two elements and swaps them | M | `verbs/spec-cast.ts`, `spec-elements.ts`, `from-spec.ts` (`count`) | Medium |
| M4 | A spec can't open a card into its parts (`decompose`) | M | `from-spec.ts`, `verbs/decompose.ts` | Medium |
| M5 | A spec can't set entrances, exits, speed or a curved path | M | `from-spec.ts`, `verbs/common.ts` | Medium |
| M6 | No verb or layout for amounts as units (one icon for 10), for one element turning into another, or for a place with a route through it. The gold version needed all three | M | new verbs; see `fixtures/gold-warehouse.ts` | Large |
| M7 | In the gold version, the 90 parcels pass each other on the way to their places (217 motion faults) | M | `fixtures/gold-warehouse.ts` | Small |

## Measuring

| # | What is wrong | Source | Where to look | Size |
|---|---|---|---|---|
| X1 | The scorecard sum weighs motion too much against the stills. It ranked the spec-only warehouse above Sol's draft; the author found it the worst | A | `visual-standard.md`; see [next rounds](./next-rounds.md) | Small |
| X2 | `variety` does not count lines that draw themselves or countries that rise. It calls a zoom from one map into the next *replace*, and a lone small card *leads* | M | `verbs/variety-*.ts` | Small |
| X3 | `use-animation-draft.test.ts` (*the voice … is made for a new script*) failed once in a full `pnpm check` and passed on the next run: probably a race under load | M | `apps/story/src/components/lab/__tests__/use-animation-draft.test.ts` | Small |
