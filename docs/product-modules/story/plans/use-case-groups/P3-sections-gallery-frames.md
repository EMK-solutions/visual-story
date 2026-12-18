# P3 — Gallery and key frames use the same sections

Master plan: [master-plan.md](./master-plan.md) · Status: in review

## Context

P2 gave the player six sections (`apps/story/src/components/story-sections.ts`, drawn by `StoryNav.tsx`) and made key frames read it: a `demo:` or `v2:` source's `group` is `placeLabel(place)` (`<section title> / <group title>`, or the section title for an untitled group). Two lists still group their own way:

- **The pattern gallery** (`/lab/gallery`) groups by the `group` string of each `pattern.json` (`gallery-view.ts` `groupPatterns`, `GalleryPage.tsx`): 11 groups today, in the order they first appear.
- **Key frames** (`/review/frames`): a gallery source's `group` is `Gallery / <pattern group>`; the *Group* family mixes those with the player's `<section> / <group>` values, so it has no six-section level.

This phase gives every gallery pattern one of the six sections, lists the gallery by section, then group, and turns the key frames' group into two families: *Section* (exactly the six titles, for every source) and *Group* (the group inside the section). It also brings back the v1 of GAL-UC-01 and GAL-UC-02, which the player shows again since P2 (section 5) but the gallery does not, so it cannot be marked best.

Decisions this phase follows (author, 2026-12-18, not to reopen): the six sections, their order and titles; section 6 is parked (last, closed, says so); the Frame areas stories are in section 6; section 5 holds the v1 of AI Media Library and Departments, and in the gallery also the planning board with scenes; no gallery folder moves (scripts and tests use the paths; `mixed-run --group <name>` is a folder name and does not change).

What P2 left (in `dev` before this phase starts): `story-sections.ts` (`STORY_SECTIONS`, `SectionId`, `StorySection`, `listedRows`, `placeOf`, `placeLabel`, `listedVersions`, `holdsVersion`, `LAYOUT_V1`); `StoryNav.tsx` with a local `PARKED_NOTE`; `key-frames.ts` with `NOT_IN_PLAYER`, `demoSources()`, `v2Group(id)`, `gallerySources(root)`; `scripts/mixed-gallery.ts` reading `listedVersions`.

Rules: `AGENTS.md` (coding standards, testing, Before you finish). `apps/web/src/components/AGENTS.md` does not apply (`apps/story`). Tests that read the real gallery run from `apps/story` as cwd (`process.cwd()`), like `gallery-entries.test.ts`.

Readers of the gallery `group` today, and what each becomes:

| Reader | Uses | After P3 |
|---|---|---|
| `lib/gallery-types.ts` | `galleryPatternSchema.group`, `GalleryPatternSummary.group` | Both stay; `section` added (optional in the file, always set in the summary) (P3.3) |
| `lib/server/gallery.ts` `summaryOf` | copies `group` | Also sets `section` (P3.3) |
| `components/lab/gallery/gallery-view.ts` `groupPatterns` | groups by `group` | Stays; `sectionPatterns` and `sectionMeta` added (P3.4) |
| `components/lab/gallery/GalleryPage.tsx` | `groupPatterns`, `openGroups` keyed by group | Sections, then groups (P3.4) |
| `components/lab/gallery/PatternView.tsx` | shows `pattern.group` | Shows `<section title> / <group>` (P3.4) |
| `lib/server/key-frames.ts` `gallerySources` | `Gallery / ${group}` | `section` and `<section title> / <group> (gallery)` (P3.5) |
| `scripts/mixed-run.ts` (`--group`), `free-run.ts`, `gallery-inputs.ts`, `gallery-delete.ts`, `v3-run.ts` | folder names; read and write `pattern.json` as raw JSON (spread) | Unchanged: a `section` field survives their writes |
| `scripts/mixed-gallery.ts` | writes `group: 'Use cases (mixed mode)'`, v1 when `listedVersions(id)` has it | Unchanged; it already agrees (`listedVersions('c01-media-library')` is `['v1', 'v2']`) |
| Tests: `gallery-view.test.ts`, `gallery-page.test.ts`, `fixtures.ts` (gallery), `gallery.test.ts`, `gallery-entries.test.ts`, `key-frames.test.ts`, `key-frames-view.test.ts`, `key-frames-page.test.ts` | `group` values | Changed as each step says |

## Design

### The six sections, one list (`apps/story/src/lib/sections.ts`, new, no imports)

The section ids, titles and the parked flag move out of `story-sections.ts` into a module with no imports, so the gallery's Zod schema (`lib/gallery-types.ts`, read by client and server), the gallery page and key frames read them without pulling in `frame-area-demos.ts` and the demo stories.

```ts
/** The six sections of every list of stories: the player, the pattern gallery and key frames (plan: docs/product-modules/story/plans/use-case-groups). */
export const SECTION_IDS = ['patterns', 'combined', 'maps', 'from-speech', 'from-scenes', 'static-presets'] as const;
export type SectionId = (typeof SECTION_IDS)[number];

export interface SectionInfo {
  id: SectionId;
  title: string;
  /** Kept to compare, gets no new work: drawn last, closed, and says so. */
  parked: boolean;
}

/** In list order; the parked one is last. */
export const SECTIONS: readonly SectionInfo[] = [
  { id: 'patterns', title: 'Patterns', parked: false },
  { id: 'combined', title: 'Combined patterns', parked: false },
  { id: 'maps', title: 'Maps', parked: false },
  { id: 'from-speech', title: 'Storyboards from speech', parked: false },
  { id: 'from-scenes', title: 'Storyboards from scene descriptions', parked: false },
  { id: 'static-presets', title: 'Static-slide presets', parked: true },
];

/** What a parked section says first. */
export const PARKED_NOTE = 'Parked: kept to compare, gets no new work.';

/** The section of an id; throws `No section "<id>"` for an id that is not one (only possible through a cast). */
export function sectionInfo(id: SectionId): SectionInfo;
```

