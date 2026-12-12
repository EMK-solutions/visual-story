# Tested storyboard use cases

> **Status:** `Done` (KL plan, 2026-12-12). All 70 gave a valid storyboard with OpenAI `gpt-6-luna`, 63 on the first try: [KL6 report](../plans/key-snapshot-layouts/tests/kl6-report.md).

The use cases tested in the [key-snapshot layouts plan](../plans/key-snapshot-layouts/master-plan.md): 70 stories in plain words and the change requests run on them. A test sends the text to the model, checks the storyboard it returns, and compares it with what was asked.

**Pictures** lists the layouts in the stored storyboard, in order. `zoom`, `travel` and `back` are camera moves ([vocabulary](../plans/key-snapshot-layouts/vocabulary.md)). Valid means that the storyboard compiles and nothing overlaps or is cut off. How they move in the player has not been checked by eye.

| What | Where |
|---|---|
| Full texts | `apps/story/scripts/briefs/`: `cases.json` (c01 to c12), `kl2.json` to `kl5.json` |
| What each case must show | [c01 to c12](./storyboard-briefs.md), [KL2](../plans/key-snapshot-layouts/tests/kl2-briefs.md), [KL3](../plans/key-snapshot-layouts/tests/kl3-briefs.md), [KL4](../plans/key-snapshot-layouts/tests/kl4-briefs.md), [KL5](../plans/key-snapshot-layouts/tests/kl5-briefs.md) |
| Stored storyboards | `packages/story-core/src/fixtures/replay-specs/`; `pnpm test` compiles them. Seven were corrected by hand (named in `index.ts`) |
| Demos | 18 of them, in the player's left panel under "Use cases" (`packages/story-core/src/fixtures/use-case-demos.ts`) |
| Reports | [plan `tests/` folder](../plans/key-snapshot-layouts/tests/) |

These are tests of the authoring step. The [use-case catalogue](../use-cases/README.md) lists the presentation situations the product has to cover.

## Everyday stories (KS6)

Whole stories as a business user would ask for them. Run before the layout plan and again after every phase.

| Case | Name | What the person asks for | Pictures |
|---|---|---|---|
| `c01` | AI Media Library | Product intro: three words become icons, open into two columns, then zooms into one capability | center, columns, zoom, sidebar |
| `c02` | Departments and marketing org chart | Four departments in the corners, then Marketing opens as an org chart | grid, grid, tree |
| `c03` | Customer onboarding in 4 steps | Four onboarding steps from left to right with arrows | sequence |
| `c04` | Before and after our tool | Before list, then after list, with the "after" side standing out | column, compare |
| `c05` | Quarterly results: 3 KPIs | Three big numbers side by side, then a thank-you | row, center |
| `c06` | Pricing: Basic / Pro / Enterprise | Three plans as boxes with their features listed inside; Pro highlighted | columns |
| `c07` | Web app architecture | Three words turn into boxes, each filled with its parts | row, grid |
| `c08` | Product roadmap Q1–Q4 | Four quarters on a line, shown one at a time | timeline |
| `c09` | Problem, solution, benefits | Problem, solution, then three benefits one by one | center, center, column |
| `c10` | Meet the team | Five people with icon, name and role, in a grid | grid |
| `c11` | Platform ecosystem | Platform in the centre, five integrations around it, joined by lines | ring |
| `c12` | Sales funnel | Four funnel stages from top to bottom, the last one highlighted | sequence, sequence |

## Titles, columns, rows and grids (KL2)

Where things stand, how wide they are, and what leaves.

