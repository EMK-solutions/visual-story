# Templates and text: test round (TT P6)

Status: `Done` (2026-12-21). Plan: [master plan, P6](../plans/templates-and-text/master-plan.md#p6--test-round-optional-paid).

This round checks whether the model uses the new fields of the TT plan on real calls: `lineHeight` (P2), `fit` (P3), `variants` (P5), and whether the contrast check (P1) gets dark words off the stage. It makes one new storyboard, where the model acts unprompted, and two updates with notes, where the model is asked. The notes say what the author sees and never name a field. The round found one bug in the contrast check and fixed it (below).

## Setup

| | |
|---|---|
| Date | 2026-12-21, paid calls from 11:36 to 11:44 UTC |
| Model | GPT-6.2 Sol (`openai` / `gpt-6.2-sol`), the model of round 1 |
| Guide | `mixed/v3/key-frames.md`, version `22039648` (dev after TT P5, 32b899e) |
| Settings | the studio's defaults: style *Business*, pace *Balanced (by content)*, theme *Midnight*, font Inter |
| Server | the templates worktree's dev server, `http://localhost:3013`; storyboards copied from round 1 (git-ignored) |
| Calls | `POST /api/storyboard-agent` by hand, notes written with `PUT /api/storyboards/<id>`, each prompt read first with `run: 'prompt'` (free) |
| Cap | USD 2.00; spent **USD 0.6152** |

## Runs

| Run | Storyboard | Based on | Answers | Faults fed back | USD | s |
|---|---|---|---|---|---|---|
| New | `sb-round-1-order-to-cash` → v1 | — | 2 | 3 pictures with an empty bottom, 1 hint naming a hidden element | 0.1822 | 134.5 |
| Update | `sb-round-1-hiring-steps` → v5 | v3 | 2 | 2 contrast faults: "Half day" and "Usually within a week" dark on the stage | 0.2323 | 156.7 |
| Update | `sb-round-1-weekly-warehouse-status` → v4 | v3 | 2 | 1 text too small in a drawing | 0.2007 | 131.6 |

Every run ended with no fault left.

### Notes of the updates

| Storyboard | Note | On | Carried out |
|---|---|---|---|
| hiring-steps | N1: "The lines of the text on the right are too close together. Give them more space between the lines." | key frame p2 | yes: `lineHeight: "relaxed"` on the caption |
| hiring-steps | N2: "The step names have different font sizes in different cards ("Team session" is smaller than the others). All step names should be the same size; a long name may take two lines." | block `template:milestone` | yes: the label part has `lines: 2`, `lineHeight: "tight"`, `fit: "same"` |
| hiring-steps | N3: "Do not draw the amber border as a separate element on top of the card. Make the step card itself look active (amber border) in the frame where it is the current step." | block `template:step-border` | yes: the `step-border` template and its two copies are gone; `milestone` has a variant `active` (border 8, `accent`), picked in p2 to p6 |
| warehouse | N1: "Show the three numbers of the week … as three matching cards in a row, with the same text sizes on every card." | scene *This week* | partly: a template `weekly-metric` with three copies in p2 and p3; p1 was approved in round 1, so it stays (`notApplied`, with that reason) |
| warehouse | N2: "In this frame make the on-time card stand out with an amber border; the other cards keep their normal look." | key frame p2 | yes: variant `highlight` on `weekly-metric`, picked for `on-time-share` in p2 |
| warehouse | N3: "The text about the second shift looks cramped; give its lines more room." | key frame p6 | yes, by hand: the text is in a drawing (no `lineHeight` there), so the model moved its lines apart: "Added" now sits under "Shift 2" (y 403 → 472) and "Holiday order coverage" moved down (552 → 584) |

## What the model does with the new fields

| Field | Unprompted (order-to-cash v1) | When asked (updates) |
|---|---|---|
| `variants` | **Yes.** Template `stage-card` has a variant `bottleneck` (accent border 6, accent fill 0.16, and on its icon child a tone `accent`); picked for `credit` in 2.1, the frame about the longest hold. | **Yes, both times**, and in place of an overlay (hiring-steps) or a new element (warehouse). A variant on a `figure` template draws its border too. |
| `fit` | Not written; the template's labels take the default `same`. | Written once, `"same"`, with `lines: 2` (hiring-steps N2). |
| `lineHeight` | Not used. | Used both times it could be: `relaxed` for the cramped caption, `tight` for two-line step names. Not on drawing words, where it does not exist. |
| `lines` | Not used. | Used with N2. |
| Contrast | No fault, no warning. | The check sent back the two dark drawing words that hiring-steps v3 still had; the retry fixed both (with `#f8fafc`, the theme's `surface`, written as hex instead of `tone:light`). |

So the model picks up all three fields from the guide. Unprompted, it reaches for `variants` first; `lineHeight` and `fit` come when a note names the problem.

## Found and fixed

**The contrast check missed "Manager" and "Candidate" (hiring-steps 1.4).** They are `tone:ink`, near-black on the Midnight stage, in v3, v4 and the new v5, and the check let them pass. It bounded an arc by its end points ± 2R. For the person icons (`a59 59` shoulders) that box reached 118 px below the shoulders, over the words, so the words seemed to sit on a shape and were skipped (bare stage only). Fix: `drawing-paint.ts` bounds an arc by its two ends and the points where its ellipse is widest or tallest that the arc passes (centre and sweep as SVG F.6.5, radii scaled as F.6.6). Tests: the phone-call drawing of v5 now faults both words; a word inside the upper half of a circle is skipped and judged against the lower half. A scan of the nine stored storyboards (this worktree and the studio's) found only this new fault (hiring-steps v3–v5); nothing else changed. v5 itself was made before the fix, so it still shows the two dark words; the next update will be told.

## Findings and what came of them (2026-12-21)

The user had 1 to 3 fixed after the round; 4 turned out to be the design.

1. **Same share, not same size.** `fit: "same"` gives copies of one template part the same share of their box. When the copies are drawn at different sizes in one frame (order-to-cash 1.3: the *Credit check* card is larger than the *Order* card), their words still differ in size. **Fixed:** copies with `fit: "same"` now share one size as seen in the picture (the smallest box height × share), never below 56; a copy drawn larger is lowered to it. A template whose copies should keep their words in proportion to their size (one grows as the focus) takes `fit: "shrink"`. In the hand-made `fa-planning-board`, the *Portal* tile grown as the focus in p5 and p6 now has its name at the size of the other tiles (stored project updated).
2. **Hex colours for the theme's near-white.** Fixing a contrast fault, the model wrote `#f8fafc` instead of `tone:light`, which is the same colour in Midnight but does not follow a theme change. The fault line says "use tone:light, or another colour that shows on the stage"; dropping "or another colour" (or naming the theme roles first) may be enough. **Fixed in the guide, by the user's choice (no code rewrite, no new check):** a theme colour is written as its tone, hex only for a colour the theme lacks; the fault now says "use tone:light (write the tone, not its hex code)".
3. **A note on a block that no longer exists.** In the version bar the note on `template:step-border` reads *Building block "template:step-border"* (the raw id) because v5 removed that template. The other block note reads *Building block milestone*. Showing the template's name from the base version would read better. **Fixed:** it reads *Building block step-border (not in this version)*.
4. **Approvals from an older version still fix a frame.** The warehouse approval of p1 was given on v1 in round 1, yet it fixed p1 in an update of v3. That is how approvals work today, and the model handled it well (`notApplied` with the reason), but an author may not remember an approval from two versions back. **Not a bug:** an update keeps the approvals of its base version on the frames that stayed fixed (Storyboard studio, *Notes and approvals*), and the frame shows its ✓. Left as it is.

## Not checked

- Rough play of the three new versions (moves between variants on the stage).
- Compare of hiring-steps v3 → v5 in the studio.
