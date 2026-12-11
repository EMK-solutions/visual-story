# KL4 brief set: stat, caption, status, sequence, highlight

> Status: `ToDo` (written in KL0.3; run in KL0.4, measured again after KL4). Phase: [P0-vocabulary.md](../P0-vocabulary.md) KL0.3; reference: [vocabulary.md](../vocabulary.md).

Briefs: [`apps/story/scripts/briefs/kl4.json`](../../../../../../apps/story/scripts/briefs/kl4.json) (12 briefs; that file is the source of the brief texts). Run with `pnpm --filter @visual-flow/story run-briefs draft all --cases scripts/briefs/kl4.json --set <set>` and `revise <id> <notes.json> --cases scripts/briefs/kl4.json --set <set>`. Set names: `kl4-baseline` (today's spec, KL0.4); later sets are named by KL4. Judging: [storyboard-briefs.md](../../../test-plans/storyboard-briefs.md) "How a case is judged".

## Stat / KPI

### kl4-01-stat-count-up — New customers this quarter
**Tests:** `look: stat`, one number counting up, `size`, `title: none`.
**Expect (v2):** 1 scene; 1 key snapshot; `layout: center` · `items: 12,400 (…) — new customers` · `look: stat` · `size: hero`; 1 say line.
**Today:** `intro` with the number as a plain label; Look/size fails, type `vocabulary` (no `stat` look, no caption line).
**Checks:**
- one key snapshot, nothing else on screen;
- the number is huge and centred;
- "new customers" is a smaller line under it, not part of the number;
- the number counts up (stat look);
- one say line, energetic tone.

### kl4-02-kpi-row-store — Weekly store numbers
**Tests:** a KPI row of 4 with names under the numbers, a heading, `reveal: one by one`.
**Expect (v2):** 1 scene; 1 key snapshot; `title: Store results` · `layout: row` · `look: stat` · 4 items (`1.2M — Sales`, `48K — Footfall`, `37 — Basket`, `2.1% — Returns`), one by one; 4 say lines.
**Today:** `title-and-columns` or `grid-catalogue`; numbers and names glued into labels at one size; Look/size fails, type `vocabulary`.
**Checks:**
- heading on top, four items in one row;
- numbers much bigger than the names;
- order and values kept, none invented;
- 4 say lines, dry tone;
- one key snapshot for the build-up.

### kl4-03-number-with-label — Average wait time
**Tests:** a number with a label under it, placed in the left half (`widths`).
**Expect (v2):** 1 scene; 2 key snapshots (optional opening on the desk work, else 1); `layout: row` · `widths: 50%, 50%` or `layout: columns` with the right column empty · `items: 14 min — average wait, down from 22` · `look: stat`; 1–2 say lines.
**Today:** `intro` or `title-and-columns`; the number sits in the centre; Placement fails, type `vocabulary` (no half-screen placement, no caption line).
**Checks:**
- the number and its label under it, as two sizes;
- it sits in the left half and the right half stays empty;
- "down from 22" is kept;
- calm tone;
- say lines match the picture count.

**Note** (set in KL0.4):
- Brief: `kl4-03-number-with-label`.
- Target: the key snapshot that shows the number with its label.
- Note text: "Make the number bigger and move it to the middle of the screen."
- Approvals: every other key snapshot.
- Expected v2 result: `size: hero` and `layout: center` replace the half-screen placement.
- Expected today: `notApplied` (no field for the stat size), or a size change only; the judge marks which.

## Caption / status

### kl4-04-team-with-roles — Meet the HR team
**Tests:** item caption ` — role` under a name, icons, one row of 4.
**Expect (v2):** 1 scene; 1 key snapshot; `layout: row` · 4 items (`Maria (user) — Head of People`, `Tom (user) — Recruiter`, `Aisha (user) — Payroll`, `Jon (user) — Learning and Development`), one by one; 4 say lines.
**Today:** `grid-catalogue` or `title-and-columns`; roles glued into labels at one size; Look/size fails, type `vocabulary` (no caption).
**Checks:**
- four people in one row, user icons;
- each role in smaller text under the name;
- order kept, roles correct;
- 4 say lines, warm tone;
- one key snapshot for the build-up.

### kl4-05-workstream-status-risk — Cloud migration status
**Tests:** card `status` (`done`, `in-progress`, `todo`, `blocked`), the flag on a risk, a list at the left.
**Expect (v2):** 1 scene; 1 key snapshot; `layout: column` · 4 items (`Network (…, done)`, `Databases (…, blocked, warning)`, `Applications (…, in-progress)`, `Security review (…, todo)`); 4 say lines.
**Today:** `title-and-columns` with text bullets; the states are words in the label; Look/size fails, type `vocabulary` (no status).
**Checks:**
- four items in a list down the left;
- Network done, Applications in progress, Security review not started;
- Databases marked as blocked with a risk flag;
- no extra items;
- formal tone, 4 say lines.

### kl4-06-products-price-line — Membership options
**Tests:** a price line as caption under each product name.
**Expect (v2):** 1 scene; 1 key snapshot; `layout: row` · 3 items (`Basic — 5 dollars a month`, `Family — 12 dollars a month`, `Supporter — 25 dollars a month`), one by one; 3 say lines.
**Today:** `grid-catalogue` or `text-boxes`; price glued into the label; Look/size fails, type `vocabulary` (no caption).
**Checks:**
- three side by side in the order given;
- price in smaller text under each name;
- prices exact, none invented;
- 3 say lines, upbeat tone;
- one key snapshot.

**Note** (set in KL0.4):
- Brief: `kl4-05-workstream-status-risk`.
- Target: the key snapshot that shows the four workstreams.
- Note text: "Mark Applications as blocked too, and put the list in the middle of the screen."
- Approvals: every other key snapshot.
- Expected v2 result: `Applications` gets `blocked` and the layout changes to `center` placement of the column.
- Expected today: `notApplied` (no status field).

## Sequence with arrows

### kl4-07-four-steps-arrows — How a parcel gets to you
**Tests:** `layout: sequence`, arrows between 4 steps, left to right.
**Expect (v2):** 1 scene; 1 key snapshot; `layout: sequence` · `direction: across` · `lines: yes` · 4 items, one by one; 4 say lines.
**Today:** `grid-catalogue` or `title-and-columns` with `lines: no` or a ring; Pattern fails, type `vocabulary` (no sequence layout).
**Checks:**
- four steps in one row, left to right, in the given order;
- an arrow between each neighbour pair, none after the last;
- steps appear one after the other;
- 4 say lines, friendly tone;
- one key snapshot.

### kl4-08-numbered-steps-down — Enrolling in a course
**Tests:** `direction: down`, `numbers: yes`, `widths` (list on the left, narrow).
**Expect (v2):** 1 scene; 1 key snapshot; `layout: sequence` · `direction: down` · `numbers: yes` · 5 items, one by one; 5 say lines; the list in a narrow left area.
**Today:** `title-and-columns` as one column; numbers typed into labels or missing; Placement fails, type `vocabulary` (no number badges, no down sequence).
**Checks:**
- five steps top to bottom, in order;
- numbers 1 to 5 shown next to the steps;
- the list on the left, narrow;
- 5 say lines, patient tone;
- one key snapshot.

### kl4-09-data-pipeline — From sensor to dashboard
**Tests:** a pipeline: chain of boxes with arrows, across the middle.
**Expect (v2):** 1 scene; 1 key snapshot; `layout: sequence` · `look: box` · `lines: yes` · 4 items (`Sensors`, `Collector`, `Cleaning`, `Dashboard`), one by one; 4 say lines.
**Today:** `text-boxes` (no arrows) or `hub-and-spoke`; Pattern fails, type `vocabulary` (no sequence).
**Checks:**
- four boxes in one row across the middle;
- arrows pointing from each box to the next;
- built up from the first to the last;
- 4 say lines, informal tone;
- one key snapshot.

**Note** (set in KL0.4):
- Brief: `kl4-07-four-steps-arrows`.
- Target: the key snapshot that shows the four steps.
- Note text: "Number the steps 1 to 4 and show them from top to bottom instead."
- Approvals: every other key snapshot.
- Expected v2 result: `numbers: yes` and `direction: down`.
- Expected today: `notApplied` (no numbers, no direction), or a silent swap to a column; the judge marks which.

## Highlight one / takeaway

### kl4-10-highlight-each-team — Four teams, one by one
**Tests:** a 2 by 2 grid, then highlight each item in turn (`others: keep`, a bigger look for one).
**Expect (v2):** 1 scene; 1 + 4 key snapshots (the four together, then one per team with that team larger and the others kept); `layout: grid` · `grid: 2 columns` · `others: keep`; 4 + 4 say lines.
**Today:** `grid-catalogue` for the first picture; the highlight steps have no pattern (no emphasis, no keep); Pattern fails, type `vocabulary`.
**Checks:**
- four teams in a 2 by 2 arrangement first;
- one key snapshot per highlighted team, the others still on screen;
- the highlighted team clearly bigger, then back to normal;
- the four results (record amount, 30 villages, doubled, website) kept in the say lines;
- warm tone, about 60 seconds.

### kl4-11-keep-pro-bright — Why Pro is the best deal
**Tests:** `others: dim`, Pro stays in place and bright.
**Expect (v2):** 1 scene; 2 key snapshots (the four plans; Pro with the others dimmed); first: `layout: row` · 4 items; second: `layout: row` · `items: Pro` · `others: dim`; 4 + 1 say lines.
**Today:** `grid-catalogue`, then a second picture that removes the others or repeats all four; Look/size fails, type `vocabulary` (no `dim`).
**Checks:**
- four plans in a row in the given order;
- in the second picture Free, Team and Enterprise are still visible at low opacity;
- Pro stays in the same place, full brightness;
- no plan removed;
- confident tone.

### kl4-12-end-on-one-sentence — Safety first on the line
**Tests:** takeaway: one sentence alone, big, centred; a column and a row before it.
**Expect (v2):** 2 scenes; 3 key snapshots (causes list; three habits in a row; the sentence); `layout: column` · 3 items; `layout: row` · 3 items; `layout: center` · `items: No shortcut is worth an injury.` · `size: hero` · `others: leave`; say lines 3, 3, 1.
**Today:** `title-and-columns` for the lists, `intro` for the sentence; the sentence may keep leftovers on screen; Placement fails, type `vocabulary` (no leave-by-default) or `model`.
**Checks:**
- two scenes, the lists in the right shapes (down, then across);
- the sentence is the last picture, alone, large, centred, nothing else on screen;
- the sentence is exact;
- say lines count per picture;
- serious but human tone.

**Note** (set in KL0.4):
- Brief: `kl4-12-end-on-one-sentence`.
- Target: the key snapshot that shows the final sentence.
- Note text: "Keep the three habits faintly visible behind the sentence."
- Approvals: every other key snapshot.
- Expected v2 result: `others: dim` on the final picture, the three habits listed again or kept.
- Expected today: `notApplied` (no dim, no keep).
