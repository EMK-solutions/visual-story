# KL5 briefs: tier 2 layouts

Briefs: [`apps/story/scripts/briefs/kl5.json`](../../../../../../apps/story/scripts/briefs/kl5.json) (18 briefs). Set name: `kl5-baseline` (KL0.4 runs it on today's spec; KL5 reruns it). Run: `pnpm --filter @visual-flow/story run-briefs draft all --cases scripts/briefs/kl5.json --set kl5-baseline --provider openai --model gpt-6-luna --host http://localhost:3011`. Judging checklist: [storyboard-briefs.md](../../../test-plans/storyboard-briefs.md) "How a case is judged". Field names: [vocabulary.md](../vocabulary.md).

## Timeline

### kl5-01-timeline-quarters — Product roadmap by quarter
- **Tests:** timeline with 4 stops, quarter above, milestone below, left-to-right placement.
- **Expect (v2):** 1 scene; 1 key snapshot; `layout: timeline`, items `Billing rewrite — Q1` style (caption = quarter, label = milestone), 4 items in order, one by one, lines yes; 4 say lines.
- **Today:** `grid-catalogue` or `title-and-columns`; Placement fails, type `vocabulary` (no timeline, no caption).
- **Checks:**
  - four stops in order Q1 to Q4, evenly spaced on one line;
  - quarter above, milestone below;
  - none invented;
  - formal tone;
  - 4 say lines.

### kl5-02-timeline-history — Twenty-five years of the food bank
- **Tests:** timeline with 5 dates, an opening text that leaves, one stop much larger.
- **Expect (v2):** 1 scene; 2 key snapshots (opening text `Our story`; the timeline); `layout: timeline`, 5 items with year as caption, `2024` with `size: hero` or larger; 5 say lines (+1 for the opening); the opening text leaves.
- **Today:** `intro` then `grid-catalogue`; Placement fails, type `vocabulary` (no timeline; per-item size unavailable).
- **Checks:**
  - opening text, then the line;
  - five dates in order, none invented;
  - 2024 clearly larger;
  - one key snapshot for the build-up;
  - warm tone.

### kl5-03-timeline-now-next-later — Now, next, later
- **Tests:** timeline with 3 stops of different sizes.
- **Expect (v2):** 1 scene; 1 key snapshot; `layout: timeline` (or `columns` with `headers`: judge accepts either, notes which); items Now, Next, Later with their entries; sizes decreasing; 3 say lines.
- **Today:** `title-and-columns` (3 columns); Placement fails, type `vocabulary` (no timeline, no per-item size).
- **Checks:**
  - three stops left to right in order;
  - Now biggest, Later smallest;
  - entries under the right stop;
  - punchy tone;
  - 3 say lines.

**Note (timeline).** Brief `kl5-01-timeline-quarters`; target: the key snapshot that shows the four quarters. Note: "Put the quarter names below the line and the milestones above it." Approvals: every other key snapshot. Expected v2: caption and label swap sides (item fields change). Expected today: `notApplied` (no field for caption position).

## Tree

### kl5-04-tree-org-chart — New operations team
- **Tests:** tree.
- **Expect (v2):** 1 scene; 1–2 key snapshots (an optional opening on Dana); `layout: tree`, `main: Dana Kim (user) — Head of Operations`, items `Leo — Logistics`, `Priya — Procurement`, `Sam — Facilities`, one by one, lines yes; 3 say lines (+1 for an opening).
- **Today:** `hub-and-spoke` (a ring) or `title-and-columns`; roles glued into labels; Placement fails, type `vocabulary` (no tree, no caption).
- **Checks:**
  - Dana on top;
  - three in one row below;
  - plain lines;
  - roles kept;
  - friendly tone.

### kl5-05-tree-divisions — How the hospital group is organised
- **Tests:** tree with a big root, 3 children.
- **Expect (v2):** 1 scene; 1 key snapshot; `layout: tree`, `main: Northside Health` with a larger size, items Hospitals, Outpatient Clinics, Home Care in order, one by one, lines yes; 3 say lines.
- **Today:** `hub-and-spoke` or `title-and-columns`; Placement fails, type `vocabulary` (no tree).
- **Checks:**
  - name at the top and visibly large;
  - three divisions in one row, left to right;
  - lines from the top to each;
  - "every division has its own director" stays in the say text, not as items;
  - calm tone.

### kl5-06-tree-modules — What's inside the platform
- **Tests:** tree, then a second scene with one item alone.
- **Expect (v2):** 2 scenes; scene 1 `layout: tree`, `main: Platform`, 4 items in order, one by one, 4 say lines; scene 2 `layout: center`, `items: Billing`, `size: hero` or large, with `via: zoom into Billing` or a plain change; at least 1 say line.
- **Today:** scene 1 `hub-and-spoke`; scene 2 `zoom-into` or `intro`; Placement fails in scene 1, type `vocabulary` (no tree).
- **Checks:**
  - 2 scenes;
  - Platform above four modules in order;
  - lines down;
  - Billing alone and large in scene 2;
  - dry tone.

**Note (tree).** Brief `kl5-04-tree-org-chart`; target: the key snapshot that shows Dana and the three people. Note: "Show it as an org chart with Dana on top, not in a circle." Approvals: every other key snapshot. Expected v2: `layout: tree`. Expected today: `notApplied` or a silent swap to `title-and-columns` (the judge marks which).

## Compare

### kl5-07-compare-before-after — Warehouse before and after
- **Tests:** compare, left column first.
- **Expect (v2):** 1 scene; 1 key snapshot; `layout: compare`, `headers: Before, After`, `columns` with 3 items each, left revealed first; 6 say lines (or 2 with `reveal: together` per side, judge notes which).
- **Today:** `title-and-columns` (two columns); header and divider missing; Placement partial or fails, type `vocabulary` (no divider, no headers).
- **Checks:**
  - Before left, After right;
  - 3 items each, none invented;
  - a divider between;
  - left revealed before right;
  - energetic tone.

### kl5-08-compare-old-new — Old way vs new way of onboarding
- **Tests:** compare with unequal widths.
- **Expect (v2):** 1 scene; 1 key snapshot; `layout: compare`, `headers: Old way, New way`, `widths: 40%, 60%`, 3 items each; say lines per item.
- **Today:** `title-and-columns`; the widths cannot be set; Placement fails, type `vocabulary` (no widths).
- **Checks:**
  - old left, new right;
  - new about 60% wide;
  - headings above each column;
  - 3 items each in order;
  - casual tone.

### kl5-09-compare-pros-cons — Should we sell online?
- **Tests:** compare, then a closing line alone.
- **Expect (v2):** 1 scene; 2 key snapshots (the comparison; the closing text); `layout: compare`, `headers` for good points and downsides, 3 items each, left first; then `layout: center`, `items: Worth a trial`, `size: hero`; the comparison leaves.
- **Today:** `title-and-columns` then `intro`; Placement partial, type `vocabulary` (no compare headers).
- **Checks:**
  - good points left, downsides right;
  - 3 items each, none invented;
  - the closing words alone and big;
  - the comparison gone in the last picture;
  - professional tone.

**Note (compare).** Brief `kl5-08-compare-old-new`; target: the key snapshot that shows the two columns. Note: "Make the two sides equal in width." Approvals: every other key snapshot. Expected v2: `widths: 50%, 50%`. Expected today: `notApplied` (no field for widths).

## Inputs, system, outputs

### kl5-10-sides-pricing-engine — How the pricing engine works
- **Tests:** sides with 3 inputs, 2 outputs, arrows.
- **Expect (v2):** 1 scene; 1 key snapshot; `layout: sides`, `main: Pricing engine`, `columns: Cost data, Competitor prices, Demand forecast | Suggested price, Margin report`, lines yes; reveal order inputs, engine, outputs; 6 say lines.
- **Today:** `hub-and-spoke` (ring) or `title-and-columns`; arrows direction lost; Placement fails, type `vocabulary` (no sides).
- **Checks:**
  - engine in the middle;
  - inputs left, outputs right;
  - arrows in then out;
  - order: inputs, engine, outputs;
  - none invented.

### kl5-11-sides-warehouse — Where our data goes
- **Tests:** sides with the system larger than the rest.
- **Expect (v2):** 1 scene; 1 key snapshot; `layout: sides`, `main: Data warehouse` with a large `main-look` or size, `columns: CRM, Web shop, Accounting | Dashboards, Board pack, Auditor export`, lines yes; 7 say lines.
- **Today:** `hub-and-spoke`; the main item is not larger; Placement fails, type `vocabulary` (no sides).
- **Checks:**
  - warehouse in the middle and the biggest;
  - 3 sources left, 3 results right;
  - arrows show flow direction;
  - plain tone.

### kl5-12-sides-support-bot — The support bot in one picture
- **Tests:** sides with the system exactly centred.
- **Expect (v2):** 1 scene; 1 key snapshot; `layout: sides`, `main: Support bot (bot)`, `columns: Chat, Email, Voicemail | Instant answer, Human ticket, Refund`, lines yes; 7 say lines.
- **Today:** `hub-and-spoke` or `title-and-columns`; Placement fails, type `vocabulary` (no sides).
- **Checks:**
  - bot centred in the frame;
  - three inputs left, three outputs right;
  - arrows in and out;
  - upbeat tone.

**Note (sides).** Brief `kl5-12-sides-support-bot`; target: the key snapshot that shows the bot with its inputs and outputs. Note: "Leave out the arrows, plain lines are fine." Approvals: every other key snapshot. Expected v2: `lines: no` or plain lines (field change on lines). Expected today: `notApplied` or `lines: no` applied (the judge marks which).

## Sub-bullets

### kl5-13-bullets-findings — Survey findings and their causes
- **Tests:** column with sub-items.
- **Expect (v2):** 1 scene; 1 key snapshot; `layout: column`, 3 items each with `[cause, cause]` sub-items (smaller), one finding at a time; 3 say lines or 7 (sub-items included, judge notes which).
- **Today:** `title-and-columns` with causes as separate items or glued to labels; Placement fails, type `vocabulary` (no sub-bullets).
- **Checks:**
  - three findings down the screen;
  - causes directly under their finding and smaller;
  - 5 causes in total, none invented;
  - one finding at a time;
  - sober tone.

### kl5-14-bullets-agenda — Agenda for the quarterly review
- **Tests:** a kept heading plus nested points down the left.
- **Expect (v2):** 1 scene; 1–2 key snapshots; `title: Agenda`, `layout: column`, items Results `[Revenue, Churn]`, Customers `[Top accounts, Complaints]`, Plan `[Hiring]`; left-aligned block; 8 say lines or fewer per the say rule.
- **Today:** `title-and-columns`; sub-points flattened; Placement partial, type `vocabulary`.
- **Checks:**
  - heading kept at the top;
  - three points with their sub-points under them, smaller;
  - list on the left side;
  - none invented;
  - dry tone.

### kl5-15-bullets-risks — Plant risks and how we handle them
- **Tests:** column or columns with sub-items, risk names prominent.
- **Expect (v2):** 1 scene; 1 key snapshot; `layout: column`, 3 risks each with `[two measures]`, risk label larger than the measures; say lines per the rule.
- **Today:** `title-and-columns` with measures as extra items; Placement fails, type `vocabulary` (no sub-bullets).
- **Checks:**
  - risk first, measures right below;
  - risk names stand out;
  - measures match the brief;
  - one risk at a time;
  - serious but not gloomy tone.

**Note (sub-bullets).** Brief `kl5-13-bullets-findings`; target: the key snapshot that shows the three findings. Note: "Move the causes to the right of each finding instead of under it." Approvals: every other key snapshot. Expected v2: layout changes to `columns` or the item structure changes (the judge marks what the reviser did). Expected today: `notApplied` (no field for the position of sub-items).

## Cycle

### kl5-16-cycle-feedback — Customer feedback loop
- **Tests:** cycle with 4 items, last back to first.
- **Expect (v2):** 1 scene; 1 key snapshot; `layout: cycle`, 4 items in order starting at the top, arrows between neighbours and from the last to the first, one by one; 4 say lines (+1 for a closing line).
- **Today:** `grid-catalogue` or `hub-and-spoke`; Placement fails, type `vocabulary` (no cycle).
- **Checks:**
  - four steps on a circle, none added;
  - arrows between neighbours;
  - closing arrow from Tell customers back to Listen;
  - starting at the top;
  - friendly tone.

### kl5-17-cycle-pdca — Plan Do Check Act
- **Tests:** cycle with 4 fixed positions, clockwise, filling the frame.
- **Expect (v2):** 1 scene; 1 key snapshot; `layout: cycle`, items Plan, Do, Check, Act, clockwise arrows, items not described at length; 4 say lines.
- **Today:** `grid-catalogue` or `hub-and-spoke`; Placement fails, type `vocabulary` (no cycle).
- **Checks:**
  - Plan top, Do right, Check bottom, Act left;
  - clockwise arrows;
  - circle large;
  - only the four words;
  - formal tone.

### kl5-18-cycle-flywheel — Our growth flywheel
- **Tests:** an opening item alone, then a 3-item cycle.
- **Expect (v2):** 1 scene; 2 key snapshots (`Donors` alone, `layout: center`, `size: hero`; then `layout: cycle`, items Donors, Programs, Stories with arrows); the opening item stays and joins the ring; 2 new say lines in the cycle picture (+1 for the opening).
- **Today:** `intro` then `hub-and-spoke`; Placement fails, type `vocabulary` (no cycle, opening not kept in a ring).
- **Checks:**
  - Donors alone and big first;
  - Programs and Stories added;
  - loop of three with arrows back to Donors;
  - energetic tone.

**Note (cycle).** Brief `kl5-17-cycle-pdca`; target: the key snapshot that shows the four steps. Note: "Add a number to each step so people know where to start." Approvals: every other key snapshot. Expected v2: `numbers: yes` is refused by the checker for cycle (the reads rule), so the reviser should say so or choose another way (the judge marks which). Expected today: `notApplied` (no numbers field).
