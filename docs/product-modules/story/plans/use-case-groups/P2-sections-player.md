# P2 — One section list, and the player regrouped

Master plan: [master-plan.md](./master-plan.md) · Status: in review

## Context

The player's list (`apps/story/src/components/player-sections.ts`, `PLAYER_SECTIONS`) grew one demo set at a time: eight sections (*Storylines*, *Use cases*, *Frame areas*, *Motion verbs*, *Growing boxes*, *Camera*, *Paths*, *Growth*, *Stories*), with some stories in two of them (`kl3-10-back-saas-whole`, `boxes-fill`, `boxes-open`, `boxes-kanban`, `chapters-rail`, and the old use cases beside each Frame areas story). Which v1 of a use case shows is a second list, `KEPT_V1` / `hasV1` in `use-case-versions.ts`.

This phase replaces both with one module, `components/story-sections.ts`: six sections, groups, and rows that name the versions they show. A story **version** is in exactly one row. The player draws it; key frames reads it (its `group` becomes `<section title> / <group title>`); the map use case scripts become player demos in the *Maps* section.

Decisions of the author (2026-12-18, not to reopen): the six sections and their order; section 6 is parked (last, closed, labelled parked); the Frame areas stories go to section 6; section 5 brings back the v1 of `c01-media-library` and `c02-departments-org`; rows per section as in the Design below.

What P1 left (in `dev` before this phase starts): `lib/server/best-versions.ts` (`bestSourceKeys`, `bestUseCaseVersions`, `readBestSourceKeys`), `FrameSource.best`, `useV2Index()` (`{ ids, best }`), `UseCaseRow`'s `best` prop. Every best key must still resolve to a source (`key-frames.test.ts`, *has a source for every best key of the real gallery*): today they are `demo:gold-warehouse`, `demo:kl5-02-timeline-history` and five `gallery:` keys, and both demos stay listed with their v1.

Rules: `AGENTS.md` (coding standards, testing, Before you finish), `apps/web/src/components/AGENTS.md` does not apply (`apps/story`). Tests run from `apps/story` as cwd (`process.cwd()`), like `frame-areas.test.ts`.

Readers of the lists today, and what each becomes:

| Reader | Uses | After P2 |
|---|---|---|
| `components/Player.tsx` | `PLAYER_SECTIONS`, `USE_CASES` | Draws `StoryNav` (new), which reads `STORY_SECTIONS` (P2.4) |
| `components/UseCaseRow.tsx` | `hasV1` | Gets the row's `versions` (P2.4) |
| `lib/server/key-frames.ts` | `PLAYER_SECTIONS`, `USE_CASES`, `hasV1` | `listedRows`, `placeOf`, `placeLabel`, `USE_CASES` (P2.2) |
| `lib/server/__tests__/frame-areas.test.ts` | `PLAYER_SECTIONS` (2 tests) | `STORY_SECTIONS` (P2.2) |
| `components/__tests__/verb-demos.test.ts` | `PLAYER_SECTIONS` | `STORY_SECTIONS`, `placeOf` (P2.2) |
| `scripts/mixed-gallery.ts` | `KEPT_V1`, `USE_CASES` | `listedVersions`, `USE_CASES` (P2.4) |
| `components/frame-area-demos.ts` | read by `player-sections.ts` | Read by `story-sections.ts`; only the `old` comment changes (P2.2) |
| `scripts/run-briefs.ts` (`variety --demos all`), `lib/server/gallery.ts` (fixtures) | `DEMO_STORIES` | Unchanged; `all` now also runs the 13 map demos |

## Design

### `apps/story/src/components/story-sections.ts` (new, no React, no Node)

```ts
import type { FixtureId } from './demo-stories';
import { FRAME_AREA_IDS, FRAME_AREA_STORIES } from './frame-area-demos';

/** v1 is the demo (`DEMO_STORIES[id].build()`); v2 is the mixed-mode file of a use case (`use-cases/v2/<id>.project.json`). */
export type StoryVersion = 'v1' | 'v2';

export type SectionId = 'patterns' | 'combined' | 'maps' | 'from-speech' | 'from-scenes' | 'static-presets';

/** One line of the player's list: a story and the versions this line shows. */
export interface StoryRow {
  id: FixtureId;
  versions: readonly StoryVersion[];
}

export interface StoryGroup {
  /** No title only when the group is the section's only group. */
  title?: string;
  rows: readonly StoryRow[];
}

export interface StorySection {
  id: SectionId;
  title: string;
  /** Kept to compare, gets no new work: drawn last, closed, and says so. */
  parked: boolean;
  groups: readonly StoryGroup[];
}

export interface StoryPlace {
  section: StorySection;
  group: StoryGroup;
}

/** The v1 layout stories (spec v2) the author kept on 2026-12-15. Section 6 shows each, beside its Frame areas story where there is one. */
export const LAYOUT_V1: readonly FixtureId[];

/** The player's stories in six sections; each version of a story is in exactly one row. Read by the player and key frames. */
export const STORY_SECTIONS: readonly StorySection[];

/** Every row in list order, with its place. */
export function listedRows(): Array<{ row: StoryRow; place: StoryPlace }>;

/** Where one version of a story is listed, or undefined when it is not. */
export function placeOf(id: FixtureId, version: StoryVersion): StoryPlace | undefined;

/** "Section / Group", or the section title for an untitled group. Key frames' `group` value. */
export function placeLabel(place: StoryPlace): string;

/** The versions of a story listed anywhere, v1 before v2. */
export function listedVersions(id: FixtureId): StoryVersion[];

/** The section has a row that shows this version of this story. */
export function holdsVersion(section: StorySection, id: FixtureId, version: StoryVersion): boolean;
```

