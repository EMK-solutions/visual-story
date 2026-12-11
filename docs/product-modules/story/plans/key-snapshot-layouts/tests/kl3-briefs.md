# KL3 briefs: camera moves (`via`)

Ten plain-language briefs for step KL0.3, in [`apps/story/scripts/briefs/kl3.json`](../../../../../../apps/story/scripts/briefs/kl3.json). Run them with `apps/story/scripts/run-briefs.ts` (`draft kl3-<NN>…`); the baseline run on today's spec is set `kl3-baseline` (KL0.4). Vocabulary: [vocabulary.md](../vocabulary.md) section 7. Judging: [storyboard-briefs.md](../../../test-plans/storyboard-briefs.md).

## Zoom variants

### kl3-01-zoom-details-triage — Hospital patient flow
- **Tests:** zoom into X, details inside (X stays, the layout fills the space below it).
- **Expect (v2):** 1 scene; 2 key snapshots (four departments in a row; the zoom). Second: `via: zoom into Triage`, `layout: column`, `items` Check vitals, Assign priority, Route to a bay, one by one; Triage not listed so it stays near the top; 4 say lines (1 zoom + 3).
- **Today:** `zoom-into` then a second snapshot, or `rail-detail`; Placement fails, type `vocabulary` (no way to keep X at the top with a list below it).
- **Checks:**
  - four departments, in order, none invented;
  - zoom onto Triage with the others fading first;
  - Triage stays near the top;
  - three steps one by one, in order;
  - calm, factual tone.

### kl3-02-zoom-title-services — IT services map
- **Tests:** zoom into X, X as the title.
- **Expect (v2):** 1 scene; 2 key snapshots; second: `via: zoom into Monitoring`, `title: Monitoring`, `layout: column`, 3 items one by one; 4 say lines; the title smaller than the label was.
- **Today:** `zoom-into` plus `title-and-columns`; Placement fails, type `vocabulary` (label cannot move into the title band after a zoom).
- **Checks:**
  - five services kept in order;
  - Monitoring becomes the heading at the top, smaller;
  - three items as a list, one by one;
  - relaxed tone.

### kl3-03-zoom-alone-payroll — Payroll in focus
- **Tests:** zoom into X, X alone.
- **Expect (v2):** 1 scene; 2 key snapshots; second: `via: zoom into Payroll`, `layout: center`, `items: Payroll`, `size: hero`; 2 say lines (1 zoom + 1 new item).
- **Today:** `zoom-into` with no items, or `intro`; Placement partial, type `vocabulary` (size of the zoomed element not settable) or `model`.
- **Checks:**
  - four cost areas one after another;
  - Payroll alone in the middle, much bigger;
  - the 62 percent line kept;
  - formal tone.

### kl3-04-zoom-sidebar-biology — Biology unit lesson plan
- **Tests:** zoom into X, X to the sidebar.
- **Expect (v2):** 1 scene; 2 key snapshots; second: `via: zoom into Genetics`, `layout: sidebar`, `main: Genetics`, `widths: 25%, 75%`, 4 items one by one, `lines: no`; 5 say lines.
- **Today:** `rail-detail` (works, but no widths); Placement partial, type `vocabulary` (no widths).
- **Checks:**
  - four units in order;
  - Genetics icon on the left, about a quarter wide;
  - four topics on the right, in order, one by one;
  - friendly tone.

**Note (kl3-04):** target the key snapshot that shows Genetics on the left and the topics on the right: "Make the left strip a bit narrower, about a fifth of the width." Approvals: every other key snapshot. Expected v2 result: `widths: 20%, 80%`. Expected today: `notApplied` (no field for widths).

## Move on

### kl3-05-move-on-warehouse — Warehouses then routes
- **Tests:** move on, new chapter in new space.
- **Expect (v2):** 1–2 scenes; key snapshots: three warehouses in a row (with a caption line each); then `via: move on`, `title: Delivery routes`, `layout: row` or `column`, 3 items one by one; 1 + 3 say lines for the second.
- **Today:** `travel` pattern exists; Placement partial, type `vocabulary` (title plus items in the new space, captions).
- **Checks:**
  - three warehouses in a row;
  - camera moves to fresh space, nothing from part one left on screen;
  - bold heading and three routes one by one;
  - brisk tone.

