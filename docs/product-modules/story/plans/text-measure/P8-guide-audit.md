# P8 input — audit of the panel instructions in the v3 guide

Master plan: [master-plan.md](./master-plan.md) · Written 2026-12-19, before P8 starts, at the product owner's request: "clear is more important than concise, as a panel is a fundamental block of a scene". The P8 planner reads this file.

The guide is `apps/story/mixed/v3/core.md`; no other part sent to the model mentions panels.

## Verdict

Concise in places, but not clear on what matters most: **what decides a panel's size on screen**. The panel rules are spread over 7 sections (about 750 words), and on two points the guide contradicts the engine.

## Where panels are described (line numbers in `core.md`, 2026-12-19)

| Section | Lines | What it says |
|---|---|---|
| Intro | 5 | Use presets only when the thing *is* that kind of thing |
| What a leaf holds | 90, 94, 100, 104 | "keeps its own proportions unless `fit: fill`"; `center` `size`; `fit`; "items made from one template share one size" |
| Presets of a picture | 147, 150 | Compact look of pinned panels and panels moved into an aside |
| Pictures without areas | 160, 164 | The `arrange` form a panel's inner `arrange` reuses |
| Building blocks table | 180, 182 | The overflow rules inside the Text cell; the Panel row without required or optional |
| Panels | 207–229 | Units, children, arrange, paper, presets |
| Looks | 246–251 | Corners, shadow, border, fill of the paper |
| Worked example | 265, 287 | Panels of 1500×200 in a column; 480×360 in a row |
| What makes it good | 376 | Readable sizes "as seen": 140, 90, 120, 220 |
| Checks | 391 | Cut text; a panel keeps its shape between pictures |

## Clarity problems

- **A. Size on screen is never explained.**
  - What the guide says: `width`/`height` look like a size.
  - What the engine does: they give only the aspect ratio and the children's coordinates; the cell decides the size.
  - Effect: the model cannot predict the seen size of its children, so it cannot follow the "as seen" minimums. A fault even asks it to "make the panel … larger" without saying how.
  - In the drafts: Sol uses `center` `size` 0.94 and `free` shares as size knobs; its stat tiles shrink as more are added.
- **B. Flat panels packed at the top leave the bottom empty.**
  - The panel keeps its proportions in a tall cell, and the worked example (1500×200 in a column) teaches that shape.
  - Two Opus drafts copy it and leave 30–45% of the frame empty.
- **C. `fit` is half documented.**
  - Line 90 says it applies everywhere, but the table lists it only for the bare `{ids}` entry.
  - `fit: fill` stretches the children, contradicting "keeps that shape" (209), and can trip the shape check.
  - No answer uses it.
- **D. The compact look is scattered and incomplete.**
  - "its first words" is read as a few words, but the engine sizes the panel from the whole first text (the P7 bug).
  - The guide does not say:
    - that it is one row and 110 high;
    - when the full look stays;
    - that a preset's parts come first.
- **E. Long text is one dense table cell, with rules but no numbers.**
  - The floors in the code are 56 seen in a panel, and 80 (56 in a footer) for text alone in a leaf; the guide never states them.
  - Line 376 gives other numbers (140/90/120/220) than the checks (80/56/96/180), so advice and limit cannot be told apart.
  - The rule is restated differently at lines 103 and 391.
- **F. Required, optional and defaults are unclear.**
  - The panel row looks as if every field is needed.
  - Defaults the guide does not state:
    - `width`/`height`: the preset's units, else 600×400;
    - `paper`: `light`;
    - `children`: optional with a preset.
- **G. `arrange` has two shapes.**
  - In `contents` it is a word: `"arrange": "row"`.
  - Inside a panel it is a list with `layout` and `area`.
- **H. The guide contradicts the engine:**
  - "one template … one size": the engine groups by equal units, and only for packed entries;
  - "keeps that shape" is false with `fit: fill`;
  - "first words" (compact).
- **I. Name clashes.**
  - `fill` already means `fit: "fill"`, `look.fill` and `show.fill`.
  - `size` already means center `size` and diagram `size`.

## Recommended Panels section (outline)

1. What a panel is: paper that holds children and moves as one; panels nest; to put something on a panel, make it a child.
2. Fields as a table: required, optional, default. `width`/`height` are **drawing units for the children, not the size on screen**.
3. Size on screen, per axis: `fill` (default), `fixed` (a share), `hug` (up to a maximum), `match` (siblings take the largest). Say what the reference box is: the cell, the `free` box, or the box in a parent panel. Say "to make a panel larger, give it a larger area, cell or share, not larger units".
4. What the children do when the panel's shape differs from its units.
5. Text that does not fit, numbers stated once: a title or label shrinks to 70% of its box, never below 56 seen, then "…" and a fault. A body shows the lines that fit, then "…". A `hug` panel grows first.
6. Compact look: when it applies, what it shows (first icon and the whole first text), and that it follows the panel's size, so keep the first text to 1–3 words.
7. Presets as a table (none of 22 answers uses them today).
8. The panel checks, listed once.
9. "Which mode when": a four-row table, with one small JSON example per mode.

Delete or point elsewhere so each rule is stated once: lines 90, 94, 104, 147, 150, 180, 182, 209, 229, 376 and 391. For line 376, label the numbers "aim for" against the checks' minimums.

## Open points the P8 phase file must settle before the guide is written

1. Does `fill` keep the panel's proportions (stored answers unchanged) or take the whole box (stored answers change)?
2. What do children do when a panel's shape changes: stretch, lay out again, or keep their shape?
3. Is a `fixed` share a share of the leaf or of the cell?
4. Field names. The proposed `sizing` avoids the overloaded `fill` and `size`.
5. How `hug` and `match` meet the shape check (`shapeChange` 1.3) between key pictures.

Settled by P8.11: the Panels section is built around panel types; open points answered in P8-panel-size.md D1.
