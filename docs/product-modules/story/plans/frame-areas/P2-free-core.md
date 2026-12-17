# P2 — Free helpers into story-core, with v3 names

Master plan: [master-plan.md](./master-plan.md) · Status: in review

## Context

Free scenes ([ADR-007](../../../../technical-architecture/adr-007-free-pictures.md), mixed mode) are the answers in which a model writes every box. Their helpers (`arrange`, `build`, `fill`, `stagger`, panels, templates), the assembly of an answer into a `Project` and the checks that send faults back to the model live in `apps/story/src/lib/server/`, outside the engine. [ADR-008](../../../../technical-architecture/adr-008-frame-areas.md) (decision 6) puts them in story-core: spec v3 makes a free picture a picture without areas, and P3 builds the areas engine on `arrange` and the helpers. The concept's [terms](../../frame-areas/terms.md#names-reviewed) rename two helpers: `build` is `reveal`, `fill` is `slots`. Free answers v1 keep working: the old names are read as aliases.

This phase:

1. moves the engine logic (pure functions: answer fields to boxes, snapshots and timing; answer to project; checks that need only a project) to `packages/story-core/src/free/`, with its tests;
2. renames the two helpers, with the old names accepted where an answer is read;
3. switches the texts that models read, and the docs, to the new names.

It changes no behaviour: the *Growing boxes* demo projects (`apps/story/src/components/box-demos/*.project.json`) must come out byte for byte the same after each step. Stored gallery projects and runs are not rewritten.

Rules to follow: [root AGENTS.md](../../../../../AGENTS.md) (coding standards, testing, git), [packages/story-core/AGENTS.md](../../../../../packages/story-core/AGENTS.md) (framework-free, no Node APIs, no imports from `apps/` or the deck, everything public through `src/index.ts`, tests in `src/__tests__/*.test.ts` importing modules by relative path). Nothing from earlier phases is needed: P2 runs parallel to P0 and P1, on `feat/frame-areas-p2` in `../VisualStory-free-core`, based on `origin/dev`.

> The concept docs (`docs/product-modules/story/frame-areas/`) and ADR-008 are on the P0 branch. Until P0 is merged, the links above resolve only there.

## Design

### What moves and what stays, file by file

| App file today | Goes to | Why |
|---|---|---|
| `free-arrange.ts` | `story-core/src/free/arrange.ts` | Pure geometry: cells of a rectangle, element proportions. P3 places area contents with it |
| `free-build.ts` | `free/build.ts` (P2.1), renamed `free/reveal.ts` (P2.2) | Pure: reads the field, writes step pictures, splits beats |
| `free-moves.ts` | `free/moves.ts` | Pure: `fill`/`slots` boxes and timing, `stagger` timing |
| `free-templates.ts` | `free/templates.ts` | Pure JSON expansion of an answer |
| `free-panel.ts` | `free/panel.ts` | Pure: panels to plates or groups with attached children |
| `free-helpers.ts` | `free/helpers.ts` | Pure: `expandFreeScene`, the whole free scene to plain project parts |
| `free-story.ts`: `freeSegments`, `parseAnswer`, `assembleFreeProject`, `FreeAssembly` | `free/assemble.ts` | Pure: words to segments, a reply to a value, an answer to a validated `Project` |
| `free-story.ts`: `freePrompt`, `freeNote`, `reviseNote` | stays in `apps/story/src/lib/server/free-story.ts` | The message protocol of the model chat of `app/api/free-agent/` (guide file, retry and revise messages). Model calls stay in the app |
| `free-faults.ts`: `freeFaults`, `FreeSegment` | `free/faults.ts` | Checks that need only a project and the segments |
| `free-faults.ts`: `FreeAttemptReport` | `apps/story/src/lib/server/free-story.ts` | A record of one model attempt (seconds, characters): run log, not engine |
| `design-faults.ts` | `free/design-faults.ts` | Checks that need only a project |
| `mixed-story.ts`: the body of `freePart` (merge templates, expand, assemble, check) | `free/assemble.ts` as `assembleFreeScene` | One entry from a free scene to a checked project. P3.5 extends it for pictures with areas |
| `mixed-story.ts` (rest), `mixed-join.ts` | stay | The mixed answer (layouts and free scenes, segment ranges, joining scenes) is replaced by spec v3 in P6; moving it now would be wasted work |

After P2.1 the app files `free-arrange.ts`, `free-build.ts`, `free-moves.ts`, `free-templates.ts`, `free-panel.ts`, `free-helpers.ts`, `free-faults.ts` and `design-faults.ts` are deleted. `free-story.ts` stays with the prompt functions and `FreeAttemptReport`.

### Module layout in story-core

