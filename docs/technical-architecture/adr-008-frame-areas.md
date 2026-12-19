# ADR-008: Frame areas: one picture format with named, nested areas

**Date:** 2026-12-17
**Status:** Proposed
**Deciders:** Product Owner
**Supersedes, when accepted:** the regions and the layout catalogue of [ADR-003](./adr-003-key-snapshot-picture.md); the separate free answer format of [ADR-007](./adr-007-free-pictures.md) (its `drawing` kind, looks, checks and judge stay)

Concept, with diagrams: [frame areas](../product-modules/story/frame-areas/README.md). Terms: [terms.md](../product-modules/story/frame-areas/terms.md). Versions and migration: [migration.md](../product-modules/story/frame-areas/migration.md).

## Context

Two ways to describe a picture exist side by side.

- **Spec v2** (ADR-003). Two fixed regions: a title band from 7% to 23% of the height and a body below it. The body takes one of 13 layouts. It is reliable, and a review note can name a field. But a footer, an aside on the right, a layout inside a layout, or a drawing beside a list can't be said. The 13 layouts mix three things: how space is split (`columns`, `sidebar`, `compare`), how elements sit in a space (`row`, `grid`), and shapes with lines (`timeline`, `tree`, `ring`). `rail-detail` mixed in a move as well.
- **Free scenes** (ADR-007, mixed mode). The model writes every box. In the pattern gallery these pictures were better: the author marked them best for five of the five patterns that had one. Helpers (`arrange`, `build`, `fill`, `stagger`, templates) came back in one by one to give even spacing and timing. They live in `apps/story/src/lib/server/`, outside the engine. `arrange` already places elements in an area that the model gives as a rectangle.

Mixed mode joins the two formats scene by scene. An element can't move from a free scene into a layouts scene, and a fixed frame around a free picture (a header that stays, a drawing below it) can't be written as one picture.

The engine itself already nests grid and flex (`FrameLayout`, `measureLayout` in `layout.ts`) to any depth, with `fr` tracks and spans. Neither format uses that.

## Options considered

| Option | For | Against |
|---|---|---|
| **A. Grow spec v2** (footer region, right sidebar, nested title: roadmap KL7) | Small steps | Every new grid is new code, and the families stay mixed |
| **B. Free only, more helpers** | What won in the gallery | No names for parts of the frame: the engine can't keep a header or footer still, light a nav entry or apply looks by role, and a review note can't name an area |
| **C. Named, nested areas in one format, with free placement inside any area and free pictures without areas** | Any grid; roles give behaviour; one format for layouts and free; builds on the engine's nested layout and on `arrange` | A new format, a new guide, a migration |
| **D. Areas with a fixed catalogue of grids** | Simple for a model | The same limit as spec v2, one level up |

## Decision

Option C.

1. **Areas.** A picture may split its view into areas with a CSS-style grid: `template` (rows of names), `columns` and `rows` (`%`, `fr`, `auto`), `gap`. An area may hold its own grid (`in`), at most 3 levels deep. Area names are unique in a picture. Common grids have names (area templates), each shorthand for a grid the model could write.
2. **Roles.** An area's name gives its role (CSS and HTML words): `header`, `main`, `aside`, `nav`, `footer`, or `section` for any other name. The engine uses roles for continuity, keep-or-replace defaults, looks, size rules, view anchoring, move presets and checks ([terms.md](../product-modules/story/frame-areas/terms.md#roles)). The map element kind `region` becomes `map-region`, so "region" is no engine term (stored stories with `region` still load).
3. **Placement per leaf area.** An **arrangement** (`center`, `row`, `column`, `grid`, `slots`, `stack`), a **diagram** (`flow`, `timeline`, `tree`, `hub`, `cycle`, `in-out`), or **free** boxes as shares of the area. Lines in a diagram are options, never forced. No arrangement, diagram or move holds a title: a title is an element in a `header`.
4. **Free pictures.** A picture without areas is today's free scene: world units, any camera. A free scene answer stays valid, so the free answer v1 is a subset of spec v3.
5. **Moves.** Derived by comparing pictures, as in ADR-003, now also per area (areas with the same name move their boxes, and their content with them). Move presets (`reveal`, `stagger`, `walkthrough`, `pin`, `dim`, camera moves) expand to snapshots and timing the model could write itself. What the model writes itself wins.
6. **One engine home.** Areas, arrangements, diagrams and move presets live in story-core (`src/areas/`). The free helpers move there from `apps/story/src/lib/server/`.
7. **Versions.** Spec v2 and `place` are frozen: no new fields, kept for stored specs and their tests. The project format grows only by optional fields: `Snapshot.areas` (the measured area tree, for editing, roles and labels) and `Element.anchor` (`world` or `view`). Every compiled project plays as before.

