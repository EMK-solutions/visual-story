# P0 — Use cases, acceptance pattern, decisions (MP0)

Master plan: [master-plan.md](./master-plan.md) · Status: done

## Context

Defines the typical map use cases before any engine work, and sets up acceptance criteria and test data as a pattern for all use cases. Rules: `AGENTS.md`, [use-case catalogue README](../../use-cases/README.md) (workflow `Proposed` → `Confirmed` → `Defined`, fields, labels). MP1 starts only when the core cases are `Defined`.


## Steps

### [x] MP0.1 Plan files and decisions
- Files: this plan folder; `docs/technical-architecture/adr-004-story-maps.md` (create: design decisions above, options and licence notes folded in from the raw input), `architecture-decisions.md` (row); `docs/product-modules/story/maps.md` (create, `ToDo`); `roadmap.md` (a "Maps" table with rows `| MP1 | …` to `| MP5 | …`)
- Acceptance: links resolve; the licence statements in the ADR are checked on the source pages (done 2026-12-13; the swissBOUNDARIES3D dataset page was unreadable and is marked not confirmed)

### [x] MP0.2 Checker and acceptance pattern
- Files: `packages/story-core/scripts/use-cases/acceptance.ts` (create: parse and check, pure functions over text), `sources.ts` (`parseMilestones` accepts `MP\d+`; `buildIndex` adds *Acceptance*), `check-use-cases.ts` (reads the acceptance folder, data sets and test names); `use-cases/acceptance/` with `README.md`, `_template.md`, `common.md`; `packages/story-core/src/fixtures/data-sets/index.ts` (create: typed loader, Zod schema); `use-cases/README.md` (the pattern, regenerated index)
- Tests: `use-cases-catalogue.test.ts` (milestones, new column); new `use-cases-acceptance.test.ts`: unknown case, bad or duplicate ID, unknown data set, `Defined` map case without criteria is an error, the same in another category is a warning, `Supported` case whose *auto* ID has no test is an error; `data-sets.test.ts`: every set parses
- Acceptance: `pnpm check` passes; existing categories give warnings only, and these are printed as one line per category

### [x] MP0.3 Write the cases
- Files: `use-cases/maps.md` (create), `use-cases/README.md` (category row). Until the kinds exist, entries use `planned:map` and `planned:region`, `Demo: —`
- Acceptance: the checker passes; every entry is `Proposed`

### [x] MP0.4 ⏸ PM validates
- Run the three validation checks below; show each core case as still pictures with its spoken lines
- The PM also confirms the **country list** of `western-europe`. Proposed: Portugal, Spain, France, Ireland, United Kingdom, Belgium, Netherlands, Luxembourg, Germany, Switzerland, Austria, Italy, Denmark. Other neighbours are drawn as plain land that can't be highlighted, so the map has no cut edges
- Acceptance: core cases are `Confirmed`, changes and rejections recorded

### [x] MP0.5 Criteria and data sets
- Files: `use-cases/acceptance/maps.md`, `common.md`; `packages/story-core/src/fixtures/data-sets/market-entry.json`, `sales-by-country.json`, `offices.json`
- Acceptance: every core case has criteria, each answerable yes or no; data sets contain the awkward values listed below