`sectionInfo` reads a module-level `Map` built from `SECTIONS`.

`story-sections.ts` changes: it imports `sectionInfo`, `type SectionId`, `type SectionInfo` from `'../lib/sections'` (relative: `scripts/mixed-gallery.ts` imports this file through `tsx`) and re-exports the type (`export type { SectionId } from '../lib/sections';`), so `StoryNav.tsx` and other importers do not change. Its own `export type SectionId = …` is deleted. `StorySection` becomes `export interface StorySection extends SectionInfo { groups: readonly StoryGroup[]; }` (the `parked` comment moves to `SectionInfo`). Each section constant spreads its info: `const PATTERNS: StorySection = { ...sectionInfo('patterns'), groups: [ … ] };` (the literal `id`, `title`, `parked` lines go). `StoryNav.tsx` imports `PARKED_NOTE` from `@/lib/sections` and drops its own constant.

### A gallery pattern's section (`apps/story/src/lib/gallery-sections.ts`, new, imports only `./sections`)

```ts
import type { SectionId } from './sections';

/** The section of each gallery group, by the `group` string of `pattern.json` exactly as written. Planned groups of `gallery.md` are in it too. */
export const GALLERY_GROUP_SECTIONS: Readonly<Record<string, SectionId>> = {
  Lists: 'patterns',
  Comparison: 'patterns',
  'Numbers and data': 'patterns',
  'Overview and details': 'patterns',
  Emphasis: 'patterns',
  'Process and flow': 'patterns',
  Structure: 'patterns',
  Timelines: 'patterns',
  Relationships: 'patterns',
  'Openings and navigation': 'patterns',
  Cinematic: 'combined',
  Maps: 'maps',
  Business: 'from-speech',
  'Use cases (mixed mode)': 'from-speech',
  'Use cases L0 (new words)': 'from-speech',
};

/** Where a pattern goes whose group has no section and that names none: a new single-pattern group is the likeliest case. */
export const FALLBACK_SECTION: SectionId = 'patterns';

export interface SectionedPattern {
  group: string;
  section?: SectionId;
}

/** The pattern's own `section`; else its group's (`Object.hasOwn`, so `constructor` is no group); else the fallback, with `known: false`. */
export function patternSection(pattern: SectionedPattern): { section: SectionId; known: boolean };

/** Built from layout presets: a storyboard spec v2 (`file` ends in `.spec.md`) or a spec v3 answer (id starts with `v3-`, as `v3AnswerPath` in `lib/server/gallery.ts` reads it). (P3.5) */
export function isPresetVersion(version: { id: string; file?: string }): boolean;

/** The section of one version, for key frames: Static-slide presets when it is built from layout presets, else its pattern's. (P3.5) */
export function versionSection(pattern: SectionedPattern, version: { id: string; file?: string }): SectionId;
```

Where the gallery's patterns go today (63 patterns):

| Section | Patterns | How |
|---|---|---|
| Patterns | GAL-COMP-01, GAL-DATA-01, GAL-DATA-02, GAL-DRILL-01, GAL-EMPH-01, GAL-FLOW-01, GAL-LIST-01, GAL-STRUCT-01 (8) | their groups |
| Combined patterns | GAL-CIN-01 (1) | group *Cinematic*. Its `v3-hand` version is the fixture `fa-place-route`, but the pattern as a whole is the warehouse story |
| Maps | none today; GAL-MAP-01 and -02 (planned, group *Maps*) will go here | group *Maps* |
| Storyboards from speech | the 18 other *Business* patterns, the 24 *Use cases (mixed mode)*, the 11 *Use cases L0 (new words)* (53) | their groups |
| Storyboards from scene descriptions | GAL-BIZ-16 `monthly-planning-board` (1) | `"section": "from-scenes"` in its `pattern.json`: the only pattern with `words.scenes.md` |
| Static-slide presets | none (a pattern goes here only through its `section` field) | — |

Decisions (the lead asked to decide; none needs the author):

1. **Section per pattern in the gallery page.** A pattern is listed once, under its section, then its group. GAL-UC-01 stays in *Storyboards from speech* although its new v1 is the story the player shows in section 5: its other versions are drafts from the words.
2. **Section per version in key frames.** Key frames list versions, not patterns, and the master plan says a story version is in exactly one section. A gallery **file** version built from layout presets (a `.spec.md`, or a `v3-…` model draft of frame areas) goes to *Static-slide presets*, the way the player puts the v1 layout stories and the Frame areas stories there; every other file version takes its pattern's section. Fixture versions are not gallery sources (P1): their story is the `demo:` source and keeps its player place (`demo:fa-place-route` is in *Static-slide presets / A place with a route*, `demo:gold-warehouse` in *Combined patterns*). None of the seven best sources changes section through this rule (all are `.project.json` files or demos).
3. **Unknown group → `patterns`, silently.** The page does not list it as a problem (the route and gallery tests write patterns with group `Test`; a problem line would churn them for no reader). The guard is a real-gallery test: every real pattern resolves with `known: true`, and its message says to add the group to `GALLERY_GROUP_SECTIONS` or set `section`.
4. **Map gallery entries**: none exist; the planned group *Maps* maps to `maps`. A future map pattern in another group sets `"section": "maps"`.

### Schema and summary (`lib/gallery-types.ts`)

