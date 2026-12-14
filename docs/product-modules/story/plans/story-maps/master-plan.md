# Story maps (MP): master plan

Plan folder: `docs/product-modules/story/plans/story-maps/` (this file is `master-plan.md`)
Status: done (the PM's own test is open)
Auto-merge: all automatically (each PR squash-merged into `dev` when CI is green; user answer 2026-12-13). The ⏸ PM gates still stop

## Context

Business presentations often show a map: countries coloured by value, countries lit in turn, a zoom into one country, a country that becomes the legend of a data picture. The story engine has no map element.

This plan adds maps built from geographic data, drawn as SVG (option B), then an angled 2.5D view, still SVG (option C). The goal is to demonstrate the capability on Western Europe, not to cover the world. Typical use cases are defined first and then serve as the test cases.

## Scope

- **In scope:**
  - Maps, in this order: `western-europe` (countries), `world` (continents only), `ch/cantons`. Optional: `fr/regions` or `de/laender`.
  - Highlight, dim, colour by value with a legend, markers, zoom, a region that leaves the map, tilt, raised regions.
  - Acceptance criteria and data sets as a pattern for **all** use cases; filled in now for maps only.
- **Out of scope:** routes between places (UC-MAP-013), AI-authored maps (a `map` layout in the storyboard spec; when they come, the text [How many names at once](../../maps.md#how-many-names-at-once) goes into the AI guide), real 3D, live map tiles, all other countries, video export of maps, criteria for existing use cases.

## Execution

- Base: `dev`
- Branch: `feat/story-maps` (MP0); later phases `feat/story-maps-p<n>`, cut from the updated `dev` in the same worktree
- Worktree: yes, `C:\EMK-Dev\VisualStory-maps` (`git worktree add -b feat/story-maps ../VisualStory-maps origin/dev`, then `pnpm install`)
- Check: `pnpm check` (runs the use-case checker and compiles every demo script)
- Commits: Conventional Commits, `feat(story): <what> (MP<n>.<m>)`; the body says why; session attribution lines
- Pull requests: one per phase into `dev`, title `feat(story): <phase name> (MP<n>)`, procedure as in `.claude/skills/ship-to-dev/SKILL.md` steps 3–6. `dev` is checked out in the main folder, so sync it there, not in the worktree
- Merge: squash when CI is green, as the auto-merge answer says; never into `main`
- Checkpoints: blocking findings, blocking questions, and the **product manager (PM) gates** marked ⏸ below
- Release: `dev` → `main` is a separate request
- Docs per phase: status in `docs/product-modules/story/`, roll-up to `roadmap.md`, Feature map in `AGENTS.md`

## Design decisions (recorded in ADR-004)

| Topic | Decision |
|---|---|
| Elements | Kind `map` `{ map: 'western-europe' }` draws all regions as one quiet backdrop. Kind `region` `{ region: 'western-europe/CH' }` is a child of the map, made only for regions the story acts on, so 20 countries don't mean 20 boxes per snapshot |
| Emphasis | Two new tweened values on `ElementState`: `highlight` (0–1, quiet → the region's colour) and `dim` (0–1, backdrop only). Fading the map itself would fade its countries, because a child's opacity is multiplied by its parent's |
| Data in two places | Light index in `packages/story-core/src/maps/` (ids, names, boxes, label anchors, projection settings), so layout and `stateAt` stay pure. Outlines in a new package `packages/story-maps`, loaded only when a story uses that map |
| Build | A script in `packages/story-maps` turns source data into both outputs. Geo libraries are build-time only. Only generated files and source notes are committed |
| Projection | Equal-area, one per map. Markers convert longitude and latitude with one small pure function in `story-core` |
| Borders | Line width divided by the camera scale, so borders stay even during a zoom |
| Tilt | Belongs to the map, not the story camera, so titles stay flat. A region that leaves blends its tilt back to 0 |

**Places every new kind must be handled:** `types.ts`, `kinds.ts`, `validate.ts`, `lint.ts` (`BACKDROPS`) and `verbs/place-size.ts` in `story-core`; `Stage.tsx` and `SlotFace.tsx` in `apps/story`; `components/dev/story-structure.ts` in `apps/web`; `hyperframes/seek.ts` (skip list only, export is parked).

## Phases

**Since 2026-12-13:** the PM asked for all phases, MP5 included, without approval stops, and tests at the end. ⏸ gates and previews no longer stop the work: the recommended option is taken and listed in the phase file under "For the product owner's test". A new download or package still needs a yes. Before every merge, `origin/dev` is brought in and the check run again.

### MP0 — Use cases, acceptance pattern, decisions

- Status: done
- Phase file: [P0-use-cases.md](./P0-use-cases.md)
- Delivery: branch `feat/story-maps`, plan worktree, PR "docs(story): map use cases and acceptance pattern (MP0)", one commit per step
- Detail: ready · Review: opus (the checker is code) · Implementer: sonnet
- Blocking questions: none
- Done when: the five core cases are `Defined` with criteria and data sets, and `pnpm check` passes. **MP1 does not start before this**

Steps:
- MP0.1 Plan files, ADR-004 and its decision-log row, `docs/product-modules/story/maps.md`, roadmap rows `MP1`–`MP5`
- MP0.2 Checker: milestones `MP<n>`, acceptance files, data sets, *Acceptance* column in the index; tests
- MP0.3 Category `MAP`: five core cases in full, seven in brief, 013 as summary, all `Proposed`
- MP0.4 ⏸ PM validates the cases, their priority and the country list → `Confirmed`
- MP0.5 Criteria for the core cases, common criteria, data sets `market-entry`, `sales-by-country`, `offices`
- MP0.6 ⏸ PM accepts cases and criteria together → `Defined`; regenerate the index

### MP1 — Maps that highlight and colour (option B)

- Status: done
- Phase file: [P1-highlight-and-colour.md](./P1-highlight-and-colour.md)
- Delivery: branch `feat/story-maps-p1`, PR "feat(story): maps, highlight and colour by value (MP1)", one commit per step
- Detail: ready · Review: opus · Implementer: opus (new domain model)
- Use cases: 011, 001, 002
- Blocking questions: none (answered 2026-12-13: download and packages yes; four colour steps with limits in the natural gaps of the data; new criterion AC-MAP-011-13)

Steps:
- MP1.1a Package `packages/story-maps`: source list, fetch and build scripts
- MP1.1b `western-europe`: outlines, index in `story-core/src/maps/`, `projectLonLat`, tests in CI without the source
- MP1.2 Engine: kinds `map`, `region`, `legend`; child boxes from the index, validation, script form
- MP1.3 Engine: `highlight` and `dim` over time, the verb `highlight`, map colours, lint
- MP1.4a Player, lab and slide editor wait for the outlines
- MP1.4b Map, countries and labels drawn; demos `uc-map-001`, `-002`. **Preview before the commit**
- MP1.5a Colour steps, "no data", legend model
- MP1.5b Coloured countries and legend drawn; demo `uc-map-011`. **Preview before the commit**
- MP1.5c Maps on light backgrounds (`theme.background`), greyscale example; asked for by the PM at the preview
- MP1.6a One test per *auto* criterion
- MP1.6b *Eye* criteria with screenshots; cases → `Supported`; docs

### MP2 — Markers, zoom and numbers (option B)

- Status: done
- Phase file: [P2-markers-and-zoom.md](./P2-markers-and-zoom.md)
- Delivery: branch `feat/story-maps-p2`, PR "feat(story): map markers, zoom and numbers (MP2)", one commit per step
- Detail: ready · Review: opus · Implementer: opus
- Use cases: 012, 003
- Blocking questions (answered by the PM, 2026-12-13): marker names count in full in the name advice, in one total with country names; fine outlines from the start instead of a cross-fade

Steps:
- MP2.1a–d Engine: markers at longitude and latitude, constant size on screen; labels of close cities kept apart; verb `mark`, `highlight` for markers; markers in the name advice
- MP2.1e Markers drawn; demo `uc-map-012`. **Preview before the commit**
- MP2.2 Zoom into a region beyond today's 4× per move (`MAX_ZOOM_PER_MOVE` in `verbs/arrange.ts`): a higher limit for map regions only, other stories unchanged; the rest of the map fades; names when close; soft map edges. **Preview before the commit**
- MP2.3 Fine outlines, loaded from the start by stories with a close zoom; no cross-fade
- MP2.4 `stat` elements beside a region, clear of its outline box; demo `uc-map-003`. **Preview before the commit**
- MP2.1f `nameSize`: all names of a map or one of them larger or smaller; asked for by the PM
- MP2.5 One test per *auto* criterion, *eye* check, docs; cases → `Supported`

### MP3 — Regions, continents and the country as legend (option B)

- Status: done
- Phase file: [P3-regions-and-legend.md](./P3-regions-and-legend.md)
- Delivery: branch `feat/story-maps-p3`, PR "feat(story): cantons, continents and country as legend (MP3)", one commit per step
- Detail: ready · Review: opus · Implementer: opus
- Use cases: 007, 004, 005, 006
- Blocking questions (answered by the PM, 2026-12-13): cantons from Natural Earth (public domain); switch to swissBOUNDARIES3D only if the outlines look poor in MP3.2. The download for them is approved. On the world map Europe ends at the Urals; Cyprus is Europe, Turkey and the Caucasus are Asia

Steps (order of work: 3.1, 3.2a, 3.3a–d, 3.2b–d, 3.4, 3.5):
- MP3.1 ⏸ Cases 007, 004, 005, 006 written in full with criteria and the data set `customers-by-canton`; accepted by the PM
- MP3.2a Two nits from MP2; room for new steps
- MP3.2b–d `ch/cantons`: a country opens into its regions (verb `open`); demo `uc-map-007`. **Preview before the commit**
- MP3.3a–b A region leaves the map for a corner while the map fades (`decompose … into: 'corner'`); demo `uc-map-004`. **Preview before the commit**
- MP3.3c–d The next country takes its place (verb `swap`); demo `uc-map-005`. **Preview before the commit**
- MP3.4a–c `world` (continents) and the flight from continent to country map; demo `uc-map-006`. **Preview before the commit**
- MP3.5 One test per *auto* criterion, *eye* check, docs; cases → `Supported`

### MP4 — Angled view (option C, 2.5D)

- Status: done
- Phase file: [P4-angled-view.md](./P4-angled-view.md)
- Delivery: branch `feat/story-maps-p4`, PR "feat(story): angled map view and raised countries (MP4)", one commit per step
- Detail: ready · Review: opus · Implementer: opus (projection and drawing order)
- Use cases: 009, 010
- Blocking questions (answered by a trial while planning, 2026-12-14): the engine projects the outlines. CSS `perspective` was blurred at the deepest zoom

Steps:
- MP4.1 Cases 009 and 010 written in full with 32 criteria
- MP4.2 The trial and the choice go into ADR-004
- MP4.3a–f `tilt` on the map, 0 to 55°; labels and markers stay upright; a leaving region straightens; demos `uc-map-009`, `map-tilt`
- MP4.4a–d Raised regions with side walls and shadow, drawn from low to high, equally high or by value, at most five; demos `uc-map-010`, `map-raise-value`
- MP4.5a–b One test per *auto* criterion, *eye* check, docs; cases → `Supported`; note in ADR-004 when real 3D would be justified

### MP5 — Optional extras

- Status: done
- Phase file: [P5-extras.md](./P5-extras.md)
- Delivery: branch `feat/story-maps-p5`, PR "feat(story): photo in a country, more regions (MP5)", one commit per step
- Detail: ready · Review: opus · Implementer: opus
- Use cases: 008, and a variant of 007
- Blocking questions (answered as recommended, 2026-12-14): the second country is Germany, `de/laender`

Steps:
- MP5.1 Case 008 written in full with criteria
- MP5.2a–c Photo clipped to a country outline, with slow drift; a picture of our own, as there is none in the repository; demos `uc-map-008`, `map-photo`
- MP5.3a–b The 16 states of Germany; data set, demo `map-states`
- MP5.4 One test per *auto* criterion, *eye* check, docs; case → `Supported`

## Verification

Each phase is done when:
1. `pnpm check` passes, including the test named after each *auto* criterion of its cases.
2. The demos are played in the player (`pnpm dev:story`, `/lab`), also seeking back and forth, with screenshots at each key snapshot and mid-move for the *eye* criteria.
3. All demos of earlier map phases still pass, and existing stories look unchanged.

## Risks

| Risk | Handling |
|---|---|
| Outlines load late, so a seek shows an empty map | The player waits for outlines before it starts; MP1.4 tests a seek right after opening |
| MP1 is the largest phase | Its steps are separate commits; if review shows it's too big, MP1.5 and case 011 can move to their own PR |
| Disputed borders | Natural Earth draws who controls the territory; documented in `maps.md`, no variants now |
| Blurry layers or slow drawing when enlarged | Checked at MP2.3 and MP4.2, before later steps depend on them |

## Open questions

None that block the whole plan.

## Progress log

<!-- one line per phase event: date, phase, status, commits, PR, review result -->
- 2026-12-13 MP0: in progress
- 2026-12-13 MP0: MP0.1 (383d601), MP0.2 (a84117a), MP0.3 (cad4166) committed, `pnpm check` green; waiting for the PM at MP0.4. For the MP0 fix step: the checker must not count `it.skip` as a test of a criterion
- 2026-12-13 MP0: the PM confirmed the core cases, MP0.4 (5d66e1c); criteria and data sets, MP0.5 (41762b7)
- 2026-12-13 MP0: review round 1: 6 blocking findings, fixed in 025f2f7 and 009d853
- 2026-12-13 MP0: review round 2: 2 blocking findings, fixed in the commit that adds this line; waiting for the PM at MP0.6
- 2026-12-13 MP0: the PM accepted the core cases, criteria, data sets and ADR-004 details (MP0.6); UC-MAP-011 base is a stepped scale; cases `Defined`; MP0 in review
- 2026-12-13 MP0: review round 3: no blocking findings; PR opened, merged when CI is green; MP0 done
- 2026-12-13 MP0: merged into `dev`, PR https://github.com/EMK-solutions/visual-story/pull/36 (b7c0af5)
- 2026-12-13 MP1: phase file written; questions answered and deviations approved by the user; in progress
- 2026-12-13 MP1: the PM saw the previews and asked for name centring and sizes, two-letter names, advice above five names, Luxembourg's name below it, Crimea as Ukraine, the softer colour range and light backgrounds; all built (39b2266, ccb7c63, a1636b6)
- 2026-12-13 MP1: review round 1: 3 blocking findings, fixed in 87de775; round 2: 1 blocking, fixed in 4331664; round 3: none. PR opened, merged when CI is green; MP1 done. Open: slow-network check (put off by the PM), AC-MAP-002-9 and 011-12 seen on a real projector
- 2026-12-13 MP1: merged into `dev`, PR https://github.com/EMK-solutions/visual-story/pull/38 (a901728)
- 2026-12-13 MP2: in progress, started by the PM; phase file written, questions answered and deviations approved
- 2026-12-13 MP2: the PM saw the previews: marker sizes kept and made adjustable (`nameSize`), three levels for the rest of the map in a zoom (`others`), number colours as in the theme; `origin/dev` merged in (3b0bc5d)
- 2026-12-13 MP2: review round 1: 2 blocking findings, fixed in 3fa43f1; round 2: none, four nits left open. PR opened, merged when CI is green; MP2 done. Open: both demos watched at real speed by the PM
- 2026-12-13 MP2: merged into `dev`, PR https://github.com/EMK-solutions/visual-story/pull/41 (2111123)
- 2026-12-13 MP3: in progress, started by the PM; cantons from Natural Earth
- 2026-12-13 MP3: phase file written; the PM accepted the plan, the cases and 56 criteria, the canton download and the recommended answers (MP3.1)
- 2026-12-13 All: the PM asked to run MP3 to MP5 without approval stops and will test at the end
- 2026-12-14 MP3: review round 1: 4 blocking findings, fixed in 9a98287 with four more found by random step orders; round 2: 2, fixed in 66c65a1; round 3: none. PR opened, merged when CI is green; MP3 done. Open: the PM's own test, see the list in the phase file
- 2026-12-14 MP3: merged into `dev`, PR https://github.com/EMK-solutions/visual-story/pull/45 (c91c825)
- 2026-12-14 MP4: in progress; phase file written with a trial of both ways to tilt; deviations taken as recommended
- 2026-12-14 MP4: review round 1: no blocking findings, 7 nits, fixed in e3e42ca. PR opened, merged when CI is green; MP4 done. Open: the PM's own test, see the list in the phase file
- 2026-12-14 MP4: merged into `dev`, PR https://github.com/EMK-solutions/visual-story/pull/46 (b4f74de)
- 2026-12-14 MP5: in progress; phase file written, deviations taken as recommended
- 2026-12-14 MP5: review round 1: no blocking findings, 7 nits, fixed in 26c15db. PR opened, merged when CI is green; MP5 done
- 2026-12-14 All phases built. Open: the PM's own test; the lists are at the end of the phase files P3, P4 and P5
- 2026-12-14 The PM's test: raised countries half as high and a setting of the map (`raiseHeight`), height by value taken out, `map-top-markets` instead of `map-raise-value`, `uc-map-008` on the tilted map with Switzerland raised and the photo on its sides, the corner at the top left by default, flags for countries in a corner. Ideas for later: columns that grow out of a country; lakes
- 2026-12-14 The PM's second test: no name on the photo of Switzerland; flags from the first picture on, or a colour that turns into the flag (`flag: "close"`, `map-flag-zoom`); names on flags and photos on a plate; the whole Swiss cross; the map in one half of the frame (`mapAt`) with the new cases UC-MAP-014 and UC-MAP-015
- 2026-12-14 The PM's third test: a clear line around countries with flags; the Swiss cross in the middle; the map zooms, tilts, raises and opens inside its half (`half` on the map, the camera stands still), with `values` and `replace` on `zoom`; new map `europe` (39 countries), new case UC-MAP-016, demo `map-half-moves`
- 2026-12-14 The PM's fourth test: in one half of the view the neighbours of a zoomed country stay clear (`others: "clear"`); a `zoom` raises its country by default, and tips a flat map back by 40° for it