```
packages/story-core/src/free/
  arrange.ts        readArrange, cells, arranged; ARRANGE_LAYOUTS, ArrangeLayout, ArrangeSpec, KnownSizes
  build.ts          (P2.2: reveal.ts) readBuild/readReveal, waiting, stepId, splitBeats
  moves.ts          readHelpers, helperElements, withHelpers, helperTiming, readStagger, staggerTiming, placeholderId, grownFrom
  templates.ts      expandTemplates, TemplateResult
  panel.ts          expandPanels, Panels, PANEL_PAPERS, PANEL_PRESETS, LABEL_SIDES
  helpers.ts        expandFreeScene, withStatDecimals, ExpandedScene
  assemble.ts       freeSegments, parseAnswer, assembleFreeProject, assembleFreeScene; FreeAssembly, FreeSceneOptions, FreeSceneAssembly
  faults.ts         freeFaults, FreeSegment, MAX_FAULTS
  design-faults.ts  designFaults, DESIGN_LIMITS, seenElements
  aliases.ts        (P2.2) OLD_FIELD_NAMES, readRenamedField
```

Imports inside story-core are relative, never `@visual-flow/story-core`:

| Name used | Import from (relative to `src/free/`) |
|---|---|
| `Element`, `ElementState`, `Project`, `Snapshot` | `../types` |
| `Box` | `../verbs/arrange` |
| `naturalSize`, `withChildren`, `textWidth` | `../verbs/children` |
| `expandCards`, `ScriptElement` | `../verbs/cards` |
| `parseProject`, `ProjectValidationError` | `../load` |
| `splitSegments` | `../voice/narration` |
| `pictureIssues` | `../lint` |
| `describeMotionIssue`, `motionIssues`, `silences` | `../motion-lint` |
| `kindSpec` | `../kinds` |
| `resolveWorldStates` | `../nesting` |

**`Area` becomes `Box`.** The app files declare `interface Area { x; y; width; height }`. story-core already exports a different `Area` (`'full' | 'top' | …` in `verbs/common.ts`), and in v3 "area" means a named frame area. Every use of the local `Area` type becomes `Box` from `../verbs/arrange` (same shape), and the guard `isArea` becomes `isBox`. The answer field `"area"` of `arrange` and `fill`/`slots` keeps its name (stored answers use it).

### Public API (added to `src/index.ts`)

Only what the app uses. Everything else stays internal and is tested through relative imports.

```ts
export { assembleFreeProject, assembleFreeScene, freeSegments, parseAnswer } from './free/assemble';
export type { FreeAssembly, FreeSceneAssembly, FreeSceneOptions } from './free/assemble';
export { expandFreeScene } from './free/helpers';
export type { ExpandedScene } from './free/helpers';
export { freeFaults } from './free/faults';
export type { FreeSegment } from './free/faults';
export { DESIGN_LIMITS, designFaults } from './free/design-faults';
```

None of these names is exported by `index.ts` today (checked).

### New function `assembleFreeScene` (`free/assemble.ts`)

```ts
type Json = Record<string, unknown>;

export interface FreeSceneOptions {
  /** Templates known beyond the scene (the whole answer's); the scene's own `templates` win. */
  templates?: Readonly<Json>;
  /** The answer's tone colours, for `theme.palette`. */
  palette?: Readonly<Json>;
  /** The answer's own icons, for `assets.icons`. */
  icons?: Readonly<Json>;
}

export interface FreeSceneAssembly {
  project: Project | null;
  /** Empty: the scene is done. */
  faults: string[];
}

/** One free scene (elements, snapshots, beats, transitions, helpers) as a checked project of its own. */
export function assembleFreeScene(written: Json, segments: readonly FreeSegment[], id: string, options: FreeSceneOptions = {}): FreeSceneAssembly;
```

Body, exactly what `freePart` in `mixed-story.ts` does today:

1. `templates = { ...(options.templates ?? {}), ...(isRecord(written.templates) ? written.templates : {}) }`;
2. `const { scene, faults, choreographed = [] } = expandFreeScene({ ...written, templates })`; faults → `{ project: null, faults }`;
3. `piece = { elements: scene.elements, snapshots: scene.snapshots, scenes: [{ id: 'main', title: typeof scene.title === 'string' ? scene.title : 'Scene', beats: scene.beats }], transitions: scene.transitions ?? [], ...(options.palette ? { palette: options.palette } : {}), ...(options.icons ? { icons: options.icons } : {}) }`;
4. `assembleFreeProject(piece, segments, id)`; not ok → `{ project: null, faults: assembled.faults }`;
5. `{ project, faults: freeFaults(project, segments, new Set(choreographed)) }`.

`freePart` in `mixed-story.ts` becomes:

```ts
function freePart(written: Json, answer: Json, segments: readonly FreeSegment[], id: string): Pick<MixedPart, 'project' | 'faults'> {
  return assembleFreeScene(written, segments, id, {
    ...(isRecord(answer.templates) ? { templates: answer.templates } : {}),
    ...(isRecord(answer.palette) ? { palette: answer.palette } : {}),
    ...(isRecord(answer.icons) ? { icons: answer.icons } : {}),
  });
}
```

### v3 names and their aliases (P2.2)

| Field of a free snapshot | v3 name | Old name, still read | Type renames |
|---|---|---|---|
| A key snapshot whose elements come in step by step | `reveal` | `build` | `BuildSpec` → `RevealSpec`, `readBuild` → `readReveal`, `BUILD_ENTRANCES` → `REVEAL_ENTRANCES`, `ExpandedSnapshot.build` → `.reveal`, file `build.ts` → `reveal.ts` |
| Equal slots that fill up to a count | `slots` | `fill` | `FillSpec` → `SlotsSpec`, `readFill` → `readSlots`, `FILL_ENTRANCES` → `SLOT_ENTRANCES`, `FILL_ORDERS` → `SLOT_ORDERS`, `applyFill` → `applySlots`, `Helpers.fill` → `Helpers.slots`; the private function `slots()` in `moves.ts` → `slotBoxes()` (its name is taken) |

`stagger`, `arrange`, `templates` and panels keep their names (terms.md, *Names reviewed*).

**One read boundary.** `free/aliases.ts`:

```ts
/** v3 names of fields of a free snapshot, and the names free answers v1 used for them. */
export const OLD_FIELD_NAMES = { reveal: 'build', slots: 'fill' } as const;
export type RenamedField = keyof typeof OLD_FIELD_NAMES;
export type WrittenName = RenamedField | (typeof OLD_FIELD_NAMES)[RenamedField];

export interface FieldRead {
  value: unknown;
  /** The name the answer used: fault messages say it, so the model finds what it wrote. */
  written: WrittenName;
  faults: string[];
}

/** A renamed field of a snapshot, under its v3 name or its old one. */
export function readRenamedField(snapshot: Readonly<Record<string, unknown>>, field: RenamedField, where: string): FieldRead;
```

| The snapshot has | `value` | `written` | `faults` |
|---|---|---|---|
| neither | `undefined` | the v3 name | `[]` |
| the v3 name only | its value | the v3 name | `[]` |
| the old name only | the old field's value | the old name | `[]` |
| both | the v3 field's value | the v3 name | `` [`${where}: write "${field}" only; "${old}" is its old name.`] `` |

Callers:

- `expandSnapshot` (`helpers.ts`) reads `reveal` through it and passes `written` to `readReveal`; it strips all of `arrange`, `reveal`, `build`, `slots`, `fill`, `open`, `move` from the snapshot it writes.
- `readHelpers` (`moves.ts`) reads `slots` through it, so `helperElements` (which calls `readHelpers` on raw snapshots) sees old answers too.
- `readReveal(value, where, known, written: 'reveal' | 'build' = 'reveal')` and the slot entries start their faults with `${where}: ${written}`: an answer that writes `fill` gets `Snapshot "p1": fill: "aspect" must be…` as today, an answer that writes `slots` gets `Snapshot "p1": slots: "aspect" must be…`.

**Ids do not change.** Step pictures stay `<snapshot>--step-<n>`, the moves between them `<snapshot>--build-<n>`, placeholders `<name>--slot-<n>`. Frame marks, judge notes and the crossing filter in `faults.ts` (`/--step-\d+$/`) refer to them, and the same answer must compile to the same project before and after.

**Message texts that change** (in `reveal.ts`, `splitBeats`):

- `Snapshot "${id}" builds up, so exactly one beat may show it; ${n} do.` → `Snapshot "${id}" is revealed in steps, so exactly one beat may show it; ${n} do.`
- `Snapshot "${id}" builds up in ${k} steps, but its beat speaks …` → `Snapshot "${id}" is revealed in ${k} steps, but its beat speaks …` (rest unchanged).

Out of scope: a `reveal` written as spec v2's string (`"one by one"`), the arrangements `slots` and `stack` inside an area, and `reveal` in reading order of areas. P3 adds them.

## Steps