- `galleryPatternSchema`: after `group`, `/** Overrides the section of its group (lib/gallery-sections.ts). */ section: z.enum(SECTION_IDS).optional(),`. An unknown id (`'scenes'`) or a title (`'Static-slide presets'`) is rejected, so `findPatterns` lists that `pattern.json` as a problem.
- `GalleryPatternSummary`: after `group`, `/** One of the six sections: the pattern's own, else its group's (patternSection). */ section: SectionId;`.
- `lib/server/gallery.ts` `summaryOf`: adds `section: patternSection(pattern).section` to the returned object, after `group`.

### Gallery page

`gallery-view.ts` (add; `groupPatterns` stays and is used inside):

```ts
export interface GallerySection {
  section: SectionInfo;
  groups: { group: string; patterns: GalleryPatternSummary[] }[];
  count: number;
}

/** Patterns by section, in the order of SECTIONS (the parked one last); in a section, by group in the order the groups first appear. Sections without patterns are left out. */
export function sectionPatterns(patterns: readonly GalleryPatternSummary[]): GallerySection[];

/** What a section says beside its title: the chosen pattern's title when it is closed and holds it; else `parked · <count>` for the parked section; else the count. */
export function sectionMeta(entry: GallerySection, isOpen: boolean, chosenId: string | null): string;
```

- New `components/lab/gallery/PatternButton.tsx` (client): `export function PatternButton({ pattern, marks, isChosen, onChoose }: { pattern: GalleryPatternSummary; marks: MarksFile; isChosen: boolean; onChoose: (id: string) => void })`. The `<button>` of `GalleryPage.tsx` today moves here unchanged (classes, `aria-current={isChosen}`, id, title, dots, ★ from `summarizeMarks`).
- `GalleryPage.tsx`: `openGroups` becomes `openSections: Partial<Record<SectionId, boolean>>` (all closed at first). For each `sectionPatterns(data.patterns)` entry: `PanelSection` with `key={entry.section.id}`, `title={entry.section.title}`, `meta={sectionMeta(entry, isOpen, chosen?.id ?? null)}`; its children: for a parked section first `<p className="px-2 text-xs text-slate-500">{PARKED_NOTE}</p>`; then per group `<div key={group.group} className="flex flex-col gap-1"><h3 className="px-2 pt-1 text-xs text-slate-500">{group.group}</h3>…PatternButton per pattern…</div>`. Every group gets its heading, also when it is the section's only group (the gallery group name is information: *Cinematic*, *Business*). The problems list, the `choose` URL update and the right side stay as they are.
- `PatternView.tsx`: the line under the title reads `{pattern.id} · {sectionInfo(pattern.section).title} / {pattern.group} · {pattern.phase} · {pattern.useCase ?? 'no use case'}`.

Not nested collapsibles: `PanelSection` rotates its arrow with Tailwind `group-open:`, which matches any open ancestor, so a closed group inside an open section would show an open arrow. Headings, as in the player's `StoryNav`, avoid that.

### Key frames

- `lib/key-frame-types.ts`:
  - `FrameSource` gets `/** One of the six sections (lib/sections.ts), for every source. */ section: SectionId;` before `group`.
  - `group`'s comment: "The group inside the section, with the section first: the player's `<section> / <group>` (`placeLabel`), `<section> / <pattern group> (gallery)`, or the section title alone for an untitled player group."
  - `FRAME_FAMILIES = ['arrangement', 'countBucket', 'types', 'moveIn', 'role', 'section', 'group', 'origin', 'mark'] as const`.
- `lib/server/key-frames.ts`:
  - `demoSources()`: `section: place.section.id` (group as today).
  - `v2Group(id)` becomes `export function v2Place(id: string): { section: SectionId; group: string }`: the row's `{ section: place.section.id, group: placeLabel(place) }` when `id` is a `DEMO_STORIES` key with a `v2` row; else `{ section: 'from-speech', group: \`${sectionInfo('from-speech').title} / ${NOT_IN_PLAYER}\` }` (a v2 file is a draft from the words). `v2Sources()` spreads it into the source.
  - `gallerySources(root)`: `const section = versionSection(entry.pattern, version);` and `group: \`${sectionInfo(section).title} / ${entry.pattern.group} (gallery)\``.
  - Source keys do not change, so `gallery/frame-marks.json` marks keep their frames.
- `components/review/key-frames-view.ts`:
  - `FAMILY_LABELS.section = 'Section'` (before `group: 'Group'`).
  - `valuesOf` case `'section'`: `[source ? sectionInfo(source.section).title : 'unknown']`.
  - Order: `orderOf(family, title)` gets two cases. `section`: the index of `title` among the `SECTIONS` titles; `group`: the same index for the text before the first `' / '` (or the whole title). A title that is no section title gets index 6 (after the six), so `unknown` and old values sort last. Ties fall back to `localeCompare`, as today. Applies to `groupFrames` and `facetCounts`.
- Group-by default stays `arrangement`. `FrameCard` does not change: the *Group* family already shows the fine group.

**Keep the fine group as its own family (recommended), not drop it.** With *Best stories only* off the page has about 210 sources (92 demos, 24 v2, 96 gallery files); *Group* is how the author narrows to one player group (a *Maps* sub-category, one Frame areas story beside its old use case) or one gallery group (*Business* against *Use cases L0*). Its values exist already (P2), it costs one facet row, and with section-first values and section-ordered sorting it reads as the second level of *Section*. Dropping it would lose that with nothing gained but a shorter filter panel.

## Steps

### [x] P3.1 One list of the six sections
- Files:
  - `apps/story/src/lib/sections.ts` (create): as in the Design.
  - `apps/story/src/components/story-sections.ts` (change): as in the Design (imports, re-export of `SectionId`, `StorySection extends SectionInfo`, constants spread `sectionInfo(...)`). No row changes.
  - `apps/story/src/components/StoryNav.tsx` (change): imports `PARKED_NOTE` from `@/lib/sections`; its local constant goes.
