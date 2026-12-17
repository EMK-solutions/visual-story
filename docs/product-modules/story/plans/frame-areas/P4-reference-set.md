# P4 — Reference set, part 1

Master plan: [master-plan.md](./master-plan.md) · Status: in review

## Context

The first six stories of the [v3 reference set](../../frame-areas/migration.md#first-wave-the-v3-reference-set-proposed) (rows 1, 2, 3, 4, 7 and 11) are written by hand in spec v3: pictures with areas, roles, contents, `reveal`, `slots`, `stagger`, backdrops and a divider. Each one tells the words of an existing story. Each one is compiled through the engine into a project, committed, and shown in a new player section, *Frame areas*, next to its old version. The gallery gets each one as a version beside the old ones. These stories are the acceptance tests of P3: they compile, the checks find no faults, and what a keeping role holds stays from picture to picture.

Rules to follow: [root AGENTS.md](../../../../../AGENTS.md) (coding standards, testing, git, *Before you finish*), [packages/story-core/AGENTS.md](../../../../../packages/story-core/AGENTS.md) (pure, framework-free, public API only through `src/index.ts`, tests in `src/__tests__/` importing by relative path). In `apps/story`: imports use the `@/` alias for `src/`, at most `../../`; components hold no server code (`lib/server/` holds what reads files).

The concept and its terms: [README.md](../../frame-areas/README.md) (section 5: what the engine does today), [terms.md](../../frame-areas/terms.md). The engine as built: [P3-areas.md](./P3-areas.md) (decisions D1 to D15, review rounds).

What earlier phases left:

- **P2**: the free helpers in `packages/story-core/src/free/` (`arrange`, `reveal`, `slots`, `stagger`, templates, panels).
- **P3**: the areas engine in `packages/story-core/src/areas/`; a free scene (`expandFreeScene`, `assembleFreeScene`) takes pictures with areas. Its notes for P4: `assembleFreeScene` assembles **one** story scene, so a story with several scenes needs a story-level assembly (P4.1 here); `grid … at` is not built, so row 4 places its four cells as named areas (which is the v3 way of "cells by name").
- **Not built until P5**: diagrams, `walkthrough`, `pin`, `dim`, `Element.anchor`, the compact look, the title morph in a header. The stories below use only what exists; every gap they meet is listed in *Gaps for P5*. Three gaps (G1, G4, G8) were fixed in this phase, in P4.1b, before the stories were written, and a fourth (G3) in P4.3, before story 3, so the stories use the plain forms.

Stories 2, 3 and 7 and the first three pictures of story 11 were tried against the engine at `9d08cdd` with throw-away scripts (not committed): the grids, splits, `.` cells, kept headers inside splits, backdrops, the divider, `slots` in `contents`, `reveal` (both forms) and `stagger` all compile. What remained were size and space faults that the numbers below already correct, and the gaps listed at the end. Stories 1 and 4 use only parts that were tried in the others. After P4.1b, stories 1, 3, 4 and 7 (all pictures), story 2 and story 11 (all twelve pictures) were tried again in their plain forms with a throw-away script: see the notes of P4.1b.

## Design

### Decisions

| # | Decision | Why |
|---|---|---|
| E1 | **A story-level assembly in story-core, `assembleFreeStory(answer, segments, id)`** in `free/story.ts`. Its input is the free answer of the free-agent route (`elements`, `snapshots`, `scenes` with their `beats`, `transitions`, optional `templates`, `palette`, `icons`), whose pictures may have areas. All snapshots are expanded as one free scene (one element set, one chain of area pictures in written order, D9 of P3), and the beats are then grouped back into their story scenes | `assembleFreeScene` gives one scene called `main`. The mixed join (`mixed-join.ts`) renames every id per scene and puts scenes side by side on the canvas, so a header could never stay across a scene boundary and an element could never move from one scene into the next. The answer shape is the one `assembleFreeProject` already reads, so a v1 free answer is a valid input too |
| E2 | **Where the stories live**: `apps/story/frame-areas/<id>.answer.json` (the hand-written answer, exactly what a model would write) and `apps/story/frame-areas/<id>.project.json` (compiled, committed) side by side, as in `apps/story/use-cases/v2/` | One folder per format, beside `gallery/` and `use-cases/`. The player imports the projects statically from `src/components/frame-area-demos.ts` with `../../frame-areas/…` (as `verb-demos.ts` imports `../../scripts/…`) |
| E3 | **Words come from the gallery.** Each story speaks the words file of its gallery pattern (`apps/story/gallery/<folder>/words.narration.md`), cut into segments by `freeSegments`. The answer names segments `s1`…`sN` and never writes words | The gallery already holds the words of every use case and of the business set; the old and new versions then speak the same words, and the gallery's own test checks it |
| E4 | **Ids** `fa-agenda`, `fa-quarterly-results`, `fa-now-next-later`, `fa-four-corners`, `fa-old-new`, `fa-planning-board`; one registry, `FRAME_AREA_STORIES`, from which the player section, `DEMO_STORIES` and the tests are derived | Later steps then add a story by adding its files and one registry entry |
| E5 | **The old version next to the new one**: in the player, the section *Frame areas* has one group per story (title: the story's label) holding the v3 story and, when there is one, the old use case (its row with the v1 and v2 switches). In the gallery, each of the six patterns gets a version `v3-hand` whose `fixture` is the v3 story | Row 11's old versions exist only in the gallery |
| E6 | **Hand-written means: structure fixed by this file, numbers tuned against the checks.** The implementer may change only the numbers listed in *Authoring rules* to clear a check's fault. Area names, grids, roles, which leaf holds which ids, beats, reveal steps, stagger groups, labels, icons and tones are fixed here | The stories are references for P6's model drafts; the design choices belong to the plan |

### `assembleFreeStory` (`packages/story-core/src/free/story.ts`)

```ts
import type { FreeSceneAssembly } from './assemble';
import type { FreeSegment } from './faults';

/**
 * A whole free answer with several story scenes as one checked project: one element set, the
 * pictures expanded in written order (areas kept across scene boundaries), the beats grouped back
 * into their scenes. Returns `{ project: null, faults }` when it cannot be built.
 */
export function assembleFreeStory(answer: unknown, segments: readonly FreeSegment[], id: string): FreeSceneAssembly;
```

`free/assemble.ts` exports its private `shapeFaults` as `answerShapeFaults(answer: unknown): string[]` (same texts; not part of the public API).

Steps of `assembleFreeStory` (helpers under 50 lines each):

1. `answerShapeFaults(answer)`; any → `{ project: null, faults }`.
2. `storyScenes(answer.scenes)` reads the scenes in order and returns `{ scenes: Array<{ id: string; title?: string; beatIds: string[] }>; beats: Json[]; faults: string[] }`. Faults, in this order of checking, each once:
   - no scene: `The answer has no scenes.`
   - a scene without a non-empty string `id`: `` `Scene ${n} has no "id".` `` (`n` counts from 1);
   - a scene id used before: `` `Scene "${id}" is listed twice.` ``;
   - a scene whose `beats` is not a list or is empty: `` `Scene "${id}" has no beats.` ``;
   - a beat without a non-empty string `id`: `` `Scene "${id}": every beat needs an "id".` ``;
   - a beat id used before (in this scene or an earlier one): `` `Beat "${beatId}" is listed twice.` ``.
   `beats` is all beats of all scenes in story order. A scene's `title` is kept when it is a string.
3. `expandFreeScene({ elements, snapshots, transitions, beats, templates })` with the answer's lists (`templates` only when it is an object). Faults → `{ project: null, faults }`.
4. `regrouped(scenes, expanded beats)`: each scene gets, in the expanded order, the beats whose `id` is one of its `beatIds` or starts with `` `${beatId}--step-` `` (the beats `splitBeats` makes for a reveal).
5. `assembleFreeProject({ elements, snapshots, scenes: [{ id, title?, beats }], transitions, palette?, icons? }, segments, id)` with the expanded scene's lists and the answer's `palette` and `icons` when they are objects; not ok → `{ project: null, faults }`.
6. `{ project, faults: freeFaults(project, segments, new Set(choreographed)) }`.

`src/index.ts`: `export { assembleFreeStory } from './free/story';` in the *Free scenes* block, after the `./free/assemble` line.

### The app side

```ts
// apps/story/src/components/frame-area-demos.ts (no React, no Node: the player and the server read it)
import { parseProject, type Project, type UseCaseDemoId } from '@visual-flow/story-core';
import agenda from '../../frame-areas/fa-agenda.project.json';
// … one import per story

export const FRAME_AREA_IDS = ['fa-agenda', 'fa-quarterly-results' /* … grows per step */] as const;
export type FrameAreaId = (typeof FRAME_AREA_IDS)[number];

export interface FrameAreaStory {
  /** The story's name in the player and the gallery. */
  label: string;
  /** Its row in the reference set of migration.md. */
  row: number;
  /** Its gallery pattern, relative to `apps/story/gallery/`: the words it speaks and where its `v3-hand` version is listed. */
  gallery: string;
  /** The player's use case with the same words, when there is one. */
  old?: UseCaseDemoId;
}

export const FRAME_AREA_STORIES: Readonly<Record<FrameAreaId, FrameAreaStory>>;
export const FRAME_AREA_PROJECTS: Readonly<Record<FrameAreaId, unknown>>;
/** A v3 story of the reference set, as the player shows it. */
export function frameAreaStory(id: FrameAreaId): Project; // parseProject(FRAME_AREA_PROJECTS[id])
```

| Id | Label | Row | Gallery | Old |
|---|---|---|---|---|
| `fa-agenda` | Agenda | 1 | `use-cases/kl5-14-bullets-agenda` | `kl5-14-bullets-agenda` |
| `fa-quarterly-results` | Quarterly results | 2 | `use-cases/c05-quarterly-kpis` | `c05-quarterly-kpis` |
| `fa-now-next-later` | Now, next, later | 3 | `use-cases/kl2-06-columns-now-next-later` | `kl2-06-columns-now-next-later` |
| `fa-four-corners` | Four-corner assessment | 4 | `use-cases/kl2-13-grid-quadrants` | `kl2-13-grid-quadrants` |
| `fa-old-new` | Old way and new way | 7 | `use-cases/kl5-08-compare-old-new` | `kl5-08-compare-old-new` |
| `fa-planning-board` | Monthly planning board | 11 | `business/monthly-planning-board` | — |

```ts
// apps/story/src/lib/server/frame-areas.ts
export const frameAreasDir = (root = process.cwd()): string => path.join(root, 'frame-areas');
export interface FrameAreaCompiled {
  project: Project | null;
  faults: string[];
  segments: FreeSegment[];
  answer: unknown;
}
/** Reads `frame-areas/<id>.answer.json` and the words of its gallery pattern, and assembles the story. */
export async function compileFrameAreaStory(id: FrameAreaId, root = process.cwd()): Promise<FrameAreaCompiled>;
```

`compileFrameAreaStory`: `JSON.parse` of the answer file (`node:fs/promises`), the words from `path.join(root, 'gallery', FRAME_AREA_STORIES[id].gallery, 'words.narration.md')`, `segments = freeSegments(words)`, `assembleFreeStory(answer, segments, id)`. A file that cannot be read or parsed throws (the script and the test should fail loudly).

```ts
// apps/story/scripts/frame-areas.ts
// Run: pnpm --silent --filter @visual-flow/story exec tsx scripts/frame-areas.ts [id …]
```

For each id given (all of `FRAME_AREA_IDS` when none; an unknown id → print it and exit 1): `compileFrameAreaStory(id, <apps/story>)` (root from `import.meta.url`, as `box-demos.ts` finds its folder), write `frame-areas/<id>.project.json` as `JSON.stringify(project, null, 2) + '\n'` whenever `project` is not null, print `` `${id}: ok` `` or `` `${id}:` `` and the faults indented. Exit code 1 when any story has faults or no project.

Player and stories:

- `src/components/demo-stories.ts`: `FixtureId` adds `| FrameAreaId`; `DEMO_STORIES` spreads, as it does for `VERB_DEMOS`, one entry per id: `` { label: `${FRAME_AREA_STORIES[id].label}, v3 by hand`, build: () => frameAreaStory(id) } ``.
- `src/components/player-sections.ts`: a section after *Use cases*: `{ title: 'Frame areas', groups: FRAME_AREA_IDS.map((id) => ({ title: FRAME_AREA_STORIES[id].label, items: [id, ...(old ? [old] : [])] })) }`. No other change to the player: the old use case renders as its `UseCaseRow`.

### Authoring rules for the six answers

- **File**: `apps/story/frame-areas/<id>.answer.json`, a JSON object with `title`, `templates` (when the story names one), `elements`, `snapshots`, `scenes`, `transitions`. No `palette`, no `icons`. Two-space indentation.
- **Snapshots**: each has `id`, `title`, `kind: "key"`, `states` (`{}` or the partial states given below), `areas`, `contents`, and `reveal` where given. No `camera` (every picture's view is the frame), no snapshot-level `arrange` or `slots`. Every key picture has areas.
- **Scenes**: `{ "id", "title", "beats": [ { "id", "snapshotId", "speechSegmentId", "moreSegmentIds"? } ] }`, beats `b1`, `b2`, … in story order.
- **Transitions**: one into every key picture after the first, `ease: "settle"`, `path: "straight"`, the duration given; the reveal's steps get theirs from the engine.
- **Text elements**: `{ "kind": "text", "text", "style": "title", "align" }`. A text alone in a leaf is written plainly (`{ "ids": ["title"] }`): the engine gives it the leaf's box (P4.1b, G4).
- **Tones**: the default palette (`primary`, `accent`, `positive`, `warning`, `negative`, `neutral`).
- **Numbers you may change to clear a check's fault** (and nothing else): a template's `width`, `height` and child boxes; `%` tracks; `gap`; `inset`; `size`; a slots `aspect`; `durationSeconds` (0.6 to 2.5); `"lines": 2` on a tile's label. Record each change and the fault it cleared in the commit body. When a fault cannot be cleared that way, stop: do not commit, and report the fault and the picture.
- **After each edit**: run the script for the story; commit the answer and the project together.

### Story 1: Agenda (`fa-agenda`, row 1)

Words (`use-cases/kl5-14-bullets-agenda`): s1 "Results: revenue and churn." · s2 "Customers: top accounts and complaints." · s3 "Plan: hiring." Exercises: `header-main`, `column`, `reveal`.

- `title`: "Agenda". One scene `agenda`, title "Quarterly review".
- Template `topic`: `{ "tone": "primary", "content": { "kind": "panel", "width": 1500, "height": 200, "paper": "dark", "children": [ icon `icon` `{{icon}}` shape `rounded` box (30, 30, 140, 140); text `name` "{{name}}" title, left, box (200, 45, 470, 110); text `points` "{{points}}" title, left, box (720, 55, 750, 90) ] } }`.
- Elements: `title` text "Agenda" (left); `results` (`topic`: name "Results", points "Revenue · Churn", icon `lucide:chart-column`); `customers` ("Customers", "Top accounts · Complaints", `lucide:users`); `plan` ("Plan", "Hiring", `lucide:user-plus`).

| Picture | Beat | Areas | Contents | Reveal |
|---|---|---|---|---|
| `p1` "Agenda" | `b1`: s1, more s2, s3 | `{ "template": "header-main" }` | `header`: `{ ids: [title] }`; `main`: `{ arrange: column, ids: [results, customers, plan], gap: 40 }` | `"one by one"` (the title in the header is there at once, P4.1b; the entrance is the default `rise`) |

No transitions.

### Story 2: Quarterly results (`fa-quarterly-results`, row 2)

Words (`use-cases/c05-quarterly-kpis`): s1 "Revenue is up 24%." · s2 "We gained 1,200 new customers." · s3 "Churn is down to 3%." · s4 "Thank you, team." Exercises: `header-main`, a `row` of numbers that grows, counting, `stagger`, a header kept by its role.

- `title`: "Quarterly results". One scene `results`, title "All-hands".
- Elements: `title` text "Q3 results" (left); `revenue` figure `{ value: 24, prefix: "+", suffix: "%", label: "Revenue" }`, tone `positive`; `customers` figure `{ value: 1200, label: "New customers" }`, tone `primary`; `churn` figure `{ value: 3, suffix: "%", label: "Churn" }`, tone `warning`; `thanks-icon` icon `lucide:heart-handshake` shape `circle`, tone `accent`; `thanks` text "Thank you, team" (center).

| Picture | Beat | Areas | Contents | States |
|---|---|---|---|---|
| `p1` "Revenue" | `b1`: s1 | `header-main` | `header`: `{ ids: [title] }`; `main`: `{ arrange: center, ids: [revenue], size: 0.7 }` | `revenue: { counting: true }` |
| `p2` "New customers" | `b2`: s2 | `header-main` | `main`: `{ arrange: row, ids: [revenue, customers], fit: fill }` (header not listed: kept) | `customers: { counting: true }` |
| `p3` "Churn" | `b3`: s3 | `header-main` | `main`: `{ arrange: row, ids: [revenue, customers, churn], fit: fill }` | `{}` (churn does not count: the words give no earlier value) |
| `p4` "Thank you" | `b4`: s4 | `header-main` | `main`: `{ arrange: column, ids: [thanks-icon, thanks] }` | `{}` |

Transitions: `t1` p1→p2 1.2 s, `stagger: { groups: [["revenue"], ["customers"]] }`; `t2` p2→p3 1.2 s, `stagger: { groups: [["revenue", "customers"], ["churn"]] }`; `t3` p3→p4 1.2 s (derived windows, D11). The header stays in `p4` so the last picture is not a lone line (a first try without it gave "covers only 11% of the frame" and "a move passes through an empty view").

**Changed in P4.2 (lead's decision):** written as above, `revenue` and `customers` change shape from `p1` to `p2` to `p3` (width to height 1.60 → 1.12 → 0.73: a centred figure, then cells of a `row` with `fit: "fill"`), a shape-change fault. Each figure now keeps one shape: `main` of `p1`, `p2` and `p3` is `{ arrange: slots, ids, capacity: n, count: n, columns: n, aspect: 1.2, placeholders: false }` with `n` = 1, 2, 3 (a box of one shape that grows smaller as the row grows; `size: 0.7` is gone). Aspect 1.6 left the bottom 27% of `p3` empty, 1.4 still 24%; 1.2 clears it. Areas, beats, words and transitions are unchanged.

### Story 3: Now, next, later (`fa-now-next-later`, row 3)

Words (`use-cases/kl2-06-columns-now-next-later`): s1 "The food drive is happening now." · s2 "Join us for the weekend cleanup." · s3 "Next up is the winter coat collection." · s4 "Later, we have summer camp." · s5 "We'll collect school supplies, too." · s6 "And our annual gala is coming up." Exercises: a header over three columns (the grid written out, gap G5), sections with their own `header` leaf (level 2), backdrops, a `column` list packed at the top (`align: "start"`), `reveal: "one by one"`.

- `title`: "Volunteer update". One scene `plans`, title "Volunteer update".
- Template `plan`: `{ "tone": "primary", "content": { "kind": "panel", "width": 600, "height": 150, "paper": "dark", "children": [ icon `icon` `{{icon}}` shape `rounded` box (20, 15, 120, 120); text `name` "{{label}}" title, left, box (160, 30, 420, 90) ] } }` (90 high since review round 1: at 100 the per-letter estimate cut "Weekend cleanup").
- Elements: `title` "Volunteer update" (left); `label-now` "Now", `label-next` "Next", `label-later` "Later" (all center); `food-drive` (`plan`: "Food drive", `lucide:shopping-basket`), `cleanup` ("Weekend cleanup", `lucide:leaf`), `coats` ("Winter coats", `lucide:shirt`), `camp` ("Summer camp", `lucide:tent`), `supplies` ("School supplies", `lucide:backpack`), `gala` ("Annual gala", `lucide:sparkles`).
- The grid of every picture: `template: ["header header header", "now next later"]`, `show: { "now": {}, "next": {}, "later": {} }` (the three backdrops keep one shape: gap G2), and `split` per column `{ "template": ["header-<col>", "<col>-list" or "."], "rows": ["auto", "1fr"], "gap": 24 }`.
- A list is `{ arrange: column, ids, align: start, gap: 16, inset: 16 }` (items from the top, P4.1b; `inset` keeps them off the backdrop's edges, P4.3; the panels are as wide as the column less the inset, so they are equal in all columns).

| Picture | Beat | Splits (list cell) | Contents | Reveal |
|---|---|---|---|---|
| `p1` "Now" | `b1`: s1, more s2 | now `now-list`, next `.`, later `.` | `header`: title; `header-now`, `header-next`, `header-later`: their label; `now-list`: list [food-drive, cleanup] | `"one by one"` (the title and labels are in header leaves, so they are there at once) |
| `p2` "Next" | `b2`: s3 | now `now-list`, next `next-list`, later `.` | `now-list`: list [food-drive, cleanup]; `next-list`: list [coats] | — |
| `p3` "Later" | `b3`: s4, more s5, s6 | all three lists | `now-list`, `next-list` as in p2; `later-list`: list [camp, supplies, gala] | `"one by one"` (the new elements are exactly camp, supplies, gala) |

Transitions: `t1` p1→p2 1.0 s; `t2` p2→p3 1.0 s. No `stagger` (deviation 3).

### Story 4: Four-corner assessment (`fa-four-corners`, row 4)

Words (`use-cases/kl2-13-grid-quadrants`): s1 "Our strengths are loyal donors." · s2 "Our weakness is a small staff." · s3 "Our opportunity is new city grants." · s4 "Our threat is rising costs." Exercises: a grid whose cells are named areas, sections with a `header` leaf each, tinted backdrops.

- `title`: "Strengths and weaknesses". One scene `assessment`, title "Assessment".
- Template `point`: `{ "tone": "{{tone}}", "content": { "kind": "panel", "width": 640, "height": 200, "paper": "dark", "children": [ icon `icon` `{{icon}}` shape `circle` box (24, 30, 140, 140); text `name` "{{label}}" title, left, box (190, 50, 430, 100) ] } }`.
- Elements: `title` "Assessment" (left); `label-strengths` "Strengths", `label-weaknesses` "Weaknesses", `label-opportunities` "Opportunities", `label-threats` "Threats" (center); `donors` (`point`: "Loyal donors", `lucide:heart-handshake`, `positive`), `staff` ("Small staff", `lucide:users`, `negative`), `grants` ("New city grants", `lucide:building-2`, `accent`), `costs` ("Rising costs", `lucide:trending-up`, `warning`).
- Areas: `template: ["header header", "strengths weaknesses", "opportunities threats"]`, `rows: ["auto", "1fr", "1fr"]`, `show`: strengths `{ fill: positive, strength: 0.15 }`, weaknesses `{ fill: negative, strength: 0.15 }`, opportunities `{ fill: accent, strength: 0.15 }`, threats `{ fill: warning, strength: 0.15 }`; `split` per quadrant `{ "template": ["header-<q>", "<q>-item"], "rows": ["auto", "1fr"], "gap": 16 }`.

| Picture | Beat | Contents | Reveal |
|---|---|---|---|
| `p1` "Four corners" | `b1`: s1, more s2, s3, s4 | `header`: title; `header-<q>`: its label; `<q>-item`: `{ arrange: center, ids: [<item>], size: 0.8 }` (strengths donors, weaknesses staff, opportunities grants, threats costs) | `"one by one"` (reading order gives donors, staff, grants, costs; the entrance is the default `rise`, no longer `grow`) |

No transitions.

### Story 7: Old way and new way (`fa-old-new`, row 7)

Words (`use-cases/kl5-08-compare-old-new`): s1 "The old way starts with a pile of forms." · s2 "Then there are three separate meetings." · s3 "And the laptop arrives late." · s4 "The new way starts with one online checklist." · s5 "There's a single welcome call." · s6 "And the laptop is ready on day one." Exercises: the `compare` template, its divider, splits of template areas, `reveal: "one by one"`, keep by role.

- `title`: "Onboarding, old and new". One scene `onboarding`, title "Two ways to onboard".
- Template `way`: `{ "tone": "{{tone}}", "content": { "kind": "panel", "width": 760, "height": 160, "paper": "dark", "children": [ icon `icon` `{{icon}}` shape `rounded` box (24, 20, 120, 120); text `name` "{{label}}" title, left, box (170, 36, 570, 88) ] } }` (760 wide: at 640 a first try cut "Laptop ready on day one"; 88 high since review round 1, when the per-letter estimate still cut it at 100).
- Elements: `title` "Onboarding, old and new" (left); `label-old` "Old way", `label-new` "New way" (left); `forms` (`way`: "Pile of forms", `lucide:files`, `neutral`), `meetings` ("Three meetings", `lucide:calendar-days`, `neutral`), `laptop-late` ("Laptop arrives late", `lucide:laptop`, `negative`), `checklist` ("One online checklist", `lucide:list-checks`, `positive`), `call` ("One welcome call", `lucide:phone`, `positive`), `laptop-ready` ("Laptop ready on day one", `lucide:laptop`, `positive`).
- Areas of both pictures: `template: "compare"` (header over `before after`, a divider), `split.before: { template: ["header-before", "before-list"], rows: ["auto", "1fr"], gap: 24 }`, `split.after: { template: ["header-after", <"." in p1, "after-list" in p2>], rows: ["auto", "1fr"], gap: 24 }`.

| Picture | Beat | Contents | States | Reveal |
|---|---|---|---|---|
| `p1` "Old way" | `b1`: s1, more s2, s3 | `header`: title; `header-before`: label-old; `header-after`: label-new; `before-list`: `{ arrange: column, ids: [forms, meetings, laptop-late] }` | `{}` | `"one by one"` |
| `p2` "New way" | `b2`: s4, more s5, s6 | `before-list` as in p1; `after-list`: `{ arrange: column, ids: [checklist, call, laptop-ready] }` (header and labels kept) | `forms`, `meetings`, `laptop-late`: `{ opacity: 0.6 }` (by hand: gap G6) | `"one by one"` |

Transition `t1` p1→p2 1.0 s.

### Story 11: Monthly planning board (`fa-planning-board`, row 11)

Words (`business/monthly-planning-board`, 13 segments by `freeSegments`): s1 "Here is our team's board for the November planning." · s2 "In October we planned eight items." · s3 "Five are done:" · s4 "the new invoice layout, the reminder emails, the export to Excel, the login fix and the price page." · s5 "The customer portal is only half done." · s6 "It has four parts: login, order list, payments and invoices." · s7 "Login and the order list are live, but payments and invoices are not built yet." · s8 "Two items did not start at all: dark mode and the partner reports." · s9 "For November, we plan five items." · s10 "Three are new: the mobile checkout, the usage dashboard and the data export for privacy requests." · s11 "Two are left over from October: the rest of the customer portal, and the partner reports." · s12 "And we decided to drop dark mode: only three customers asked for it." · s13 "That makes a full but realistic month: five items for a team of five." The author's scenes (`words.scenes.md`): s1 to s8 and s9 to s13. Exercises: three columns under a header, three levels of areas (twice), `slots` filling, `column` lists packed at the top, items moving between columns with `stagger`, area moves when the tracks change, a `footer`, two scenes with one chain of pictures.

- `title`: "Monthly planning board". Scenes `october` "October: planned against done" (b1 to b7) and `november` "November: the plan" (b8 to b12).
- Template `tile`: `{ "tone": "{{tone}}", "content": { "kind": "panel", "width": 360, "height": 110, "paper": "dark", "children": [ text `name` "{{label}}" title, left, box (16, 21, 328, 68) ] } }` (68 high since review round 1: at 72 the per-letter estimate cut "Customer portal ½"). Template `part`: `{ "tone": "primary", "content": { "kind": "panel", "width": 300, "height": 150, "paper": "dark", "children": [ icon `icon` `{{icon}}` shape `rounded` box (16, 25, 100, 100); text `name` "{{label}}" title, left, box (130, 40, 160, 70) ] } }`.
- Elements: `title-oct` "Team board · October", `title-nov` "Team board · November" (left); `label-planned` "Planned", `label-progress` "In progress", `label-done` "Done" (center); `label-carried` "From October" (left); `team-note` "Five items, a team of five" (center); tiles (`tile`, tone `primary`): `invoice` "Invoice layout", `reminders` "Reminder emails", `excel` "Excel export", `login-fix` "Login fix", `price-page` "Price page", `portal` "Customer portal ½" (tone `warning`), `dark-mode` "Dark mode", `partner-reports` "Partner reports"; new tiles (tone `accent`): `checkout` "Mobile checkout", `dashboard` "Usage dashboard", `privacy` "Privacy export"; parts (`part`): `part-login` "Login" `lucide:log-in`, `part-orders` "Order list" `lucide:list-ordered`, `part-payments` "Payments" `lucide:credit-card`, `part-invoices` "Invoices" `lucide:receipt`.
- No backdrops in this story: its column widths change (gap G2).
- Grid: `template: ["header header header", "planned progress done"]` (p12 adds `"footer footer footer"`), `columns` per picture below. Each column is split `{ "template": ["header-<col>", <list cell>], "rows": ["auto", "1fr"], "gap": 16 }` with `<col>` one of `planned`, `progress`, `done`, unless the table says otherwise. A *list* is `{ arrange: column, ids, align: start, gap: 12 }` (P4.1b); the `slots` of the table (`october`, `november`) fill up to a count and keep their fields.

| Picture | Beat | Columns | Splits and contents | States |
|---|---|---|---|---|
| `p1` "The board" | `b1`: s1 | `50% 25% 25%` | header: `title-oct`; the three `header-<col>`: their labels; `planned-list`: slots `name: october`, ids [invoice, reminders, excel, login-fix, price-page, portal, dark-mode, partner-reports], `capacity: 8, count: 0, columns: 2, aspect: 3.27, gap: 16, placeholders: true`; progress and done lists `.` | `{}` |
| `p2` "Eight planned" | `b2`: s2 | `50% 25% 25%` | `planned-list`: the same slots with `count: 8` | `{}` |
| `p3` "Five done" | `b3`: s3, more s4 | `1fr 1fr 1fr` | `planned-list`: list [portal, dark-mode, partner-reports]; `done-list`: list [invoice, reminders, excel, login-fix, price-page]; progress list `.` | `{}` |
| `p4` "Half done" | `b4`: s5 | `1fr 1fr 1fr` | `planned-list`: list [dark-mode, partner-reports]; `progress-list`: list [portal]; `done-list` as p3 | `{}` |
| `p5` "Four parts" | `b5`: s6 | `25% 45% 30%` | progress split `{ template: ["header-progress", "portal-head", "parts"], rows: ["auto", "1fr", "2fr"], gap: 16 }`, and `parts` split `{ template: ["part-a part-b", "part-c part-d"], gap: 16 }` (level 3); `portal-head`: `{ arrange: center, ids: [portal], size: 0.9 }`; `part-a` [part-login], `part-b` [part-orders], `part-c` [part-payments], `part-d` [part-invoices] (implicit center); planned and done lists as p4 | `{}` |
| `p6` "Two live" | `b6`: s7 | `25% 45% 30%` | as p5 | `part-payments`, `part-invoices`: `{ opacity: 0.55 }` |
| `p7` "Not started" | `b7`: s8 | `1fr 1fr 1fr` | as p4 | `dark-mode`, `partner-reports`: `{ opacity: 0.55 }` |
| `p8` "November" | `b8`: s9 | `50% 25% 25%` (p8 to p12 since review round 1: at `1fr 1fr 1fr` the names of the new tiles in p9 to p12 were 54 high as seen, below a panel label's 56) | header: `title-nov`; planned split `{ template: ["header-planned", "planned-list"], rows: ["auto", "1fr"], gap: 16 }` and `planned-list` split `{ template: ["new", "carried"], rows: ["3fr", "2fr"], gap: 24 }` (level 3); `new`: slots `name: november`, [checkout, dashboard, privacy], `capacity: 3, count: 0, placeholders: true`; `carried`: list [partner-reports, dark-mode]; `progress-list`: list [portal]; done split `["header-done", "."]` | `dark-mode`, `partner-reports`: `{ opacity: 0.55 }` |
| `p9` "Three new" | `b9`: s10 | `50% 25% 25%` | as p8 with `new` `count: 3` | as p8 |
| `p10` "Left over" | `b10`: s11 | `50% 25% 25%` | `planned-list` split `{ template: ["new", "header-carried", "carried"], rows: ["3fr", "auto", "2fr"], gap: 16 }`; `header-carried`: label-carried; `new` (count 3), `carried`, `progress-list` as p9 | `dark-mode`: `{ opacity: 0.55 }` (partner-reports back to full: it is part of November) |
| `p11` "Dark mode dropped" | `b11`: s12 | `50% 25% 25%` | as p10, `carried`: list [partner-reports] | `{}` |
| `p12` "Five for five" | `b12`: s13 | `50% 25% 25%` | grid adds the row `"footer footer footer"`; `footer`: team-note; the rest as p11 (header and labels kept) | `{}` |

Transitions (`path: "straight"`):

| Id | From → to | Seconds | Stagger or timing |
|---|---|---|---|
| `t1` | p1 → p2 | 2.0 | — (the slots helper brings the eight in one after another) |
| `t2` | p2 → p3 | 2.4 | `stagger: { groups: [["invoice"], ["reminders"], ["excel"], ["login-fix"], ["price-page"]] }` |
| `t3` | p3 → p4 | 1.4 | `stagger: { groups: [["portal"], ["dark-mode", "partner-reports"]] }` |
| `t4` | p4 → p5 | 1.6 | `stagger: { groups: [["portal"], ["part-login", "part-orders", "part-payments", "part-invoices"]] }` |
| `t5` | p5 → p6 | 0.8 | — |
| `t6` | p6 → p7 | 1.6 | `stagger: { groups: [["part-login", "part-orders", "part-payments", "part-invoices"], ["portal"]] }` |
| `t7` | p7 → p8 | 2.0 | `stagger: { groups: [["invoice", "reminders", "excel", "login-fix", "price-page"], ["partner-reports", "dark-mode"]] }` |
| `t8` | p8 → p9 | 1.8 | — (slots) |
| `t9` | p9 → p10 | 1.0 | — |
| `t10` | p10 → p11 | 1.2 | `timing: { "dark-mode": { "start": 0, "end": 0.6 } }` |
| `t11` | p11 → p12 | 1.0 | — |

A move without a `stagger` that gives a crossing fault gets one: its groups are the elements that change column, in the order of the words. That is the only structural change allowed in this story; record it in the commit body.

### Test harness (`apps/story/src/lib/server/__tests__/frame-areas.test.ts`)

Generic, `it.each(FRAME_AREA_IDS)`:

1. `compileFrameAreaStory(id)` (root `process.cwd()`, `apps/story` when vitest runs, as `gallery-entries.test.ts` relies on) gives a project and `faults` equal to `[]`.
2. The compiled project, through `JSON.parse(JSON.stringify(…))`, equals `FRAME_AREA_PROJECTS[id]`.
3. `storyLines(frameAreaStory(id)).map((line) => line.text)` equals `segments.map((segment) => segment.text)`.
4. Every key snapshot of the project has `areas`.
5. Every `lucide:` icon in the answer (found in its JSON text with `/"lucide:([a-z0-9-]+)"/g`) passes `isKnownIcon` (`lib/server/icons.ts`).
6. `continuityBreaks(project)` is `[]`. A helper in the test file: for each pair of consecutive beat snapshots in story order (A, B) that both have `areas`, for each leaf name in both with the same role whose `ROLE_FACTS[role].keeps` and whose box is the same within 1 unit in A and B, every id listed in both leaves has the same box within 1 unit in A's and B's `states`; each break is a line `` `${A.id} → ${B.id}: "${id}" moved in the kept area "${name}"` ``.
7. The player lists it: `PLAYER_SECTIONS` has a section *Frame areas* with a group titled `FRAME_AREA_STORIES[id].label` whose items are `[id]` plus the old id when there is one; `DEMO_STORIES[id]` exists.
8. Its gallery pattern (`gallery/<folder>/pattern.json`, read with `readFile`) has a version `{ id: 'v3-hand', fixture: id }`.

Per story, an `EXPECTED: Record<FrameAreaId, Expected>` table:

```ts
interface Expected {
  /** Key snapshots (not reveal steps) in story order. */
  keys: string[];
  /** Each scene: its id and the first and last segment number it speaks. */
  scenes: Array<[string, number, number]>;
  /** An element that keeps the same box from one key picture to another while no picture after the first lists it in `contents` (keep by role). */
  kept: Array<{ id: string; from: string; to: string }>;
  /** Elements the engine draws that the story must have (backdrops, dividers, placeholders). */
  drawn: string[];
  /** The deepest area level of the story. */
  levels: 1 | 2 | 3;
}
```

Checked for each story: the project's key snapshot ids equal `keys`; the scenes and the numbers of the segments their beats speak (first and last); each `kept` entry (same box within 1 unit in every key picture from `from` to `to`, and the answer's `contents` of the pictures after `from` up to `to` never name the id); each `drawn` id is an element of the project; the largest `level` in any `Snapshot.areas` equals `levels`. Then one `describe` per story with the cases its step lists.

## Steps

### [x] P4.1 `assembleFreeStory`: a free answer with several scenes as one project

- Implementer: opus.
- Files:
  - `packages/story-core/src/free/story.ts` (create): `assembleFreeStory` as in *Design*; private `storyScenes` and `regrouped`.
  - `packages/story-core/src/free/assemble.ts` (change): export `answerShapeFaults` (the renamed `shapeFaults`; same texts).
  - `packages/story-core/src/index.ts` (change): export `assembleFreeStory`.
- Tests: `packages/story-core/src/__tests__/free-story.test.ts` (inline answers, the pattern of `areas-free-scene.test.ts`; elements: a title text and four icons; three segments unless the case says otherwise):
  - two scenes, `one` (p1: `header-main`, header [title], main [a]) and `two` (p2: `header-main`, main [b]); a transition p1→p2: no faults; `sceneIds` `['one', 'two']`, each with its own beat; the title has the same box in p1 and p2 (kept across the scene boundary); p2 carries `areas`; the transition gets the D11 windows (title none, a leaving, b entering);
  - an element that moves across the boundary (`a` in main in p1, in an `aside` of an `aside-main` p2) keeps its id and changes its box;
  - `reveal: { steps: [b, c] }` in scene `two` (beat with `moreSegmentIds`): scene `two`'s beats are `b2--step-1`, `b2` in this order, scene `one` keeps `b1`;
  - a v1 free answer (no areas, one scene with id `main` and title `Plan`) gives a project deep-equal to `assembleFreeScene` of the same parts with title `Plan`;
  - `palette` and `icons` of the answer reach `theme.palette` and `assets.icons`;
  - faults, each alone: not an object (`The answer is not one JSON object.`); `scenes: []` (`The answer has no scenes.`); a scene without `id`; two scenes with one id; a scene with `beats: []`; a beat without `id`; one beat id in two scenes; a contents entry naming an unknown element (an expand fault: `project` null);
  - a picture with an empty `main` returns the project and the empty-area fault of `areaFaults`.
- Docs: none (P4.6).
- Acceptance: `pnpm --filter @visual-flow/story-core test` and `typecheck` pass; `pnpm --filter @visual-flow/story test` passes unchanged (box demos, mixed story).
- Parallel: no.

### [x] P4.1b Engine gaps G1, G4, G8

Added by the lead after P4.1: three of the gaps below are fixed before the stories are written, so the reference stories use the plain forms of v3.

- Implementer: opus.
- Files:
  - `packages/story-core/src/areas/free-fields.ts` (change): `oneByOneSteps` takes only the leaves whose role is `main` or `section` (G1).
  - `packages/story-core/src/areas/leaf-fit.ts` (create): `loneTextBox` (G4) and `packedBoxes` (G8).
  - `packages/story-core/src/areas/contents.ts` (change): a text alone in a `center` or implicit leaf without `fit` gets `loneTextBox`; a `row` or `column` with `align` `start`, `center` or `end` is packed; `spread` is no cell alignment.
  - `packages/story-core/src/areas/types.ts`, `schema.ts` (change): `align` takes `spread`, for `row` and `column` only.
  - `docs/product-modules/story/frame-areas/terms.md` (`align` of `row` and `column`, a text alone in a leaf), `README.md` (section 5, rules as built).
- Tests: `packages/story-core/src/__tests__/areas-leaf-fit.test.ts`: a header title takes the header's box; column labels at least 80 high and no text fault; a lone text in a large leaf is the role's text height, centred; long words fit a narrow leaf; `fit` keeps the natural box; `column` spreads by default (and `spread` equals it), `start` stacks from the top at the spread size `gap` apart, `end` and `center`, a `row` from the left; `spread` only for `row` and `column`; `"one by one"` leaves a new header, section headers, an aside and a footer out of the steps.
- Defaults: `align` omitted stays `spread`, so every stored answer (v2 answers, box demos) and every P3 test compiles as before.
- Tried after the change with a throw-away script (not committed), the plain forms of this file: stories 1, 3, 4 and 7 compile without faults. Story 11 (all twelve pictures, lists as `column`) gives two faults that the `slots` lists give too: "part-orders--name" is cut off in `p5` and `p6` (the `part` template's name box, 160 wide, is too narrow for "Order list"; a template number for P4.5). Story 2 gives three faults at `9d08cdd` as well, before and after P4.1b: "revenue" and "customers" change their shape between `p1`, `p2` and `p3` (a figure centred at `size: 0.7`, then in a `row` with `fit: "fill"`); P4.2 has to clear them.
- Acceptance: `pnpm --filter @visual-flow/story-core lint typecheck test`, `pnpm --filter @visual-flow/story test` pass; `pnpm check` passes.

### [x] P4.2 The reference set in the app; Agenda and Quarterly results

- Implementer: sonnet.
- Files:
  - `apps/story/src/components/frame-area-demos.ts` (create): `FRAME_AREA_IDS` (`fa-agenda`, `fa-quarterly-results`), `FrameAreaId`, `FrameAreaStory`, `FRAME_AREA_STORIES`, `FRAME_AREA_PROJECTS`, `frameAreaStory`, as in *The app side*.
  - `apps/story/src/lib/server/frame-areas.ts` (create): `frameAreasDir`, `FrameAreaCompiled`, `compileFrameAreaStory`.
  - `apps/story/scripts/frame-areas.ts` (create): the compile script.
  - `apps/story/src/components/demo-stories.ts` (change): `FixtureId` and `DEMO_STORIES` entries from the registry.
  - `apps/story/src/components/player-sections.ts` (change): the *Frame areas* section after *Use cases*, derived from the registry.
  - `apps/story/frame-areas/fa-agenda.answer.json`, `fa-quarterly-results.answer.json` (create): stories 1 and 2 of *Design*.
  - `apps/story/frame-areas/fa-agenda.project.json`, `fa-quarterly-results.project.json` (create, by the script).
  - `apps/story/gallery/use-cases/kl5-14-bullets-agenda/pattern.json`, `apps/story/gallery/use-cases/c05-quarterly-kpis/pattern.json` (change): append the version `{ "id": "v3-hand", "label": "v3, by hand (frame areas)", "style": "guided", "fixture": "<fa id>", "source": "hand-written spec v3 answer, apps/story/frame-areas/<fa id>.answer.json (FA P4)" }`.
- Tests: `apps/story/src/lib/server/__tests__/frame-areas.test.ts` (create): the harness of *Design* with `EXPECTED` rows
  - `fa-agenda`: keys `['p1']`; scenes `[['agenda', 1, 3]]`; kept `[]`; drawn `[]`; levels 1;
  - `fa-quarterly-results`: keys `p1`…`p4`; scenes `[['results', 1, 4]]`; kept `[{ id: 'title', from: 'p1', to: 'p4' }]`; drawn `[]`; levels 1;
  and the cases:
  - agenda: in `p1` the three topics share `x` and `width` and stand in the order results, customers, plan from top to bottom; the scene's beats are `b1--step-1`, `b1--step-2`, `b1--step-3` (`splitBeats` names every split beat by its step; the last shows `p1`), speaking s1, s2, s3; `p1--step-1` shows `results` and not `customers` (opacity below 0.5); the title is seen in `p1--step-1`;
  - quarterly results: `revenue` has `counting: true` in `p1`, `customers` in `p2`, `churn` in no picture; in `p3` the three figures share `y` and `height`; in the transition into `p2` the window of `revenue` starts before the window of `customers`; `p4` shows `thanks` and `thanks-icon` and still shows `title`.
- Docs: none (P4.6).
- Acceptance: the script prints `ok` for both and exits 0; `pnpm --filter @visual-flow/story test` and `typecheck` pass (`gallery-entries.test.ts` compiles the new `v3-hand` versions and finds their words); by hand: `pnpm dev:story`, http://localhost:3001, section *Frame areas*: both stories play, each beside its old use case; look at every key picture (screenshot each; the run-app skill opens the page).
- Parallel: no.

### [x] P4.3 Now, next, later and Four-corner assessment

- Implementer: sonnet.
- Added by the lead: gap G3 first. `row` and `column` take `inset` in `packages/story-core/src/areas/` (`schema.ts`, `types.ts`, `leaf-fit.ts`: `insetBox`, `contents.ts`, `needs.ts`: an `auto` track counts it); tests in `packages/story-core/src/__tests__/areas-inset.test.ts`; `frame-areas/terms.md` (and the rule line in `README.md` section 5). Default 0: no stored output changes.
- Files:
  - `apps/story/frame-areas/fa-now-next-later.answer.json`, `fa-four-corners.answer.json` (create): stories 3 and 4 of *Design*; their `.project.json` (create, by the script).
  - `apps/story/src/components/frame-area-demos.ts` (change): the two ids, registry entries and imports.
  - `apps/story/gallery/use-cases/kl2-06-columns-now-next-later/pattern.json`, `apps/story/gallery/use-cases/kl2-13-grid-quadrants/pattern.json` (change): the `v3-hand` version.
- Tests: `frame-areas.test.ts` (extend):
  - `EXPECTED`: `fa-now-next-later`: keys `p1`…`p3`; scenes `[['plans', 1, 6]]`; kept `[{ id: 'title', from: 'p1', to: 'p3' }, { id: 'label-now', from: 'p1', to: 'p3' }, { id: 'label-later', from: 'p1', to: 'p3' }]`; drawn `['now--area', 'next--area', 'later--area']`; levels 2. `fa-four-corners`: keys `['p1']`; scenes `[['assessment', 1, 4]]`; kept `[]`; drawn `['strengths--area', 'weaknesses--area', 'opportunities--area', 'threats--area']`; levels 2;
  - now, next, later: the beats of `b3` are `b3--step-1`, `b3--step-2`, `b3--step-3` (showing `p3--step-1`, `p3--step-2`, `p3`) speaking s4, s5, s6, and `p3--step-1` shows `camp` but not `supplies`; the three backdrops have the same box in `p1` and `p3`; in `p3` `food-drive`, `coats` and `camp` share `y` (lists start at the top) and `width`;
  - four corners: the item areas lie strengths top left, weaknesses top right, opportunities bottom left, threats bottom right (compare the `x` and `y` of their stored boxes); each backdrop's `tone` is the quadrant's (`positive`, `negative`, `accent`, `warning`); each item lies inside its quadrant's box; the steps bring donors, staff, grants, costs in this order.
- Docs: none.
- Acceptance: as P4.2, for these two stories.
- Parallel: no (shares the registry and the test file with P4.2, P4.4 and P4.5).

### [x] P4.4 Old way and new way

- Implementer: sonnet.
- Files:
  - `apps/story/frame-areas/fa-old-new.answer.json` (create): story 7 of *Design*; its `.project.json` (by the script).
  - `apps/story/src/components/frame-area-demos.ts` (change): the id, entry, import.
  - `apps/story/gallery/use-cases/kl5-08-compare-old-new/pattern.json` (change): the `v3-hand` version.
- Tests: `frame-areas.test.ts` (extend): `EXPECTED` `fa-old-new`: keys `['p1', 'p2']`; scenes `[['onboarding', 1, 6]]`; kept `[{ id: 'title', from: 'p1', to: 'p2' }, { id: 'label-old', from: 'p1', to: 'p2' }, { id: 'label-new', from: 'p1', to: 'p2' }]`; drawn `['view--divider-1']`; levels 2. Cases: the divider's box lies between `before`'s right edge and `after`'s left edge in both pictures; `p2`'s steps (from `"one by one"`) bring checklist, call, laptop-ready in this order, on s4, s5, s6; in `p2` the three old items have opacity 0.6 and keep their boxes from `p1`.
- Docs: none.
- Acceptance: as P4.2, for this story.
- Parallel: no.

### [x] P4.5 Monthly planning board

- Implementer: opus (twelve pictures, two scenes, many moves).
- Files:
  - `apps/story/frame-areas/fa-planning-board.answer.json` (create): story 11 of *Design*; its `.project.json` (by the script).
  - `apps/story/src/components/frame-area-demos.ts` (change): the id, entry (no `old`), import.
  - `apps/story/gallery/business/monthly-planning-board/pattern.json` (change): the `v3-hand` version.
- Tests: `frame-areas.test.ts` (extend): `EXPECTED` `fa-planning-board`: keys `p1`…`p12`; scenes `[['october', 1, 8], ['november', 9, 13]]`; kept `[{ id: 'title-oct', from: 'p1', to: 'p7' }, { id: 'title-nov', from: 'p8', to: 'p12' }, { id: 'label-done', from: 'p3', to: 'p4' }, { id: 'label-carried', from: 'p10', to: 'p11' }]`; drawn `['october--slot-1', 'november--slot-1']`; levels 3. Cases:
  - `p5` and `p8` each have an area of level 3 (`part-a` and `new`);
  - `p3`'s `done-list` holds invoice, reminders, excel, login-fix, price-page in this order, and in the transition into `p3` their windows start one after another (each `start` larger than the one before);
  - `planned` is wider than `progress` in `p1` and narrower in `p5` (area moves when the tracks change);
  - `title-oct` is seen in `p1`…`p7` and not in `p8`; `title-nov` the other way round;
  - `dark-mode` is seen in `p10` and not in `p11` or `p12`;
  - a `footer` area exists only in `p12`, and `team-note` lies inside it.
- Docs: none.
- Acceptance: as P4.2, for this story; by hand also: the October picture flows into November without a jump (the scene boundary is a move, not a cut).
- Parallel: no.

### [x] P4.6 Docs

- Implementer: sonnet.
- Files: docs only.
  - `docs/product-modules/story/frame-areas/migration.md`: the first-wave table gets a column *v3 by hand* (rows 1, 2, 3, 4, 7, 11: the player id and "P4"; the others: "P5"); the row 3 and row 4 notes of deviations 3 and 4; *Order of work* FA2 says part 1 is built.
  - `docs/product-modules/story/frame-areas/README.md`: in section 5, a paragraph *Stories with several scenes* (`assembleFreeStory`: one element set, one chain of pictures, beats grouped back into scenes) and a paragraph *The reference set* (where the answers and projects are, the script, the player section, the gallery versions); *Waiting for P5* gets the open gaps of this file (G2, G5, G6, G7, G9), one line each (G1, G4, G8 are in section 5 since P4.1b, G3 since P4.3).
  - `docs/product-modules/story/roadmap.md`: FA2 row: part 1 (six stories) built in P4, part 2 with P5.
  - `packages/story-core/AGENTS.md`: the `free/` row names `story.ts`: `assembleFreeStory`.
  - Root `AGENTS.md`, feature map row *Story frame areas*: the status text says P4 built six reference stories; code entry points add `packages/story-core/src/free/story.ts`, `apps/story/frame-areas/` (hand-written v3 answers and their projects), `apps/story/scripts/frame-areas.ts`, `apps/story/src/components/frame-area-demos.ts`, `apps/story/src/lib/server/frame-areas.ts`; tests add `packages/story-core/src/__tests__/free-story.test.ts`, `apps/story/src/lib/server/__tests__/frame-areas.test.ts`.
- Tests: none.
- Acceptance: `pnpm check` passes; every link in the changed docs resolves (read each by hand).
- Parallel: no.

## Risks and edge cases

- **Size faults.** The checks are strict (text 80 as seen, labels cut off, empty bands, coverage). The numbers above were tried for the parts marked as tried; the rest may need tuning within the allowed knobs. A fault that the knobs cannot clear stops the step: the lead decides, not the implementer.
- **The planning board's eight tiles.** Eight tiles fit only in a planned column of 50% and two slot columns; the label box of a tile is close to the minimum. If `"lines": 2` and the template knobs cannot clear it, report it: the fallback (shorter labels) is a product decision.
- **Crossings.** Moves without a `stagger` are checked for crossings; tiles that change column may cross. The rule of story 11 adds a `stagger`; elsewhere, a crossing fault stops the step.
- **A packed `column` and `reveal` in one picture** (story 3, `p1` and `p3`): tried after P4.1b; the reveal holds the later items back at their final places. The test on `p3`'s steps guards it.
- **Generated files.** The `.project.json` files are only ever written by the script; the equality test catches a hand edit or a stale file after an engine change.
- **Engine changes later.** P5 changes to the engine may change the compiled projects; P5 then re-runs the script and commits the projects with its change (the equality test fails until it does).
- **Concurrent edits.** Other sessions merge into `dev`: sync with `origin/dev` before the PR (memory: *Sync dev before merge*), especially `AGENTS.md`, `roadmap.md`, `demo-stories.ts`, `player-sections.ts` and the gallery's `pattern.json` files.

## Gaps for P5

Found while designing and trying the stories; each story uses what exists.

| # | Gap | What the stories do | Proposal for P5 |
|---|---|---|---|
| G2 | A backdrop (`show`) is a card for the check "a panel keeps its shape between neighbouring pictures": an area whose shape changes cannot keep its backdrop | Story 3 keeps its three columns fixed; story 11 has no backdrops | Exempt `<area>--area` backdrops from the shape check; they follow their area by design |
| G5 | `header-columns` names its columns `a`, `b`, `c`; a story whose columns keep their names across pictures writes the grid itself | Story 3 writes `["header header header", "now next later"]` | Named columns for `columns` and `header-columns` (`"names": ["now", "next", "later"]`), or the guide (P6) says to write the grid |
| G6 | `dim` is not built | Stories 7 and 11 write `opacity` by hand | `dim` (already P5.3) |
| G7 | The title morph in a header is not built | Story 11 swaps two title elements | Already in the role facts; P5.3 |
| G9 | `counting` together with `reveal` steps was not tried (a step picture copies the state, so a figure might count again) | Story 2 counts in separate pictures, without `reveal` | A test in P5 that a figure counts once across reveal steps |
| G10 | Packed items of one template take their size from their leaf, so the same tile is a different size in two columns of one picture | Found in review round 1; the stories live with it | Packed items of one template share one size in a picture, or a list takes `size` |
| G11 | A nested header (a header leaf inside a section) has the text height of the top header | Found in review round 1; the stories live with it | A nested header steps its text height down a level |
| G12 | Stats in one row or in slots each fit their own cell, so their type sizes differ | Quarterly results p3: the churn number is about 33% larger than its neighbours | Stats in one row or slots share one type size |

### Fixed

The lead chose to fix G1, G4 and G8 in P4.1b, before the stories were written, and G3 in P4.3, before story 3, so the stories are written as v3 is meant to be written.

| # | Gap | Fixed |
|---|---|---|
| G1 | `reveal: "one by one"` made a step of every element new in the picture, so in a first picture the header's title and the column labels became steps too | `"one by one"` reveals only the new elements of `main` and section leaves, in reading order; a header, nav, aside or footer is there at once. Stories 1, 3, 4 and 7 write `"one by one"` |
| G4 | A text alone in a leaf took its natural box scaled to the leaf's width (a column label in a 560-wide leaf was 64 high) | A text alone in a `center` (or implicit) leaf without `fit` gets the leaf's width and one line as high as the leaf allows, at most the role's text height, low enough to fit across. No `fit: "fill"` by hand |
| G3 | No padding inside a split or a shown area: a leaf's content touched its area's edge, and so its backdrop's (fixed in P4.3, before story 3, by the lead's decision) | `row` and `column` take `inset` (design pixels scaled like `gap`, 0 when omitted, at most 200): the items are placed in the leaf shrunk by it on every side, and an `auto` track counts it. Story 3's lists use `inset: 16`. No stored output changes (v2 answers, box demos) |
| G8 | `column` spread its items over the whole leaf (equal cells, each item centred), so a list did not start at the top | `row` and `column` take `align`: `spread` (the default, as before), `start`, `center`, `end` (packed at that end, `gap` apart). Lists of stories 3 and 11 are `column` with `align: "start"` instead of `slots` with `placeholders: false` |

## Deviations from the master plan

1. **A step added: P4.1 `assembleFreeStory`.** P3 assembles one story scene (`assembleFreeScene`); story 11 has two scenes whose pictures must form one chain (the header and the columns stay across the boundary, tiles move from October into November). The mixed join cannot do that (it renames ids per scene and puts scenes side by side). The new function is pure engine code in story-core. The lead's brief proposed it.
2. **Steps reorganised.** The master plan's P4.1 (six stories and the section) and P4.2 (tests) become: P4.1 the story assembly; P4.2 the app side, the test harness and stories 1 and 2; P4.3 stories 3 and 4; P4.4 story 7; P4.5 story 11; P4.6 docs. Each story comes with its tests in the same step, so every commit is green.
3. **Row 3 does not use `stagger`.** Its words bring one item per segment and no move has several groups; a `stagger` would be invented. `stagger` is exercised by row 2 (the row of numbers making room) and row 11 (tiles moving between columns). The *Exercises* column of migration.md is a proposal; P4.6 notes the change there.
4. **Row 4 has no `at`.** Its four cells are named areas of the grid (`strengths`, `weaknesses`, `opportunities`, `threats`), which is how v3 names cells. `grid … at` stays unbuilt; whether v3 needs it at all is for P5 to decide (no reference story of P4 needs it).
5. **The old versions are compared in two places**: in the player (each story's group holds the old use case) and in the gallery (a `v3-hand` version in each of the six patterns). The master plan names only the player section.

## Review

### Round 1

Findings:

1. (blocking) The cut-off check of `designFaults` (`packages/story-core/src/free/design-faults.ts`) used the flat estimate `textWidth` with a slack of 1.28: labels the player cuts with "…" passed ("Weekend cleanup" in a 370 × 88 box, the planning board's "Customer portal ½").
2. (blocking) A label inside a panel had no smallest height: the planning board's new tiles in p9 to p12 showed their names 54 high as seen.
3. Story numbers: three templates and the November grid of story 11 had to change once the two checks above held.
4. (nit) `areas/leaf-fit.ts` was missing from the feature map rows; the agenda test did not assert that the three topics line up; the status said done before the review.
5. (plan) Three more gaps for P5: G10, G11, G12.

Lead's decisions and what was fixed:

1. The cut-off estimate is per letter at the player's font size, with no slack: `needed = lineEms(text) × textFont(box height) × (0.94 for a caption, else 1)`, a fault when `needed > box width`. `CUT_SLACK` is gone. Tests: "Weekend cleanup" at 370 × 88 is a fault, "Food drive" at 370 × 88 is not, the "Manager call" case still holds. Over the 126 stored projects (gallery, v2 use cases, box demos, the reference set) the only new faults are the P4 stories before the number changes and two near-misses: `gallery/business/support-board/l0-by-content-helperwords-gpt-6.2-sol` ("m1-invoice--label") and `gallery/numbers-and-data/one-big-number/e-gpt-6.2-sol` ("annualUnit"). One fault went away (`gallery/use-cases/kl3-10-back-saas-whole/open-gpt-6.2-sol`, two titles in "PDF"); two kept their fault with a smaller width. The box demos get no new fault. One test fixture tripped the new estimate: the mixed-agent question test's "Twenty seats" in a 1600 × 480 box needs 1727 by the estimate (about 1505 in the real letters); its box is now 1600 × 400.
2. `DESIGN_LIMITS.panelTextHeight: 56`: a text whose parent is a group (a dark panel) must be at least 56 high as seen, with its own message. Only planning board p9 to p12 faulted before the number changes.
3. `plan` name box (160, 30, 420, 90); `way` name box (170, 36, 570, 88); `tile` name box (16, 21, 328, 68); planning board p8 to p12 columns `50% 25% 25%`. The tables above say so. All six stories compile with 0 faults.
4. `areas/leaf-fit.ts` is in the root `AGENTS.md` row *Story frame areas* and in the `areas/` row of `packages/story-core/AGENTS.md`; the agenda test asserts the three topics share x and width; status back to *in review* (the lead sets done at merge).
5. G10, G11, G12 in *Gaps for P5* and in the master plan's P5.5.

Fix commit: `fix(story): review fixes for the reference set (FA P4.fix)`.
