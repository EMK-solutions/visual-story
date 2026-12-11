# Storyboard brief test plan

> **Status:** `InProgress` (round 1 on OpenAI `gpt-6-luna`: [report](./ks6-openai-round1.md)). Part of [KS6](../key-snapshot-storyboard-plan.md).

This is a fixed set of everyday briefs for testing the storyboard spec agent (brief → spec) and the revision loop (review notes → revised spec). Each brief is written the way someone who has never seen VisualStory would describe their video: no pattern names, no spec fields. Some briefs ask for positions and sizes directly, because people do.

**Briefs:** [`apps/story/scripts/briefs/cases.json`](../../../../apps/story/scripts/briefs/cases.json); that file is the source of the brief texts. **Runner:** `apps/story/scripts/run-briefs.ts`, run with `draft <case|all>`, `revise <case> <notes.json>` and `show <case>` against the running story app. Runs land in `apps/story/test-runs/set-ks6-openai-r1/`, which opens in the lab's Test runs panel.

## How a case is judged

**First draft.** Each check below is marked pass, partial or fail.
- **Scenes:** the scene count and their order.
- **Key snapshots:** one per picture. Build-ups are not split into one snapshot per item.
- **Pattern:** the one that fits the picture the brief describes.
- **Content:** every item the brief names is there, and none is invented.
- **Say lines:** the right number, the brief's tone, and each item named as it appears when the brief asks for that.
- **Look, size and reveal:** match what the brief asks for.
- **Placement:** positions, sizes and emphasis the brief asks for are met, or the spec has no way to express them.

**Revision.** Each check below is marked pass, partial or fail.
- **Applied:** the note was carried out.
- **Contained:** nothing else changed.
- **Approvals:** approved key snapshots are identical.
- **No-op:** the spec came back unchanged although the note asked for a change.

**Failure types.**
- **model:** the guide and catalogue allow it and the model got it wrong.
- **guide:** the instructions are unclear or missing.
- **vocabulary:** no pattern, look or field can express it.
- **engine:** the compiled storyboard renders wrongly.

## Cases

Snapshot numbers in the notes are the expected ones. Adapt them to the draft you actually get.

### c01 — AI Media Library (manual run `lg6`, verbatim)

**Expect:**
- **Scene 1:**
  - an `intro` for AI Media Library;
  - then `title-and-columns` with columns Face detection, Search | Analysis, Data extraction, one by one, 4 say lines, `lines: no`;
  - the title stays larger than the items.
- **Scene 2:**
  - `zoom-into` Face detection;
  - then `rail-detail` with 3 items as text, one by one.

