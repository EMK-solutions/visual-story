# Storyboard brief test plan

> **Status:** `InProgress` (round 1 on OpenAI `gpt-6-luna`: [report](./ks6-openai-round1.md)). Part of [KS6](../key-snapshot-storyboard-plan.md).

This is a fixed set of everyday briefs for testing the storyboard spec agent (brief → spec) and the revision loop (review notes → revised spec). Each brief is written the way someone who has never seen VisualStory would describe their video: no layout names, no spec fields. Some briefs ask for positions and sizes directly, because people do.

> **Spec v2 (KL2).** The expectations below are in the words of spec v2: layouts, `title` and fields ([vocabulary](../plans/key-snapshot-layouts/vocabulary.md), [spec guide](../storyboard-spec-guide.md)). The round 1 report ([ks6-openai-round1](./ks6-openai-round1.md)) was judged against the patterns of the first spec format and stays as it was. The KL sets are judged with this checklist, with **Layout** for the old Pattern check: [kl2-briefs](../plans/key-snapshot-layouts/tests/kl2-briefs.md), `run-briefs measure` for overlaps and cut-offs.

**Briefs:** [`apps/story/scripts/briefs/cases.json`](../../../../apps/story/scripts/briefs/cases.json); that file is the source of the brief texts. **Runner:** `apps/story/scripts/run-briefs.ts`, run with `draft <case|all>`, `revise <case> <notes.json>` and `show <case>` against the running story app. Runs land in `apps/story/test-runs/set-ks6-openai-r1/`, which opens in the lab's Test runs panel.

## How a case is judged

**First draft.** Each check below is marked pass, partial or fail.
- **Scenes:** the scene count and their order.
- **Key snapshots:** one per picture. Build-ups are not split into one snapshot per item.
- **Layout:** the layout that fits the picture the brief describes, with a `title` where the brief asks for a heading.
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
- **vocabulary:** no layout, look or field can express it.
- **engine:** the compiled storyboard renders wrongly.

## Reading `measure` and the contact sheet

`pnpm --filter @visual-flow/story run-briefs measure <caseId|all> --set <set> [--recompile]` needs no server and no model call. Per case it prints one line: key snapshots, the layouts and `via` names used (`row, zoom into, back`), and the counts of crowded, cut-off, off-frame-line, motion and silence findings. Below it, one line per finding:

- `overlap` / `cut-off` / `off-frame line`: faults of a still.
- `motion: crossing Triage × Beds 41% at 12.4 s (From -> To)`: two seen elements pass through each other on the move, and do not overlap in the still before or after. Thin overlaps (under about 15 px), faint elements (opacity under 0.3), parts and their own parent, lines and backdrops do not count. Check the picture at that time on the sheet (`1.2x`).
- `motion: empty view at 5.4 s`: nothing shows in the middle of a move, as when the old picture is gone before the new one comes in. A move that carries the camera far away may be empty and is not reported.
- `silence: 2.8 s before "Title" at 10.4 s`: nothing is said for over 2.5 s before the picture speaks (2.7 s is the accepted worst case).

The motion findings only report; they never fail a draft. `--recompile` compiles the stored spec text again with today's code: it prints only key snapshots whose boxes changed (`changed  Title`) and says `no longer compiles (reason)` for a spec with a removed pattern or a v1 spec, then goes on. The last line counts all findings.

The contact sheet `/lab/storyboard?set=<set>[&run=<text>]` shows every key still. Add `&steps=1` for a row of small stills under each: its interim stills in order (`1.2a`, `1.2b`; ones that look like the still before are left out) and the worst crossing moment (`1.2x`) with its caption.

## Cases

Snapshot numbers in the notes are the expected ones. Adapt them to the draft you actually get.

### c01 — AI Media Library (manual run `lg6`, verbatim)

**Expect:**
- **Scene 1:**
  - `layout: center` with AI Media Library, size `hero` (the opening);
  - then `title: AI Media Library` over `layout: columns` with `columns: Face detection, Search | Analysis, Data extraction`, one by one, 4 say lines (the opening element moves up into the title band);
  - the title stays larger than the items.
- **Scene 2:**
  - `via: zoom into` Face detection;
  - `layout: sidebar` with 3 items as text, one by one.

**Check:**
- big icons with the label below and no fill: `look: icon-top`;
- the title stays a fixed size, larger than the items;
- the icon on the rail has no label.

**Notes:**
- 1.2: "The icons should be big with the label below each icon, no card background."
- 2.2: "Show the text 'Face detection' below the big icon on the left."
- Approve 1.1.

### c02 — Departments and marketing org chart (manual run `97v`, verbatim)

**Expect:**
- **Scene 1:** one key snapshot, `title: none`, `layout: grid` with `at` (Marketing top-left, Sales bottom-left, Operations top-right, Finance bottom-right), `look: icon-bare`, size `large`, one by one: 4 icons only (no text, no card).
- **Scene 2:**
  - Marketing moves to the title band and gains its label next to it (`title: Marketing`);
  - then an org chart: Manager on top, with 3 reports in a row below. The `tree` layout arrives in KL5; until then a `row` of boxes or a `sidebar` is the closest.

