# Spec v3 drafts by two models, judged against the hand versions

Status: `Done` (FA P6.3, 2026-12-17). Plan: [P6](../plans/frame-areas/P6-guide-drafts.md).

## Setup

| | |
|---|---|
| Date | 2026-12-17 |
| Guide version (`guideVersion`) | `38c366e2` (one version for all ten drafts) |
| Guide parts | `business`, `by-content`, `default` (all three parts of the guide; the runner's pace is `by-content`) |
| GPT-6.2 Sol | API (`mixed-run --format v3 --provider openai`), five stories |
| Opus 5.5 | Agent path (H12): one subagent per story, five stories, no agent discarded |
| Judge | gpt-6.2-sol, three runs of `judge-run` on the plan worktree's server (port 3021) |

The agent protocol differs from H12 in one point. H12 expects tool count 0. The Opus agents had file tools. By their reports they used only Read on their own `agent-prompt.md` (on a retry, its `retry-n.md`) and Write on their `answer-n.txt`, read no other file and ran no command; this cannot be proven from what was kept (see *Leaks and limits of this round*). The reason: the lead's context could not carry five prompts of about 37 KB. The agents' answers are in `apps/story/test-runs/v3-agent/` (not committed). The Opus cost is not metered on this path.

## Tables

Output of `scripts/v3-report.ts` (draft / hand). Verdicts and scores are the judge's. Every one of the 21 versions judged got the verdict "fix", the hand versions included, so the verdict does not separate the drafts; the scores do, a little.

### Results

| Story | Model | Faults per attempt | Faults left | Cost (USD) | Verdict | meaning | clarity | style | layout | flow | accuracy |
|---|---|---|---|---|---|---|---|---|---|---|---|
| fa-quarterly-results | GPT-6.2 Sol | 1, 0 | 0 | 0.084 | fix / fix | 3 / 3 | 4 / 4 | 4 / 4 | 4 / 4 | 4 / 4 | 3 / 3 |
| fa-now-next-later | Opus 5.5 (agent) | 2, 0 | 0 | — | fix / fix | 3 / 3 | 4 / 4 | 4 / 4 | 4 / 3 | 5 / 4 | 4 / 4 |
| fa-four-corners | GPT-6.2 Sol | 1, 0 | 0 | 0.089 | fix / fix | 3 / 3 | 5 / 4 | 5 / 4 | 4 / 4 | 4 / 5 | 5 / 4 |
| fa-old-new | Opus 5.5 (agent) | 0 | 0 | — | fix / fix | 3 / 3 | 4 / 4 | 4 / 4 | 3 / 4 | 5 / 5 | 4 / 4 |
| fa-planning-board | GPT-6.2 Sol | 1, 13, 0 | 0 | 0.451 | fix / fix | 4 / 4 | 4 / 4 | 5 / 4 | 3 / 3 | 4 / 3 | 3 / 3 |
| fa-food-bank-history | Opus 5.5 (agent) | 0 | 0 | — | fix / fix | 3 / 3 | 5 / 4 | 4 / 4 | 4 / 4 | 4 / 4 | 5 / 5 |
| fa-org-chart | GPT-6.2 Sol | 0 | 0 | 0.048 | fix / fix | 3 / 3 | 4 / 4 | 5 / 4 | 4 / 4 | 4 / 4 | 5 / 4 |
| fa-genetics | Opus 5.5 (agent) | 1, 0 | 0 | — | fix / fix | 3 / 3 | 4 / 4 | 4 / 4 | 4 / 4 | 4 / 4 | 5 / 5 |
| fa-keep-goal | GPT-6.2 Sol | 0 | 0 | 0.049 | fix / fix | 3 / 3 | 3 / 5 | 5 / 4 | 4 / 4 | 5 / 3 | 5 / 4 |
| fa-place-route | Opus 5.5 (agent) | 9, 0 | 0 | — | fix / fix | 4 / 4 | 3 / 4 | 4 / 5 | 4 / 3 | 4 / 4 | 4 / 4 |

Attempts per story, in table order of each model: Sol 2, 2, 3, 1, 1 (9 in all); Opus 2, 1, 1, 2, 2 (8 in all).

### Features

| Story | Model | Pictures | Without areas | Templates | Splits | Contents | Presets |
|---|---|---|---|---|---|---|---|
| fa-quarterly-results | GPT-6.2 Sol | 4 / 4 | 0 / 0 | header-main, grid / header-main | 0 / 0 | ids 1, center 2, row 2, free 1 / ids 1, slots 3, column 1 | texts 1, timing 3 / stagger 2 |
| fa-now-next-later | Opus 5.5 (agent) | 2 / 3 | 0 / 0 | grid / grid | 0 / 9 | ids 4, column 6 / ids 4, column 6 | reveal 1, dim 1 / reveal 2 |
| fa-four-corners | GPT-6.2 Sol | 4 / 1 | 0 / 0 | header-main, grid / grid | 0 / 4 | ids 8, center 1, free 1, column 1 / ids 5, center 4 | timing 3 / reveal 1 |
| fa-old-new | Opus 5.5 (agent) | 2 / 2 | 0 / 0 | grid / compare | 0 / 4 | ids 3, column 3 / ids 3, column 3 | reveal 2, dim 1 / reveal 2, dim 1 |
| fa-planning-board | GPT-6.2 Sol | 13 / 12 | 0 / 0 | header-main / grid | 0 / 43 | ids 1, free 13 / ids 14, slots 7, column 22, center 2 | texts 5, stagger 4, timing 6 / dim 5, texts 1, stagger 5, timing 1 |
| fa-food-bank-history | Opus 5.5 (agent) | 6 / 2 | 0 / 0 | main, grid / main, header-main | 0 / 0 | ids 2, row 5, center 5 / ids 2, diagram:timeline 1 | dim 4 / reveal 1 |
| fa-org-chart | GPT-6.2 Sol | 5 / 2 | 0 / 0 | header-main, grid / header-main | 0 / 0 | ids 1, center 5, free 4 / ids 1, center 1, diagram:tree 1 | timing 4 / reveal 1 |
| fa-genetics | Opus 5.5 (agent) | 3 / 3 | 0 / 0 | header-main, grid / header-main, grid | 0 / 0 | ids 1, row 1, center 2, column 1 / ids 1, row 1, center 1, column 1 | reveal 2, texts 1 / reveal 2, camera 2, walkthrough 1, lit 1 |
| fa-keep-goal | GPT-6.2 Sol | 5 / 5 | 0 / 0 | header-main, grid / main, header-main-footer | 0 / 0 | ids 5, center 1, row 4 / center 4, ids 1, row 1 | texts 1, timing 1 / pin 1, camera 3 |
| fa-place-route | Opus 5.5 (agent) | 12 / 11 | 0 / 3 | header-main, grid / grid | 0 / 0 | ids 6, center 1, column 2, free 10 / ids 1 | reveal 1, dim 1, texts 1, stagger 1, timing 6 / dim 6, camera 8, via 2, timing 3 |

Neither model wrote `walkthrough`, `lit` or the compact look in any draft (the Presets column of the draft side has none of them; the hand versions have `walkthrough` and `lit` in fa-genetics). The guide leaves them out and no model reached for them. In fa-genetics the draft did something else where the hand version has `walkthrough` and the camera zoom: a `topic | list` grid plus `texts`, with no camera. Neither model used a diagram: the hand versions use `diagram:timeline` and `diagram:tree`; the models built the timeline and the tree from chips, rows and cards instead.

## Notes by eye

The lead looked at the stills and the moves in the gallery. The first reading: the drafts of both models are clean and readable; none is broken. The models used areas sensibly: a header, columns, an aside, a timeline as a row of chips. The judge's own notes are in `test-runs/gallery-judge/` (not committed). The lead looked only briefly at four-corners, keep-goal, now-next-later and old-new; their notes lean on the judge.

| Draft | What reads well | What is weak |
|---|---|---|
| Sol quarterly results | Clear build of the recap. | The stat tiles shrink as more are added; keys 3 and 4 have them small and low. The big icon in key 4 adds little. The new-customers number is red, so a win looks like a problem (the judge noted it too). |
| Sol four corners | Judge: legible, the active point is easy to spot even in the completed grid. | Judge: most icons name a topic and do not show what makes it a strength, weakness or opportunity. Looked at only briefly. |
| Sol planning board | Clear columns. It writes the dimming by hand as opacity 0.55 (no `dim` preset) and has no split. | Tiles too small in tall columns; the lower half of every column is empty. Notes are tiny: "8 planned", "5 completed", "Dropped · Only 3 customers asked", "Not started", "5 items / 5 people". |
| Sol org chart | Clean, with a divider between the head and the team. | The content uses the top 60% of the frame in every key. |
| Sol keep goal | Judge: the in-place reveal of the three sources under the persistent goal. | Judge: the cards name the sources and do not show that they fund the target. Looked at only briefly. |
| Opus now-next-later | Judge: a stable board, easy to follow. | Judge: the cards show little beyond their labels. Looked at only briefly. |
| Opus old-new | Judge: the step-by-step reveal builds a comparison and moves nothing already seen. | Judge: the payoff (a laptop ready on day one) is read, not seen. Looked at only briefly. |
| Opus food bank | Good. Year chips form the timeline, one card per year, big final numbers. | The title card in key 1 is left-aligned and small for a title. |
| Opus genetics | A clear agenda, then the topic opens with its subtopics. | The lower half of the frame is empty (keys 1 to 4 and the Genetics picture). Icons repeat the labels. |
| Opus route | The strongest draft. It keeps the map fixed, draws the route as a line with dashed stairs, compares 400 m with 40 m, and ends with the items side by side on one shelf. | The stat captions are small ("walked for one parcel", "items side by side"). The top of the last picture is empty. The judge: branches and parallel lines make one worker's journey harder to follow. |

Which v3 parts each draft used is in the features table: all ten use areas and the templates `header-main`, `grid` or `main`; none is without areas; presets are `reveal`, `dim`, `texts`, `stagger`, `timing`; Sol's planning board and Opus's route use many `free` contents.

## Cost

| | USD |
|---|---|
| GPT-6.2 Sol drafts (five stories) | 0.7211 |
| Opus 5.5 drafts (agent path) | not metered |
| Judge, `v3-sol` (5 versions) | 0.1984 |
| Judge, `v3-opus` (5 versions) | 0.2475 |
| Judge, `v3-hand` (11 versions, one extra: the Agenda) | 0.4552 |
| Total metered | 1.6222 |

## Conclusions

- Both models can write spec v3 with few retries. Opus needed fewer attempts (8 for five stories against Sol's 9; its first attempts had 0, 0, 1, 2 and 9 faults). Sol's planning board is the one expensive story: 13 faults in the second attempt, 0.45 USD of the 0.72.
- The judge calls all 21 versions "fix"; the drafts score about as well as the hand versions (the hand versions are ahead in some flow scores, the drafts in some style and accuracy scores). The hand versions are not a clear gold.

### Weak spots shared by both models

1. **Empty space.** Content packs at the top of `main` and leaves 30 to 45% of the frame empty at the bottom: Opus genetics (keys 1 to 4 and Genetics), Sol org chart (all keys), Sol quarterly results (keys 3 and 4), Sol planning board (lower half of every column). The bottom-band check (`DESIGN_LIMITS.emptyBand`, 24%, in `free/design-faults.ts`, `spaceFaults`) did fire in round 1 for four stories, and the final drafts passed it, yet the space is still empty. Engine gap, from reading the code (not yet measured on the stills): backdrops and tall plates hide empty space. the check takes the lowest edge of everything seen except plates, lanes, shapes and maps larger than half the frame (`isBackdrop`). An area's backdrop plate or a card that stretches to the foot of its area is under half the frame, so it counts as content, and the bottom of the content lies low although the things on it do not. It also fires only if the empty band is more than twice the top band, and it looks at key pictures only. So a tall column with small tiles passes. Engine gap: measure the space by the things on the pictures (text, icons, stats, drawings), not by their backdrops.
2. **Small text.** Notes are about 20 px on the frame and too small to read: Sol planning board ("8 planned", "5 completed", "Dropped · Only 3 customers asked", "Not started", "5 items / 5 people"), Opus route ("walked for one parcel", "items side by side" under its 400 m and 40 m stats). The 56 minimum for labels (`panelTextHeight`, `smallTextHeight` for footer areas only) does not cover these. Engine gap: text minimums for notes in panels and for stat captions.
3. **Icons repeat the labels** (the judge's main note on several drafts: four corners, genetics, now-next-later, food bank, org chart). Guide gap, next round: say what an icon should show (the thing, or what makes it matter), not repeat the label.
4. **Colour.** In Sol's quarterly results the new-customers number is red, so a win looks like a problem. The judge noted the same for the hand churn card. Guide gap: colour carries good or bad, not only emphasis.

### Weak spots by model

- Sol: more free contents and more small pieces (planning board, 13 pictures), so more tiny text; reached 13 faults once.
- Opus: fewer retries, one story with a first attempt of 9 faults (route, 12 pictures); empty top or bottom on two drafts.

### Leaks and limits of this round

- **P1: the guide leaks a hand grid.** The guide (`core.md:86`) shows the grid `["header header header", "now next later"]`, which is the hand answer's own grid, and the Opus now-next-later draft took it. The plan's H3 and its guide section 6 contradict each other.
- **N6: two made-up examples come near drafted stories.** The "The warehouse" free picture (fa-place-route) and the 2x2 "Four offices" (fa-four-corners).
- **P2: the Opus agents had file tools.** They used only Read on their own prompt or retry file and Write on their answer file, but this cannot be proven from what was kept. Decision 3 and H12 step 5 asked for no tools. The drafts are kept, labelled `opus-5.5 (agent)`. A clean rerun needs the prompt inline or an Anthropic key.

### Next round

- Engine (not this PR): use the vertical space when content is short (fill or centre in the area); text minimums for notes and stat captions; change the band check as in point 1.
- Guide: what an icon should show; colour and meaning; nothing else changed in this round (one guide version).
- Guide, from the review: made-up area names in examples (for example `"plan build ship"`), never a drafted story's grid; the shape of a `via` entry, `{ "snapshotId", "durationSeconds" }` (Sol's planning board lost round 1 to a string `via`); rename the warehouse and four-offices examples; names start with a letter, and `nav` or `nav-…` gets the nav role.
- Keep all ten drafts as gallery versions (`v3-sol`, `v3-opus`); the drafts' stills are in `test-runs/gallery-judge/`, not committed.