Rows are written with one private helper, `const rows = (versions: readonly StoryVersion[], ids: readonly FixtureId[]): StoryRow[] => ids.map((id) => ({ id, versions }));`, with module constants `V1 = ['v1'] as const`, `V2 = ['v2'] as const`, `BOTH = ['v1', 'v2'] as const`.

`LAYOUT_V1`, in this order: `kl2-13-grid-quadrants`, `kl3-04-zoom-sidebar-biology`, `c05-quarterly-kpis`, `kl4-05-workstream-status-risk`, `c03-onboarding-steps`, `kl5-02-timeline-history`, `kl5-04-tree-org-chart`, `kl5-08-compare-old-new`, `kl5-10-sides-pricing-engine`, `kl5-14-bullets-agenda` (the old `KEPT_V1` without the voice ids).

### The sections (final, after P2.3)

All rows are `V1` unless the column says otherwise. Group titles are exact.

**1 `patterns`, "Patterns"** (parked: false)

| Group | Rows |
|---|---|
| Build up | `verb-grow`, `verb-count`, `verb-place`, `points`, `row-growth` |
| Rearrange | `verb-regroup`, `verb-decompose`, `four-cards`, `slide-on`, `gather` |
| Look closer | `verb-explain`, `verb-focus`, `verb-zoom`, `column-zoom`, `shrink-rail`, `shrink-rail-swap` |
| Camera | `pan-strip`, `zoom-view`, `follow-route`, `verb-travel` |
| Links and paths | `verb-connect`, `draw-link`, `flow-link`, `branch`, `lanes` |
| Containers | `verb-boxes`, `boxes-fill`, `boxes-fill-bare`, `boxes-grow`, `boxes-open`, `boxes-kanban`, `boxes-share` |

**2 `combined`, "Combined patterns"**: one untitled group: `beyond-slides`, `gold-warehouse`, `quarterly-review`, `verbs-demo`, `camera-moves`, `chapters`, `chapters-rail`, `two-scenes`, `shrink-rail-next`, `shrink-rail-swap-next`.

**3 `maps`, "Maps"**: groups are the `## ` sub-categories of `docs/product-modules/story/use-cases/maps.md` that have a story, in catalogue order (*Routes* has none: UC-MAP-013 has no script).

| Group | Rows (P2.2 has only the `verb-*` rows; P2.3 adds the `uc-map-*` rows and the two groups without verbs) |
|---|---|
| Highlight and colour | `verb-highlight`, `uc-map-011`, `uc-map-001`, `uc-map-002` |
| Markers and zoom | `verb-mark` (script UC-MAP-012), `verb-zoom-region`, `uc-map-003` |
| Regions and detail | `verb-open`, `uc-map-007`, `verb-corner`, `uc-map-004`, `verb-swap` (script UC-MAP-005), `uc-map-006` |
| Map and numbers side by side | `uc-map-014`, `uc-map-015`, `uc-map-016` |
| Angled view | `verb-raise`, `uc-map-009`, `uc-map-010` |
| Photos | `uc-map-008` |

**4 `from-speech`, "Storyboards from speech"**: the first group is the recorded voice; the six after it were drafted from the words alone (their old player groups).

| Group | Rows |
|---|---|
| Recorded voice | `BOTH`: `uc-voice-001`, `uc-voice-002`, `uc-voice-003`, `uc-voice-005`, `uc-voice-006`, `uc-voice-007` |
| Whole stories | `V2`: `c01-media-library`, `c02-departments-org` |
| Arrange | `V2`: `kl2-06-columns-now-next-later`, `kl2-13-grid-quadrants`, `kl2-17-leftovers-logo-corner` |
| Move | `V2`: `kl3-04-zoom-sidebar-biology`, `kl3-10-back-saas-whole`, `kl3-06-move-on-keep-goal` |
| Numbers and emphasis | `V2`: `c05-quarterly-kpis`, `kl4-05-workstream-status-risk`, `kl4-11-keep-pro-bright` |
| Steps and time | `V2`: `c03-onboarding-steps`, `kl5-02-timeline-history`, `kl5-16-cycle-feedback` |
| Structure | `V2`: `kl5-04-tree-org-chart`, `kl5-08-compare-old-new`, `kl5-10-sides-pricing-engine`, `kl5-14-bullets-agenda` |