## Consequences

**Engine (story-core):**

- `areas/`: types and a Zod schema; the template parser (names to spans, rectangle check); the resolver (area tree to world boxes; `%` and `auto` tracks from the contents; `measureLayout` unchanged, its grid semantics checked by a test); the role registry.
- Arrangements and diagrams in one registry with their limits written out. The diagrams reuse today's code: `layouts/entries/` (timeline, tree, cycle, sides, sequence, compare), `verbs/place-ring.ts`, and the verbs they call (`explain` for sides and below, `reshape` for the cycle).
- Derived motion per area and the role defaults; the compact look for `aside` and `nav`.
- `Element.anchor: "view"` in the timeline: an anchored element keeps its place on the frame while the camera moves. The `glide` ease already moves an element with the camera; this makes it a property of the element.
- Checks per area: elements inside their area, no empty leaf, one element leads in `main`, sizes by role.
- TM P8: every panel has a type, which with its area decides its size (the CSS grid and flex model); the compact look takes at most its cell (text-and-fonts.md *Panel types and size*).

**Authoring:**

- One guide for spec v3 replaces the mixed guides (layouts part and free part). It opens with areas and placement, and keeps the free guide's design rules. The guide is `apps/story/mixed/v3/core.md`; the mixed guides stay for old runs.
- The runners (`mixed-run`, `run-briefs`) and the lab gain a v3 route; the v2 route stays for replays.
- Review notes can name an area or a role: "move the legend to the aside", "drop the footer".

**Data and players:** no change to playback. `Snapshot.areas` and `Element.anchor` are optional, so old projects parse as before.

**Risks:**

- Areas could bring back the stiffness of spec v2. Mitigation: free placement in any area, free pictures, and each preset kept only if it beats the model's own version (the L0 rule of the [minimal guide proposal](../product-modules/story/plans/mixed-mode/minimal-guide-proposal.md#the-levels)).
- A larger format for the model to learn. Mitigation: names from CSS and HTML, area templates as shorthand, and checks that name the area at fault.

## Addendum: the anchor in the timeline (FA P5)

`Element.anchor: "view"` is resolved in the timeline, not when a free answer is compiled. During a move, an anchored top-level element blends its two ends as shares of their cameras (where it is seen), and the blend is placed back into the world through the camera of that moment (`anchor.ts`: `toView`, `fromView`; `nesting.ts`, `timeline.ts`). A box computed at compile time could follow the camera only for the `glide` ease on a straight path: `settle` and `arrive` let the element lag the camera's resize, and a timing window on the element breaks it as well. In the timeline it stands still for every ease, path and window, and the player, step mode, `apps/web` and the motion check (which reads `stateAt`) all see what is drawn. The player draws anchored elements and their parts in a layer of their own above every world element (`apps/story`, `view-layer.ts`), so the world passes under a header that stays, as it scrolls under a page header (review of P5).

The engine sets the field (`areas/anchor-fields.ts`): on a top-level element of a free answer that, in every move that changes the camera and in which it is seen, is in a `header`, `nav` or `footer` leaf, in a corner pin, the backdrop of such a leaf or a divider, or is in a leaf (also an `aside`) that the move's second picture keeps from the first. Moves where the camera does not change look the same in both spaces and do not count, so an element may move from `main` into the footer and then stand still while the camera moves. An answer's own `anchor` wins, and projects without camera moves are unchanged. The motion check does not count a world element that passes under an anchored one only because the camera moves: the camera changes, the anchored element stays at its place on screen and the world element's world box stays the same in that move.

## Out of scope

- Areas that scroll, or areas larger than the view.
- Responsive grids (one grid per aspect ratio). The frame stays 16:9.
- Visual editing of areas in the slide editor (M5).