| Case | Name | What the person asks for | Pictures |
|---|---|---|---|
| `kl2-01` | Store staff flash: no heading | Three large icons in a row, no heading anywhere | row |
| `kl2-02` | Week one for new hires | A heading that stays at the top while four items appear under it | column |
| `kl2-03` | Quarter close, then one sentence | Heading with three steps, then the heading goes and one large sentence is left | sequence, center |
| `kl2-04` | Ward shifts in three columns | Three columns, one per shift, each with its tasks | columns |
| `kl2-05` | School year in four columns | Four columns, one per term, two events in each | columns |
| `kl2-06` | Volunteer programme: now, next, later | Three columns of uneven length: Now, Next, Later | columns |
| `kl2-07` | Support ticket triage | A narrow strip on the left (about a fifth), four rules on the right | center, sidebar |
| `kl2-08` | Server migration before and after | Old setup in the left third, new setup in the right two thirds | compare |
| `kl2-09` | Frame line on the factory floor | Three bands, the middle one twice as wide, holding the stages | columns |
| `kl2-10` | Warehouse zones, two rows | Six zones as two rows of three | grid |
| `kl2-11` | Course map: two and four | Two large topics on top, four below | grid |
| `kl2-12` | Release day | A thin strip at the very top, three equal tiles below | grid |
| `kl2-13` | Four-corner assessment for the charity | Strengths, weaknesses, opportunities and threats in four named corners | grid |
| `kl2-14` | Ops dashboard tiles | Four tiles, with Alerts fixed in the top-right corner | grid |
| `kl2-15` | Customer at the centre | Three by three block: Customer in the centre, eight channels around it | grid |
| `kl2-16` | Risks, then mitigations | Three risks, then three fixes; nothing of the first picture stays | row, travel, row |
| `kl2-17` | Machine upgrade with company logo | Logo shrinks into a corner and stays while the picture changes | center, center, grid, row |
| `kl2-18` | Fleet delivery: swap the picture | The whole picture is replaced in the middle of a part | row, center |

## Zoom, move on and back (KL3)

How the story gets from one picture to the next.

| Case | Name | What the person asks for | Pictures |
|---|---|---|---|
| `kl3-01` | Hospital patient flow | Four departments, zoom into Triage, its three steps appear under the icon | row, zoom, column |
| `kl3-02` | IT services map | Five services, zoom into Monitoring, whose name becomes the heading of a list | row, zoom, column |
| `kl3-03` | Payroll in focus | Four cost areas, zoom into Payroll, which stands alone and large | column, zoom |
| `kl3-04` | Biology unit lesson plan | Four units, zoom into Genetics, whose icon moves to a strip on the left of its topics | row, zoom, sidebar |
| `kl3-05` | Warehouses then routes | Three warehouses, then on to a fresh space with three routes | row, travel, column |
| `kl3-06` | Reforestation goal stays visible | The goal shrinks into a corner and stays visible while the story moves on | center, travel, grid |
| `kl3-07` | Store rollout to online | Three stores, then on to the online shop: title left, two launches right | row, travel, sidebar |
| `kl3-08` | Production lines in one word | Zoom into each of three lines and back, then one word under each | row, zoom, back, zoom, back, zoom, back, row |
| `kl3-09` | HR pillars revisited | Four pillars, zoom into Growth and back, where Growth is larger | row, zoom, sequence, back, row |
| `kl3-10` | Platform zoom out | Platform with four modules around it, zoom into Reports and back to the whole | ring, zoom, sidebar, back, ring |

## Numbers, captions, steps and highlights (KL4)

| Case | Name | What the person asks for | Pictures |
|---|---|---|---|
| `kl4-01` | New customers this quarter | One huge number that counts up, with a small line under it | center |
| `kl4-02` | Weekly store numbers | Four numbers with names in a row, under a heading | row |
| `kl4-03` | Average wait time | One number with its explanation, in the left half of the screen | center, center |
| `kl4-04` | Meet the HR team | Four people with icon, name and role in a row | row |
| `kl4-05` | Cloud migration status | Four workstreams with their status; one is blocked and stands out | column |
| `kl4-06` | Membership options | Three memberships with the price under each name | row |
| `kl4-07` | How a parcel gets to you | Four delivery steps with arrows between them | sequence |
| `kl4-08` | Enrolling in a course | Five numbered steps from top to bottom | sequence |
| `kl4-09` | From sensor to dashboard | A chain of boxes with arrows that builds up | sequence |
| `kl4-10` | Four teams, one by one | Four teams; each one gets larger in turn, then goes back to normal | grid, grid, grid, grid, grid, grid, grid, grid |
| `kl4-11` | Why Pro is the best deal | Four plans; all but Pro fade, and stay faintly visible | row, row |
| `kl4-12` | Safety first on the line | Causes, then habits, then one closing sentence alone | column, row, center |