**5 `from-scenes`, "Storyboards from scene descriptions"**: one untitled group, `V1`: `c01-media-library`, `c02-departments-org`.

**6 `static-presets`, "Static-slide presets"** (parked: true):

- One group per Frame areas story, in `FRAME_AREA_IDS` order, derived as today: title `FRAME_AREA_STORIES[id].label`, rows `rows(V1, [id, ...(old ?? []).filter((one) => LAYOUT_V1.includes(one))])`. An `old` story whose v1 is not in `LAYOUT_V1` is not shown here (its v2 is in section 4; `chapters-rail` is in section 2). Result: Agenda (`fa-agenda`, `kl5-14-bullets-agenda`), Quarterly results (`fa-quarterly-results`, `c05-quarterly-kpis`), Now, next, later (`fa-now-next-later`), Four-corner assessment (`fa-four-corners`, `kl2-13-grid-quadrants`), Old way and new way (`fa-old-new`, `kl5-08-compare-old-new`), Monthly planning board (`fa-planning-board`), Food bank history (`fa-food-bank-history`, `kl5-02-timeline-history`), Org chart (`fa-org-chart`, `kl5-04-tree-org-chart`), Zoom into Genetics (`fa-genetics`, `kl3-04-zoom-sidebar-biology`), Launch review (`fa-launch-review`), Goal stays visible (`fa-keep-goal`), A place with a route (`fa-place-route`).
- Last group "Other layout stories": `rows(V1, LAYOUT_V1.filter((id) => !withFrameArea.has(id)))` where `withFrameArea = new Set<string>(FRAME_AREA_IDS.flatMap((fa) => FRAME_AREA_STORIES[fa].old ?? []))`. Result: `kl4-05-workstream-status-risk`, `c03-onboarding-steps`, `kl5-10-sides-pricing-engine`.

Totals after P2.3: 116 (story, version) pairs; 92 v1 pairs (= the 98 stories of `DEMO_STORIES` minus the v1 of the six rebuilt use cases `kl2-06-columns-now-next-later`, `kl2-17-leftovers-logo-corner`, `kl3-06-move-on-keep-goal`, `kl3-10-back-saas-whole`, `kl4-11-keep-pro-bright`, `kl5-16-cycle-feedback`); 24 v2 pairs.

### `apps/story/src/components/map-demos.ts` (new, P2.3, built like `verb-demos.ts`)

```ts
/** The map use cases of the catalogue (`use-cases/maps.md`) as player demos, compiled when opened.
 *  UC-MAP-005 and UC-MAP-012 are the verb demos `verb-swap` and `verb-mark`. Labels are the catalogue titles. */
export const MAP_DEMOS = { 'uc-map-001': { label, script }, … } as const;
export type MapDemoFixtureId = keyof typeof MAP_DEMOS;
export function mapDemoStory(id: MapDemoFixtureId): Project; // compileScript(MAP_DEMOS[id].script)
```

Ids and labels (the `### UC-MAP-NNN: Title` headings of `maps.md`):

| Id | Label |
|---|---|
| `uc-map-001` | Countries light up one by one |
| `uc-map-002` | One country in focus, the others step back |
| `uc-map-003` | Zoom from the map into a country and show its numbers |
| `uc-map-004` | A country leaves the map and becomes the legend |
| `uc-map-006` | From continent to country |
| `uc-map-007` | A country opens into its regions |
| `uc-map-008` | A photo inside the country |
| `uc-map-009` | The map tips back |
| `uc-map-010` | Countries rise out of the map |
| `uc-map-011` | Regions coloured by value, with a legend |
| `uc-map-014` | Map on one side, a ranking on the other |
| `uc-map-015` | Map and key figures, country by country |
| `uc-map-016` | Map beside the card of each country |

Scripts: `../../scripts/uc-map-<nnn>.script.json`. `demo-stories.ts` adds `| MapDemoFixtureId` to `FixtureId` and spreads `MAP_DEMOS` into `DEMO_STORIES` the same way as `VERB_DEMOS` (`build: () => mapDemoStory(id)`).

### Key frames (`lib/server/key-frames.ts`, P2.2)