### [x] P2.1 Move the free helpers, assembly and checks into story-core
- Files:
  - `packages/story-core/src/free/arrange.ts` (create, `git mv` from `apps/story/src/lib/server/free-arrange.ts`): imports per the table in *Design*; `Area` → `Box`, `isArea` → `isBox`; nothing else changes.
  - `packages/story-core/src/free/build.ts` (create, `git mv` from `free-build.ts`): import `ElementState` from `../types`.
  - `packages/story-core/src/free/moves.ts` (create, `git mv` from `free-moves.ts`): imports `./arrange` and `../types`; `Area` → `Box`, `isArea` → `isBox`.
  - `packages/story-core/src/free/templates.ts` (create, `git mv` from `free-templates.ts`): no code change.
  - `packages/story-core/src/free/panel.ts` (create, `git mv` from `free-panel.ts`): import from `./arrange`; `Area` → `Box`.
  - `packages/story-core/src/free/helpers.ts` (create, `git mv` from `free-helpers.ts`): imports `./arrange`, `./panel`, `./build`, `./moves`, `./templates` and the story-core modules per the table; `Area` → `Box`.
  - `packages/story-core/src/free/faults.ts` (create, `git mv` from `free-faults.ts`): import `designFaults` from `./design-faults`; remove `FreeAttemptReport`; keep `FreeSegment`, `MAX_FAULTS`, `freeFaults`; in the doc comment of `motionFaults` write "a helper (`fill`, `stagger`)" instead of "(`open`, `move`, `fill`)" (`open` and `move` are gone).
  - `packages/story-core/src/free/design-faults.ts` (create, `git mv` from `design-faults.ts`): imports per the table.
  - `packages/story-core/src/free/assemble.ts` (create): `freeSegments`, `parseAnswer`, `assembleFreeProject`, `FreeAssembly` and the private `shapeFaults`, `KEYS`, `isRecord` from `free-story.ts`, unchanged; new `assembleFreeScene`, `FreeSceneOptions`, `FreeSceneAssembly` as in *Design*. Imports `FreeSegment` and `freeFaults` from `./faults`, `expandFreeScene` from `./helpers`.
  - `packages/story-core/src/index.ts` (change): the export block of *Design*, after the `drawing` exports, under the comment `// Free scenes: helpers of a free answer, its assembly into a project, its checks (free/)`.
  - `apps/story/src/lib/server/free-story.ts` (change): keeps only `freePrompt`, `freeNote`, `reviseNote`, and `FreeAttemptReport` (moved here from `free-faults.ts`, unchanged); `import type { FreeSegment } from '@visual-flow/story-core'`; no re-exports.
  - `apps/story/src/lib/server/mixed-story.ts` (change): import `assembleFreeScene` and `type FreeSegment` from `@visual-flow/story-core`; `freePart` as in *Design*; drop the imports of `./free-story`, `./free-faults`, `./free-helpers`.
  - `apps/story/src/app/api/free-agent/route.ts` (change): `assembleFreeProject, freeFaults, freeSegments, parseAnswer, type FreeSegment` from `@visual-flow/story-core` (merge into the existing story-core import); `freeNote, freePrompt, reviseNote, type FreeAttemptReport` from `@/lib/server/free-story`.
  - `apps/story/src/app/api/mixed-agent/route.ts` (change): `parseAnswer, type FreeSegment` from `@visual-flow/story-core`.
  - `apps/story/src/lib/__tests__/invented-project.ts` (change): `assembleFreeProject, freeSegments` from `@visual-flow/story-core`.
  - Delete from `apps/story/src/lib/server/`: `free-arrange.ts`, `free-build.ts`, `free-moves.ts`, `free-templates.ts`, `free-panel.ts`, `free-helpers.ts`, `free-faults.ts`, `design-faults.ts` (covered by the `git mv` above).