**Check:**
- 4 icons in one key snapshot, not 4 opening snapshots;
- the quadrant order;
- the header move;
- an org chart shape (no `ring`).

**Notes:**
- 1.x: "All four icons should stay visible: Marketing top-left, Sales bottom-left, Operations top-right, Finance bottom-right."
- 2.x: "Show it as an org chart: Manager in a box on top, the three roles in one row below, plain lines without arrows."
- No approvals.

### c03 — Customer onboarding in 4 steps

**Expect:**
- straight into the steps (an opening `center` is allowed but not needed);
- 4 steps left to right, one by one, 4 say lines: `layout: row`.
- Arrows between the steps arrive with `layout: sequence` (KL4).

**Check:** the left-to-right order; whether arrows can be expressed.

**Notes:**
- steps: "Connect each step to the next with an arrow."
- Approve the opening if there is one.

### c04 — Before and after

**Expect:**
- two lists: Before (3 items), then After (3 items);
- `layout: columns` with a title such as "Before vs after", or `layout: row` with `look: container` and two boxes holding their items as sub-items (`compare` arrives in KL5);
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
- `layout: row`, `size: large`. The numbers end up as labels; `look: stat` arrives in KL4.
- The thank-you: `layout: center`, `size: hero`.

**Check:**
- whether the numbers read as numbers;
- the "pop up" timing;
- that the thank-you is not an empty placeholder.

**Notes:**
- KPIs: "Make the numbers much bigger than the words under them."
- Approve the last key snapshot.

### c06 — Pricing tiers

**Expect:**
- `layout: row`, `look: container`, the plans as boxes with their 3 features as sub-items; each key snapshot lists every box it shows (boxes are exempt from the build-up rule, so one key snapshot per plan is fine);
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
- `layout: row`, `look: box` (Frontend, Backend, Database), `reveal: together`;
- then the same boxes as `look: container`, listed again;
- then 3 key snapshots that add the contents, `Frontend [..]` and so on, with 2, 3 and 2 sub-items.

**Check:**
- the chain of looks (box → container → filled);
- the item counts;
- informal tone.

**Notes:**
- Backend box: "Background jobs should be called Workers."
- Approve the `box` and the empty `container` key snapshots.

### c08 — Roadmap Q1–Q4

**Expect:**
- 4 quarters left to right, connected by a line, one by one;
- closest fit: `layout: row`; connecting lines arrive with `layout: timeline` (KL5).

**Check:** the left-to-right order; whether a timeline line can be expressed.

**Notes:**
- roadmap: "Put the quarter (Q1, Q2…) above each item and connect them with one line."
- No approvals.

### c09 — Problem, solution, benefits

**Expect:**
- **Scene 1:** `layout: center` with a warning icon and tone, the problem in a few words.
- **Scene 2:** `layout: center` for StockSync.
- **Scene 3:** 3 benefits, one by one: `title: StockSync` over a `column` or `row`, or `layout: ring` with StockSync as `main`.

**Check:**
- 3 scenes;
- the warning tone;
- confident tone in the say lines;
- the benefits are not split into 3 key snapshots.

**Notes:**
- problem: "Show '20% of sales lost' as a big number under the warning icon."
- Approve the scene 2 key snapshot.

### c10 — Meet the team

**Expect:**
- `layout: grid` or `row`, 5 people, one by one, 5 say lines;
- names and roles: the label is limited to 1 to 3 words, so "Anna CEO" or similar.

**Check:**
- the role is kept;
- the person icon is used;
- a grid layout;
- the name and role sit under the icon (`look: icon-top`); a smaller second line arrives with the caption in KL4.

**Notes:**
- team: "Show the role as a smaller second line under each name."
- No approvals.

### c11 — Platform ecosystem

**Expect:**
- `layout: center` for the platform;
- then `layout: ring` with the platform as `main` and 5 integrations, `lines: yes`, one by one, 5 say lines;
- a closing line ("it all works together"): this is either the 5th line or needs another key snapshot (`center`). It must not be an empty placeholder.

**Check:**
- the brand names are kept;
- icons are picked sensibly for the brands;
- how the closing sentence is handled.

**Notes:**
- hub: "Make the lines flow from each integration into the platform, to show data coming in."
- Approve the opening.

### c12 — Sales funnel

**Expect:**
- 4 stages top to bottom, narrowing, one by one;
- closest fit: `layout: column` (with a title if the brief has one);
- Deals in `accent` or `positive` tone.

**Check:**
- top-to-bottom order;
- the numbers are kept;
- the highlight;
- whether "narrowing" can be expressed.

**Notes:**
- funnel: "Each stage should be narrower than the one above, like a funnel."
- No approvals.