- `playerGroups()` is removed. `demoSources()` takes no argument: one source per row of `listedRows()` whose `versions` include `v1`, key `demo:<id>`, label as today (`<label>` plus ` v1` for `USE_CASES`), `group: placeLabel(place)`.
- `v2Sources()` takes no argument: for each id of `v2Ids()`, `group` is `placeLabel(placeOf(id, 'v2'))` when the id is a `DEMO_STORIES` key and the place exists, else `NOT_IN_PLAYER = 'Not in the player'` (module constant). Label as today.
- `frameSources(root, best)` keeps its signature and order: demo sources (list order), v2 sources, gallery sources.
- `FrameSource.group` comment (`lib/key-frame-types.ts`): "The player's section and group (`components/story-sections.ts`), or the gallery pattern's group."
- Source keys do not change, so `gallery/frame-marks.json` marks keep their frames.

### Player (P2.4)

- New `components/StoryNav.tsx` (client): the whole `<nav aria-label="Demos" data-testid="demo-nav" …>` of `Player.tsx` moves here (same classes, the two links first), plus the `openSections` state, keyed by `SectionId`.

  ```ts
  interface StoryNavProps {
    current: { id: FixtureId; version: StoryVersion };
    v2Ids: ReadonlySet<string>;
    best: Partial<Record<string, StoryVersion>>;
    onSelect: (id: FixtureId, version?: StoryVersion) => void;
  }
  export function StoryNav(props: StoryNavProps): JSX.Element;
  ```

  Per section: `PanelSection` with `title={section.title}`; `meta` is, when closed and `holdsVersion(section, current.id, current.version)`, `DEMO_STORIES[current.id].label` plus ` <version>` for `USE_CASES`; otherwise `'parked'` for a parked section; otherwise none. A parked section's first child is `<p className="px-2 text-xs text-slate-500">Parked: kept to compare, gets no new work.</p>`. Groups as today (`key={group.title ?? section.id}`, `h3` when titled). A row of a `USE_CASES` id renders `UseCaseRow` with `versions={row.versions}`; any other row renders the plain button of today (`aria-current` when `current.id === row.id`, `onSelect(row.id)`).
- `Player.tsx`: renders `<StoryNav current={current} v2Ids={v2Ids} best={best} onSelect={select} />`; imports `StoryVersion` from `story-sections`; no longer imports `PLAYER_SECTIONS`, `USE_CASES`, `UseCaseRow`, `PanelSection`.
- `UseCaseRow` props: `versions: readonly StoryVersion[]` (new, required); `hasV2`, `best`, `current`, `onSelect` as today. `shown = versions.filter((version) => version === 'v1' || hasV2)`; `null` when empty; `isCurrent = current.id === id && shown.includes(current.version)`; `preferred = isCurrent ? current.version : shown.at(-1)`. It no longer imports `hasV1`. It imports `StoryVersion` from `story-sections` and no longer exports it.
- `use-case-versions.ts`: `KEPT_V1` and `hasV1` deleted; `USE_CASES` stays; the file comment says the v1 shown are the rows of `story-sections.ts`.
- `player-sections.ts` deleted.

## Steps

### [x] P2.1 Docs: the six sections and the rule
- Files: none in code.
- Docs:
  - `docs/product-modules/story/README.md`: replace the paragraph *Playback of the demo stories is…* (line 41) with a subsection `### Demo stories in the player`: the URL and *Beyond slides opens first*; the rule (each version of a story is in exactly one section; section 6 is parked: last, closed, says so); a table `| # | Section | What goes in |` with the six rows of the master plan's table, section 3 adding "grouped by the catalogue's sub-categories", section 4 "the voice stories (v1 and v2), then the v2 of the other use cases", section 5 "the v1 of AI Media Library and Departments", section 6 "the Frame areas stories, each beside the kept v1 of its old use case, and the other kept v1 layout stories"; the source: `apps/story/src/components/story-sections.ts`. Keep the sentence on Topics, Chapters and the slide editor. In the *Code* table, the *Web player* row adds `StoryNav`, `UseCaseRow`, `story-sections.ts`.
  - `docs/product-modules/story/use-cases/README.md`: a new section `## In the player` before `## Use by the story agent`: map cases play in *Maps*, one group per sub-category of `maps.md` that has a story, labelled with the catalogue title (UC-MAP-005 and 012 are the `swap` and `mark` verb demos); the voice cases are in *Storyboards from speech / Recorded voice* (v1 and v2); of the 18 tested use cases of the player, the v2 is in *Storyboards from speech*, the kept v1 in *Static-slide presets* (parked), and the v1 of AI Media Library and Departments in *Storyboards from scene descriptions*.
  - `docs/product-modules/story/maps.md`: one sentence after the intro: the map use cases and the map verbs play in the player's section *Maps* (`apps/story/src/components/map-demos.ts`, `verb-demos.ts`).
  - Player section names in live docs (not in plan files): `frame-areas/migration.md` line 64 and `frame-areas/README.md` line 237 (*the section Frame areas* → *the parked section Static-slide presets, one group per story, beside the kept v1 of its old use case*), `frame-areas/migration.md` line 100 (*Motion verbs: free scenes* and *Growing boxes* → *the box demos, Patterns / Containers*), `roadmap.md` line 202, `storyline-playback.md` line 83, `text-and-fonts.md` line 126 (*Frame areas* stories → the Frame areas stories, section *Static-slide presets*), `motion-verbs.md` line 501 (*Storylines: Quarterly review (script) and Motion verbs* → *Combined patterns: Quarterly review (script); Patterns and Maps: one demo per verb*).
  - `AGENTS.md` feature map:
    - *Story mixed mode and key-frame gallery*, code column: replace "the player's *Motion verbs* section (one demo per verb …)" with "the player's verb demos (one per verb of the story script, in the sections *Patterns* and *Maps*: …)", and "the player's *Growing boxes* demos" with "the box demos (*Patterns / Containers*)"; add "the player's six sections: `components/story-sections.ts` (each version once), drawn by `StoryNav.tsx`" and P1's `lib/server/best-versions.ts` (best versions from `marks.json`). Tests column: add `apps/story/src/lib/server/__tests__/best-versions.test.ts`, `apps/story/src/app/api/use-cases/v2/__tests__/`, `apps/story/src/components/__tests__/story-sections.test.ts`, `story-nav.test.ts`.
    - *Story maps*: code column adds `apps/story/src/components/map-demos.ts` (the map use cases as player demos, section *Maps*); tests column adds `apps/story/src/components/__tests__/map-demos.test.ts`.
    - *Story frame areas*: "(player section *Frame areas*" → "(player section *Static-slide presets*, parked".
    - *Story web player*: code column adds `StoryNav`, `UseCaseRow`, `story-sections.ts`.