- Tests:
  - Move with `git mv` into `packages/story-core/src/__tests__/` and switch every import to relative modules (`../free/…`, `../timeline` for `frameAt`, `../nesting` for `resolveWorldStates`, `../types` for types). Keep every `it` title and assertion unless this list says otherwise.
    - `free-helpers.test.ts` (from the app's `free-helpers.test.ts`). The cases *builds a key snapshot up in one step per segment…* and *names the card, not its icon…* used `assembleMixedProject`; call `assembleFreeScene(scene(...), segments, 'build')` and `assembleFreeScene(answer.scenes[0], one, 'cards')` instead. Ids lose the `m1-` prefix the join added: beats map to `['p1--step-1', 'p1--step-2', 'p1']` without `.replace`, states are read as `first.plan`, `first.launch`, `story.snapshots[2].states.plan`. `assembleFreeScene` returns `{ project, faults }`, the same field names the tests read from the mixed assembly; `story` is `result.project?.story`.
    - `free-moves.test.ts` (from the app's `free-moves.test.ts`): imports only.
    - `free-panel.test.ts` (from the app's `free-panel.test.ts`). *assembles into a project whose pictures pass the checks*: `assembleFreeScene(scene(plans, {}, { arrange }), [{ id: 's1', text: 'Three plans, from free to business.' }], 'plans').faults` is `[]`.
    - `free-templates.test.ts`: imports only.
    - `free-design-faults.test.ts` (from the app's `design-faults.test.ts`): imports only.
    - `free-assemble.test.ts` (create): the cases of the app's `free-story.test.ts` except *puts the guide, the segments and the note into one message* (that one stays in the app): *numbers the segments from s1*, both `assembleFreeProject` cases, the five `freeFaults` cases. New `describe('assembleFreeScene')` cases:
      1. uses a template from `options.templates`, and the scene's own template of the same name wins over it (element text shows the scene's version);
      2. returns the expansion faults and no project when an `arrange` names an unknown id (`project` null, a fault contains `do not exist`);
      3. returns the assembly faults when the scene is not a valid project (one beat whose `snapshotId` is `p9`, a snapshot that does not exist): `project` is null and `faults` is not empty;
      4. puts `options.palette` (`{ primary: '#2563eb' }`) into `project.theme.palette` and `options.icons` (`{ shelf: { viewBox: '0 0 24 24', paths: ['M3 6h18', 'M3 12h18'], strokeWidth: 2 } }`) into `project.assets.icons`;
      5. takes the scene's title for its one scene, `'Scene'` when it has none (`project.story.scenes.main.title`).
  - `apps/story/src/lib/server/__tests__/free-story.test.ts` (change): keep *puts the guide, the segments and the note into one message* (segments from `freeSegments` of `@visual-flow/story-core`); add *freeNote asks for the whole corrected JSON* (starts with `## Faults of your last answer`, ends with `nothing else.`) and *reviseNote names the designer's notes* (starts with `## A designer looked at the pictures of your story`, contains the notes trimmed).
  - Unchanged and must pass: `apps/story/src/lib/server/__tests__/mixed-story.test.ts`, `box-demos.test.ts` (the demo projects equal the committed files), `apps/story/src/app/api/free-agent/__tests__/`, `apps/story/src/app/api/mixed-agent/__tests__/`, every test that imports `invented-project.ts`.
- Docs: none in this step (P2.3).
- Acceptance:
  - `pnpm --filter @visual-flow/story-core typecheck` and `test` pass; `pnpm --filter @visual-flow/story typecheck`, `lint` and `test` pass; then `pnpm check` passes.
  - Every `it` title of the six moved app test files appears once in story-core or in the app's remaining `free-story.test.ts` (53 cases before, 53 + 5 new + 2 new after).
  - `pnpm --silent --filter @visual-flow/story exec tsx scripts/box-demos.ts` prints the same lines as before the step, and `git status apps/story/src/components/box-demos/` shows no change.
  - `grep -rnE "free-(arrange|build|moves|templates|panel|helpers|faults)|lib/server/design-faults" apps packages --include=*.ts --include=*.tsx` finds nothing outside `node_modules`.
  - `grep -rnE "from '(@visual-flow|@/)|apps/|node:" packages/story-core/src/free` finds nothing.
  - No file in `packages/story-core/src/free/` is over 400 lines.
  - Commit: `refactor(story): free-scene helpers in story-core (FA P2.1)`.
- Parallel: no

### [x] P2.2 v3 names `reveal` and `slots`, the old names accepted
- Files:
  - `packages/story-core/src/free/aliases.ts` (create): `OLD_FIELD_NAMES`, `RenamedField`, `WrittenName`, `FieldRead`, `readRenamedField` as in *Design*.
  - `packages/story-core/src/free/reveal.ts` (`git mv` from `free/build.ts`, change): the type renames of *Design*; `readReveal(value, where, known, written = 'reveal')` returns `{ reveal: RevealSpec | null; faults: string[] }` and starts its faults with `${where}: ${written}`; the two `splitBeats` messages as in *Design*; the move ids stay `${snapshotId}--build-${n}` with a one-line comment that ids are kept so the same answer compiles to the same project; doc comments say `reveal` (was `build`).
  - `packages/story-core/src/free/moves.ts` (change): the type renames of *Design*; `readHelpers` reads `slots` through `readRenamedField`, pushes its faults, and builds each entry's `at` as `` `${where}: ${read.written}${list.length > 1 ? ` ${index + 1}` : ''}` ``; the `name` fallback is `items[0] ?? 'slots'`; the faults for `open` and `move` stay; the header comment names `slots` (was `fill`).
  - `packages/story-core/src/free/helpers.ts` (change): `expandSnapshot` reads `reveal` through `readRenamedField` and calls `readReveal(read.value, where, known, read.written)`, adding `read.faults`; it strips `reveal`, `build`, `slots`, `fill` (and, as today, `arrange`, `open`, `move`); `ExpandedSnapshot.reveal`; `hasHelpers` reads `helpers.slots`; comments say `reveal` and `slots`.
  - `packages/story-core/src/free/faults.ts` (change): the comment of `motionFaults` names `slots` and `stagger`.
  - `apps/story/src/lib/server/mixed-story.ts` (change): the comment of `freePart` names `reveal`.
  - `apps/story/src/lib/server/box-demos.ts` (change): the snapshot field `fill:` of the demos `boxes-fill` and `boxes-fill-bare` becomes `slots:`; the functions `fill()` and `fillBare()` become `slots()` and `slotsBare()`; comments say `slots`. Do not touch `look: { fill: … }` or element ids such as `build`.
- Tests:
  - `packages/story-core/src/__tests__/free-aliases.test.ts` (create):
    1. `readRenamedField`: the four rows of the table in *Design*, for both fields (`reveal`/`build`, `slots`/`fill`), with the exact fault text `Snapshot "p1": write "reveal" only; "build" is its old name.` and `Snapshot "p1": write "slots" only; "fill" is its old name.`;
    2. `expandFreeScene` with `build: { steps: [...], reflow: true }` gives a result deep-equal to the same scene with `reveal: …` (scene, faults, choreographed);
    3. `expandFreeScene` with `fill: { ids, capacity: 6, count: 3, columns: 3, area }` in two pictures gives a result deep-equal to the same scene with `slots: …`;
    4. a fault names the field as written: `build: { steps: ['plan'] }` → a fault `Snapshot "p1": build needs at least two steps.`; `reveal: { steps: ['plan'] }` → `Snapshot "p1": reveal needs at least two steps.`;
    5. `slots: { ids: ['a'], area, aspect: 0 }` → `Snapshot "p1": slots: "aspect" must be a number from 0.1 to 20 (width ÷ height of a slot) or "cell".`;
    6. a snapshot with both `build` and `reveal` returns the double-name fault from `expandFreeScene`;
    7. no expanded snapshot keeps a key `reveal`, `build`, `slots` or `fill`;
    8. the ids stay: a revealed snapshot `p1` in three steps gives snapshots `p1--step-1`, `p1--step-2`, `p1` and moves `p1--build-1`, `p1--build-2`.
  - `free-helpers.test.ts` (change): the cases that use `build` write `reveal` (the alias is tested in `free-aliases.test.ts`); the regex `/2 steps, but its beat speaks 3 segment/` still matches.
  - `free-moves.test.ts` (change): the `describe('fill')` cases write `slots` and the describe is named `slots`; the case *names what is wrong* expects `slots:` prefixes. One case keeps `fill` on purpose: copy *names what is wrong* as *still reads fill, its old name, and names it in faults* with the old expectations (`Snapshot "p1": fill: "aspect" must…`).
  - `apps/story/src/lib/server/__tests__/box-demos.test.ts`: unchanged and passes (the demos now write `slots` and compile to the same files).
- Docs: none in this step (P2.3).
- Acceptance:
  - `pnpm --filter @visual-flow/story-core test` and `typecheck` pass; `pnpm --filter @visual-flow/story test` passes; `pnpm check` passes.
  - `pnpm --silent --filter @visual-flow/story exec tsx scripts/box-demos.ts` runs and `git status apps/story/src/components/box-demos/` shows no change.
  - `grep -rnE "\bFillSpec|readFill|BuildSpec|readBuild|BUILD_ENTRANCES|FILL_ENTRANCES|free/build" packages apps --include=*.ts` finds nothing outside `node_modules`.
  - Commit: `feat(story): free helpers named reveal and slots, old names read (FA P2.2)`.
- Parallel: no

### [x] P2.3 Guides and docs name `reveal` and `slots`
- Files:
  - `apps/story/mixed/l0/core.md` (change), the model's guide of free scenes:
    - section *Move helpers: `fill`, `stagger`* → *Move helpers: `slots`, `stagger`*; in its first paragraph "A snapshot may name `fill`" → "A snapshot may name `slots`"; table row `fill` → `slots`; the JSON example starts `"slots": {`; the bullet `` - `fill`: `ids` in the order they fill; …`` → `` - `slots`: `ids` in the order they fill; …`` (rest unchanged);
    - section *`build`: one picture that builds up while it is spoken* → *`reveal`: one picture whose parts come in while it is spoken*; "and add `"build"`:" → "and add `"reveal"`:"; JSON example `"reveal": { "steps": …`; "Exactly one beat shows a built snapshot." → "Exactly one beat shows a revealed snapshot.";
    - *Panels*: "a `build` step may name a child" → "a `reveal` step may name a child"; "use those ids to light, dim or build them" → "… light, dim or reveal them";
    - *Templates*: "to light, build or join like any other" → "to light, reveal or join like any other";
    - *What makes it good*: "(`build`, `timing`, or `draw`)" → "(`reveal`, `timing`, or `draw`)".
    - Plain English "build" ("better built yourself", "build your own panel") and the look field `fill`, `"fit": "fill"` stay.
  - `apps/story/mixed/l0/parts/pace/lively.md` (change): "`build`, or `timing` windows" → "`reveal`, or `timing` windows".
  - `docs/product-modules/story/plans/mixed-mode/prompts/mixed-l0.md` (change): it is the composed default guide with a 2-line header comment. Regenerate it: keep lines 1 and 2 as they are, then the output of `loadMixedGuide('l0')` (for example `cd apps/story && npx tsx -e "import('./src/lib/server/mixed-guide.ts').then(async (m) => process.stdout.write(await m.loadMixedGuide('l0')))"`). Before this step the file equals header + composed guide exactly (checked 2026-12-17).
  - `apps/story/gallery/free-scene-guide.md`: no change. It names neither helper (checked 2026-12-17); its "fill" is the SVG attribute and its "build it up" plain English.
  - `apps/story/scripts/mixed-run.ts` (change): in `HELPER_QUESTION`, "the move helpers `fill`, `open` and `move`;" → "the helpers `reveal`, `slots` and `stagger`;" (the guide no longer offers `open` and `move`).
  - `apps/story/src/lib/server/mixed-guide.ts` (change): the header comment "two helpers (`arrange`, `build`)" → "helpers (`arrange`, `reveal`, `slots`, `stagger`)".
  - `AGENTS.md` (change), Feature map:
    - row *Story engine*, code entry points: add `free/` (free scenes: helpers, assembly, checks) to the list of `packages/story-core/src/`;
    - row *Story visual standard*: "`lib/server/free-story.ts`, `free-faults.ts`, `app/api/free-agent/`" → "`lib/server/free-story.ts` (prompt, retry and revise notes), checks in `packages/story-core/src/free/faults.ts`, `app/api/free-agent/`"; "design checks fed back to the model: `lib/server/design-faults.ts`" → "design checks fed back to the model: `packages/story-core/src/free/design-faults.ts`"; tests: "`lib/server/__tests__/design-faults.test.ts`" → "`packages/story-core/src/__tests__/free-design-faults.test.ts`, `free-assemble.test.ts`";
    - row *Story mixed mode and key-frame gallery*: replace "helpers of a free scene: `free-helpers.ts` (… `free-templates.ts`)" with "helpers of a free scene, in the engine: `packages/story-core/src/free/` (`helpers.ts`: `expandFreeScene`, inline cards; panels and their presets: `panel.ts`; `arrange`: `arrange.ts`; `reveal` (was `build`): `reveal.ts`; the move helpers `slots` (was `fill`; snapshot) and `stagger` (transition): `moves.ts`; old field names: `aliases.ts`; templates the model defines: `templates.ts`; a free scene or answer as a project: `assemble.ts`)"; tests: replace "`free-helpers.test.ts`, `free-panel.test.ts`, `free-moves.test.ts`, `free-templates.test.ts`" with "`packages/story-core/src/__tests__/free-*.test.ts`" (keep `mixed-story.test.ts`, `mixed-guide.test.ts` and the rest in `apps/story/src/lib/server/__tests__/`).
  - `packages/story-core/AGENTS.md` (change): a new row in *What lives here*, just before the `fixtures/` row: `free/` | Free scenes, pictures whose boxes the model writes (ADR-007; in spec v3 a picture without areas, ADR-008): the helpers of a free answer turned into boxes, snapshots and timing (`helpers.ts`: `expandFreeScene`; `arrange.ts`, `reveal.ts`, `moves.ts` with `slots` and `stagger`, `panel.ts`, `templates.ts`; `aliases.ts`: the old field names `build` and `fill`, still read), a free scene or answer as a project (`assemble.ts`: `assembleFreeScene`, `assembleFreeProject`, `freeSegments`, `parseAnswer`) and its checks (`faults.ts`: `freeFaults`; `design-faults.ts`: `designFaults`). Model calls, guides and prompts stay in `apps/story` | `story/frame-areas/terms.md`, `technical-architecture/adr-007-free-pictures.md`.
  - `docs/product-modules/story/roadmap.md` (change), section *Free-scene helpers, later*: "(`fill`, `stagger`; …)" → "(`slots`, was `fill`; `stagger`; …)".
  - `docs/product-modules/story/frame-areas/migration.md`: only if the branch has it (P0 merged and `origin/dev` merged in): in the row *Free answer v1*, "(`apps/story/src/lib/server/free-*.ts`)" → "(`packages/story-core/src/free/`)" and "The helpers move into story-core" → "The helpers are in story-core (P2)". Otherwise skip it and say so in the PR body.
  - Plan records under `docs/product-modules/story/plans/mixed-mode/` other than `prompts/mixed-l0.md` stay as written (they record what was done then).
- Tests:
  - `apps/story/src/lib/server/__tests__/mixed-guide.test.ts` (change): new case *names the helpers by their v3 names*: `loadMixedGuide('l0')` contains `"reveal": {` and `"slots": {`, and contains neither `"build": {` nor `"fill": { "ids"` nor ``### `build` ``.
- Docs: the files above.
- Acceptance:
  - `pnpm check` passes.
  - These find nothing (Git Bash, from the repository root):

    ```bash
    grep -rnE '"build"|`build`|"fill": \{ "ids"|helpers: `fill`' apps/story/mixed
    diff <(tail -n +3 docs/product-modules/story/plans/mixed-mode/prompts/mixed-l0.md) \
         <(cd apps/story && npx tsx -e "import('./src/lib/server/mixed-guide.ts').then(async (m) => process.stdout.write(await m.loadMixedGuide('l0')))")
    ```
  - By hand: read the two changed guide sections once as a model would: every field name in the prose matches its JSON example.
  - Commit: `docs(story): guides name the free helpers reveal and slots (FA P2.3)`.
- Parallel: yes (with P2.2: disjoint files; both after P2.1)

## Risks and edge cases

- **Behaviour drift in the move.** The *Growing boxes* demos are the end-to-end check: their projects must stay byte for byte. `box-demos.test.ts` compares them; the script run plus `git status` confirms the files.
- **Name clash.** story-core exports an `Area` already (`verbs/common.ts`); the free `Area` becomes `Box`. A missed rename fails typecheck, not silently.
- **`types: []` in story-core.** Moved code and tests must not use Node or DOM globals. None do today; the grep in P2.1 checks imports.
- **Double field names.** An answer with both `fill` and `slots` (or `build` and `reveal`) gets one fault and fails; it is not merged silently.
- **The answer field `area`** of `arrange` and `slots` is a rectangle in world units, while v3 "area" is a named frame area. P2 keeps the field (stored answers). The spec v3 guide (P6) must tell the two apart or rename the field with an alias; P3 should decide when it places arrangements in areas.
- **Concurrent edits.** P0 edits `docs/product-modules/story/roadmap.md` and `AGENTS.md` too; sync with `origin/dev` before the PR and resolve by keeping both changes.

## Deviations from the master plan

1. **The assembly and the checks move too.** The master plan's P2.1 names `arrange`, `build`, `fill`, `stagger`, templates and the panel helpers. This file also moves the assembly (`freeSegments`, `parseAnswer`, `assembleFreeProject`) and the checks (`freeFaults`, `designFaults`): they need only a project, and P3.5 ("free assembly accepts pictures with areas; checks per area") extends them in story-core. The lead's brief for this phase asked for it.
2. **A new engine entry `assembleFreeScene`.** The scene-to-project part of `freePart` in `mixed-story.ts` moves to story-core. `mixed-story.ts` and `mixed-join.ts` themselves stay in the app until spec v3 replaces the mixed answer (P6).
3. **`free-story.ts` is split.** Its prompt functions and `FreeAttemptReport` stay in the app (model chat and run log).
4. **Hand-written answers and one model question change too.** P2.2 switches `box-demos.ts` to `slots`. P2.3 updates `HELPER_QUESTION` in `mixed-run.ts`, which still asked about the removed helpers `open` and `move`.
5. **The concept docs are not on this branch.** `frame-areas/migration.md` is updated only if P0 is merged first (P2.3).

## Review
<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

**Round 1.** Findings 1-10 of the review, and the lead's decisions on them, fixed in `fix(story): review fixes for the free helpers in story-core (FA P2.fix)`:

- 1 (blocking): a v3 field (`reveal`, `slots`) whose value is not an object counts as not written (no fault; the old name is read as before). Before P2 a stray key of that name was dropped silently, and P2 changes no behaviour. `build: null` and a bad `fill` keep their faults.
- 2: the key-frame inspector (`frame-motion.ts`, `frame-origins.ts`, `FrameInspector.tsx`) reads `reveal` then `build` through `readRenamedField` (exported from story-core); the line is labelled `reveal:`.
- Nits: `Extract` type of `written` in `reveal.ts`; `open` dropped from the `choreographed` comment; root `AGENTS.md` test paths reordered; blank line and weak assertion in `free-assemble.test.ts`; `fill` renamed `spec` in `moves.ts`.
- 10: `frame-areas/migration.md` skipped because P0 is not merged; noted for the PR body.