- Tests:
  - `apps/story/src/lib/__tests__/sections.test.ts` (create):
    - *has the six sections in order, only the last parked*: `SECTIONS.map((s) => s.id)` equals `SECTION_IDS`, which is `['patterns', 'combined', 'maps', 'from-speech', 'from-scenes', 'static-presets']`; titles `['Patterns', 'Combined patterns', 'Maps', 'Storyboards from speech', 'Storyboards from scene descriptions', 'Static-slide presets']`; `parked` `[false, false, false, false, false, true]`.
    - *finds a section by id*: `sectionInfo('from-scenes').title` is `'Storyboards from scene descriptions'`; `sectionInfo('nowhere' as SectionId)` throws `No section "nowhere"`.
  - `apps/story/src/components/__tests__/story-sections.test.ts` (change): *has the six sections in order, only the last parked* also expects `STORY_SECTIONS.map(({ id, title, parked }) => ({ id, title, parked }))` to equal `SECTIONS`.
  - `story-nav.test.ts` unchanged; must pass (it checks the parked note text).
- Docs: none (P3.6).
- Acceptance: `pnpm --filter @visual-flow/story test` and `typecheck` green; `story-sections.ts` has no section title literal left (grep `'Storyboards from speech'` finds it only in `lib/sections.ts` and tests).
- Parallel: yes (with P3.2: disjoint files)