- Tests: none.
- Acceptance: `pnpm --filter @visual-flow/story-core lint` (the use-case checker) passes; every link added resolves; the files named in the feature map are the ones the later steps create (P2.4 re-checks).
- Parallel: no

### [x] P2.2 `story-sections.ts`, and key frames and the tests read it
- Files:
  - `apps/story/src/components/story-sections.ts` (create): everything in the Design, with section 3 holding only its `verb-*` rows in four groups: Highlight and colour (`verb-highlight`), Markers and zoom (`verb-mark`, `verb-zoom-region`), Regions and detail (`verb-open`, `verb-corner`, `verb-swap`), Angled view (`verb-raise`).
  - `apps/story/src/components/UseCaseRow.tsx` (change): `export type StoryVersion = 'v1' | 'v2';` becomes `export type { StoryVersion } from './story-sections';` (and `import type { StoryVersion }` for its own use). Nothing else.
  - `apps/story/src/lib/server/key-frames.ts` (change): as in the Design; drop the `PLAYER_SECTIONS` and `hasV1` imports. `lib/key-frame-types.ts` (change): the `group` comment.
  - `apps/story/src/components/frame-area-demos.ts` (change): the `old` comment: "The stories with the same content. The player shows the v1 of each beside it where that v1 is kept (`LAYOUT_V1` in `story-sections.ts`)."
  - Comments only: `components/verb-demos.ts` (*Motion verbs* demos → "The verb demos of the player, in the sections *Patterns* and *Maps*"), `components/box-demos.ts` and `lib/server/box-demos.ts` (*Growing boxes* → "the box demos, *Patterns / Containers*").
  - `player-sections.ts` stays until P2.4 (the Player still reads it).
