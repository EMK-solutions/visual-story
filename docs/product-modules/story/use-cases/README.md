# Animation use cases

> **Module:** Story playback
> **Status:** `InProgress`
> **Priority:** `P0-critical`
> **MVP:** Yes

## Overview

A **use case** is a presentation situation described from the audience's side: *"the speaker lists three risks, one at a time, so I am not reading ahead"*. The catalogue lists the situations a business user meets most often, shows how each one looks and moves, and records whether the story engine can do it today.

It serves four readers:

- **Product (roadmap):** which situations the engine, the [element library](../element-library.md) and the [motion verbs](../motion-verbs.md) must cover, in which [milestone](../roadmap.md).
- **Engine work:** each `NotYet` or `Partial` case names its gap (a verb, an element, a player feature).
- **Demos:** each supported case points at a lab script or fixture that shows it.
- **The story agent (later):** confirmed cases become a pattern index, few-shot examples and an eval set (see [Use by the story agent](#use-by-the-story-agent)).

## How the catalogue is organised

- One file per **category**; each use case is an `### UC-<CODE>-<NNN>: Title` section in its category file, so it has a stable ID and anchor.
- A use case moves through **stages** (see [Workflow](#workflow)): `Proposed` → `Confirmed` → `Defined`, or `Rejected`. Up to `Confirmed` it needs only a one-line summary and the tracking fields, which is enough for the roadmap. At `Defined` it also has what the audience sees, what the author says, and engine references.
- **Stage** (the product decision) and **Engine** (what the engine can do) are separate fields: a case can be `Defined` and not supported yet, or supported and only `Proposed`.
- A **sub-category** is a `## ` section of its category file and groups related cases; **labels** cut across categories. A `Sub-category` field, when present, must name the section the entry sits in.
- **Order:** files are read section by section, so a case sits with its sub-category, not in ID order. IDs are numbered per category in the order cases were proposed, so one section can hold `001, 002, 006` and another `003, 005, 010`. Inside a section, cases are in ID order: a new case takes the next free ID in its category and goes at the end of its section (or opens a new section). IDs never change, even when a case moves to another section.
- A category file stays under 800 lines. When it grows past that, split it by sub-category (`lists-and-bullets-status.md`) and keep the IDs.
- [`_template.md`](./_template.md) is the starting point for a new category file or entry.

### Categories

The checker reads this table: `Code` is the ID prefix and `File` is the only file that may use it.

| Code | Category | File | Covers |
|------|----------|------|--------|
| NAV | Openings and navigation | [openings-and-navigation.md](./openings-and-navigation.md) | Title and goal, agenda, chapter changes, return to overview, closing |
| LIST | Lists and bullets | [lists-and-bullets.md](./lists-and-bullets.md) | Bullets one at a time, icons and status, sub-bullets, checklists |
| DRILL | Overview and details | [overview-and-details.md](./overview-and-details.md) | Progressive disclosure: an overview, then each item in detail, then a summary |
| STRUCT | Structure and hierarchy | [structure-and-hierarchy.md](./structure-and-hierarchy.md) | A main item and its parts, hub and spoke, layers, trees, containers |
| FLOW | Process and flow | [process-and-flow.md](./process-and-flow.md) | Steps with arrows, pipelines, branches, cycles, swimlanes |
| TIME | Timelines and roadmaps | [timelines-and-roadmaps.md](./timelines-and-roadmaps.md) | Milestones in order, now / next / later, phases, journeys |
| COMP | Comparison | [comparison.md](./comparison.md) | Two columns, before and after, pros and cons, options |
| DATA | Numbers and data | [numbers-and-data.md](./numbers-and-data.md) | Big numbers, KPI rows, bars, a total broken into parts |
| REL | Relationships and systems | [relationships-and-systems.md](./relationships-and-systems.md) | Links drawn one by one, cause and effect, inputs and outputs, ecosystems |
| EMPH | Emphasis and focus | [emphasis-and-focus.md](./emphasis-and-focus.md) | Highlight one, spotlight a part, takeaways, callouts |
| MAP | Maps | [maps.md](./maps.md) | Countries lit and coloured by value, markers, zoom into a country, a country as legend, regions |
| VOICE | Voice | [voice.md](./voice.md) | Pictures, captions and single items that follow a spoken voice |

### Labels

The checker accepts only these labels.

| Label | Meaning |
|-------|---------|
| `progressive` | Reveals content step by step so the audience is not overwhelmed |
| `icon` | Items carry an icon |
| `status` | Items carry a state (to do, in progress, done, warning) |
| `nested` | Items have sub-items, or elements contain elements |
| `connector` | Lines or arrows between elements matter to the message |
| `camera` | The camera moves (zoom, pan, travel) |
| `data` | Numbers or charts |
| `recap` | Returns to something shown earlier |
| `layout` | The arrangement itself carries the meaning (ring, column, two sides) |
| `text` | Mostly words |
| `interactive` | The viewer acts in the player (click to expand, choose a branch) |
| `editing` | The author changes content in place, in static or fine-tuning mode (change a status, edit text, add or remove items) |
| `voice` | Timing or text follows a spoken voice |

## Entry fields

Each use case starts with a two-column table (`| Field | Value |`). Values in backticks are references the checker resolves; separate several with commas.

| Field | Before `Defined` | `Defined` | Values |
|-------|:------:|:-------:|--------|
| Summary | required | required | One sentence, the human view |
| Proposed | required | required | Who proposed it and when: `AI, 2026-12-09` or `PM, <date>` |
| Stage | required | required | `Proposed` · `Confirmed (PM, <date>)` · `Defined (PM, <date>)` · `Rejected (PM, <date>)`: the latest step, with who and when; earlier steps are in git history |
| Engine | required | required | `Supported` (verbs and elements do it today) · `Partial` (possible with limits or only hand-built) · `NotYet` |
| Frequency | required | required | `High` · `Medium` · `Low`: how often business presentations need it |
| Complexity | required | required | `S` · `M` · `L`: engine and authoring effort still needed (`S` when supported) |
| Milestone | required | required | A [roadmap](../roadmap.md) milestone (`M1`…`M7`, `MP0`…`MP5` for maps, `VS0`…`VS3` for voice, `TS0`…`TS3` for script to draft) or `Later`: when it is (or will be) supported |
| Gaps | unless `Supported` | unless `Supported` | What is missing: verbs, elements, player features |
| Sub-category | — | optional | Free text, groups cases inside a file |
| Labels | optional | required | From [Labels](#labels) |
| Verbs | optional | required for `Supported` / `Partial` (or Elements) | Story-script verbs: `start`, `grow`, `reshape`, `explain`, `focus`, `zoom`, `drill`, `travel` |
| Options | — | optional | Verb options that matter: `layout: right`, `enterFrom: left`, `together` |
| Elements | optional | required | Content kinds (`icon-label`, `detail`, `connector`, …); a planned kind is written `planned:<kind>` (`planned:stat`) |
| Demo | optional | required | `script:<id>` (a lab script in `apps/story/scripts/`), `fixture:<exportName>` (exported from `@visual-flow/story-core`), `file:<repo path>`, or `—` |

A `Defined` entry then has these paragraphs, each starting with the bold label. An entry at an earlier stage may already carry them as a draft:

- **Audience sees:** the human UX, beat by beat: what appears, moves or leaves while which sentence is spoken. *(required)*
- **Author says:** one to three intents in the author's own words. *(required)*
- **Variants:** other visual forms of the same idea.
- **Avoid:** what overwhelms or confuses.
- **Script sketch:** the verb steps, in short.

## Workflow

| Stage | Meaning | Set by |
|-------|---------|--------|
| `Proposed` | Suggested; not decided. May carry draft detail | Whoever adds it (`Proposed: AI, <date>`) |
| `Confirmed (PM, <date>)` | Worth doing; scope agreed (edit the entry as needed when confirming) | Product manager |
| `Defined (PM, <date>)` | The detailed write-up exists and is accepted | Product manager |
| `Rejected (PM, <date>)` | Not wanted. Final; the entry stays so it is not proposed again | Product manager |

1. **Propose.** The AI (or anyone) adds an entry with `Stage: Proposed`.
2. **Confirm or reject.** The product manager decides and sets the stage, with initials and a date.
3. **Define.** Confirmed, frequent cases get the detailed paragraphs and engine references; once accepted, the stage becomes `Defined`.
4. **Support.** Independent of the stage: when engine work lands, set `Engine`, `Verbs`, `Elements`, clear `Gaps`, and point `Demo` at a lab script.
5. **Check.** Run the checker, then regenerate the index.

## Acceptance criteria and test data

A use case says what the audience sees; it does not say how we know it works. Two more things, joined to the case by IDs and kept out of the case entry, so category files stay short:

| What | Where | Answers |
|------|-------|---------|
| Use case | `use-cases/<category>.md` | What the audience sees, and why |
| Acceptance criteria | [`acceptance/<category>.md`](./acceptance/README.md): one `### UC-<CODE>-<NNN>` section per case; [`acceptance/common.md`](./acceptance/common.md) for criteria every case shares (`AC-COMMON-<n>`) | How we know it works |
| Data set | `packages/story-core/src/fixtures/data-sets/<id>.json` (loader `index.ts`, Zod schema) | Which names and numbers to use |

A section starts with `Use case: [title](<link to the case>) · Data: \`<data-set-id>\`` (`Data: —` when the case has none), then a table `| ID | Criterion | Check |`. IDs are `AC-<CODE>-<NNN>-<n>`; *Check* is `auto` (a test named by the ID reads `stateAt`) or `eye` (looked at in the player). The index's *Acceptance* column shows the number of criteria, linked to the section, or `—`. A data set is small, invented (`isSample: true`) and holds at least one awkward value (a `null` is a missing number). Steps from use case to test: [story maps plan, P0](../plans/story-maps/P0-use-cases.md#from-use-case-to-test-case).

A category is **strict** when its code is in `STRICT_CATEGORIES` (`scripts/use-cases/acceptance.ts`; today `MAP` and `VOICE`). Other categories are filled in when someone works on them.

## Checker

`packages/story-core/scripts/check-use-cases.ts` validates every category file against this page and the engine:

- ID format, category prefix matches the file, IDs unique;
- required fields per stage, allowed values, who and when on every stage after `Proposed`;
- verbs exist in the story-script schema (`src/verbs/script.ts`), element kinds exist in `SlotContent` (`src/types.ts`) unless `planned:`;
- `Demo` references resolve (script files, exported fixtures, files); with `--compile`, lab scripts compile;
- milestones exist in the roadmap; relative links resolve;
- acceptance sections: the case exists, the `Use case:` link points at that case (file and anchor), criterion IDs are well formed and unique, the data set exists, *Check* is `auto` or `eye` (errors);
- a `Defined` or `Supported` case without criteria: an error in a strict category, otherwise one warning line per category;
- every line with a criterion ID is a criterion row of a section; `common.md` exists and is not empty (errors);
- a `Supported` case's *auto* criterion needs a test that runs, in `packages/story-core/src/__tests__/acceptance/`, whose name holds its whole ID (`AC-MAP-001-1` is not met by `AC-MAP-001-12`). The common *auto* criteria need tests once a case in a strict category is `Supported`. An ID with a value right after it (`AC-MAP-001-1%i`, `AC-MAP-001-1$n`) is not whole. Only `it` and `test` with a function written in place count, at the top level, in a suite, or in a loop (`for`, `.forEach`, `.map`). Not counted:
  - `skip`, `todo`, `skipIf`, `runIf` or `fails` on the test or on a suite around it (in the chain or in the options), and an empty `each` table;
  - a test inside a function given to any other call, such as `(ci ? describe.skip : describe)(…)` or `const off = describe.skip; off(…)`;
  - in a file that uses `only`, every test without it;
  - every test of a file that gives `it`, `test`, `describe` or `suite` another meaning, or imports one under another name. This is an error that names the file;
- limits: the checker can't see these, so such a test counts though nothing is checked (the same list is in `scripts/use-cases/test-names.ts`):
  - an empty test body, or one that checks nothing;
  - `ctx.skip()` in a test's body or a hook, or an early `return` in a test's body;
  - an `if`, another condition or an early `return` around a test;
  - a test in a function nobody calls, or that only a skipped suite uses (`describe.skip('x', sharedTests)`);
  - a table that is empty only at run time, or a `for` loop over an empty list;
- the index below matches the entries.

```powershell
pnpm --filter @visual-flow/story-core check-use-cases
```

```powershell
pnpm --filter @visual-flow/story-core check-use-cases --compile --write-index
```

It runs as the story-core `lint` script, so `pnpm check` fails on a broken catalogue. Turborepo does not cache this task (`packages/story-core/turbo.json`), because it reads files all over the repository. A `Supported`, `High`-frequency case with no demo is a warning, not an error.

## Implementation sequence

Most frequent and least complex first; each wave ends with a lab demo per case.

| Wave | Engine work | Use cases | Demos |
|------|-------------|-----------|-------|
| W0 | none | This catalogue, the checker, links to existing demos | Existing fixtures and lab scripts |
| W1 | none: today's verbs | Plain and icon bullets (LIST-001, LIST-002), overview → zoom and return (DRILL-001), overview → focus → parts (DRILL-002), main item and its parts (STRUCT-001), hub and spoke (STRUCT-002), steps with arrows (FLOW-001), cycle (FLOW-005), inputs → system → outputs (REL-005), title and chapter change (NAV-001, NAV-003) | One lab script per case, `apps/story/scripts/uc-<code>-<nnn>.script.json`, written with `/story-agent` from the **Author says** intent |
| W2 | [M2](../roadmap.md): `card`, `list`, chip/badge, `stat` + `count`, group box, `decompose`, elbow connectors | Status bullets (LIST-003), sub-bullets (LIST-004), big number (DATA-001), KPI row (DATA-002), containers (STRUCT-005), card → header (STRUCT-006), numbered steps | The M2 lab scripts, one per case |
| W3 | Later verbs: `emphasize`, `swap`, `clear`, `back`, `compare`, `timeline`, `connect` | Highlight one (EMPH-001), status change in place (LIST-005), before and after (COMP-002), two columns (COMP-001), timeline (TIME-001), recap (DRILL-004), agenda revisited (DRILL-005) | |
| W4 | Widgets, tree layout, lanes for agents | Bars, progress, funnel, org chart, swimlanes, roadmap lanes | |

## In the player

The player at `http://localhost:3001` lists its stories in six sections ([Demo stories in the player](../README.md#demo-stories-in-the-player)); each version of a story is in one of them.

- **Map cases** play in *Maps*, one group per sub-category of [maps.md](./maps.md) that has a story, each labelled with its catalogue title. UC-MAP-005 and UC-MAP-012 are the demos of the `swap` and `mark` verbs.
- **Voice cases** ([voice.md](./voice.md)) are in *Storyboards from speech / Recorded voice*, with their v1 and v2.
- **The 18 [tested use cases](../test-plans/tested-use-cases.md) of the player**: the v2 is in *Storyboards from speech*; the kept v1 in *Static-slide presets* (parked); the v1 of AI Media Library and Departments in *Storyboards from scene descriptions*.

## Use by the story agent

Recommended, after a first batch is `Confirmed` or `Defined`:

- **Pattern index in the [authoring guide](../script-authoring-guide.md):** one line per confirmed or defined, supported case: *when the intent looks like this, use these verbs and options*. Keep it compact; small local models have a short context, so the whole catalogue does not go into the prompt. The checker can generate it the same way it generates the index below.
- **Few-shot examples:** the **Script sketch** of a few `Defined` cases, expanded into full examples.
- **Eval set:** every **Author says** line is an intent for the Script lab; run it across models and compare the scripts against the case's **Audience sees**.

## Open: scope to consider

- **Speech pairing:** how many sentences per beat, and which beats are key stops in step mode.
- **Delivery-mode fit:** presenter, narrated, review ([authoring experience](../authoring-experience.md#delivery-modes)).
- **Interactive player cases:** the viewer clicks to expand a bullet or drill into an item (label `interactive`).
- **Content limits:** how many items fit one view before the story pages or splits.
- **Thumbnails:** a still or short clip per defined case, captured from its demo, for review.
- **Reduced motion:** what each case becomes when motion is turned down.

## Index

Generated by the checker (`--write-index`); do not edit by hand.

<!-- uc-index:start -->
| Category | Use cases | Proposed | Confirmed | Defined | Rejected | Supported | Partial | NotYet |
|---|--:|--:|--:|--:|--:|--:|--:|--:|
| Openings and navigation | 7 | 1 | 6 | 0 | 0 | 4 | 2 | 1 |
| Lists and bullets | 10 | 2 | 8 | 0 | 0 | 4 | 3 | 3 |
| Overview and details | 7 | 1 | 6 | 0 | 0 | 2 | 3 | 2 |
| Structure and hierarchy | 7 | 0 | 7 | 0 | 0 | 5 | 2 | 0 |
| Process and flow | 8 | 8 | 0 | 0 | 0 | 3 | 4 | 1 |
| Timelines and roadmaps | 6 | 6 | 0 | 0 | 0 | 2 | 2 | 2 |
| Comparison | 5 | 5 | 0 | 0 | 0 | 0 | 3 | 2 |
| Numbers and data | 6 | 6 | 0 | 0 | 0 | 2 | 2 | 2 |
| Relationships and systems | 5 | 5 | 0 | 0 | 0 | 3 | 2 | 0 |
| Emphasis and focus | 5 | 5 | 0 | 0 | 0 | 2 | 0 | 3 |
| Maps | 16 | 1 | 0 | 15 | 0 | 15 | 0 | 1 |
| Voice | 7 | 0 | 0 | 7 | 0 | 0 | 0 | 7 |

| ID | Use case | Stage | Engine | Frequency | Complexity | Milestone | Demo | Acceptance |
|---|---|---|---|---|---|---|---|---|
| [UC-NAV-001](./openings-and-navigation.md#uc-nav-001-open-on-the-title-or-goal) | Open on the title or goal | Proposed | Supported | High | S | M1 | yes | — |
| [UC-NAV-002](./openings-and-navigation.md#uc-nav-002-agenda) | Agenda | Confirmed | Supported | High | S | M1 | yes | — |
| [UC-NAV-003](./openings-and-navigation.md#uc-nav-003-chapter-change-to-new-space) | Chapter change to new space | Confirmed | Supported | High | S | M1 | yes | — |
| [UC-NAV-004](./openings-and-navigation.md#uc-nav-004-return-to-the-overview) | Return to the overview | Confirmed | Partial | High | M | Later | — | — |
| [UC-NAV-005](./openings-and-navigation.md#uc-nav-005-question-hook) | Question hook | Confirmed | Partial | Medium | S | Later | — | — |
| [UC-NAV-006](./openings-and-navigation.md#uc-nav-006-closing-call-to-action) | Closing call to action | Confirmed | Supported | High | S | M1 | — | — |
| [UC-NAV-007](./openings-and-navigation.md#uc-nav-007-speaker-or-team-introduction) | Speaker or team introduction | Confirmed | NotYet | Medium | S | M2 | — | — |
| [UC-LIST-001](./lists-and-bullets.md#uc-list-001-bullets-appear-one-at-a-time) | Bullets appear one at a time | Confirmed | Supported | High | S | M1 | yes | — |
| [UC-LIST-002](./lists-and-bullets.md#uc-list-002-icon-and-text-bullets) | Icon and text bullets | Confirmed | Supported | High | S | M1 | yes | — |
| [UC-LIST-003](./lists-and-bullets.md#uc-list-003-status-bullets-state-icon-optional-flag) | Status bullets (state icon, optional flag) | Confirmed | Partial | High | M | M2 | yes | — |
| [UC-LIST-004](./lists-and-bullets.md#uc-list-004-a-bullet-expands-into-sub-bullets) | A bullet expands into sub-bullets | Confirmed | Partial | High | M | M2 | — | — |
| [UC-LIST-005](./lists-and-bullets.md#uc-list-005-status-changes-in-place-checklist-ticks-off) | Status changes in place (checklist ticks off) | Proposed | NotYet | Medium | M | Later | — | — |
| [UC-LIST-006](./lists-and-bullets.md#uc-list-006-numbered-steps) | Numbered steps | Proposed | Partial | High | S | M2 | — | — |
| [UC-LIST-007](./lists-and-bullets.md#uc-list-007-earlier-bullets-dim-as-the-next-one-arrives) | Earlier bullets dim as the next one arrives | Confirmed | NotYet | Medium | S | Later | — | — |
| [UC-LIST-008](./lists-and-bullets.md#uc-list-008-a-long-list-in-pages) | A long list in pages | Confirmed | Supported | Medium | S | M1 | — | — |
| [UC-LIST-009](./lists-and-bullets.md#uc-list-009-bullets-in-two-columns-or-a-grid) | Bullets in two columns or a grid | Confirmed | Supported | Medium | S | M1 | — | — |
| [UC-LIST-010](./lists-and-bullets.md#uc-list-010-edit-a-status-list-in-place) | Edit a status list in place | Confirmed | NotYet | High | M | M5 | — | — |
| [UC-DRILL-001](./overview-and-details.md#uc-drill-001-overview-then-zoom-into-an-item-and-back) | Overview, then zoom into an item and back | Confirmed | Supported | High | S | M1 | yes | — |
| [UC-DRILL-002](./overview-and-details.md#uc-drill-002-overview-then-move-on-to-one-item-and-its-parts) | Overview, then move on to one item and its parts | Confirmed | Partial | High | M | M1 | yes | — |
| [UC-DRILL-003](./overview-and-details.md#uc-drill-003-overview-then-a-rail-with-details-beside-it) | Overview, then a rail with details beside it | Confirmed | Supported | Medium | S | M1 | yes | — |
| [UC-DRILL-004](./overview-and-details.md#uc-drill-004-back-to-the-overview-as-a-summary) | Back to the overview as a summary | Confirmed | Partial | High | M | Later | yes | — |
| [UC-DRILL-005](./overview-and-details.md#uc-drill-005-agenda-revisited-between-sections) | Agenda revisited between sections | Confirmed | Partial | Medium | M | Later | — | — |
| [UC-DRILL-006](./overview-and-details.md#uc-drill-006-a-card-opens-into-its-detail-in-place) | A card opens into its detail in place | Confirmed | NotYet | Medium | M | M2 | — | — |
| [UC-DRILL-007](./overview-and-details.md#uc-drill-007-step-through-items-in-one-place) | Step through items in one place | Proposed | NotYet | Low | M | Later | — | — |
| [UC-STRUCT-001](./structure-and-hierarchy.md#uc-struct-001-a-main-item-and-its-parts) | A main item and its parts | Confirmed | Supported | High | S | M1 | yes | — |
| [UC-STRUCT-002](./structure-and-hierarchy.md#uc-struct-002-hub-and-spoke) | Hub and spoke | Confirmed | Supported | High | S | M1 | yes | — |
| [UC-STRUCT-003](./structure-and-hierarchy.md#uc-struct-003-layers-stacked-bottom-up) | Layers stacked bottom-up | Confirmed | Partial | Medium | S | Later | — | — |
| [UC-STRUCT-004](./structure-and-hierarchy.md#uc-struct-004-tree-or-org-chart) | Tree or org chart | Confirmed | Partial | Medium | L | Later | yes | — |
| [UC-STRUCT-005](./structure-and-hierarchy.md#uc-struct-005-a-titled-container-holding-groups) | A titled container holding groups | Confirmed | Supported | High | S | M2 | yes | — |
| [UC-STRUCT-006](./structure-and-hierarchy.md#uc-struct-006-a-cards-icon-becomes-the-header) | A card's icon becomes the header | Confirmed | Supported | Medium | S | M2 | yes | — |
| [UC-STRUCT-007](./structure-and-hierarchy.md#uc-struct-007-peek-inside-one-part) | Peek inside one part | Confirmed | Supported | Medium | S | M1 | yes | — |
| [UC-FLOW-001](./process-and-flow.md#uc-flow-001-steps-with-arrows-one-at-a-time) | Steps with arrows, one at a time | Proposed | Supported | High | S | M1 | yes | — |
| [UC-FLOW-002](./process-and-flow.md#uc-flow-002-a-pipeline-with-things-flowing-through-it) | A pipeline with things flowing through it | Proposed | Supported | Medium | S | M1 | yes | — |
| [UC-FLOW-003](./process-and-flow.md#uc-flow-003-a-decision-that-branches) | A decision that branches | Proposed | Partial | Medium | M | Later | yes | — |
| [UC-FLOW-004](./process-and-flow.md#uc-flow-004-funnel) | Funnel | Proposed | NotYet | Medium | M | Later | — | — |
| [UC-FLOW-005](./process-and-flow.md#uc-flow-005-a-cycle) | A cycle | Proposed | Supported | Medium | S | M1 | yes | — |
| [UC-FLOW-006](./process-and-flow.md#uc-flow-006-swimlanes-who-does-what) | Swimlanes: who does what | Proposed | Partial | Medium | L | Later | yes | — |
| [UC-FLOW-007](./process-and-flow.md#uc-flow-007-follow-one-item-along-the-route) | Follow one item along the route | Proposed | Partial | Low | M | Later | yes | — |
| [UC-FLOW-008](./process-and-flow.md#uc-flow-008-escalation-path) | Escalation path | Proposed | Partial | Medium | M | M2 | yes | — |
| [UC-TIME-001](./timelines-and-roadmaps.md#uc-time-001-milestones-appear-along-a-timeline) | Milestones appear along a timeline | Proposed | Partial | High | M | Later | — | — |
| [UC-TIME-002](./timelines-and-roadmaps.md#uc-time-002-you-are-here-marker) | "You are here" marker | Proposed | NotYet | Medium | M | Later | — | — |
| [UC-TIME-003](./timelines-and-roadmaps.md#uc-time-003-now--next--later-roadmap) | Now / next / later roadmap | Proposed | Partial | High | M | M2 | — | — |
| [UC-TIME-004](./timelines-and-roadmaps.md#uc-time-004-phases-then-step-into-one-phase) | Phases, then step into one phase | Proposed | Supported | High | S | M1 | yes | — |
| [UC-TIME-005](./timelines-and-roadmaps.md#uc-time-005-roadmap-lanes-with-dates) | Roadmap lanes with dates | Proposed | NotYet | Medium | L | Later | — | — |
| [UC-TIME-006](./timelines-and-roadmaps.md#uc-time-006-a-journey-along-a-long-canvas) | A journey along a long canvas | Proposed | Supported | Medium | S | M1 | yes | — |
| [UC-COMP-001](./comparison.md#uc-comp-001-two-columns-point-by-point) | Two columns, point by point | Proposed | Partial | High | M | Later | — | — |
| [UC-COMP-002](./comparison.md#uc-comp-002-before-and-after) | Before and after | Proposed | Partial | High | M | Later | yes | — |
| [UC-COMP-003](./comparison.md#uc-comp-003-pros-and-cons) | Pros and cons | Proposed | Partial | Medium | S | Later | — | — |
| [UC-COMP-004](./comparison.md#uc-comp-004-options-against-criteria) | Options against criteria | Proposed | NotYet | Medium | L | Later | — | — |
| [UC-COMP-005](./comparison.md#uc-comp-005-us-versus-them) | Us versus them | Proposed | NotYet | Medium | M | Later | — | — |
| [UC-DATA-001](./numbers-and-data.md#uc-data-001-a-big-number-counts-up) | A big number counts up | Proposed | Supported | High | M | M2 | yes | — |
| [UC-DATA-002](./numbers-and-data.md#uc-data-002-a-row-of-kpis) | A row of KPIs | Proposed | Supported | High | M | M2 | yes | — |
| [UC-DATA-003](./numbers-and-data.md#uc-data-003-bars-grow-one-by-one) | Bars grow one by one | Proposed | NotYet | High | L | Later | — | — |
| [UC-DATA-004](./numbers-and-data.md#uc-data-004-zoom-into-a-chart) | Zoom into a chart | Proposed | Partial | Medium | M | Later | yes | — |
| [UC-DATA-005](./numbers-and-data.md#uc-data-005-progress-toward-a-target) | Progress toward a target | Proposed | NotYet | Medium | M | Later | — | — |
| [UC-DATA-006](./numbers-and-data.md#uc-data-006-a-total-broken-into-its-parts) | A total broken into its parts | Proposed | Partial | Medium | M | M2 | — | — |
| [UC-REL-001](./relationships-and-systems.md#uc-rel-001-connections-drawn-one-by-one) | Connections drawn one by one | Proposed | Partial | Medium | S | Later | yes | — |
| [UC-REL-002](./relationships-and-systems.md#uc-rel-002-dependencies-between-work-items) | Dependencies between work items | Proposed | Partial | Medium | M | Later | — | — |
| [UC-REL-003](./relationships-and-systems.md#uc-rel-003-cause-and-effect-chain) | Cause and effect chain | Proposed | Supported | Medium | S | M1 | — | — |
| [UC-REL-004](./relationships-and-systems.md#uc-rel-004-ecosystem-map) | Ecosystem map | Proposed | Supported | Medium | S | M1 | yes | — |
| [UC-REL-005](./relationships-and-systems.md#uc-rel-005-inputs-system-outputs) | Inputs, system, outputs | Proposed | Supported | High | S | M1 | yes | — |
| [UC-EMPH-001](./emphasis-and-focus.md#uc-emph-001-highlight-one-dim-the-others) | Highlight one, dim the others | Proposed | NotYet | High | S | Later | — | — |
| [UC-EMPH-002](./emphasis-and-focus.md#uc-emph-002-spotlight-on-a-part) | Spotlight on a part | Proposed | Supported | Medium | S | M1 | yes | — |
| [UC-EMPH-003](./emphasis-and-focus.md#uc-emph-003-the-one-takeaway) | The one takeaway | Proposed | Supported | High | S | M1 | yes | — |
| [UC-EMPH-004](./emphasis-and-focus.md#uc-emph-004-callout-on-a-part) | Callout on a part | Proposed | NotYet | Medium | M | Later | — | — |
| [UC-EMPH-005](./emphasis-and-focus.md#uc-emph-005-quote-with-attribution) | Quote with attribution | Proposed | NotYet | Low | S | M2 | — | — |
| [UC-MAP-001](./maps.md#uc-map-001-countries-light-up-one-by-one) | Countries light up one by one | Defined | Supported | High | S | MP1 | yes | [10](./acceptance/maps.md#uc-map-001) |
| [UC-MAP-002](./maps.md#uc-map-002-one-country-in-focus-the-others-step-back) | One country in focus, the others step back | Defined | Supported | High | S | MP1 | yes | [10](./acceptance/maps.md#uc-map-002) |
| [UC-MAP-003](./maps.md#uc-map-003-zoom-from-the-map-into-a-country-and-show-its-numbers) | Zoom from the map into a country and show its numbers | Defined | Supported | High | S | MP2 | yes | [12](./acceptance/maps.md#uc-map-003) |
| [UC-MAP-004](./maps.md#uc-map-004-a-country-leaves-the-map-and-becomes-the-legend) | A country leaves the map and becomes the legend | Defined | Supported | Medium | L | MP3 | yes | [21](./acceptance/maps.md#uc-map-004) |
| [UC-MAP-005](./maps.md#uc-map-005-same-picture-next-country) | Same picture, next country | Defined | Supported | Medium | M | MP3 | yes | [11](./acceptance/maps.md#uc-map-005) |
| [UC-MAP-006](./maps.md#uc-map-006-from-continent-to-country) | From continent to country | Defined | Supported | Medium | L | MP3 | yes | [14](./acceptance/maps.md#uc-map-006) |
| [UC-MAP-007](./maps.md#uc-map-007-a-country-opens-into-its-regions) | A country opens into its regions | Defined | Supported | Medium | L | MP3 | yes | [20](./acceptance/maps.md#uc-map-007) |
| [UC-MAP-008](./maps.md#uc-map-008-a-photo-inside-the-country) | A photo inside the country | Defined | Supported | Low | M | MP5 | yes | [14](./acceptance/maps.md#uc-map-008) |
| [UC-MAP-009](./maps.md#uc-map-009-the-map-tips-back) | The map tips back | Defined | Supported | Low | L | MP4 | yes | [17](./acceptance/maps.md#uc-map-009) |
| [UC-MAP-010](./maps.md#uc-map-010-countries-rise-out-of-the-map) | Countries rise out of the map | Defined | Supported | Low | L | MP4 | yes | [15](./acceptance/maps.md#uc-map-010) |
| [UC-MAP-011](./maps.md#uc-map-011-regions-coloured-by-value-with-a-legend) | Regions coloured by value, with a legend | Defined | Supported | High | S | MP1 | yes | [13](./acceptance/maps.md#uc-map-011) |
| [UC-MAP-012](./maps.md#uc-map-012-offices-or-sites-appear-as-markers) | Offices or sites appear as markers | Defined | Supported | High | S | MP2 | yes | [12](./acceptance/maps.md#uc-map-012) |
| [UC-MAP-013](./maps.md#uc-map-013-a-route-between-places) | A route between places | Proposed | NotYet | Medium | L | Later | — | — |
| [UC-MAP-014](./maps.md#uc-map-014-map-on-one-side-a-ranking-on-the-other) | Map on one side, a ranking on the other | Defined | Supported | High | M | MP5 | yes | [7](./acceptance/maps.md#uc-map-014) |
| [UC-MAP-015](./maps.md#uc-map-015-map-and-key-figures-country-by-country) | Map and key figures, country by country | Defined | Supported | High | M | MP5 | yes | [6](./acceptance/maps.md#uc-map-015) |
| [UC-MAP-016](./maps.md#uc-map-016-map-beside-the-card-of-each-country) | Map beside the card of each country | Defined | Supported | High | M | MP5 | yes | [6](./acceptance/maps.md#uc-map-016) |
| [UC-VOICE-001](./voice.md#uc-voice-001-pictures-follow-the-voice) | Pictures follow the voice | Defined | NotYet | High | L | VS2 | yes | [15](./acceptance/voice.md#uc-voice-001) |
| [UC-VOICE-002](./voice.md#uc-voice-002-captions-follow-the-voice) | Captions follow the voice | Defined | NotYet | High | S | VS2 | yes | [9](./acceptance/voice.md#uc-voice-002) |
| [UC-VOICE-003](./voice.md#uc-voice-003-items-appear-as-they-are-named) | Items appear as they are named | Defined | NotYet | High | M | VS3 | yes | [11](./acceptance/voice.md#uc-voice-003) |
| [UC-VOICE-004](./voice.md#uc-voice-004-a-generated-voice-reads-the-story) | A generated voice reads the story | Defined | NotYet | High | M | TS1 | — | [4](./acceptance/voice.md#uc-voice-004) |
| [UC-VOICE-005](./voice.md#uc-voice-005-the-speech-goes-on-while-the-picture-stays) | The speech goes on while the picture stays | Defined | NotYet | High | M | TS2 | yes | [10](./acceptance/voice.md#uc-voice-005) |
| [UC-VOICE-006](./voice.md#uc-voice-006-a-picture-grows-in-steps-with-rests-in-between) | A picture grows in steps, with rests in between | Defined | NotYet | High | S | TS2 | yes | [5](./acceptance/voice.md#uc-voice-006) |
| [UC-VOICE-007](./voice.md#uc-voice-007-one-sentence-runs-from-one-scene-into-the-next) | One sentence runs from one scene into the next | Defined | NotYet | Medium | M | TS2 | yes | [5](./acceptance/voice.md#uc-voice-007) |
<!-- uc-index:end -->