**Check:**
- big icons with the label below and no fill: no spec look does this today (the compiler's `emblem`);
- the title stays a fixed size, larger than the items;
- the icon on the rail has no label.

**Notes:**
- 1.2: "The icons should be big with the label below each icon, no card background."
- 2.2: "Show the text 'Face detection' below the big icon on the left."
- Approve 1.1.

### c02 — Departments and marketing org chart (manual run `97v`, verbatim)

**Expect:**
- **Scene 1:** 4 icons only (no text, no card), one by one, which build up into quadrants: top-left, bottom-left, top-right, bottom-right.
- **Scene 2:**
  - Marketing moves to the header (top-left) and gains a text label next to it;
  - then an org chart: Manager on top, with 3 reports in a row below.

**Check:**
- 4 icons in one key snapshot, not 4 intros;
- the quadrant order;
- the header move;
- an org chart shape (no `hub-and-spoke` ring).

**Notes:**
- 1.x: "All four icons should stay visible: Marketing top-left, Sales bottom-left, Operations top-right, Finance bottom-right."
- 2.x: "Show it as an org chart: Manager in a box on top, the three roles in one row below, plain lines without arrows."
- No approvals.

### c03 — Customer onboarding in 4 steps

**Expect:**
- an `intro`, or straight into the steps;
- 4 steps left to right with arrows, one by one, 4 say lines.
- Closest fit: `grid-catalogue` with `arrange: row`. It has no arrows.

**Check:** the left-to-right order; whether arrows can be expressed.

**Notes:**
- steps: "Connect each step to the next with an arrow."
- Approve the intro if there is one.

### c04 — Before and after

**Expect:**
- two lists: Before (3 items), then After (3 items);
- `title-and-columns` (a title such as "Before vs after"), or `boxes-side-by-side` with two boxes;
- After in `positive` tone.

**Check:**
- Before is shown first, then After;
- After is highlighted;
- no items are dropped.

**Notes:**
- comparison: "Put the 'Before' items in a box on the left and the 'After' items in a box on the right."
- Approve 1.1.

### c05 — Quarterly KPIs

**Expect:**
- three big numbers side by side, one by one;
- then a thank-you.
- `grid-catalogue` row, `size` large. The numbers end up as labels, because there is no stat pattern.

**Check:**
- whether the numbers read as numbers;
- the "pop up" timing;
- that the thank-you is not an empty placeholder intro.

**Notes:**
- KPIs: "Make the numbers much bigger than the words under them."
- Approve the last key snapshot.

### c06 — Pricing tiers

**Expect:**
- `boxes-side-by-side`, 3 key snapshots (one per plan), each with its 3 features;
- Pro in `accent` tone.

**Check:**
- the plans are boxes with their contents inside;
- Pro is highlighted;
- each plan has 3 features;
- features with the same text in different plans (such as "support") are deduplicated or reworded to unique labels.

**Notes:**
- Pro: "Add a 'Most popular' badge to Pro."
- Approve the Basic key snapshot.

### c07 — Web app architecture

**Expect:**
- `text-boxes` (Frontend, Backend, Database);
- then `text-to-containers`;
- then `boxes-side-by-side` × 3, with 2, 3 and 2 items.

**Check:**
- the pattern chain;
- the item counts;
- informal tone.

**Notes:**
- Backend box: "Background jobs should be called Workers."
- Approve the `text-boxes` and `text-to-containers` key snapshots.

### c08 — Roadmap Q1–Q4

**Expect:**
- 4 quarters left to right, connected by a line, one by one;
- closest fit: `grid-catalogue` row; connecting lines are not available in it.

**Check:** the left-to-right order; whether a timeline line can be expressed.

**Notes:**
- roadmap: "Put the quarter (Q1, Q2…) above each item and connect them with one line."
- No approvals.

### c09 — Problem, solution, benefits

**Expect:**
- **Scene 1:** an `intro` with a warning icon and tone, the problem in a few words.
- **Scene 2:** an `intro` for StockSync.
- **Scene 3:** 3 benefits, one by one: `title-and-columns` under StockSync, or `hub-and-spoke`.

**Check:**
- 3 scenes;
- the warning tone;
- confident tone in the say lines;
- the benefits are not split into 3 key snapshots.

**Notes:**
- problem: "Show '20% of sales lost' as a big number under the warning icon."
- Approve the scene 2 intro.

### c10 — Meet the team

**Expect:**
- `grid-catalogue`, 5 people, one by one, 5 say lines;
- names and roles: the label is limited to 1 to 3 words, so "Anna CEO" or similar.

**Check:**
- the role is kept;
- the person icon is used;
- a grid layout;
- the name and role sit under the icon (the emblem look again).

**Notes:**
- team: "Show the role as a smaller second line under each name."
- No approvals.

### c11 — Platform ecosystem

**Expect:**
- an `intro` for the platform;
- then `hub-and-spoke` with 5 integrations, `lines: yes`, one by one, 5 say lines;
- a closing line ("it all works together"): this is either the 5th line or needs another key snapshot. It must not be an empty placeholder.

**Check:**
- the brand names are kept;
- icons are picked sensibly for the brands;
- how the closing sentence is handled.

**Notes:**
- hub: "Make the lines flow from each integration into the platform, to show data coming in."
- Approve the intro.

### c12 — Sales funnel

**Expect:**
- 4 stages top to bottom, narrowing, one by one;
- closest fit: `grid-catalogue` column, or `title-and-columns` with one column;
- Deals in `accent` or `positive` tone.

**Check:**
- top-to-bottom order;
- the numbers are kept;
- the highlight;
- whether "narrowing" can be expressed.

**Notes:**
- funnel: "Each stage should be narrower than the one above, like a funnel."
- No approvals.