- Tests:
  - `apps/story/src/components/__tests__/story-sections.test.ts` (create):
    - *has the six sections in order, only the last parked*: ids `['patterns', 'combined', 'maps', 'from-speech', 'from-scenes', 'static-presets']`, titles as in the Design, `parked` `[false, false, false, false, false, true]`.
    - *shows each version of a story once*: the list of `${id}@${version}` over all rows has no duplicate.
    - *names only stories of the player and gives every row a version*: every row id is a key of `DEMO_STORIES`; every `versions` is non-empty, without duplicates, and v1 before v2.
    - *gives v2 only to use cases, and every use case its v2 in Storyboards from speech*: a row with `v2` has an id in `USE_CASES`; for every id of `USE_CASES`, `placeOf(id, 'v2')?.section.id === 'from-speech'`.
    - *places every story of the player*: every key of `DEMO_STORIES` has `listedVersions(key).length > 0`.
    - *lists the v1 of a use case only where the author kept it*: the ids of `USE_CASES` with `listedVersions(id)` including `v1` are exactly `LAYOUT_V1` + the six `uc-voice-*` + `c01-media-library`, `c02-departments-org` (sorted compare); `placeOf('kl3-06-move-on-keep-goal', 'v1')` is undefined.
    - *puts the voice stories in Recorded voice with v1 and v2*: that group's rows equal the six voice ids with `['v1', 'v2']`.
    - *brings back the v1 of AI Media Library and Departments in section 5*: the `from-scenes` section is one untitled group with exactly those two rows, `['v1']`.
    - *keeps the Frame areas stories in section 6, one group per story*: for each `FRAME_AREA_IDS` id, the `static-presets` group titled its label has first row `{ id, versions: ['v1'] }` and every other row is a `['v1']` row of an id in its `old` and in `LAYOUT_V1`. Exact cases: Agenda → `['fa-agenda', 'kl5-14-bullets-agenda']`; Goal stays visible → `['fa-keep-goal']`; Launch review → `['fa-launch-review']`.
    - *puts the other kept layout v1 last in section 6*: the last group is "Other layout stories" with `kl4-05-workstream-status-risk`, `c03-onboarding-steps`, `kl5-10-sides-pricing-engine`; every `LAYOUT_V1` id has its v1 in section 6.
    - *has no empty group, and titles wherever a section has several groups*.
    - helpers: `placeLabel(placeOf('kl5-02-timeline-history', 'v1'))` is `'Static-slide presets / Food bank history'`; with `'v2'` it is `'Storyboards from speech / Steps and time'`; `placeLabel(placeOf('beyond-slides', 'v1'))` is `'Combined patterns'`; `placeOf('beyond-slides', 'v2')` is undefined; `listedVersions('c01-media-library')` is `['v1', 'v2']`, `listedVersions('kl3-10-back-saas-whole')` is `['v2']`; `holdsVersion` of `from-scenes` is true for `c01-media-library`/`v1` and false for `c01-media-library`/`v2`; `listedRows()` has 103 entries in P2.2 (116 after P2.3) and starts with `verb-grow`.
  - `apps/story/src/components/__tests__/verb-demos.test.ts` (change): `listed` is every row id of `STORY_SECTIONS`; *show every verb of the story script at least once* keeps its logic; *list every verb demo and only demos the player has* becomes *places each verb demo: the map verbs in Maps, the others in Patterns* (`placeOf(id, 'v1')?.section.id` is `'maps'` for `verb-highlight`, `verb-mark`, `verb-zoom-region`, `verb-open`, `verb-swap`, `verb-raise`, `verb-corner`, else `'patterns'`); the compile test stays.
  - `apps/story/src/lib/server/__tests__/frame-areas.test.ts` (change): *is listed in the player and in the gallery*: the `static-presets` group titled the label has first row `{ id, versions: ['v1'] }`, and the ids of the others are in `old`; the gallery half stays. *shows both old use cases beside it in the player* (fa-keep-goal) becomes *is listed alone, the v2 of its old use cases in Storyboards from speech*: the group's row ids are `['fa-keep-goal']`, and `placeOf('kl3-06-move-on-keep-goal', 'v2')` and `placeOf('kl2-17-leftovers-logo-corner', 'v2')` are in section `from-speech`.
  - `apps/story/src/lib/server/__tests__/key-frames.test.ts` (change, `describe('frameSources')`):
    - existing *leaves out the v1 of a rebuilt use case…* also expects `demo:c01-media-library` and `demo:c02-departments-org`.
    - *lists every player story once: every demo but the v1 of the six rebuilt use cases*: with a temp root, all source keys are unique; the `demo` keys, sorted, equal `Object.keys(DEMO_STORIES)` minus the six rebuilt ids of the Design, prefixed `demo:`, sorted; the `v2` keys equal `v2Ids()` prefixed `v2:`.
    - *gives each source the section and group of its row*: `demo:verb-grow` → `Patterns / Build up`; `demo:beyond-slides` → `Combined patterns`; `demo:verb-highlight` → `Maps / Highlight and colour`; `demo:uc-voice-005` and `v2:uc-voice-005` → `Storyboards from speech / Recorded voice`; `v2:kl2-06-columns-now-next-later` → `Storyboards from speech / Arrange`; `demo:c01-media-library` → `Storyboards from scene descriptions` with label `AI Media Library v1`; `demo:fa-agenda` and `demo:kl5-14-bullets-agenda` → `Static-slide presets / Agenda`; `demo:c03-onboarding-steps` → `Static-slide presets / Other layout stories`.
    - *puts every v2 on disk in the player*: no `v2` source has group `Not in the player`.
    - *has a source for every best key of the real gallery* stays and must pass unchanged.
- Docs: none (P2.1).
- Acceptance: `pnpm --filter @visual-flow/story test` and `typecheck` green. The player at `/` is unchanged (still `player-sections.ts`). By hand, optional: `/review/frames` with *Best stories only* off lists the new group values.
- Parallel: no

### [x] P2.3 The map use cases as player demos
- Files:
  - `apps/story/src/components/map-demos.ts` (create): as in the Design (13 imports of `../../scripts/uc-map-<nnn>.script.json`, labels from the table).
  - `apps/story/src/components/demo-stories.ts` (change): `FixtureId` adds `| MapDemoFixtureId`; `DEMO_STORIES` spreads `MAP_DEMOS` like `VERB_DEMOS`.
  - `apps/story/src/components/story-sections.ts` (change): section 3 becomes the final table of the Design (six groups).