## Timelines, trees, comparisons and flows (KL5)

| Case | Name | What the person asks for | Pictures |
|---|---|---|---|
| `kl5-01` | Product roadmap by quarter | Four quarters on a line, each with its milestone | timeline |
| `kl5-02` | Twenty-five years of the food bank | An opening line, then five dates, the last one much larger | center, timeline |
| `kl5-03` | Now, next, later | Three stops, from the largest (Now) to the smallest (Later) | timeline |
| `kl5-04` | New operations team | One lead on top, three people below, joined by lines (the stored one also has Nina, from the change request) | tree |
| `kl5-05` | How the hospital group is organised | A large group name on top, three divisions below | tree, tree |
| `kl5-06` | What's inside the platform | A platform and its four modules as a tree | tree, center |
| `kl5-07` | Warehouse before and after | Before and after side by side with a dividing line | column, compare |
| `kl5-08` | Old way vs new way of onboarding | Old way and new way in two headed columns, the new one standing out | compare |
| `kl5-09` | Should we sell online? | Good points left, downsides right, then a closing question | compare, center |
| `kl5-10` | How the pricing engine works | Three inputs, the engine in the middle, two outputs, with arrows | sides |
| `kl5-11` | Where our data goes | Three sources left, the warehouse in the middle, three uses right | sides |
| `kl5-12` | The support bot in one picture | Three kinds of question go into the bot, three results come out | sides |
| `kl5-13` | Survey findings and their causes | Three findings, each with its causes below | column |
| `kl5-14` | Agenda for the quarterly review | Three agenda points with sub-points, under a heading that stays | column |
| `kl5-15` | Plant risks and how we handle them | Three risks, each followed by its two measures | column |
| `kl5-16` | Customer feedback loop | Four steps in a circle with arrows, back to the first | cycle |
| `kl5-17` | Plan Do Check Act | Plan, Do, Check, Act at fixed places on a circle | cycle |
| `kl5-18` | Our growth flywheel | Donors alone first, then a loop of three | center, cycle |

## Change requests

A note on one picture; most were run with the other pictures approved. The result is the last run.

| Case | Request | Result |
|---|---|---|
| `kl2-03` | Bring back the heading, keep the sentence in the middle | Done |
| `kl2-05` | Three columns instead of four: Summer under Spring | Done after the tuning |
| `kl2-09` | Middle band narrower, about 40 percent | Done |
| `kl2-11` | Statistics into the top row | Done |
| `kl2-14` | Swap Alerts and Users | Done |
| `kl2-17` | Logo to the top-left corner | Done after a fix; the model added a spoken "Northwind?" |
| `kl3-04` | Left strip narrower, about a fifth | Done |
| `kl3-07` | Online shop in the middle of the left side, much bigger | Done after the tuning |
| `kl3-10` | Platform bigger, modules smaller around it | Done after the tuning |
| `kl4-03` | Number bigger and in the middle | Done after the tuning |
| `kl4-05` | Applications blocked too, list in the middle | Done |
| `kl4-07` | Number the steps, show them from top to bottom | Done |
| `kl4-12` | Habits faintly visible behind the sentence | Partly, and it says so: nothing can stand behind a sentence |
| `kl4-12` | "This should come first" | Done |
| `kl4-12` | "Put this in the safer habits part, before the habits" | Done |
| `kl4-12` | "Move this to the top" | Not done: read as the top of its own part |
| `kl5-01` | Quarters above the line, milestones below, Q4 the biggest | Done after a fix |
| `kl5-04` | Add Nina, introduce Dana first | Done |
| `kl5-08` | Both sides equal in width | Done |
| `kl5-12` | No arrows, plain lines | Partly, with the reason |
| `kl5-13` | Causes to the right of each finding | Not possible yet. The old picture is put back, tested only on the stored reply |
| `kl5-17` | Number the steps of the circle | Refused with a reason, as intended |

About 200 more wordings were tested without a model, with prepared answers: 124 ordinary notes and 88 ways to ask for a move.
