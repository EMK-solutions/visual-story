# Storyboard studio, round 1: storyboard against animated draft

Status: `Done` (SB P6, 2026-12-19). Plan: [P6](../plans/storyboard-studio/P6-test-round.md).

The first round of the Storyboard studio on real model calls: business stories made as a **storyboard** (*Create storyboard*), as an **animated draft** (*Create animated draft*) and **updated once with notes**, both versions judged. The budget cut the round to three complete stories, so by the round's own rule no criterion gets a formal verdict; two of them (cost and time) fail whatever the missing stories would show. The update worked in every story where it ran.

## Setup

| | |
|---|---|
| Date | 2026-12-19, paid calls from 14:43 to 15:12 (about 37 minutes) |
| Stamp | `2026-12-19T14-35-33.825Z` (dry run of P6.4, then `storyboard-round --run`) |
| Guide versions (`guideVersion`) | key frames `91023a42` (also the update), animated `6d42bbeb`; one version per mode for all six stories |
| Prompt sizes | system 39 727 characters (key frames) and 37 714 (animated); user 1 081 to 2 763 (key frames) and 1 001 to 2 683 (animated) |
| Model | GPT-6.2 Sol (`openai` / `gpt-6.2-sol`), written into each storyboard's settings |
| Judge | `gpt-6.2-sol` through `/api/judge`, rubric `gallery/judge-rubric.md`, no expected style for either mode |
| Settings | the studio's defaults: style *Business*, pace *Balanced (by content)*, theme *Midnight*, font Inter, no goal |
| Server | the plan worktree's dev server, `http://localhost:3011` |
| Cap | USD 3.00; spent **USD 2.8919** (ledger of `round.json`; `Total: $2.89 of $3.00.` below) |

**Stories and scenes.** `monthly-planning-board` used its author scenes (`words.scenes.md`: two scenes with titles and *What it shows*); the other five got scene titles cut by paragraph in the brief (words unchanged, no *What it shows*):

| Story | Segments | Scenes (title, first paragraph) |
|---|---|---|
| `monthly-planning-board` | 13 | the two author scenes |
| `weekly-warehouse-status` | 6 | *This week* (1), *Twelve weeks* (4), *Next week* (6) |
| `project-status-erp` | 7 | *The four workstreams* (1), *Progress and go-live* (6) |
| `roadmap-update` | 7 | *Now, next, later* (1), *What changed* (5) |
| `hiring-steps` | 7 | *Five steps* (1), *How long it takes* (7) |
| `order-to-cash` | 7 | *From order to cash* (1), *Where orders wait* (7) |