- Tests:
  - `apps/story/src/components/__tests__/map-demos.test.ts` (create). Read the catalogue once: `readFileSync(path.join(process.cwd(), '..', '..', 'docs/product-modules/story/use-cases/maps.md'), 'utf8')`, parse `## ` headings as sub-categories and `### UC-MAP-NNN: Title` as `{ id: 'uc-map-nnn', title, subCategory }`.
    - *has a demo for every map use case script but the two verb demos*: the `uc-map-*.script.json` files in `path.join(process.cwd(), 'scripts')`, without `uc-map-005` and `uc-map-012`, sorted, equal the sorted keys of `MAP_DEMOS`.
    - *names each demo by its catalogue title*: `MAP_DEMOS[id].label` equals the catalogue title of `id`.
    - *keeps the script's own id*: `MAP_DEMOS[id].script.id === id`.
    - `it.each` over the keys: *compiles %s to a valid project*: `validateProject(mapDemoStory(id)).ok` is true, and `DEMO_STORIES[id].label` equals the map demo's label.
    - *lists each map use case in Maps, in the group of its catalogue sub-category*: for every `MAP_DEMOS` id, and for `verb-mark` and `verb-swap` (catalogue id from `VERB_DEMOS[id].script.id`), `placeOf(id, 'v1')` is in section `maps` with `group.title` equal to the sub-category.
    - *has the catalogue's sub-categories that have a story, in catalogue order*: the `maps` group titles equal the catalogue sub-categories without `Routes`.
  - `story-sections.test.ts` (change): `listedRows()` has 116 entries.
  - `key-frames.test.ts` (change): *gives each source the section and group of its row* adds `demo:uc-map-008` → `Maps / Photos` and `demo:uc-map-011` → `Maps / Highlight and colour`. (*lists every player story once* covers the new demos without change.)
- Docs: none (P2.1).
- Acceptance: tests and typecheck green.
- Parallel: no

### [x] P2.4 The player draws the six sections
- Files:
  - `apps/story/src/components/StoryNav.tsx` (create), `Player.tsx`, `UseCaseRow.tsx`, `use-case-versions.ts` (change), `player-sections.ts` (delete): as in the Design.
  - `apps/story/scripts/mixed-gallery.ts` (change): `const kept = listedVersions(id).includes('v1');` (import from `../src/components/story-sections`), no `KEPT_V1`.
- Tests:
  - `apps/story/src/components/__tests__/use-case-row.test.ts` (change): every render passes `versions` (`['v1', 'v2']` for the existing cases of a kept use case; `['v2']` for the *hides a rebuilt use case until its v2 is there* case). New cases: *shows only the versions of its row* (`kl5-02-timeline-history`, `versions: ['v1']`, `hasV2: true`: a `Food bank history v1` button and no `… v2`); *is not the current row when the current version is in another row* (`current = { id: 'c01-media-library', version: 'v2' }`, `versions: ['v1']`: the name button has no `aria-current`; clicking the name calls `onSelect('c01-media-library', 'v1')`); *shows a v1-only row before the v2 exists* (`versions: ['v1']`, `hasV2: false` renders the row).
  - `apps/story/src/components/__tests__/story-nav.test.ts` (create, `// @vitest-environment jsdom`, `createElement` as in `use-case-row.test.ts`). Closed `<details>` content stays in the DOM; query rows with `{ hidden: true }` where needed.
    - *draws the six sections in order, all closed*: the summaries' texts start with the six titles in order; no `details` has `open`.
    - *says the parked section is parked*: the `Static-slide presets` summary shows `parked`, and its content has *Parked: kept to compare, gets no new work.*
    - *names the current story on the closed section that holds its version*: `current = { id: 'kl5-02-timeline-history', version: 'v2' }`: the `Storyboards from speech` summary shows `Food bank history v2`; the `Static-slide presets` summary shows `parked`, not the story.
    - *shows only the row's versions*: with `v2Ids` holding `c01-media-library`, the *Storyboards from scene descriptions* content has an `AI Media Library v1` button and no `AI Media Library v2` button; *Storyboards from speech* has `AI Media Library v2`.
    - *hides v2-only rows until their v2 exists*: with empty `v2Ids`, there is no `Now, next, later v2` button, and `Follow the voice v1` is there.
    - *opens a plain demo as v1*: clicking `Beyond slides` calls `onSelect` with `'beyond-slides'` (version absent or `'v1'`).
    - *puts the star of the best version on its row only*: `best = { 'kl5-02-timeline-history': 'v1' }`, `v2Ids` holding `kl5-02-timeline-history`: `Food bank history v1` reads `v1 ★` (section 6), `Food bank history v2` reads `v2`.