### kl3-06-move-on-keep-goal — Reforestation goal stays visible
- **Tests:** move on, keep the goal visible (listed element flies along).
- **Expect (v2):** 1 scene; key snapshots: goal alone (`center`, `hero`); then `via: move on`, `title: Plant 10,000 trees` (the goal moves into the corner), 3 items one by one, `layout: row`; 4 say lines for the second.
- **Today:** `travel` drops the goal or has no title carry-over; Placement fails, type `vocabulary` (no kept title or corner placement).
- **Checks:**
  - the goal is big in the middle first;
  - it shrinks to the top-left corner and stays through the move;
  - three funding sources in order, one by one;
  - energetic tone.

### kl3-07-move-on-retail-topic — Store rollout to online
- **Tests:** move on, slide over to a topic with the heading on the left.
- **Expect (v2):** 1 scene; key snapshots: three stores in a row; then `via: move on`, `layout: sidebar`, `main: Online shop`, 2 items one by one; 3 say lines for the second.
- **Today:** `travel` or `rail-detail`; Placement partial, type `vocabulary` (sidebar after a move).
- **Checks:**
  - three stores in order;
  - camera slides to new space;
  - Online shop big on the left, two items on the right one by one;
  - casual tone.

**Note (kl3-07):** target the key snapshot with the online shop on the left: "Put Online shop in the middle of the left side, much bigger." Approvals: every other key snapshot. Expected v2 result: `main-look` or `size` changes on the `main` item. Expected today: `notApplied` with a reason (no size field for the sidebar item).

## Back to overview

### kl3-08-back-lines-summary — Production lines in one word
- **Tests:** back, each zoom followed by a return; final recap of each item in a word.
- **Expect (v2):** 1 scene; key snapshots: three lines; three `via: zoom into` pictures, each followed by `via: back`; a closing recap with `items` Assembly/Painting/Packaging plus the one-word captions (`— busy` etc.). Each `back` has exactly 1 say line.
- **Today:** `zoom-into` repeated, return is implicit; Placement fails, type `vocabulary` (no `back`, no captions).
- **Checks:**
  - three lines kept in order;
  - zoom then return for each;
  - the word under each icon at the end;
  - dry tone, around the stated length.

### kl3-09-back-hr-pillars — HR pillars revisited
- **Tests:** back, return to the pillars with one emphasized.
- **Expect (v2):** 1 scene; key snapshots: four pillars; `via: zoom into Growth` with 2 items one by one; `via: back` with the pillars again and `size` bigger for Growth (kept element). `back` has 1 say line.
- **Today:** `zoom-into` then a re-shown pillars picture; Placement partial, type `vocabulary` (no size for one element on return).
- **Checks:**
  - four pillars in order;
  - Growth detail shown, two items one by one;
  - return to all four pillars;
  - Growth visibly larger than the others;
  - friendly tone.

### kl3-10-back-saas-whole — Platform zoom out
- **Tests:** back, zoom out to the whole picture.
- **Expect (v2):** 1 scene; key snapshots: `layout: ring`, `main: Platform`, 4 items around it; `via: zoom into Reports` with 2 items; `via: back` with 1 say line, the full picture again.
- **Today:** `hub-and-spoke`, `zoom-into`; return is a repeated snapshot; Placement partial, type `vocabulary` (no `back`).
- **Checks:**
  - platform in the middle, four modules around it;
  - zoom onto Reports, Excel and PDF mentioned;
  - the last picture is the whole platform again, with the closing line said;
  - upbeat tone.

**Note (kl3-10):** target the last key snapshot, the whole platform: "Make the platform in the middle bigger and keep the four modules smaller around it." Approvals: every other key snapshot. Expected v2 result: `main-look` or `size` of `main` changes. Expected today: `notApplied` with a reason.