### [x] P3.2 GAL-UC-01 and GAL-UC-02 get their v1 back
- Files:
  - `apps/story/gallery/use-cases/c01-media-library/pattern.json` (change): `about` becomes `"v1 is the story of the player today, drafted from a brief written scene by scene (player section Storyboards from scene descriptions); the other versions are mixed-mode drafts of the same words."`; a first version, before `open`:
    ```json
    {
      "id": "v1",
      "label": "v1, the player today",
      "style": "guided",
      "fixture": "c01-media-library",
      "source": "storyboard spec of the KL rounds, from a brief written scene by scene (scripts/briefs/cases.json)"
    }
    ```
  - `apps/story/gallery/use-cases/c02-departments-org/pattern.json` (change): the same `about`; the same version with `"fixture": "c02-departments-org"`, before `open`.
  - Keep two-space JSON indentation and a final newline, as the other `pattern.json` files.
  - Every other pattern whose `about` says "v1 is the story of the player today" but has no `v1` version (GAL-UC-04, -19, -20, -22, -24; check all by grep) loses that claim: its `about` becomes "Mixed-mode drafts of the player's words." (the lead's addition, recorded in the master plan).
  - `scripts/mixed-gallery.ts`: no change (it already writes a v1 for both, since `listedVersions` lists it).
- Tests: `apps/story/src/lib/server/__tests__/gallery-entries.test.ts` (change), `describe('the real gallery')`:
  - *gives a use case pattern a v1 only where the player lists it, built from its own demo*: for every entry with a version whose id is `v1`: `pattern.useCase` is a key of `DEMO_STORIES`, that version's `fixture` equals `pattern.useCase`, and `listedVersions(useCase as FixtureId)` includes `'v1'` (message: the pattern id). The converse is not checked: the author deleted the v1 of GAL-UC-04, -19, -20, -22, -24 on purpose.
  - *has the v1 of AI Media Library and Departments, as the player shows it in Storyboards from scene descriptions*: GAL-UC-01 and GAL-UC-02 each have a version `v1` with `fixture` `c01-media-library` / `c02-departments-org`; `placeOf(<fixture>, 'v1')?.section.id` is `'from-scenes'`; their `about` does not match `/left the player/`.
  - The existing *compiles every version, says the words of the pattern…* covers that both v1 compile and speak the words of `words.narration.md` (the words were made from the demo by `demoSegments`).
- Docs: none (P3.6).
- Acceptance: tests green. By hand (optional here, done in P3.4): `/lab/gallery?pattern=GAL-UC-01` shows *v1, the player today* first, with stills, and it plays.
- Parallel: yes (with P3.1)

### [x] P3.3 Every gallery pattern has a section
- Files:
  - `apps/story/src/lib/gallery-sections.ts` (create): `GALLERY_GROUP_SECTIONS`, `FALLBACK_SECTION`, `SectionedPattern`, `patternSection` as in the Design (`isPresetVersion` and `versionSection` come in P3.5).
  - `apps/story/src/lib/gallery-types.ts` (change): schema `section`, summary `section`, as in the Design; `import { SECTION_IDS, type SectionId } from './sections';`.
  - `apps/story/src/lib/server/gallery.ts` (change): `summaryOf` sets `section`.
  - `apps/story/gallery/business/monthly-planning-board/pattern.json` (change): `"section": "from-scenes",` right after `"group": "Business",`.
  - `apps/story/src/components/lab/gallery/__tests__/fixtures.ts` (change, to keep the type): `pattern(id, group, versionIds, section: SectionId = 'patterns')` sets `section`; in `LIST`, `GAL-CCC-01` gets `'maps'`.
- Tests:
  - `apps/story/src/lib/__tests__/gallery-sections.test.ts` (create), `describe('patternSection')`:
    - *takes the section of the group*: `it.each` over `[['Lists', 'patterns'], ['Numbers and data', 'patterns'], ['Openings and navigation', 'patterns'], ['Cinematic', 'combined'], ['Maps', 'maps'], ['Business', 'from-speech'], ['Use cases (mixed mode)', 'from-speech'], ['Use cases L0 (new words)', 'from-speech']]`: `{ section, known: true }`.
    - *lets the pattern's own section win*: `{ group: 'Business', section: 'from-scenes' }` → `{ section: 'from-scenes', known: true }`; `{ group: 'Puzzles', section: 'maps' }` → `{ section: 'maps', known: true }`.
    - *puts an unknown group under Patterns and says it is unknown*: `{ group: 'Puzzles' }` → `{ section: 'patterns', known: false }`; `{ group: 'lists' }` (wrong case) → `known: false`; `{ group: 'constructor' }` → `{ section: 'patterns', known: false }`; `{ group: '' }` → `known: false`.
    - *names only the six sections*: every value of `GALLERY_GROUP_SECTIONS` is in `SECTION_IDS`.
  - `apps/story/src/lib/server/__tests__/gallery.test.ts` (change):
    - new `describe('a gallery pattern')`, *may name one of the six sections, by id*: `galleryPatternSchema.safeParse` of a minimal pattern (`{ id: 'GAL-TST-01', title: 't', group: 'Test', phase: 'MX', useCase: null, words: 'w.narration.md', versions: [] }`) succeeds without `section` and with `section: 'from-scenes'`; fails with `section: 'scenes'`, `section: 'Static-slide presets'`, and `section: ''`.
    - `describe('listPatterns')` new *gives each pattern its section: its own, else its group's, else Patterns*: in the temp root, add `three/third/pattern.json` (`GAL-TST-03`, group `Business`, `section: 'from-scenes'`, no versions) and `four/fourth/pattern.json` (`GAL-TST-04`, group `Cinematic`, no versions), each with a words file; `listPatterns(root)` gives `GAL-TST-01` → `patterns` (group `Test`), `GAL-TST-03` → `from-scenes`, `GAL-TST-04` → `combined`. The existing *sorts by phase then id…* test is unchanged (it does not add these files).
    - new *lists a pattern.json with an unknown section as a problem*: `five/fifth/pattern.json` with `section: 'scenes'` → `findPatterns(root).problems` has a line that starts with `five/fifth:` and contains `section`, and `entries` has no `GAL-TST-05`.
  - `apps/story/src/lib/server/__tests__/gallery-entries.test.ts` (change), `describe('the real gallery')`:
    - *gives every pattern a section by a rule, not the fallback*: for every entry, `patternSection(entry.pattern).known` is true (message: `` `${id} group "${group}": add it to GALLERY_GROUP_SECTIONS or set "section" in pattern.json` ``).
    - *puts a pattern in Storyboards from scene descriptions exactly when its folder has words.scenes.md*: for every entry, `existsSync(path.join(entry.dir, 'words.scenes.md'))` equals `patternSection(entry.pattern).section === 'from-scenes'`.
    - *puts the known patterns in their sections*: GAL-BIZ-16 → `from-scenes`; GAL-BIZ-01 → `from-speech`; GAL-UC-01 → `from-speech`; GAL-UCL-05 → `from-speech`; GAL-CIN-01 → `combined`; GAL-DATA-02 → `patterns`; GAL-STRUCT-01 → `patterns`.
  - `apps/story/src/app/api/gallery/__tests__/routes.test.ts`: unchanged; *lists the patterns, the marks and the problems* still has `problems: []` (decision 3).
- Docs: none (P3.6).
- Acceptance: tests and typecheck green; `GET /api/gallery` answers a `section` on every pattern (route test or by hand).
- Parallel: no

### [x] P3.4 The gallery page lists by section, then group
- Files:
  - `apps/story/src/components/lab/gallery/gallery-view.ts` (change): `GallerySection`, `sectionPatterns`, `sectionMeta` as in the Design.
  - `apps/story/src/components/lab/gallery/PatternButton.tsx` (create): as in the Design.
  - `apps/story/src/components/lab/gallery/GalleryPage.tsx` (change): as in the Design; imports `PARKED_NOTE` and `type SectionId` from `@/lib/sections`; no longer imports `VERDICT_COLOUR`, `groupPatterns`, `summarizeMarks` (they move with the button).
  - `apps/story/src/components/lab/gallery/PatternView.tsx` (change): the meta line, as in the Design.
- Tests:
  - `apps/story/src/components/lab/gallery/__tests__/gallery-view.test.ts` (change; keep *groups patterns in order of first appearance*):
    - *lists patterns by section in section order, then by group in order of first appearance*: input `[p('GAL-X-01', 'Business', 'from-speech'), p('GAL-X-02', 'Lists', 'patterns'), p('GAL-X-03', 'Frames', 'static-presets'), p('GAL-X-04', 'Cinematic', 'combined'), p('GAL-X-05', 'Comparison', 'patterns'), p('GAL-X-06', 'Lists', 'patterns')]` (`p` = `pattern(id, group, ['a'], section)` of `fixtures.ts`): section ids `['patterns', 'combined', 'from-speech', 'static-presets']`; the first entry's groups `[['Lists', ['GAL-X-02', 'GAL-X-06']], ['Comparison', ['GAL-X-05']]]` and `count` 3; the last entry has `section.parked` true.
    - *is empty for no patterns*: `sectionPatterns([])` is `[]`.
    - *says what a section holds*, `sectionMeta`: closed, holding the chosen pattern → its title; open, holding it → the count (`'3'`); closed, not holding it → `'3'`; the parked section closed without the chosen one → `'parked · 1'`; `chosenId` null → the count.
  - `apps/story/src/components/lab/gallery/__tests__/gallery-page.test.ts` (change):
    - *lists patterns by section, closed at first, and shows the first pattern by default* (replaces *lists patterns in groups…*): with `LIST`, the `nav details` summaries contain `'Patterns'` then `'Maps'`; none is open; the first summary contains `'Title GAL-AAA-01'`; the first section's `h3` texts are `['Counting']`; versions and words of GAL-AAA-01 show as today.
    - *orders the sections as the player does, the parked one last and labelled*: fetch answers a local `WIDE` list: `LIST` patterns plus `pattern('GAL-DDD-01', 'Frames', ['a'], 'static-presets')`, `pattern('GAL-EEE-01', 'Business', ['a'], 'from-speech')`, `pattern('GAL-FFF-01', 'Cinematic', ['a'], 'combined')`, `pattern('GAL-GGG-01', 'Lists', ['a'])`. Summaries in order contain `Patterns`, `Combined patterns`, `Maps`, `Storyboards from speech`, `Static-slide presets`; the last contains `parked`; the last section's content contains `PARKED_NOTE` and no other section's does; the first section's `h3` texts are `['Counting', 'Lists']`.
    - *names the chosen pattern on its closed section*: `patternId: 'GAL-CCC-01'`: the `Maps` summary contains `'Title GAL-CCC-01'`, the `Patterns` summary does not.
    - *switches pattern and updates the URL* and *opens the pattern named in the URL*: unchanged.
- Docs: none (P3.6).
- Acceptance:
  - Tests and typecheck green.
  - By hand (run-app skill; the other session may hold 3001 and 3011: run a dev server from this worktree on a free port, e.g. a `story-3021` entry in this worktree's `.claude/launch.json`, not committed): `/lab/gallery` shows four sections, in order *Patterns* (8), *Combined patterns* (1), *Storyboards from speech* (53), *Storyboards from scene descriptions* (1), all closed; *Storyboards from speech* opens on the headings *Business*, *Use cases (mixed mode)*, *Use cases L0 (new words)*; `?pattern=GAL-BIZ-16` names *Monthly review and planning board* on the closed *Storyboards from scene descriptions* and its header reads `GAL-BIZ-16 · Storyboards from scene descriptions / Business · MX · no use case`; GAL-UC-01 and GAL-UC-02 show and play their v1; marking a version and the ★ still work. No console errors.
- Parallel: no

### [x] P3.5 Key frames: the Section family
- Files:
  - `apps/story/src/lib/gallery-sections.ts` (change): add `isPresetVersion`, `versionSection` as in the Design.
  - `apps/story/src/lib/key-frame-types.ts` (change): `FrameSource.section`, the `group` comment, `FRAME_FAMILIES`, as in the Design.
  - `apps/story/src/lib/server/key-frames.ts` (change): `demoSources`, `v2Place` (exported; replaces `v2Group`), `gallerySources`, as in the Design.
  - `apps/story/src/components/review/key-frames-view.ts` (change): `FAMILY_LABELS`, `valuesOf`, `orderOf`, as in the Design.
  - `FrameFilters.tsx`, `KeyFramesPage.tsx`, `FrameCard.tsx`: no change (they read `FRAME_FAMILIES` and `FAMILY_LABELS`).
- Tests:
  - `apps/story/src/lib/__tests__/gallery-sections.test.ts` (change), `describe('versionSection')`:
    - *puts a version built from layout presets in Static-slide presets*: `{ id: 'a', file: 'a.spec.md' }`, `{ id: 'v3-sol', file: 'v3-sol-gpt-6.2-sol.project.json' }`, `{ id: 'v3-hand' }` → `'static-presets'`, also for a pattern `{ group: 'Business', section: 'from-scenes' }` (the version rule wins).
    - *gives other versions their pattern's section*: `{ id: 'c', file: 'c.project.json' }`, `{ id: 'b', file: 'b.script.json' }`, `{ id: 'l0-by-content-scenes', file: 'l0-….project.json' }` with `{ group: 'Business', section: 'from-scenes' }` → `'from-scenes'`; with `{ group: 'Lists' }` → `'patterns'`; with `{ group: 'Puzzles' }` → `'patterns'`.
    - *reads v3 only as a prefix*: `{ id: 'v3', file: 'v3.project.json' }` and `{ id: 'v30-x', file: 'x.project.json' }` with `{ group: 'Cinematic' }` → `'combined'`; `isPresetVersion({ id: 'a', file: 'a.spec.md.bak' })` is false.
  - `apps/story/src/lib/server/__tests__/key-frames.test.ts` (change):
    - *gives each source the section and group of its row* adds `section` checks: `demo:verb-grow` `patterns`; `demo:beyond-slides` `combined`; `demo:verb-highlight` `maps`; `v2:uc-voice-005` `from-speech`; `demo:c01-media-library` `from-scenes`; `demo:fa-agenda` `static-presets`. Group checks stay.
    - *gives every source of the real gallery one of the six sections, a gallery file the section of its version*: `frameSources(galleryRoot())`: every `section` is in `SECTION_IDS` (membership only: which sections occur depends on the data), and these exact pairs hold: `gallery:GAL-UC-22/free-first` → `from-speech`, group `Storyboards from speech / Use cases (mixed mode) (gallery)`; `gallery:GAL-DATA-02/c` → `patterns`, group `Patterns / Numbers and data (gallery)`; `gallery:GAL-BIZ-16/l0-by-content-scenes` → `from-scenes`, group `Storyboards from scene descriptions / Business (gallery)`; `gallery:GAL-BIZ-16/v3-sol` → `static-presets`; `gallery:GAL-CIN-01/v3-opus` → `static-presets`, group `Static-slide presets / Cinematic (gallery)`; `gallery:GAL-FLOW-01/a` → `static-presets`; `demo:gold-warehouse` → `combined`; `demo:fa-place-route` → `static-presets`.
    - *puts the best stories of the real gallery in their sections* (the marks of 2026-12-18; update the list when the author marks another best): with `bestSourceKeys(galleryRoot())`, the best sources' sections are: `demo:gold-warehouse` `combined`, `demo:kl5-02-timeline-history` `static-presets`, `gallery:GAL-UC-22/free-first` `from-speech`, and the four G1 keys `patterns`. (Guards decision 2: the version rule moves no best story.)
    - *puts every v2 on disk in the player* (change): no `v2` source has a `group` ending in `NOT_IN_PLAYER`.
    - *places a v2 no row lists under Storyboards from speech*: `v2Place('no-such-story')` and `v2Place('beyond-slides')` (a demo without a v2 row) equal `{ section: 'from-speech', group: 'Storyboards from speech / Not in the player' }`; `v2Place('kl2-06-columns-now-next-later')` equals `{ section: 'from-speech', group: 'Storyboards from speech / Arrange' }`.
  - `apps/story/src/components/review/__tests__/key-frames-view.test.ts` (change): the two `sources` get `section: 'patterns'` (`demo:a`) and `section: 'maps'` (`v2:b`); new cases:
    - `valuesOf` *takes the section title from the source*: `valuesOf(f, 'section', …)` is `['Patterns']`; for `frame('s', { sourceKey: 'x' })` it is `['unknown']`.
    - `groupFrames` *orders sections as the six, not alphabetically*: three sources with sections `static-presets`, `patterns`, `from-speech` (one frame each) → titles `['Patterns', 'Storyboards from speech', 'Static-slide presets']` (alphabetical would put *Static…* before *Storyboards…*).
    - `groupFrames` *orders groups by their section, then alphabetically*: groups `'Static-slide presets / Agenda'`, `'Patterns / Camera'`, `'Storyboards from speech / Arrange'`, `'Patterns / Build up'`, `'Combined patterns'`, `'Counting'` → `['Patterns / Build up', 'Patterns / Camera', 'Combined patterns', 'Storyboards from speech / Arrange', 'Static-slide presets / Agenda', 'Counting']`.
    - `facetCounts` *counts sections in the six's order*: same three sources → keys `['Patterns', 'Storyboards from speech', 'Static-slide presets']`.
    - *labels the families*: `FAMILY_LABELS.section` is `'Section'`, `FAMILY_LABELS.group` is `'Group'`; `FRAME_FAMILIES.indexOf('section')` is `FRAME_FAMILIES.indexOf('group') - 1`.
  - `apps/story/src/components/review/__tests__/key-frames-page.test.ts` (change): every source in the file gets a `section` (`demo:a` `patterns`; `demo:b` as each test needs). New case *filters and groups by section*: sources `demo:a` (`patterns`, best) and `demo:b` (`static-presets`, best), frames `s1`–`s3` of `demo:a` and `frame('s4', { sourceKey: 'demo:b', id: 'demo:b#s4#h-s4' })`: the `facet-section` row shows `Patterns (3)` before `Static-slide presets (1)`; clicking `Static-slide presets (1)` makes `frame-count` read `1 of 4 frames`; choosing `section` in the *Group by* select shows the headings `Patterns (3)` then `Static-slide presets (1)` (after Clear).
- Docs: none (P3.6).
- Acceptance:
  - `pnpm check` green.
  - By hand on the same dev server as P3.4: `/review/frames` with *Best stories only* on: the *Section* row shows *Patterns*, *Combined patterns*, *Storyboards from speech*, *Static-slide presets* with their counts (the seven best stories); *Group by* → *Section* gives those headings in that order. With the switch off: the *Section* row has exactly the six titles; *Group by* → *Group* lists `Patterns / …` first and `Static-slide presets / …` last; gallery groups read `… (gallery)`. Existing frame marks still show their dots.
- Parallel: no

### [x] P3.6 Docs: gallery and key frames by section
- Files: none in code.
- Docs:
  - `docs/product-modules/story/README.md`, subsection *Demo stories in the player*: the row of section 5 adds "; in the pattern gallery, also the planning board drafted with its scenes (GAL-BIZ-16)". After *The source of the list is …*, a paragraph: the pattern gallery (`/lab/gallery`) and the key frames page (`/review/frames`) use the same six sections (`apps/story/src/lib/sections.ts`); a gallery pattern's section comes from its group or its `section` field (`apps/story/src/lib/gallery-sections.ts`); in key frames every story has a *Section* and a *Group*, and a gallery version built from layout presets (a `.spec.md` or a `v3-…` draft) is in *Static-slide presets*.
  - `apps/story/gallery/README.md`: the `pattern.json` bullet adds "and optionally `section`, one of `patterns`, `combined`, `maps`, `from-speech`, `from-scenes`, `static-presets`"; a new bullet: the page lists the patterns by the player's six sections, then by group; a pattern's section is its `section`, else its group's (`src/lib/gallery-sections.ts`: the single-pattern groups → Patterns, Cinematic → Combined patterns, Maps → Maps, Business and both use-case groups → Storyboards from speech); GAL-BIZ-16 sets `from-scenes` because it has `words.scenes.md`; a new group needs a line there.
  - `docs/product-modules/story/plans/pattern-gallery/master-plan.md`: *Where things go*, the `pattern.json` row: "A pattern: ID, group, optional section, use case, words, notes". Below the table, one sentence: since the use-case groups plan (P3, 2026-12-18) the page lists patterns by the six sections of the player, then by group, and the folders keep their names.
  - `docs/product-modules/story/plans/pattern-gallery/gallery.md`, *How to read it*, under **Columns**: "**Group:** the gallery group. The page lists it under one of the player's six sections: the single-pattern groups under *Patterns*, *Cinematic* under *Combined patterns*, *Maps* under *Maps*, *Business* and the use cases under *Storyboards from speech*; a pattern may name its own (GAL-BIZ-16: *Storyboards from scene descriptions*)."
  - `docs/product-modules/story/plans/key-frame-gallery/proposal.md`, *Labels* table: the row **Pattern group** becomes two rows: **Section** — the six sections of the player (Patterns · Combined patterns · Maps · Storyboards from speech · Storyboards from scene descriptions · Static-slide presets) — "From the player's list (`story-sections.ts`) for demos and v2; for a gallery version, its pattern's section, or *Static-slide presets* when it is built from layout presets"; **Group** — the group inside the section — "The player's group, or the gallery group with *(gallery)*". The Status line is not changed.
  - `AGENTS.md` feature map:
    - *Story mixed mode and key-frame gallery*, code column, after "the player's six sections: `components/story-sections.ts` (each version once), drawn by `StoryNav.tsx`": add "; the section list itself (ids, titles, the parked one), shared by the player, the gallery and key frames: `apps/story/src/lib/sections.ts`". Tests column: add `apps/story/src/lib/__tests__/sections.test.ts`.
    - *Story visual standard*, code column, after `apps/story/src/lib/gallery-types.ts`: add "`lib/gallery-sections.ts` (a pattern's section: its `section`, else its group's; a version built from presets in key frames)". In the same list, `components/lab/gallery/` stays (it holds `PatternButton.tsx`). Tests column: add `apps/story/src/lib/__tests__/gallery-sections.test.ts`.
  - Statuses: no feature doc changes Status in this phase (*Visual standard* stays `InProgress`; the key-frame proposal's Status line is not touched). This phase file's Status mirrors the master plan; the master plan's status lines are the lead's.
- Tests: none.
- Acceptance: `pnpm --filter @visual-flow/story-core lint` (use-case checker) passes; every path named in the feature map exists; every link added resolves.
- Parallel: no

## Risks and edge cases

- **Parallel session.** The other session may change `GalleryPage.tsx`, `PatternView.tsx` or `key-frames.ts` in `dev` (frame areas work touches the gallery and key frames). Sync with `dev` before P3.4 and P3.5; keep their changes and apply only the section parts.
- **A new gallery group without a mapping** lands under *Patterns* without a warning on the page; `gallery-entries.test.ts` *gives every pattern a section by a rule* fails until the group is added to `GALLERY_GROUP_SECTIONS` or the pattern sets `section`.
- **A `pattern.json` with a bad `section`** fails the schema and the pattern disappears from the page into the problems list (as any schema error does today); the real-gallery test *has no pattern.json that cannot be read* catches it.
- **The same story in two places**: GAL-UC-01's v1 is listed in the gallery under *Storyboards from speech* (its pattern) and in the player and key frames under *Storyboards from scene descriptions* (`demo:c01-media-library`). Accepted (decision 1): the gallery lists patterns, key frames list versions.
- **Mixed meaning of the gallery's *Static-slide presets* in key frames**: with *Best stories only* off, the parked section now also holds 16 gallery files: the six G1 `.spec.md` versions (GAL-EMPH-01/b, GAL-FLOW-01/a and /b, GAL-LIST-01/b, GAL-STRUCT-01/a and /b) and the ten `v3-…` model drafts (GAL-BIZ-16, GAL-CIN-01, GAL-UC-03, -04, -06, -08, -09, -13, -15, -16). That is the intent of decision 2; if the author wants them in their pattern's section, `versionSection` becomes `patternSection(pattern).section` and one test changes.
- **Best marks on the new v1**: if the author marks GAL-UC-01 or -02 `v1` best, `bestSourceKeys` gives `demo:c01-media-library` / `demo:c02-departments-org` (both sources since P2) and `bestUseCaseVersions` gives `v1`, so the player's star shows on the row in section 5. No code change needed.
- **Stale `about` texts**: GAL-UC-04, -19, -20, -22 and -24 said "v1 is the story of the player today" but have no v1 (the author deleted those versions; commit 0b84878). P3.2 removes the claim (lead's addition).
- **`frame-marks.json`**: source keys do not change, so no mark is lost. Group values change from `Gallery / …` to `<section> / … (gallery)`; nothing stores them.

## Deviations from the master plan

1. **Steps split and renumbered.** The master plan's P3.1 is too large for one commit; it becomes P3.1 (one section list, `lib/sections.ts`), P3.2 (GAL-UC-01 and -02 v1), P3.3 (a section for every pattern: schema, rule, BIZ-16) and P3.4 (the gallery page). The master plan's P3.2 is P3.5, its P3.3 is P3.6. Scope is unchanged. The master plan's one-line steps should read:
   - P3.1 One list of the six sections (`lib/sections.ts`), read by `story-sections.ts` and `StoryNav`
   - P3.2 GAL-UC-01 and GAL-UC-02 get their v1 back (fixture version, `about` fixed)
   - P3.3 Every gallery pattern has a section: from its group, or its optional `section` (GAL-BIZ-16: scene descriptions)
   - P3.4 The gallery page lists by section, then group
   - P3.5 Key frames: the Section family, the same six for every source; Group kept as the second level
   - P3.6 Docs: story README, gallery README, pattern gallery plan and tracking, key frame proposal, feature map
2. **Key frames place gallery versions by version, not by pattern** (decision 2): a `.spec.md` or `v3-…` file version goes to *Static-slide presets*. The master plan says only "the same six for every source"; this is how the gallery sources get theirs. No best story changes section.

3. **Stale `about` claims removed** (lead's addition, P3.2): patterns that say "v1 is the story of the player today" without a `v1` version get "Mixed-mode drafts of the player's words."

None needs the author; no blocking question.

## Review

<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

Round 1 (opus): blocking 1 (table split in pattern-gallery master plan) and nits 2–4 fixed in P3.fix; nit 5 (status) fixed. Browser check (lead, port 3021): gallery by section with the planning board in section 5; key frames Section family and Group-by Section in the six-section order, 42 best frames by default, 936 with the switch off, no problems.
