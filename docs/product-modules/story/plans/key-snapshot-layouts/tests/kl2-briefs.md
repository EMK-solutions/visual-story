# KL2 briefs: title, columns, widths, rows, grid, leftovers

18 plain-language briefs in [`kl2.json`](../../../../../../apps/story/scripts/briefs/kl2.json) for the tier 1 layouts of KL2. Run them with `pnpm --filter @visual-flow/story run-briefs draft all --cases scripts/briefs/kl2.json --set kl2-baseline ...` (baseline on today's spec, KL0.4); later sets are named in KL0.4 and the KL2 phase file. Notes are applied with `run-briefs revise` (one per item).

Judging: as in the [brief test plan](../../../test-plans/storyboard-briefs.md): pass / partial / fail per check. "Today" names the closest pattern and the check expected to fail, with its failure type.

## Title on / off

### kl2-01-title-none-icons — Store staff flash: no heading

**Tests:** `title: none`, a `row` of three large icon-labels.
**Expect (v2):** 1 scene; 1 key snapshot (or 3 builds in one); no title; `layout: row`, 3 items (Baskets, Price tags, Deliveries) one by one, `size: large`; 3 say lines; no heading text.
**Today:** `grid-catalogue` with `arrange: row`; may add a heading from the intro; Placement fails if a title appears, type `generator`.
**Checks:**
- no heading or title text on screen;
- three icons in one row, centred vertically;
- icons big; order Baskets, Price tags, Deliveries;
- 3 say lines, energetic tone.

### kl2-02-title-stays-above — Week one for new hires

**Tests:** `title` as a new text above a body of four items.
**Expect (v2):** 1 scene; 1 key snapshot; `title: Week one`, `layout: column` or `row`/`grid` for 4 items (judge accepts any tidy body), 4 items one by one; 4 say lines (+1 for the title); the title stays for the whole scene.
**Today:** `title-and-columns` (heading plus one column); expected to pass or partially pass (c01 case).
**Checks:**
- 'Week one' at the top the whole time;
- four items in order below it, none invented;
- the items do not move the heading;
- friendly tone.

### kl2-03-title-dropped-last — Quarter close, then one sentence

**Tests:** a title that goes away; `center` at `hero` size in the last picture.
**Expect (v2):** 1 scene; 2 key snapshots; first: `title: Quarterly close`, 3 items; last: no title, `layout: center`, `items: Books closed on time`, `size: hero`; the first picture leaves (`others: leave`).
**Today:** `title-and-columns` then `intro`; the last picture may keep the heading or leave it only by accident; Placement fails, type `vocabulary` (no way to drop a heading on purpose).
**Checks:**
- heading and three steps in the first picture;
- the heading absent from the last picture;
- the sentence alone, much bigger than before, centred;
- nothing left over from the first picture.

**Note (title).** Brief `kl2-03-title-dropped-last`. Target: the key snapshot that shows the sentence 'Books closed on time'. Note: "Bring back the 'Quarterly close' heading at the top, and keep the sentence in the middle." Approvals: every other key snapshot. Expected v2: that snapshot gets `title: Quarterly close` (the label moves into or is added to the title band). Expected today: `notApplied` (no field for a title on a centred sentence).

## N columns

### kl2-04-columns-three-shifts — Ward shifts in three columns

**Tests:** `columns` with 3 columns, items one by one in column order.
**Expect (v2):** 1 scene; 1 key snapshot; `layout: columns`, `columns: Morning items | Afternoon items | Night items` (headers as the first item or as `headers` once KL4 lands); 9 say lines or one per new item; left to right.
**Today:** `title-and-columns` (headings and one column) or `grid-catalogue`; Placement fails, type `vocabulary` (no per-column item lists).
**Checks:**
- three columns, left to right: Morning, Afternoon, Night;
- the right two tasks under each shift ('Handover' appears twice);
- columns filled one at a time;
- calm tone.

### kl2-05-columns-four-grades — School year in four columns

**Tests:** `columns` with 4 columns, 2 items each.
**Expect (v2):** 1 scene; 1 key snapshot; `layout: columns`, 4 columns with 2 items, each term first, then its items; 12 say lines or fewer if terms and items share beats.
**Today:** `grid-catalogue` with `arrange: grid`; items in rows, not columns; Placement fails, type `vocabulary`.
**Checks:**
- four columns across the screen, equal width;
- each term with its two items, none swapped;
- terms enter from the left, one at a time;
- warm tone, no cut-off text.

### kl2-06-columns-now-next-later — Volunteer programme: now, next, later

**Tests:** `columns` with 3 columns of uneven lengths (2, 1, 3).
**Expect (v2):** 1 scene; 1 key snapshot; `layout: columns`, `columns: food drive, weekend cleanup | winter coat collection | summer camp, school supplies, annual gala`; header labels Now, Next, Later.
**Today:** `title-and-columns` for one list; the three-column split is lost or flattened into a grid; Placement fails, type `vocabulary`.
**Checks:**
- Now, Next, Later in that order from the left;
- 2, 1 and 3 items in their columns;
- columns top-aligned;
- friendly, short.

**Note (columns).** Brief `kl2-05-columns-four-grades`. Target: the key snapshot that shows the four terms. Note: "Make it three columns instead of four: put Summer under Spring." Approvals: every other key snapshot. Expected v2: `columns` has 3 entries, the last holding Spring and Summer items. Expected today: `notApplied` (no field for the number of columns).

## Widths

### kl2-07-widths-narrow-left — Support ticket triage

**Tests:** widths.
**Expect (v2):** 1 scene; 2 key snapshots (opening text; the split picture, one key snapshot); `layout: sidebar`, `main: Inbox (inbox)`, `widths: 20%, 80%`, 4 items in this order, one by one, 4 say lines; the opening text leaves.
**Today:** `rail-detail` (needs Inbox on screen first) or `title-and-columns`; Placement fails, type `vocabulary` (no widths).
**Checks:**
- scene count;
- the four rules kept in order, none invented;
- one key snapshot for the build-up;
- 4 say lines in a calm tone;
- the rail about a fifth of the width.

### kl2-08-widths-third-two-thirds — Server migration before and after

**Tests:** `widths: 33%, 67%` on two columns.
**Expect (v2):** 1 scene; 1 key snapshot; `layout: columns`, `columns: Single server, Manual backups, Slow deploys | Cloud cluster, Nightly backups, Deploys in minutes, Auto scaling`, `widths: 33%, 67%`; old side first.
**Today:** `title-and-columns` or `boxes-side-by-side`; equal halves; Placement fails, type `vocabulary` (no widths).
**Checks:**
- left side about a third, right about two thirds;
- 3 items left, 4 right, order kept;
- old side before the new side;
- informal tone.

### kl2-09-widths-wide-middle — Frame line on the factory floor

**Tests:** three tracks `widths: 25%, 50%, 25%` with a single item on the outer tracks.
**Expect (v2):** 1 scene; 1 key snapshot; `layout: columns`, `columns: Raw steel | Cutting, Welding, Painting, Quality check | Finished frames`, `widths: 25%, 50%, 25%`; left, middle items, right.
**Today:** `title-and-columns` or `grid-catalogue`; equal thirds; Placement fails, type `vocabulary`.
**Checks:**
- middle band about twice as wide as each outer one;
- 'Raw steel' left, 'Finished frames' right;
- four stages in order in the middle;
- left band first, right band last.

**Note (widths).** Brief `kl2-09-widths-wide-middle`. Target: the key snapshot that shows the three bands. Note: "Make the middle band narrower, about 40 percent." Approvals: every other key snapshot. Expected v2: `widths: 30%, 40%, 30%`. Expected today: `notApplied` (no field for widths).

## Rows

### kl2-10-rows-two-rows — Warehouse zones, two rows

**Tests:** `layout: grid` with `rows` of 3 and 3.
**Expect (v2):** 1 scene; 1 key snapshot; `layout: grid`, `rows: Dock, Sorting, Storage | Picking, Packing, Shipping`, 6 items one by one, 6 say lines.
**Today:** `grid-catalogue` (grid, 6 items → 3 columns, so 2 rows of 3 by default); likely a pass or partial; the failure is the row meaning being implicit.
**Checks:**
- two rows of three;
- top row Dock, Sorting, Storage; bottom row Picking, Packing, Shipping;
- top row first;
- upbeat tone.

### kl2-11-rows-uneven — Course map: two and four

**Tests:** uneven `rows` (2 | 4), columns = the longest row.
**Expect (v2):** 1 scene; 1 key snapshot; `layout: grid`, `rows: Algebra, Geometry | Functions, Probability, Statistics, Trigonometry`; 4 columns; the top two centred; 6 say lines.
**Today:** `grid-catalogue`; 6 items fall into 3 columns of 3+3, so the 2 over 4 split is lost; Placement fails, type `vocabulary` (no rows).
**Checks:**
- top row 2 items, lower row 4 items;
- top row before the lower row, lower row left to right;
- the two top items bigger or at least centred above;
- enthusiastic tone.

### kl2-12-rows-thin-top-band — Release day

**Tests:** a small top band (row 1, one item, small) above a row of three; `heights`.
**Expect (v2):** 1 scene; 1 key snapshot; `layout: grid`, `rows: Release 4.2 (rocket) | Faster search, Dark mode, Shared dashboards`, `heights: 15%, 85%`, `size: small` for the band; strip first, then tiles; 4 say lines.
**Today:** `title-and-columns` (heading plus columns) is closest; the strip becomes a title at normal size; Placement fails, type `vocabulary` (no heights, no band).
**Checks:**
- a thin strip across the top with the rocket icon;
- three equal tiles below, taking most of the screen;
- strip first, then tiles in order;
- cheerful tone.

**Note (rows).** Brief `kl2-11-rows-uneven`. Target: the key snapshot that shows the two rows. Note: "Put Statistics in the top row, next to Geometry, so the top has three." Approvals: every other key snapshot. Expected v2: `rows: Algebra, Geometry, Statistics | Functions, Probability, Trigonometry`. Expected today: `notApplied` (no rows).

## Grid cells

### kl2-13-grid-quadrants — Four-corner assessment for the charity

**Tests:** `at` with corner names only → 2×2.
**Expect (v2):** 1 scene; 1 key snapshot; `layout: grid`, `at: Strengths top-left, Weaknesses top-right, Opportunities bottom-left, Threats bottom-right`; 4 items, one line each; 4 say lines.
**Today:** `grid-catalogue` with 4 items → 2×2 in listed order, which happens to match; the risk is the assignment of cells being luck; Placement partial or pass, type `vocabulary` if swapped.
**Checks:**
- 2×2, each quadrant as named;
- the four short lines correct (loyal donors; small staff; new city grants; rising costs);
- filled in the listed order;
- formal tone.

### kl2-14-grid-one-top-right — Ops dashboard tiles

**Tests:** `at` for one item, the rest fill free cells in order.
**Expect (v2):** 1 scene; 1 key snapshot; `layout: grid`, `at: Alerts top-right`, `items: Users, Revenue, Uptime, Alerts` (the others fill top-left, bottom-left, bottom-right); 4 say lines.
**Today:** `grid-catalogue` places the 4th item bottom-right; Alerts is not top-right; Placement fails, type `vocabulary` (no cell placement).
**Checks:**
- Alerts in the top-right corner;
- the other three tiles fill the remaining cells;
- tiles appear one at a time;
- casual tone.

### kl2-15-grid-nine-centre — Customer at the centre

**Tests:** `at` with a centre cell on a 3×3.
**Expect (v2):** 1 scene; 1 key snapshot; `layout: grid`, `at: Customer center, Ads top-left, Email top, Web top-right, Phone right, Mail bottom-right, Chat bottom, App bottom-left, Store left` (clockwise from top-left, the judge accepts any consistent clockwise assignment); 9 items; Customer first.
**Today:** `hub-and-spoke` (a ring, not a square) or `grid-catalogue` with 9 items in reading order; Customer is not at the centre; Placement fails, type `vocabulary`.
**Checks:**
- 3×3 block, Customer in the middle square;
- eight others around it, none missing;
- Customer first, then the others clockwise from the top-left;
- energetic tone.

**Note (grid cells).** Brief `kl2-14-grid-one-top-right`. Target: the key snapshot that shows the four tiles. Note: "Swap Alerts and Users: Alerts goes top-left, Users goes top-right." Approvals: every other key snapshot. Expected v2: `at: Alerts top-left, Users top-right`. Expected today: `notApplied` (no cell placement).

## Leftovers

### kl2-16-leftovers-gone — Risks, then mitigations

**Tests:** `others: leave` (default), scene 1 elements gone in scene 2.
**Expect (v2):** 1 or 2 scenes; 2 key snapshots (risks; fixes); first: `layout: row`, 3 items; second: `layout: row`, 3 items, `others: leave`; 6 say lines.
**Today:** `grid-catalogue` twice; the first picture's items may stay (a known leftover problem); Placement or Fidelity fails when risks remain, type `generator`.
**Checks:**
- three risks side by side in the first picture;
- the second picture shows only the three fixes;
- no risk element left on screen when the fixes arrive;
- serious tone, 6 say lines.

### kl2-17-leftovers-logo-corner — Machine upgrade with company logo

**Tests:** `others: keep` for a shrunken logo in a corner; `look`/size change of the kept element.
**Expect (v2):** 1 scene; 3 key snapshots or 2 (logo alone; logo moves and the title; upgrades); a later one with `others: keep`, `at` or a corner placement for 'Northwind' at `size: small` bottom-right, `layout: row`, items New press, Sensors, Safety gates; the title 'Line 3 upgrade' follows the brief (judge notes if it stays).
**Today:** no way to keep one element and move it to a corner while changing the rest; `intro` then `grid-catalogue`; Placement fails, type `vocabulary` (no keep).
**Checks:**
- logo centred first, then shrunk to the bottom-right corner;
- the logo remains for the rest of the clip;
- three upgrades in a row, one by one;
- the title does not collide with the logo;
- plain tone.

### kl2-18-leftovers-replace-mid-scene — Fleet delivery: swap the picture

**Tests:** replace the picture within one scene: the whole body leaves, a `center` item arrives.
**Expect (v2):** 1 scene; 2 key snapshots; first: `layout: row`, 3 items; second: `layout: center`, `items: One shared route plan`, `size: hero`, `others: leave`; 4 say lines.
**Today:** `grid-catalogue` then `intro`; the old items may stay under the new one; Fidelity fails, type `generator`.
**Checks:**
- the three problems in a row first;
- all three gone in the second picture;
- the phrase alone and big in the middle;
- within one scene, no scene break;
- relaxed tone.

**Note (leftovers).** Brief `kl2-17-leftovers-logo-corner`. Target: the key snapshot that shows the three upgrades. Note: "Move the logo to the top-left corner instead of the bottom-right." Approvals: every other key snapshot. Expected v2: the kept logo's cell becomes `top-left` (a placement field on the kept element). Expected today: `notApplied` (no way to place or keep an element).