- Docs: re-check the names written in P2.1 (feature map, README) against the files; fix any that differ.
- Acceptance:
  - `pnpm check` green.
  - By hand, before the PR (run-app skill; the other session may hold port 3001, so start `story-3011` from this worktree's `.claude/launch.json` and open http://localhost:3011): the six sections in order, all closed, the last with `parked`; open each and play at least one story per group; in *Maps* play `uc-map-008` (photo) and `uc-map-016`; in *Storyboards from speech* the ★ on *Picture stays, speech goes on* v2; in *Static-slide presets* the ★ on *Food bank history* v1 and the Frame areas stories with the *Layout* switch; *Storyboards from scene descriptions* plays *AI Media Library* v1. Screenshot the nav with sections 1, 3 and 6 open. At http://localhost:3011/review/frames: *Best stories only* still shows the seven best stories; off, the group facet shows the new values and the `demo:uc-map-*` stories are there.
- Parallel: no

## Risks and edge cases

- **Parallel session.** The text-measure work may change `Player.tsx` or `StoryViewer` in `dev`. P2.4 syncs with `dev` before it starts and keeps the `StoryViewer` call of `Player.tsx` as it is in `dev`; only the nav moves out.
- **A v2 file without a row** gets the group `Not in the player` in key frames and is not shown in the player; the key-frames test *puts every v2 on disk in the player* fails, which is the intent.
- **A best story that is a gallery fixture of a demo no row lists** would leave a best key without a source. Today none; `has a source for every best key of the real gallery` guards it.
- **Same id, two rows**: `c01`, `c02` (v1 in section 5, v2 in section 4) and the ten `LAYOUT_V1` stories (v1 in section 6, v2 in section 4). `UseCaseRow` highlights only the row whose versions hold the current version, and the section meta uses `holdsVersion`, so only one section names the current story.
- **c01 and c02 v1 in key frames**: both build (`useCaseStory`, valid, 4 and 3 key snapshots), so they add frames, not problems.
- **`run-briefs variety --demos all`** now includes the 13 map demos; no test reads its output.

## Deviations from the master plan

1. **Section 5 holds only the two v1 stories.** The master plan's table also names "the planning board with scenes" in section 5. Per the author's answer (Frame areas stories go to section 6), `fa-planning-board` is in section 6 with the other Frame areas stories. The master plan's table line for section 5 should drop the planning board.
2. **Key frames move to the new module in P2, not P3.** `player-sections.ts` goes away in this phase, so `key-frames.ts` reads `story-sections.ts` in P2.2 and its `group` becomes `<section title> / <group title>`. P3.2 still turns the *Group* facet into *Section*.
3. **Step order inside the phase.** P2.2 adds the module and moves the non-UI readers but leaves `player-sections.ts` for the Player; P2.4 deletes it. P2.2's *Maps* section holds only the map verb demos; P2.3 adds the map use case rows together with `map-demos.ts`. Each commit stays green.
4. **`KEPT_V1` and `hasV1` are removed** (P2.4); `LAYOUT_V1` in `story-sections.ts` and the section rows replace them; `scripts/mixed-gallery.ts` reads `listedVersions`.
5. **Visible effect of "each version once":** the Frame areas groups no longer show the v2-only rows of `kl2-06`, `kl3-06`, `kl2-17` or the `chapters-rail` demo (in *Combined patterns*), and `kl3-10`, `boxes-fill`, `boxes-open`, `boxes-kanban` appear once.

None of these needs the author; no blocking question.
6. **Row counts.** `listedRows()` returns rows, not (story, version) pairs: 97 rows (103 versions) after P2.2 and 110 rows (116 versions) after P2.3, because each of the six voice rows holds v1 and v2. The tests check both numbers.

## Review

<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

Round 1 (opus, 0f2ec4c..ba5fa5c): no blocking. Nits fixed in P2.fix: phase status, deviation 6 (row counts), Launch review in the README table, old section names in `beyond-slides-demo.md`, `visual-appeal-phase1.md`, `box-demos`; the key-frames tests that read the real gallery get a 30 s timeout (they timed out at 5 s under `pnpm check` load on Windows, 27 ms alone; CI runs them in about 1.5 s). Plan finding: GAL-UC-01 and GAL-UC-02 have no v1 version although the player shows it again, so their v1 cannot be marked best: goes to P3.1.

Browser check (lead, dev server on this worktree, port 3021): six sections, all closed, the last labelled *parked*; every row as designed; ★ on *Picture stays, speech goes on* v2 and *Food bank history* v1; played AI Media Library v1, *A photo inside the country*, *Map beside the card of each country*, Food bank v1, Picture stays v2; no console errors on a fresh load. `/review/frames`: 42 best frames by default; with the switch off the groups read `<section> / <group>`, the 13 map demos and the c01/c02 v1 are there, no problems.