**Notes of the update** (rules of P6 § The round; targets picked by code from v1's sheet, `chooseUpdateTargets`): one frame note on the key frame that covers the segment named in the brief, one approval on the first other key frame, one key-visual note on the key visual not seen in the approved frame that is in the most frames (`applicable`), or, when every key visual is in the approved frame, on the one in the most frames (`blocked`: the right answer lists it in `notApplied`). Key-visual note text, the same for all: "Make this stand out more in every frame it is in: a stronger colour and a little larger."

| Story | Frame note on (segment) | Frame note text | Targets picked |
|---|---|---|---|
| `monthly-planning-board` | s5 | Show the portal tile split in two halves, the done half green and the open half amber, so "half done" is seen at a glance. | frame `p3` (1.3), approved `p1`, key visual `payments` (applicable) |
| `weekly-warehouse-status` | s3 | Mark Tuesday on a strip of the five weekdays and show the three-hour stop there, instead of a sentence. | frame `p3` (1.3), approved `p1`, key visual `threshold-chart` (applicable) |
| `project-status-erp` | s4 | Give the warehouse stream an amber status colour and show the two late scanner interfaces as two small items under it. | frame `p4` (1.4), approved `p1`, key visual `reporting` (blocked) |
| `roadmap-update` | s6 | Show the phone view tile in the Next column with an arrow from Later, instead of a new list. | frame `p6` (2.2), approved `p1`, key visual `phone-view` (applicable) |
| `hiring-steps` | s5 | Show the half day as a small group of three people around one task, not as a text card. | not run (budget) |
| `order-to-cash` | s7 | Mark the credit check in red with "2 days" beside it, and dim the other steps. | not run (budget) |

**What the guard skipped** (reserves: key frames 0.30, animated 0.60, update 0.35, each judge 0.12; a step runs only when spent + its reserve ≤ the cap):

| Story | Skipped for the budget | Skipped because a version is missing |
|---|---|---|
| `roadmap-update` | animated (spent 2.50 + 0.60) | judge of the animated draft |
| `hiring-steps` | animated, update, judge of the storyboard (spent 2.89) | judge of the animated draft |
| `order-to-cash` | storyboard, animated | update, both judges |

So **three stories ran all five steps** (planning board, warehouse, ERP); `roadmap-update` has no animated draft; `hiring-steps` has only its storyboard; `order-to-cash` has nothing.

## Results

The seven tables of `summary.md`, as `roundTables` writes them (rebuilt with `storyboard-round --summary` after the rounding fix of this step, which changed only the update's median seconds from `73.05000000000001` to `73.1`).

### Runs

| Story | Segments | Scenes | Storyboard: answers · faults per answer · left | Storyboard: USD · s | Animated: answers · faults per answer · left | Animated: USD · s | Storyboard / animated cost |
|---|---|---|---|---|---|---|---|
| monthly-planning-board | 13 | 2 | 2 · 20, 0 · 0 | $0.348 · 305.2 s | 3 · 1, 13, 0 · 0 | $0.416 · 328.9 s | 0.84 |
| weekly-warehouse-status | 6 | 3 | 3 · 14, 1, 0 · 0 | $0.245 · 166.2 s | 3 · 1, 2, 0 · 0 | $0.231 · 157.2 s | 1.06 |
| project-status-erp | 7 | 2 | 3 · 2, 3, 0 · 0 | $0.239 · 160.4 s | 1 · 0 · 0 | $0.081 · 68.5 s | 2.93 |
| roadmap-update | 7 | 2 | 3 · 8, 5, 0 · 0 | $0.292 · 212.1 s | — | — | — |
| hiring-steps | 7 | 2 | 3 · 6, 2, 1 · 1 | $0.260 · 181.8 s | — | — | — |
| order-to-cash | 7 | 2 | — | — | — | — | — |

Total: storyboard $0.83, animated $0.73, ratio 1.14; stories at or under a third: 0 of 3.
Median time of a storyboard run: 181.8 s.

### Updates

| Story | Answers · faults per answer (fixed) | Outcome | Frame note | Key-visual note (case) | Approval carried | USD · s |
|---|---|---|---|---|---|---|
| monthly-planning-board | 1 · 0 (0) | kept | applied | applied (applicable) | yes | $0.140 · 110.4 s |
| weekly-warehouse-status | 1 · 0 (0) | kept | applied | applied (applicable) | yes | $0.066 · 40.5 s |
| project-status-erp | 2 · 1 (0), 0 (0) | kept | applied | not-applied (blocked) | yes | $0.140 · 84.4 s |
| roadmap-update | 1 · 0 (0) | kept | applied | applied (applicable) | yes | $0.086 · 61.7 s |
| hiring-steps | — | — | — | — | — | — |
| order-to-cash | — | — | — | — | — | — |

Kept with the frame note applied: 4 of 4.

### Judge

| Story | Version | Verdict | meaning | clarity | style | layout | flow | accuracy | Stills | USD |
|---|---|---|---|---|---|---|---|---|---|---|
| monthly-planning-board | storyboard | bad | 4 | 2 | 4 | 3 | 4 | 3 | 11 | $0.065 |
| monthly-planning-board | animated | fix | 3 | 3 | 4 | 3 | 4 | 3 | 12 | $0.070 |
| weekly-warehouse-status | storyboard | fix | 4 | 4 | 5 | 4 | 3 | 4 | 6 | $0.039 |
| weekly-warehouse-status | animated | bad | 3 | 2 | 4 | 4 | 3 | 4 | 6 | $0.040 |
| project-status-erp | storyboard | fix | 3 | 4 | 5 | 4 | 4 | 5 | 7 | $0.045 |
| project-status-erp | animated | fix | 3 | 4 | 5 | 4 | 4 | 5 | 7 | $0.044 |
| roadmap-update | storyboard | fix | 4 | 3 | 5 | 3 | 4 | 5 | 7 | $0.044 |
| roadmap-update | animated | — | — | — | — | — | — | — | — | — |
| hiring-steps | storyboard | — | — | — | — | — | — | — | — | — |
| hiring-steps | animated | — | — | — | — | — | — | — | — | — |
| order-to-cash | storyboard | — | — | — | — | — | — | — | — | — |
| order-to-cash | animated | — | — | — | — | — | — | — | — | — |
| Mean | storyboard | — | 3.8 | 3.3 | 4.8 | 3.5 | 3.8 | 4.3 | — | — |
| Mean | animated | — | 3.0 | 3.0 | 4.3 | 3.7 | 3.7 | 4.0 | — | — |

### Key visuals and recurrence

| Story | Key frames | Key visuals | Median frames per key visual | Largest size spread | Recurring elements (storyboard / animated) | Stills carrying an element (storyboard / animated) |
|---|---|---|---|---|---|---|
| monthly-planning-board | 11 | 7 | 4 | 1.78 | 20 / 22 | 10 of 10 / 11 of 11 |
| weekly-warehouse-status | 6 | 2 | 3 | 7.11 | 3 / 3 | 5 of 5 / 3 of 5 |
| project-status-erp | 7 | 4 | 5 | 1.31 | 5 / 5 | 6 of 6 / 6 of 6 |
| roadmap-update | 7 | 5 | 3 | 1.07 | 18 / — | 6 of 6 / — |
| hiring-steps | 7 | 5 | 7 | 1 | 6 / — | 6 of 6 / — |
| order-to-cash | — | — | — | — | — / — | — / — |

### Hints

| Story | Frame | Moves | Sentence | Keeps |
|---|---|---|---|---|
| monthly-planning-board | 1.1 | — | — | — |
| monthly-planning-board | 1.2 | move, build | The five completed tiles slide from Planned to Done one by one in the order they are named. | customer-portal, partner-reports, dark-mode, invoice-layout, reminder-emails, excel-export, login-fix, price-page, october-title, planned-heading, progress-heading, done-heading |
| monthly-planning-board | 1.3 | move, build | The portal tile slides into In progress and takes on its Half done label. | customer-portal, partner-reports, dark-mode, invoice-layout, reminder-emails, excel-export, login-fix, price-page, october-title, planned-heading, progress-heading, done-heading |
| monthly-planning-board | 1.4 | morph, build | The portal tile grows and unfolds four smaller tiles beneath it as the other work recedes. | customer-portal, partner-reports, dark-mode, october-title, planned-heading, progress-heading, done-heading |
| monthly-planning-board | 1.5 | build | Green Live labels appear on the top pair, followed by orange Not built labels on the bottom pair. | customer-portal, partner-reports, dark-mode, portal-login, order-list, payments, portal-invoices, october-title, planned-heading, progress-heading, done-heading |
| monthly-planning-board | 1.6 | morph, build | The four parts fold back into the half-done portal tile while Not started appears on the two tiles still in Planned. | customer-portal, partner-reports, dark-mode, invoice-layout, reminder-emails, excel-export, login-fix, price-page, october-title, planned-heading, progress-heading, done-heading |
| monthly-planning-board | 2.1 | replace | The header changes to November as October’s five completed tiles leave Done and the unresolved tiles stay put. | customer-portal, partner-reports, dark-mode, planned-heading, progress-heading, done-heading |
| monthly-planning-board | 2.2 | build | Mobile checkout, the usage dashboard, and the privacy data export arrive one by one at the top of Planned. | customer-portal, partner-reports, dark-mode, november-title, planned-heading, progress-heading, done-heading |
| monthly-planning-board | 2.3 | morph, build, move | The portal opens, leaving Login and Order list under Live in October and keeping Payments and Invoices in progress, then Partner reports slides up beside the new work and both projects are marked Carryover. | customer-portal, partner-reports, dark-mode, mobile-checkout, usage-dashboard, privacy-export, november-title, planned-heading, progress-heading, done-heading |
| monthly-planning-board | 2.4 | move, replace | Dark mode slides below the board and changes to Dropped beside the request count, while the two live portal parts leave with the October record. | customer-portal, partner-reports, dark-mode, payments, portal-invoices, mobile-checkout, usage-dashboard, privacy-export, november-title, planned-heading, progress-heading, done-heading |
| monthly-planning-board | 2.5 | morph, replace | Payments and Invoices fold into the single portal tile, and the note about dark mode gives way to five teammate symbols beneath the five-item board. | customer-portal, partner-reports, mobile-checkout, usage-dashboard, privacy-export, november-title, planned-heading, progress-heading, done-heading |
| weekly-warehouse-status | 1.1 | — | — | — |
| weekly-warehouse-status | 1.2 | move, morph, count | The warehouse shrinks and settles lower on the left as two figures beside it count up to the shipping results. | warehouse, site-title |
| weekly-warehouse-status | 1.3 | morph, replace | The warehouse recedes as the shipping figures give way to a left-to-right view of the Tuesday stoppage and Wednesday recovery. | warehouse, site-title |
| weekly-warehouse-status | 2.1 | replace | The recovery diagram gives way to a wide band above the 95% line, putting this week in a twelve-week context. | site-title |
| weekly-warehouse-status | 2.2 | build | A single red marker and its 91% label appear below the unchanged line to show the early-November exception. | threshold-chart, site-title |
| weekly-warehouse-status | 3.1 | replace | The delivery chart gives way to the warehouse and Monday’s schedule, with the added second shift highlighted beneath the first. | site-title |
| project-status-erp | 1.1 | — | — | — |
| project-status-erp | 1.2 | build | Finance comes forward as its green marker and ledger update appear. | finance, purchasing, warehouse, reporting, review-header |
| project-status-erp | 1.3 | build | Purchasing comes forward and adds a second green marker, this time for the supplier data load. | finance, purchasing, warehouse, reporting, review-header |
| project-status-erp | 1.4 | build | The warehouse card comes forward and adds an orange warning beside the scanner delay. | finance, purchasing, warehouse, reporting, review-header |
| project-status-erp | 1.5 | build | Reporting comes forward as the red marker and the note about the missing data owner complete the board. | finance, purchasing, warehouse, reporting, review-header |
| project-status-erp | 2.1 | replace, build | The workstream board gives way to the elapsed weeks first, then the larger task completion measure. | review-header |
| project-status-erp | 2.2 | replace, build | The progress measures give way to Reporting and its Friday deadline, then an arrow connects that condition to the March 1 date. | review-header |
| roadmap-update | 1.1 | — | — | — |
| roadmap-update | 1.2 | build | The two features fill the Now column in turn, then get a shared December shipping label. | roadmap-title, now-label, next-label, later-label, next-slot-one, next-slot-two, later-slot |
| roadmap-update | 1.3 | build | Offline mode fills the first slot under Next, followed by Phone view in the second. | pdf-export, single-sign-on, roadmap-title, now-label, next-label, later-label, december, later-slot |
| roadmap-update | 1.4 | replace | Partner API takes the open slot under Later while the rest of the roadmap stays put. | phone-view, pdf-export, single-sign-on, offline-mode, roadmap-title, now-label, next-label, later-label, december |
| roadmap-update | 2.1 | move | The rest of the board clears as Phone view and Partner API move into separate lanes showing where each started last quarter. | phone-view, partner-api |
| roadmap-update | 2.2 | move, build | Phone view slides straight up from Later to Next, leaving an upward arrow and a note about customer requests. | phone-view, partner-api, phone-track, api-track |
| roadmap-update | 2.3 | move, build | Partner API slides down into Later, leaving a downward arrow as the partner readiness note appears beneath it. | partner-api, phone-view, phone-track, api-track, up-arrow, customer-demand |
| hiring-steps | 1.1 | — | — | — |
| hiring-steps | 1.2 | move, build | The five steps slide down and the first stays bright as the manager's note appears above it. | brief, recruit, call, team, offer, heading |
| hiring-steps | 1.3 | replace, build | Recruiting lights up as the job posting replaces the note and the sorted applications appear beside it. | brief, recruit, call, team, offer, heading |
| hiring-steps | 1.4 | replace | The sorted applications give way to a candidate and the manager connected by one phone call. | brief, recruit, call, team, offer, heading |
| hiring-steps | 1.5 | replace | The call gives way to a shared worktable with the task at the center. | brief, recruit, call, team, offer, heading |
| hiring-steps | 1.6 | replace, build | The offer replaces the worktable, then a calendar appears beside it to show the usual wait after the session. | brief, recruit, call, team, offer, heading |
| hiring-steps | 2.1 | replace | The total replaces the offer timing, and the first and last steps stand out to mark what it covers. | brief, recruit, call, team, offer |

### Faults

| Fault | Count |
|---|---|
| Key frame "…": its hint keeps "…", which is not seen in "…". | 23 |
| Invalid project: story.elements.#.content.parts.#.attrs.fill: a colour is #hex, none, tone:<role> or url(#<gradient>) | 12 |
| Snapshot "…": areas.rows.#: a track is "…", a share like "…" or a percentage like "…" | 7 |
| Picture "…": labels in panels too small to read: "…" (#), "…" (#), "…" (#). A text in a panel must be at least # high as seen: make the panel or the area that arranges it larger. | 5 |
| Picture "…": the bottom #% of the frame is empty. Move things down or make them larger. | 5 |
| Picture "…": text too small to read: "…" (#). A text box must be at least # high as seen, camera included; its letters are about half of it. | 4 |
| Picture "…": labels in panels too small to read: "…" (#). A text in a panel must be at least # high as seen: make the panel or the area that arranges it larger. | 3 |
| Invalid project: story.elements.#.content.parts.#.attrs.stroke: a colour is #hex, none, tone:<role> or url(#<gradient>) | 2 |
| Picture "…": text too small to read: "…" (#), "…" (#), "…" (#), "…" (#), "…" (#), "…" (#), "…" (#), "…" (#), "…" (#), "…" (#), "…" (#), "…" (#), "…" (#), "…" (#), "…" (#), "…" (#), "…" (#). A text box must be at least # high as seen, camera included; its letters are about half of it. | 2 |
| Picture "…": text too small to read: "…" (#), "…" (#), "…" (#), "…" (#), "…" (#), "…" (#), "…" (#), "…" (#), "…" (#), "…" (#), "…" (#), "…" (#), "…" (#). A text box must be at least # high as seen, camera included; its letters are about half of it. | 2 |

### Spend

| Step | Calls | USD | Median s |
|---|---|---|---|
| key-frames | 5 | $1.384 | 181.8 |
| animated | 3 | $0.728 | 157.2 |
| update | 4 | $0.433 | 73.1 |
| judge-key-frames | 4 | $0.193 | 11.2 |
| judge-animated | 3 | $0.154 | 11.4 |

Total: $2.89 of $3.00.
Key-frames basis: 809 output tokens and 9.23 s per answer and segment (median of 5 runs).

## Criteria

The round's rule (P6 § Pass criteria): criteria are evaluated on the stories whose five steps all ran, and at least four complete stories are needed for a verdict. **Three ran**, so by the rule every criterion is *no verdict* and a finding. Two of them fail whatever the missing stories would show, and are marked so.

| ID | Criterion | Verdict | Numbers |
|---|---|---|---|
| R1 | AC-SB-003-1 to 4 on real answers: every *Create storyboard* kept a version, at least 5 of 6 with no faults left | **no verdict** | 5 of 5 run kept a version; 4 of 5 with no faults left (`hiring-steps` kept one: the bottom 24% of its first frame empty); `order-to-cash` not run, so "every story" and "5 of 6" are open |
| R2 | AC-SB-003-5: storyboards' total ≤ a third of the animated drafts', and 5 of 6 stories ≤ a third | **fail** (decided: 3 stories already above a third, so 5 of 6 cannot be reached) | total $0.83 against $0.73, ratio **1.14**; per story 0.84, 1.06, 2.93; 0 of 3 at or under a third |
| R3 | "a reviewable storyboard in about a minute": median *Create storyboard* run ≤ 90 s | **fail** (decided: all five runs took 160 s or more) | median **181.8 s** over 5 runs (160.4 to 305.2 s) |
| R4 | AC-SB-003-6 (eye): the hints say what moves and what stays, in line with the words, for 5 of 6 | **no verdict**; pass for 5 of 5 kept storyboards (below), confirmed by the lead, 2026-12-19, from the report's evidence | `order-to-cash` has no storyboard; with the five confirmed, 5 of 6 is met (`hiring-steps` on the sheet only) |
| R5 | The update: 4 of 6 kept with the frame note applied; a `blocked` note listed with a reason; no fixed-frame fault in a kept round | **no verdict**; the thresholds are met by the four that ran | 4 of 4 kept, frame note applied in 4; the one `blocked` note listed in `notApplied` with a reason; fixed-input faults 0 in all 5 answers |
| R6 | Picture quality: storyboard mean ≥ animated mean − 0.5 for meaning, clarity, layout, accuracy | **no verdict**; the threshold is met on the data | all judged (4 storyboards, 3 drafts): meaning 3.8 / 3.0, clarity 3.3 / 3.0, layout 3.5 / 3.7, accuracy 4.3 / 4.0; the three pairs only: 3.7 / 3.0, 3.3 / 3.0, 3.7 / 3.7, 4.0 / 4.0. Reported only: style 4.8 / 4.3, flow 3.8 / 3.7 |

### R4 by story: proposed by the implementer, confirmed by the lead

Read from each storyboard's sheet (the *Hints* table: moves, sentence, keeps, against the words of the two frames), the judge's stills in the round folder and the judge's notes. The studio page (`/create`, step 4 and *Rough play*) was not opened in this step.

| Story | Proposed | Reasons |
|---|---|---|
| `monthly-planning-board` | pass | Ten hints, each naming what moves in the order it is spoken and what stays (the board headings and tiles), e.g. 1.3 "The portal tile slides into In progress and takes on its Half done label" for "The customer portal is only half done". Weak spots: 2.3 packs three moves into one long sentence; `keeps` lists up to 12 raw ids. The judge's `bad` is about the picture (near-black tile names on dark cards, Dark mode still under November's *Planned*), not about the hints. |
| `weekly-warehouse-status` | pass | 1.2 (`move, morph, count`: the warehouse shrinks, two figures count up) fits "We shipped 9,600 orders, and 97% left on time"; 2.2 (`build`: one red marker below the unchanged 95% line) fits "the one exception"; the scene changes are `replace` and keep only the title. The size spread of 7.11 is the warehouse shrinking, as 1.2 says. |
| `project-status-erp` | pass | One `build` per workstream in spoken order, each saying which card comes forward and its status colour; still 1.4 shows exactly that (Warehouse lit with an orange *At risk*, Reporting dim). 2.1 and 2.2 say what gives way and what is built. |
| `roadmap-update` | pass | The board fills column by column as spoken; 2.2 "Phone view slides straight up from Later to Next, leaving an upward arrow and a note about customer requests" matches still 2.2. Remarks: 1.4 uses `replace` for a tile that fills an empty slot (the sentence reads like `build`); 2.1's switch to last quarter's positions is in the hint but, as the judge says, not signposted in the picture. |
| `hiring-steps` | pass, on the sheet only | The hints follow the five steps in order (`replace` for each step's picture, the row of steps kept) and say what replaces what. The round drew and judged no stills of it (budget), and its storyboard kept one fault (first frame, bottom 24% empty). |
| `order-to-cash` | — | Not run (budget). |

Confirmed by the lead, 2026-12-19, from the report's evidence (the stills, the sheet data and the judge's notes; `hiring-steps` on the sheet only).

### What follows

- **US-SB-003 stays `InProgress`**: R2 fails (and R1, R4 have no verdict). The product doc, README and roadmap rows stay `InProgress`.
- **ADR-010 stays `Proposed`**: R2 and R3 fail; R1, R4, R5, R6 have no verdict. P6.7 links this report from its *Consequences*.

## Storyboard against animated draft

**Cost.** On the three stories with both: storyboard $0.83, animated $0.73, ratio **1.14**. The plan expected 0.5 to 0.8 (*Expected cost*), the product doc says "about a fifth" (*Why this flow* 2), AC-SB-003-5 asks for at most a third. Per story: planning board 0.84 ($0.348 / $0.416), warehouse 1.06 ($0.245 / $0.231), ERP 2.93 ($0.239 / $0.081: the animated draft passed on its first answer, the storyboard needed three).

Where it goes (from the answers' `usage`, the three paired stories):

| | Storyboard | Animated |
|---|---|---|
| Answers | 8 (2, 3, 3) | 7 (3, 3, 1) |
| Input tokens | 137 364 | 120 629 |
| Output tokens | 55 734 | 48 709 |
| Output tokens per answer and segment | 1 043, 809, 669 | 747, 761, 839 |

Over all five storyboard runs: 14 answers (2.8 per run; four of five needed three), median **809** output tokens and **9.23 s** per answer and segment (the key-frames basis). The animated basis in code (five runs of 2026-12-17) is 534 tokens and 7.15 s; this round's three animated runs wrote 747 to 839 tokens and took 8.4 to 9.8 s per answer and segment. So a storyboard answer is not shorter than an animated one: it writes every frame's boxes, a hint per frame and the key visuals, and the prompt it is sent is as long.

**Time.** Median storyboard run 181.8 s (160.4 to 305.2 s); animated runs 68.5 to 328.9 s (median 157.2 s). Three answers are the usual storyboard run, and each one is about as long as an animated answer.

**Judge.** Means over the judged versions above (storyboard / animated): meaning 3.8 / 3.0, clarity 3.3 / 3.0, style 4.8 / 4.3, layout 3.5 / 3.7, flow 3.8 / 3.7, accuracy 4.3 / 4.0. Verdicts: storyboards `bad`, `fix`, `fix`, `fix`; drafts `fix`, `bad`, `fix`. The two `bad` verdicts (planning-board storyboard, warehouse draft) have the same cause: near-black text on dark panels (clarity 2 in both). The judge's other notes repeat across modes: cards that restate the words instead of showing the work, empty bands above or below the content, amber used for both a setback and a planned addition.

**Key visuals and recurrence.** Every storyboard carried an element from each key still to the next (10 of 10, 5 of 5, 6 of 6, 6 of 6, 6 of 6); the drafts did so in 11 of 11, 3 of 5 and 6 of 6. Key visuals per storyboard: 7, 2, 4, 5, 5, in a median of 3 to 7 frames each. Size spreads are small (1.0 to 1.78) except the warehouse (7.11), whose hint shrinks the building on purpose.

**By eye** (stills of the judge in the round folder):
- *Planning board*: one board through both months, tiles moving between columns; the tile names are dark navy on navy cards and hard to read in every still; October's leftovers stay on November's board.
- *Warehouse*: clear stills; the stoppage and recovery as two panels with an arrow is the strongest one; the twelve-week band is a solid band, not twelve weeks.
- *ERP*: a four-card dashboard built card by card, status colours right; the cards name the status instead of showing it.
- *Roadmap*: Now/Next/Later columns filled in order; the moves of 2.2 and 2.3 are shown with arrows; the column labels of the last three stills are nearly invisible.
- *Hiring steps*: not drawn in the round (no judge, budget); seen on its sheet only.

## The update

| Story | Answers · faults per answer (fixed) | Frame note | Key-visual note (case) | Approval carried | Fixed in the kept version | USD · s |
|---|---|---|---|---|---|---|
| `monthly-planning-board` | 1 · 0 (0) | applied | applied (applicable) | yes | frames p1, p2, p6, p7, p8, p11; 6 key visuals | $0.140 · 110.4 s |
| `weekly-warehouse-status` | 1 · 0 (0) | applied | applied (applicable) | yes | frames p1, p2, p6; key visual `warehouse` | $0.066 · 40.5 s |
| `project-status-erp` | 2 · 1 (0), 0 (0) | applied | not applied (blocked) | yes | frames p1, p6; 3 key visuals | $0.140 · 84.4 s |
| `roadmap-update` | 1 · 0 (0) | applied | applied (applicable) | yes | frames p1, p2; 4 key visuals | $0.086 · 61.7 s |

- 4 of 4 kept with the frame note applied; no answer broke a fixed frame (0 fixed-input faults in 5 answers); 3 of 4 passed on the first answer. ERP's first answer had one still fault (a text too small to read), not a fixed-input fault.
- ERP's blocked note was listed in `notApplied` with the reason "Reporting appears in the approved key frame p1. Unlock p1 to strengthen its colour and enlarge it consistently across all its frames." That is the right answer (P5's strict fixed input).
- The updates were not judged (budget, P6 deviation 6), so whether the notes made the pictures better is not measured.
- Measured, for a later update estimate (from the four `update.json`): cost per update $0.066 to $0.140 (median $0.113, total $0.433); per answer and segment **668** output tokens (median of 751, 586, 519, 764) and **7.62 s** (median of 8.49, 6.75, 6.03, 8.81); input about 15 500 to 21 400 tokens per answer (prompt, base answer and notes). An update cost 0.27 to 0.59 of its storyboard.

## Faults

The ten most frequent faults over every answer of the round are in the *Faults* table above. What they say:
- **The hint's `keeps` rule** is the most frequent fault (23) and the only hint fault: in each case a title or heading id (`board-title`, `review-header`, `roadmap-title`, `heading`) listed as kept into a frame where it is not seen (mostly at a scene change). It was in 5 answers of 4 storyboard runs and caused **2 retries on its own** (ERP answer 2, roadmap answer 2). P3's Risks asked for the retries caused by **move words and combination rules: there were none** (0 in the 19 answers made with the key-frames guide: 14 storyboard and 5 update answers).
- **Colours in drawings** (14, one answer: the warehouse storyboard's first answer wrote drawing part colours that are neither `#hex` nor `tone:<role>`).
- **Area track syntax** (7: `hiring-steps` answer 1 and ERP answer 1 wrote a row track the schema refuses).
- **Text too small** in panels or as seen (16 over the rows of the table; most in the planning board's first storyboard answer, 11 of its 20 faults, and the planning board's second animated answer).
- **Empty bottom of the frame** (5); the one fault left in a kept storyboard (`hiring-steps`) is of this kind.

## Estimates

**Key-frames basis** (filled in P6.5, `ESTIMATE_BASIS['key-frames']` in `apps/story/src/lib/server/storyboard-estimate.ts`): 809 output tokens and 9.23 s per answer and segment, median of 5 GPT-6.2 Sol storyboard runs of this round (1 043, 809, 669, 887, 754 tokens; 11.74, 9.23, 7.64, 10.1, 8.66 s). Source line: "Median per answer of 5 GPT-6.2 Sol storyboard runs, SB P6 round, 2026-12-19 (test-runs/storyboard-round/2026-12-19T14-35-33.825Z/)".

**At the dry run** the studio said "not measured" for key frames in all six stories and gave the animated estimate from the 2026-12-17 basis. Against the measured runs (the key-frames estimate is computed with `estimateMode`'s formula, the new basis and the prompt sizes in each `prompts.json`; "one" is one answer, "most" three):

| Story | Animated estimate (dry run): one – most | Animated measured | Key-frames estimate now: one – most | Key-frames measured |
|---|---|---|---|---|
| `monthly-planning-board` | $0.090 – $0.311 · 93 – 279 s | $0.416 · 328.9 s (3 answers) | $0.126 – $0.442 · 120 – 360 s | $0.348 · 305.2 s (2) |
| `weekly-warehouse-status` | $0.052 – $0.174 · 43 – 129 s | $0.231 · 157.2 s (3) | $0.069 – $0.236 · 55 – 166 s | $0.245 · 166.2 s (3) |
| `project-status-erp` | $0.057 – $0.193 · 50 – 150 s | $0.081 · 68.5 s (1) | $0.077 – $0.265 · 65 – 194 s | $0.239 · 160.4 s (3) |
| `roadmap-update` | $0.057 – $0.193 · 50 – 150 s | — | $0.077 – $0.265 · 65 – 194 s | $0.292 · 212.1 s (3) |
| `hiring-steps` | $0.057 – $0.193 · 50 – 150 s | — | $0.077 – $0.265 · 65 – 194 s | $0.260 · 181.8 s (3) |
| `order-to-cash` | $0.057 – $0.193 · 50 – 150 s | — | $0.077 – $0.265 · 65 – 194 s | — |

Two of three animated drafts cost more than the estimate's "most" (planning board, warehouse): the 2026-12-17 basis (534 tokens per answer and segment) is below this round's 747 to 839. The storyboards land near "most" because most runs need three answers; two of five are a little above it (warehouse, roadmap).

## Findings for the lead

Nothing was fixed in P6 for a finding, except the report table's rounding (item 5), which the lead asked for in this step.

1. **The core premise of the plan is refuted by the measurement.** The plan and the product doc rest on a storyboard costing about a fifth, at most a third, of an animated draft. Measured: **1.14** in total, 0.84 to 2.93 per story, 0 of 3 at or under a third (R2 fails). Causes, with numbers:
   - *Same-size prompt*: the key-frames guide is an overlay of the v3 guide (39 727 characters against 37 714), so every answer sends about 10 000 input tokens in both modes, and every retry sends the chat again.
   - *More output per segment*: 809 tokens per answer and segment against the animated basis of 534 (and 747 to 839 in this round's drafts); a storyboard writes every frame's boxes, a hint per frame and the key visuals.
   - *More retries*: 2.8 answers per storyboard run (four of five needed three) against 2.3 per animated run; on the paired stories 8 answers against 7 and 137 364 input tokens against 120 629.

   Options for the product owner: (a) shrink the key-frames guide: drop the sections a storyboard does not use (motion, timing, move presets, the animated answer format) instead of overlaying the whole v3 core; (b) fewer retries: fix the `keeps` rule's most common trigger (titles at scene changes, item 7), or allow two rounds for storyboards and keep the version with its faults shown, as P3 already does on the third; (c) a cheaper model from the catalogue for storyboards, the expensive one for the animated draft; (d) **reframe the value** as steerability and approval rather than cost: the round shows that the update works (item 3), and a storyboard plus one update costs about the same as an animated draft that cannot be steered frame by frame. Either way AC-SB-003-5 and *Why this flow* 2 must change; recommendation: (d) with (a) and (b) as a follow-up plan measured in round 2.
2. **Storyboards are slower, not faster.** Median 181.8 s against the promised "about a minute" (R3 fails); every run took 160 s or more, mainly three answers each of about the length of an animated answer. The same levers as item 1 apply; the studio's estimate already shows this honestly (key frames now measured).
3. **The update works well.** 4 of 4 kept with the frame note applied, approvals carried in 4 of 4, the `blocked` key-visual note correctly refused with a reason, 0 fixed-input faults in 5 answers, 3 of 4 on the first answer, $0.066 to $0.140 and 40 to 110 s. This is the strongest result of the round and supports option (d). Recommendation: a roadmap row *Update estimate* from the measured 668 tokens and 7.62 s per answer and segment, and judge updates in the next round.
4. **The budget was too small for six stories.** At this round's pace a complete story costs about $0.73 (storyboard 0.277, animated 0.243, update 0.108, judges 0.048 and 0.051, means of the runs above), so six cost about **USD 4.4**; the plan's typical estimate was 2.2 (4.3 "if retries are common", which they were). The guard cut `order-to-cash`, most of `hiring-steps` and the roadmap's draft, leaving three complete stories and no formal verdict. A full round needs a cap of about **USD 5** (the reserves must fit before the last calls). Finishing this round instead (the missing roadmap draft and judge, the hiring draft, update and judges, all of `order-to-cash`) would cost about **USD 1.5**; `--run <stamp>` continues the ledger, but the cap is stored in `round.json`, so raising it is the lead's decision.
5. **Unrounded median in the *Spend* table** (`73.05000000000001`, a mean of two float seconds): fixed in this step. `roundTables` rounds the medians of seconds (the *Spend* column and the median storyboard run) to one decimal (`secondsMedian` in `storyboard-round-report.ts`, test "rounds a median of seconds to one decimal"); `summary.md` and `summary.json` were rebuilt with `--summary` (no request) and copied to the main checkout's round folder.
6. **The main checkout shows the copied storyboards as untracked.** `C:\EMK-Dev\VisualStory` is on `feat/story-time-slider-under-strip`, whose `.gitignore` lacks `apps/story/storyboards/` (on `dev` since SB P1, `.gitignore` line 58), so `git status` there lists `apps/story/storyboards/` (the six `sb-round-1-*` folders). Harmless; it goes away when that branch takes `dev`. Do not commit them.
7. **The `keeps` rule makes retries.** 23 faults, 2 retries on its own, all on a title or heading listed as kept into a frame without it. Recommendation: one guide line ("keeps names only what is seen in both frames; a title that changes at a scene is not kept"), or leave titles out of the check; a decision for the follow-up plan, not P6.
8. **Low contrast is not caught by any check.** Both `bad` verdicts (one storyboard, one draft) are near-black text on dark panels on *Midnight*, seen in the stills. Recommendation: a contrast check in the still faults; also check whether the tone given at key-frames assembly (P5 review round 3) picks a dark text colour on cards (the planning board's tile names).
9. **The animated estimate is too low.** Its basis (534 tokens, 7.15 s) is below this round's drafts (747 to 839 tokens, 8.4 to 9.8 s); two of three drafts cost more than the estimate's "most". Recommendation: refresh `ESTIMATE_BASIS.animated` from this round's three runs (or a later, larger set).
10. **Picture quality is not worse.** The storyboards score at or above the drafts on meaning, clarity and accuracy and 0.2 lower on layout (R6 met on the data), and carry their elements across every key still. Worth confirming with complete stories.

## Changes since the approved plan

The product owner asked for a summary of the scope changes and the key implementation changes since the plan was approved (2026-12-19). Sources: each phase file's *Deviations* and *Review*, the master plan's *Decisions* and progress log.

Scope:
1. **Steps**: P2 five steps, P3 six, P4 six, P5 seven, P6 seven (the master plan had four or three); same scope apart from the items below.
2. **Routes added**: `GET /api/storyboard-presets` (P1: *Customise* needs the preset texts), `POST /api/storyboards/<id>/restore` (P1 review, product owner: only *Restore* changes the current version; autosave never does), `GET /api/storyboard-examples` (P2), `GET /api/storyboards/<id>/estimate` (P4); the route mode is `update`, not `revise` (P5).
3. **Reorder** by *Move up* / *Move down* and Alt+arrows, not drag (P2, product owner).
4. **Long pastes** in scene fields: a counter near the limit and a note when a paste is cut (P4.5; plan finding PL1, product owner's choice).
5. **A transition hint holds one to three move words** with three combination rules, not one word (P3, product owner).
6. **The animated draft** goes through `/api/storyboard-agent` and opens in step 4's player, not `/api/v3-agent` and a separate page (P4).
7. **Step 4 has a view-only version picker** (P4); *Compare* and *Restore* came in P5 as planned. *Restore* has no confirmation (nothing is lost).
8. **Notes and approvals belong to the version they were written on** (approvals are a new list in the document); an update carries the approvals of the frames that stayed fixed (P5).
9. **Strict fixed input** (product owner): only a frame named by a note (on the frame, its scene, a key visual seen in it, or a story note) may change; every other frame must stay exactly the same, checked by code. Stricter than AC-SB-005-2, which fixed only approved frames.
10. **An update that still breaks fixed frames after three answers is not kept**; code never patches a fixed frame back (P5).
11. **An update keeps the words of its base version; an animated draft cannot be updated** (P5).
12. **No estimate for an update** (P5); this round measured one (see *The update*).

P5 review rounds, decided by the product owner (or under the standing instruction to take the recommendation):

13. **The model's own icons and, with the theme *Let the model choose*, the palette are part of the fixed check** (round 1): an update may not redraw an icon or recolour a tone that a fixed frame shows.
14. **A note ignored without a reason shows as not applied** (round 1, "Not carried out, and the model gave no reason."), not as *Applied*.
15. **An update that changes nothing stops at once and shows the reasons** (round 2): when the model changes nothing and says why for every note, no retry is sent, nothing is kept, and step 4 shows each note with its reason.
16. **The key-visual card's warning** ("in an approved frame, so an update cannot change its look") shows only when the card has a note (round 2).
17. **Toneless elements get a tone in storyboards** (round 3, standing instruction): every coloured element of a storyboard gets a tone at assembly, so an element added in a noted frame no longer recolours a fixed one by its position. Animated drafts and older stories keep their colours.

Key implementation changes:
1. **Estimates** from three sources (the storyboard's last run, measured runs with the price list, else "not measured"), no model call; animated measured on five runs of 2026-12-17; key frames filled from this round (P4, P6.5).
2. **Progress per scene is shown after the answer**; the route answers once, no streaming (P4).
3. **The studio draws stills itself**, reusing the lab's still rendering but not its review components (P4).
4. **Key-frames checks leave out motion and silence faults** (fault scope `stills`): the model writes no moves (P3). Extra checks: one beat per frame in order, no `reveal` on a key frame, camera and `count` words must fit the two frames (P3). In *Rough play* lines are drawn only after their ends (P3 review).
5. **The key-frames guide is an overlay of the v3 guide** (`core.md`), not a copy (P3); P1 added the `{{STAGE}}` slot so the stage sentence follows the theme (the guide's hash changed). This round shows the price of the overlay (finding 1).
6. **The fixed check covers more than ids and boxes**: the same seen elements, element records, camera, segments, the model's own icons and, with *Let the model choose*, the palette (including drawing tones and default tones of a kind); engine-numbered elements matched by their base id; a fixed frame's hint and title may change; an order check added in round 1 was removed in round 2 (it faulted fixed frames through engine-drawn elements). A fault on a number the model wrote as before quotes the values to set (P5, review rounds 1 to 4).
7. **Colour by tone, not by position**: every coloured element of a storyboard (plates and list rows included) gets a tone at assembly (P5 review rounds 3 and 4).
8. **Bugs fixed on the way**: a blank *What it shows* stopped versions from saving (on `dev` since P3, fixed in P5.7); the store now checks the version cap, the folder id and the project before writing (P1, P3).
9. **P6**: the judge reads storyboard versions; a runner for the business set (`storyboard-round`), since the P3 runner takes only frame-area stories and keeps no version.

P6's own changes (the phase file's *Deviations*, and what the round did):
1. **Seven steps** instead of three: the judge on a storyboard version, the round plan and its guard, the tables, the runner and its free dry run, the paid round with the key-frames estimate, this report, the statuses.
2. **New code in a phase planned as docs**: `/api/judge` and the still page read a storyboard version (the round must not write into the committed gallery), and a business-set runner `storyboard-round` with a spending guard and a ledger.
3. **The set**: the planning board (the only story with author scenes) and five of the business `round-1` sub-set, whose scenes are cut by paragraph in the brief (the words unchanged).
4. **The budget cut the set**: at USD 3 the guard skipped `order-to-cash`, most of `hiring-steps` and the roadmap's animated draft; three stories are complete (finding 4).
5. **Judged**: the storyboard (v1) and the animated draft of each story, not the updates (budget).
6. **No update estimate in code** (nothing reads it); the measured numbers are in this report.
7. **`estimateMode` gains an optional table of bases**, so the "not measured" branch keeps a test.
8. **ADR-010's status follows the round**; **AC-SB-003-6** is proposed by the implementer and confirmed by the lead.
9. **The report tables round the medians of seconds** to one decimal (finding 5), fixed in P6.6 at the lead's request.

## Files

- The round folder (git-ignored), kept in the main checkout: `apps/story/test-runs/storyboard-round/2026-12-19T14-35-33.825Z/` with `round.json` (state and ledger), `summary.md`, `summary.json`, and per story `prompts.json`, `key-frames.json`, `animated.json`, `update.json` (the route's whole answers) and `judge-key-frames/`, `judge-animated/` (stills and `judge.json`).
- The six storyboards (git-ignored), in the main checkout's `apps/story/storyboards/`: `sb-round-1-monthly-planning-board-c4ba1a`, `sb-round-1-weekly-warehouse-status-62692d`, `sb-round-1-project-status-erp-4315d8`, `sb-round-1-roadmap-update-6925b4`, `sb-round-1-hiring-steps-24d229`, `sb-round-1-order-to-cash-72c155` (no version). Open one at `/create?id=<id>&step=4` on `pnpm dev:story`; the main checkout's list shows them once its branch has the P1 to P6 code.
- The brief: `apps/story/scripts/briefs/storyboard-round1.json`. The runner: `apps/story/scripts/storyboard-round.ts` (`--dry-run`, `--run <stamp>`, `--summary <stamp>`) with `scripts/round-judge.ts`; its pure parts in `apps/story/src/lib/server/storyboard-round.ts` and `storyboard-round-report.ts`.