### [x] MP0.6 ⏸ PM accepts
- The PM accepts:
  1. the acceptance criteria of the five core cases ([acceptance/maps.md](../../use-cases/acceptance/maps.md)), the [common criteria](../../use-cases/acceptance/common.md), and the data sets `market-entry`, `sales-by-country` and `offices`
  2. the new variant of UC-MAP-012, "the camera zooms towards Belgium, where two offices are close together", added after the case was confirmed
  3. the [proposed details of ADR-004](../../../../technical-architecture/adr-004-story-maps.md#details-accepted-with-the-criteria)
  4. the numbers in the [Terms table](../../use-cases/acceptance/maps.md#terms-used-in-the-criteria) (lit, stepped back, backdrop dimmed, share of the view, size on screen)
- Decided by the PM on 2026-12-13: all four points above are accepted, and the base of UC-MAP-011 is a stepped scale (three to five steps); the smooth scale is a variant
- Core cases become `Defined (PM, <date>)`; index regenerated; `AGENTS.md` Feature map row for maps
- Acceptance: `pnpm check` passes

## Content and rules

### Acceptance criteria and test data: the common pattern

For all use cases, not only maps. Three separate things, joined by IDs:

| What | Where | Answers | Changes when |
|---|---|---|---|
| **Use case** | `use-cases/<category>.md` (as today) | What the audience sees, and why | The product idea changes |
| **Acceptance criteria** | `use-cases/acceptance/<category>.md`, one file per category, one `### UC-…` section per case | How we know it works | We learn from building and testing |
| **Data set** | `packages/story-core/src/fixtures/data-sets/<id>.json` | Which names and numbers to use | A test needs another situation |

Why separate from the use case: the use case stays short and readable for a product decision, existing entries need no edits now, and category files stay under the 800-line limit. Why one file per category and not per case: about 70 cases would otherwise mean about 70 small files. Why data sets sit with the code: tests and demos can load them directly, so documentation and tests can't disagree.

**An acceptance section** (`acceptance/maps.md`):

```markdown
### UC-MAP-001

Use case: [Countries light up one by one](../maps.md#uc-map-001-countries-light-up-one-by-one) · Data: `market-entry`

| ID | Criterion | Check |
|---|---|---|
| AC-MAP-001-1 | After line *n*, exactly *n* countries are highlighted | auto |
| AC-MAP-001-2 | Country names are readable from the back of a room | eye |
```

**Common criteria** (`acceptance/common.md`, `AC-COMMON-<n>`) apply to every case and are not repeated: the demo plays to the end; nothing overlaps or is cut off (`crowdedSnapshots`); no element crosses another in a move (`motionIssues`); no silence over 2.5 s (`silences`); a paused key snapshot shows finished text and numbers; the same time always gives the same picture.

**A data set** is small and made for testing: `id`, `title`, `note`, `isSample: true`, `columns` (name, type, unit), `rows`. Figures are invented and never shown as real. Each set includes at least one awkward value, such as a missing number or a very long name. One set can serve many cases, and a case with no data says `Data: —`.

**Cross-references, kept in step by the checker:**

- The acceptance section links to the case and names its data set. The case gets **no** new field: the generated index gains an *Acceptance* column (number of criteria, linked), so the link works both ways without hand-kept duplicates.
- Errors: an acceptance section for an unknown case, duplicate or badly formed criterion IDs, an unknown data set, or a `MAP` case that is `Defined` without criteria.
- Errors once a case is `Supported`: an *auto* criterion whose ID appears in no test name.
- Warnings only: a case in another category that is `Defined` or `Supported` without criteria. **Existing cases are filled in later**, when someone works on them; a category becomes strict by adding its code to one list.

The "Expect" and "Checks" lists of the KL brief rounds stay where they are. They judge the AI's storyboards, not the animation. When an existing case is filled in, they are a good source.

### Validation

1. **Is it real?** Can the product manager name a presentation that would use it? If not, reject it or move it to `Later`.
2. **Is it clear on paper?** List the key snapshots as still pictures, one line each with the spoken sentence. Someone who has not read the case should be able to say what moves.
3. **Can we build and test it?** Each gap has a phase that closes it, and each check can be answered yes or no.

### From use case to test case

| Level | How | When |
|---|---|---|
| Compiles | `Demo: script:uc-map-<nnn>`; `pnpm check` already compiles every demo script the catalogue names | Case becomes `Supported` |
| Behaves | Each *auto* criterion is a test named by its ID (`AC-MAP-001-1 …`) in `packages/story-core/src/__tests__/acceptance/maps.test.ts`, read with `stateAt`. `common.test.ts` runs the common criteria over every case that has an acceptance section | Same pull request as the feature |
| Uses the data | The demo's names and numbers match its data set | Same pull request |
| Looks right | *Eye* criteria are checked in the player at each key snapshot and mid-move, with screenshots in the phase report | End of each phase |
| Can be authored | **Author says** becomes a test brief, as in the KL rounds | After the storyboard spec knows maps (out of scope) |

A phase is done when its cases pass every level except the last, and all earlier map cases still pass.

### Priority: most typical first

Ranked by how often a business presentation is likely to need it. This is a judgement, not usage data; the product manager checks it in step MP0.4. IDs stay as proposed and say nothing about priority.

| Rank | ID | Case | Frequency | Typical use | Phase |
|--:|---|---|---|---|---|
| 1 | 011 | Regions coloured by value, with a legend | High | Sales, market share, customers by country | `MP1` |
| 2 | 001 | Countries light up one by one | High | Where we operate, market entry | `MP1` |
| 3 | 002 | One country in focus, the others step back | High | Talking through a region | `MP1` |
| 4 | 012 | Offices or sites appear as markers | High | Locations, plants, customers | `MP2` |
| 5 | 003 | Zoom into a country and show its numbers | High | Country review | `MP2` |
| 6 | 007 | A country opens into its regions | Medium | National sales areas, cantons | `MP3` |
| 7 | 004 | A country becomes the legend of a data picture | Medium | Country pages in a review | `MP3` |
| 8 | 005 | Same picture, next country | Medium | The same, repeated per country | `MP3` |
| 9 | 006 | From continent to country | Medium | Opening of a global overview | `MP3` |
| 10 | 013 | A route between places | Medium | Supply chain, logistics, travel | `Later` |
| 11 | 009 | The map tips back | Low | Opening effect | `MP4` |
| 12 | 010 | Countries rise out of the map | Low | Few values with impact | `MP4` |
| 13 | 008 | A photo inside the country | Low | Country introduction | `MP5`, optional |

- 004 moves from MP2 to MP3: a strong effect, but most talks keep the map on screen. 005 needs 004, so they go together.
- MP4 cases rank low on frequency. They stay in scope because the angled view is the capability option C has to demonstrate.
- 013 stays out of scope although it ranks above MP4: it needs curved lines with their own timing. The PM can swap it in at MP0.4.

### Data sets for the first cases

| Data set | Content (all invented) | Awkward values | Used by |
|---|---|---|---|
| `market-entry` | Countries with the year of entry | Three countries in one year | 001, 002 |
| `sales-by-country` | Western Europe: revenue, margin, growth | One country without data, one negative growth, one tiny country with a top value | 011, 003, 004, 005, 010 |
| `offices` | Cities with country, position, headcount | Two cities close together, one long name | 012, 013 |
| `customers-by-canton` | Swiss cantons with customers | Very small cantons, one zero | 007 |

### Initial minimum set

**Core: the five cases ranked 1–5, written in full in MP0.3.** They cover MP1 and MP2. The *auto* and *eye* lines below are the first draft of their acceptance criteria and go into `acceptance/maps.md`, not into the use case.

#### UC-MAP-011: Regions coloured by value, with a legend (`MP1`, High)

- **Audience sees:** A quiet map of Western Europe. "This is our revenue by country": the countries fill with one of three to five colour steps, from light to dark, and a small stepped legend appears. "The strongest are Germany and France": those two get their names and figures.
- **Author says:** "Colour the countries by revenue, then point out the two strongest."
- **Variants:** A smooth scale instead of steps; filled from lowest to highest.
- **Avoid:** Red against green; more than five steps; a country without data that looks like zero.
- **Criteria** (`sales-by-country`): *auto* – a higher value is never lighter than a lower one; a country without data uses the "no data" colour and the legend names it; the legend's ends match the data; only the named countries show figures. *eye* – neighbouring steps can be told apart, also in greyscale.

#### UC-MAP-012: Offices or sites appear as markers (`MP2`, High)

- **Audience sees:** The map. "We have five offices": markers drop in one after the other, each with its city. "Zurich is the largest": its marker grows and shows the headcount.
- **Author says:** "Show our five offices on the map one by one, then stress Zurich."
- **Variants:** Marker size by headcount; all at once.
- **Avoid:** More than about ten labelled markers.
- **Criteria** (`offices`): *auto* – each marker sits inside its country; markers appear in the order spoken; labels of close cities do not overlap; markers stay on their city while the camera zooms, and keep their size on screen. *eye* – it is clear which label belongs to which marker.

#### UC-MAP-001: Countries light up one by one (`MP1`, High)

- **Audience sees:** A quiet map of Western Europe. "We started in France", France fills with colour and its name appears. "Then Germany", "and this year Spain": each joins and the earlier ones stay lit.
- **Author says:** "Show Western Europe and light up France, Germany and Spain as I name them."
- **Variants:** Several at once as one market (Germany, Austria, Switzerland).
- **Avoid:** Naming every country on the map; more than about six highlights.
- **Criteria** (`market-entry`): *auto* – after line *n*, exactly *n* countries are highlighted; the map and camera never move; each label's anchor is inside its country. *eye* – labels readable, borders even.

#### UC-MAP-002: One country in focus, the others step back (`MP1`, High)

- **Audience sees:** Three lit countries. "Let's talk about Germany": Germany stays bright, the other countries and the backdrop dim. "Now Spain": the focus passes over without a flash of the full map.
- **Author says:** "Keep the map, but put the focus on Germany, then on Spain."
- **Variants:** The focused country also gets an outline or a label with one number.
- **Avoid:** Dimming so far that the map is no longer recognisable.
- **Criteria** (`market-entry`): *auto* – one country at full strength per still; mid-move the two cross over; the dimmed map does not lower the focused country's opacity. *eye* – dimmed countries still recognisable.

#### UC-MAP-003: Zoom from the map into a country and show its numbers (`MP2`, High)

- **Audience sees:** Western Europe. "Switzerland is one of our smaller markets, but the most profitable": the camera moves in until Switzerland fills about half the view, its neighbours fade, and two numbers count up beside it. "Back to the whole picture": the camera returns.
- **Author says:** "Start with Europe, zoom into Switzerland, show revenue and margin, then go back."
- **Variants:** A large country (France), which needs little zoom.
- **Avoid:** Numbers on top of the country; zooming so close that the country is unrecognisable.
- **Criteria** (`sales-by-country`): *auto* – the country ends at the agreed share of the view; numbers do not overlap it; the return picture equals the first one. *eye* – outline smooth and border width steady at the deepest zoom, no jump when the detail level changes.

**Brief: the other cases, a few lines each in MP0.3, defined at the start of their phase.** UC-MAP-004 already has a draft, kept in its entry while it stays `Proposed`.

#### UC-MAP-004: A country leaves the map and becomes the legend (`MP3`, Medium, draft)

- **Audience sees:** Western Europe with France lit. "Let's look at France in detail": the other countries fade, France shrinks and glides to the top-right corner with its name beside it, and the data picture builds in the free space.
- **Author says:** "From the Europe map, take France to the top-right corner as the legend and show its three key figures."
- **Variants:** Other corners; back onto the map at the end.
- **Avoid:** Starting the data before France has landed.
- **Criteria** (`sales-by-country`): *auto* – France keeps its proportions and full opacity throughout; it is the same element before and after; it ends inside the corner and overlaps nothing; the backdrop is gone before the data arrives. *eye* – one continuous movement.

| ID | Case | Summary | Phase |
|---|---|---|---|
| UC-MAP-005 | Same picture, next country | The legend changes from France to Germany and the same figures count to the new values; the layout stays | `MP3` |
| UC-MAP-006 | From continent to country | The world's continents, Europe lights up, the camera moves in and Western Europe's countries appear | `MP3` |
| UC-MAP-007 | A country opens into its regions | Switzerland's outline splits into cantons, then single cantons light up | `MP3` |
| UC-MAP-008 | A photo inside the country | A landscape fades in within the outline and drifts slowly while the speaker introduces the country | `MP5` |
| UC-MAP-009 | The map tips back | The flat map tilts to an angled view and the camera moves towards a country; names stay upright | `MP4` |
| UC-MAP-010 | Countries rise out of the map | On the tilted map the named countries lift up, each with its number | `MP4` |

**Recorded for later, summary only (`Later`):** UC-MAP-013, a route drawn between places.

## Risks and edge cases

- The checker runs as story-core lint, so a wrong rule blocks every pull request. Existing categories must only give warnings.
- The catalogue reads only files directly in use-cases/, so the acceptance/ folder is not parsed as a category.

## Deviations from the master plan

None.

## Review

### Round 1 (2026-12-13)

Commits: **A** = `025f2f7` (checker), **B** = the commit that adds this record (criteria and docs).

| # | Finding | Result |
|---|---|---|
| B1 | An ID in a string counted as a test, so the checker's own tests satisfied real criteria | Fixed, A: names come from the syntax tree, only from `src/__tests__/acceptance/`; the checker's tests use `AC-ZZZ-…` |
| B2 | Many skipped forms counted as tests | Fixed, A. `it.fails` does not count either. `ctx.skip()` inside a test can't be seen; documented |
| B3 | 003-2 and 003-7 ignored the backdrop, which can't fade through `opacity` | Fixed, B: both use `dim`; its meaning is in ADR-004 |
| B4 | 012-2 and 012-3 expected five lines, the confirmed case has one | Fixed, B: the criteria follow the case |
| B5 | The case 012 has no zoom, its criteria did | Fixed, B: new variant "the camera zooms towards Belgium". **It changes a confirmed case; the PM accepts it in MP0.6** |
| B6 | Border width, finished text and fill colours could not be read from `stateAt` | Fixed, B: border width is *eye* (003-9), AC-COMMON-5 reads `letters` and `counted`, 011-2 compares steps and 011-3 checks the colours of the scale |
| N1 | Turborepo replayed an old lint result after an edit of only the docs | Fixed, A: no cache for the lint task of `story-core` |
| N2 | A criterion outside a table row was lost in silence | Fixed, A: error |
| N3 | A missing or empty `common.md` was accepted | Fixed, A: error |
| N4 | A data set row could leave out a column; an ID could differ from its file name | Fixed, A: schema and test |
| N5 | 001-6 tested the map index, not the label | Fixed, B |
| N6 | "Stepped back" said "lit"; 002-2 was unclear | Fixed, B |
| N7 | Unclear whether Ireland is lit | Fixed, B: it is lit, in the "no data" colour (011-1) |
| N8 | Unclear whether variants need demos | Fixed, B: small test scripts, no demos |
| N9 | Elements of 003 and 011 were incomplete | Fixed, B: `stat`, `planned:legend` |
| N10 | Duplicated block in `maps.md` | Fixed, B |
| N11 | Link to `acceptance/maps.md` pointed at the README | Fixed, B |

Criteria of 011, 012 and 003 were renumbered.

### Round 2 (2026-12-13)

Reviewed: `025f2f7` and `009d853`. All findings are fixed in the commit that adds this record.

| # | Finding | Result |
|---|---|---|
| B1 | Tests in a suite skipped through a condition or a variable, and tests of a rebound `it`, still counted | Fixed: functions given to an unknown call are not read, except in `.forEach` and `.map`; a file that rebinds or renames a runner counts for nothing and is an error; with `only`, only those tests count |
| B2 | `AC-MAP-011-1%i` and `AC-MAP-011-1$n` in an `it.each` name satisfied AC-MAP-011-1 | Fixed: an ID followed by `%` or `$` is not whole |
| N1 | The limits in the code comment and in the README differed and were incomplete | Fixed: one list in both |
| N2 | 003-2 checked only Switzerland's `opacity`, not its `highlight` | Fixed: "at full strength" |
| N3 | 011-3 and 011-4 need colours that ADR-004 did not place in `story-core` | Fixed: ADR-004, "Proposed details" |
| N4 | Turborepo could replay an old test result after an edit outside the package | Fixed: no cache for the test task of `story-core` |
| N5 | MP0.6 did not say what the PM accepts | Fixed: list and open question in the step; `maps.md` names the new variant |

### Round 3 (2026-12-13)

Reviewed: `009d853..7b072cc`. No blocking findings.

| # | Finding | Result |
|---|---|---|
| N1 | "Chosen automatically from the data" was recorded as accepted, but the PM never decided it | Removed from AC-MAP-011-7 and ADR-004; MP1.5 proposes how the number of steps is chosen |
| N2 | The list of limits missed `ctx.skip()` in a hook and a `for` loop over an empty list | Added in the code comment and the README |
| N3 | Three different statuses for MP0 | Aligned |
| N4 | A scale that puts every country in one step passes the *auto* criteria | Open: criterion "each step is used by at least one country", for the PM when MP1 is detailed |
