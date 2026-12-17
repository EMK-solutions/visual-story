# P1 — Map region rename

Master plan: [master-plan.md](./master-plan.md) · Status: todo

## Context

The map element kind `region` (a country, canton or state; a child of a `map` element; `SlotContent` in `packages/story-core/src/types.ts`) becomes `map-region`. "Region" is too general a word to belong to maps: frame areas (ADR-008) need plain words for parts of the view, and a model or a person reading `region` in a story must not take it for one. The decision is in the P0 terms, section *Names reviewed*, row `region (map element kind)`: renamed `map-region`, stored stories and scripts with `region` still load.

Survey (base `c800f18`, `origin/dev`):

- No stored data in the repository writes the kind. No `.json` file (projects, scripts, gallery, mixed, use-cases, `test-runs` of the main checkout) contains `"kind": "region"`. Scripts write a map inline (`{ "kind": "map", "regions": [...] }`), and `verbs/map-elements.ts` makes the region elements. So reading `region` on load is a safety net for projects saved outside the repository and for scripts written by hand with explicit elements (some tests do that).
- The kind appears as the string literal `'region'` in 32 source files of story-core, 14 of `apps/story`, 2 of `apps/web`, and in 18 test files. Changing the `SlotContent` member makes every comparison `content.kind === 'region'` a type error, so the literal must change everywhere in the same commit as the type (P1.1).
- `packages/story-core/scripts/use-cases/sources.ts` (`parseKinds`) reads the kinds from `types.ts`, and the story-core `lint` (`check-use-cases.ts`) refuses an unknown kind in the *Elements* field of a use case. `docs/product-modules/story/use-cases/maps.md` lists `region` in 14 such fields, so it changes in P1.1 too.
- Every way into the engine goes through one Zod union, `slotContent` in `validate.ts`: `validateProject`, `parseProject` and `loadProject` (`load.ts`) through `projectSchema`; `parseScript` and `compileScript` (`verbs/script.ts`) through `elementSchema` inside `storyScriptSchema`. `agentScriptSchema` has its own element union without maps and is not touched.

Rules: [AGENTS.md](../../../../../AGENTS.md) (coding standards, testing, Git), [packages/story-core/AGENTS.md](../../../../../packages/story-core/AGENTS.md), [apps/web/src/components/AGENTS.md](../../../../../apps/web/src/components/AGENTS.md) for the dev page. Earlier phases: none (P1 runs parallel to P0 and P2 and needs nothing from them).

## Design

### What is renamed and what is not

| Renamed | Kept, and why |
|---|---|
| The kind literal `'region'` → `'map-region'`, in `SlotContent`, `KIND_REGISTRY`, the Zod union and every comparison | The content field `region: "<map id>/<code>"`. It is the reference into the map data (`getRegion`, `splitRegionRef`), not the kind, and inside a `map-region` element it reads without doubt. Renaming it would need a second legacy rule in the loader, touch about 40 uses of `content.region`, and part it from the inline map's `regions` and from the verb fields that name a region element (`open.region`, `decompose`, `swap`) |
| `RegionFlag` → `MapRegionFlag` (`types.ts`, exported) | Verb and script fields: `regions` on an inline map, `region` on `open`, the `zoom` into a region. They are authoring words of the script format, and spec v2 (frozen) and the guides use them |
| `RegionFace` → `MapRegionFace`, `RegionFaceProps` → `MapRegionFaceProps`, `CloseRegion` → `CloseMapRegion`; file `RegionFace.tsx` → `MapRegionFace.tsx` | Map-data names in `maps/` and the map verbs: `MapRegion` (the record of a region in a map index, `maps/types.ts`; it already exists and must not clash), `getRegion`, `splitRegionRef`, `regionPaint`, `RegionPaint`, `regionInk`, `RegionInk`, `regionFill`, `regionBox`, `regionLayout`, `regionNameFit`, `regionsAlone`, `withRegionsBack`, `isRegionInPlace`, `zoomRegion`, `RegionZoomFields`, `RegionNumbersQuery`, `InlineMapRegion`, `regionInCorner`; `packages/story-maps` entirely. In map code "region" means a region of the map |
| `TiltedRegionFace` → `TiltedMapRegionFace`; file `tilt/TiltedRegionFace.tsx` → `tilt/TiltedMapRegionFace.tsx` | `TiltedRegionOnMap`, `RaisedRegions` (in `tilt/`, map code); the DOM attribute `data-region` |
| `withRegionsReady` → `withMapRegionsReady`, `withRegionsReadyFor` → `withMapRegionsReadyFor` (`verbs/builder.ts`, the general draft builder) | Local variables and parameters named `region`/`regions`: they sit next to map code and read as "the region of a map" |
| `hasCornerRegion` → `hasCornerMapRegion` (`verbs/free-space.ts`, not map code) | File names of map verbs and tests (`zoom-region.ts`, `region-numbers.ts`, `raise-regions.ts`, `maps-regions.test.ts`): renaming them churns the docs and the feature map for no reader |
| In `verbs/highlight.ts`: local `interface Region` → `MapRegionElement`, `isRegion` → `isMapRegion` (a type guard on the kind) | Error and validation messages that say "region" in words ("a region must be the child of a map"): they read right, and tests assert on them. Messages that print `content.kind` print `map-region` by themselves |
| | Spec v2 frame regions: `verbs/place-regions.ts`, `regionAreas`, `spec-cast-types.ts` (`Region = Spot['region']`), `spec-fit.ts` (`region: 'title' \| 'main' \| ...`), `travel.ts` (`nextRegion`, a camera window). Not the map kind; spec v2 is frozen |

### Old kind on load

In `packages/story-core/src/kinds.ts` (new exports, not exported from `index.ts`):

```ts
/** Kinds that were renamed: the old name, still read in stored stories and scripts, and the kind it is now. */
export const RENAMED_KINDS: ReadonlyMap<string, ContentKind> = new Map([['region', 'map-region']]);

/**
 * Element content with a renamed kind under its current name, as a new object; anything else
 * as it came. The schema runs it before it checks the kind.
 */
export function withCurrentKind(content: unknown): unknown;
```

Behaviour of `withCurrentKind`: for a plain object (not `null`, not an array) whose `kind` is a string found in `RENAMED_KINDS` (use `Map.get`, so `"toString"` or `"constructor"` never match), return `{ ...content, kind: <current> }`; for everything else return the same value (same reference). It never mutates its input.

In `packages/story-core/src/validate.ts`:

```ts
const slotContent = z.preprocess(withCurrentKind, z.discriminatedUnion('kind', [ /* the members as today, with 'map-region' */ ]));
```

`slotContent` is used only as `elementSchema.content`; `z.preprocess` (Zod 4) keeps the output type, so `validateProject`, `parseProject`, `loadProject`, `parseScript` and `compileScript` all return `map-region`. `migrateProject` and `SCHEMA_VERSION` do not change: the rename is read, not migrated, and stored documents are not rewritten.

### Types

`types.ts`, the member of `SlotContent`:

```ts
  | {
      /** One region of a map (a country, a canton, a state), a child of the `map` element. Its labels are its `text` children. Stored stories may still say `region`: it is read as `map-region` (`RENAMED_KINDS`). */
      kind: 'map-region';
      /** `<map id>/<code>`, split at the last `/`: `western-europe/CH`. */
      region: string;
      // other fields unchanged; `flag?: MapRegionFlag`
    }
```

`export type MapRegionFlag = true | 'close';` replaces `RegionFlag` (P1.2). `ContentOf<'region'>` becomes `ContentOf<'map-region'>` wherever it appears.

## Steps

### [x] P1.1 The kind `map-region` in types, registry, schema and every comparison; `region` read on load

- Files:
  - `packages/story-core/src/types.ts` (change): the `SlotContent` member `kind: 'map-region'` with the doc comment of the Design; comments that name the kind (the `map` member's "its `region` children", and the `ElementState` comments on `highlight`, `raise`, `closeUp`, lines about 188, 435, 447, 449) say `map-region`. `RegionFlag` stays named as it is in this step.
  - `packages/story-core/src/kinds.ts` (change): registry key `region:` → `'map-region':`; add `RENAMED_KINDS` and `withCurrentKind` as in the Design.
  - `packages/story-core/src/validate.ts` (change): import `withCurrentKind` from `./kinds`; wrap the union in `z.preprocess(withCurrentKind, ...)`; the member `z.literal('region')` → `z.literal('map-region')`.
  - The literal sweep: in each file below, every string literal `'region'` (or `"region"`) that stands for the element kind becomes `'map-region'`, including `ContentOf<'region'>`, `case 'region':`, `kind === 'region'`, `kind !== 'region'`, kind lists such as `NOT_LEAD_KINDS` and `MAP_KINDS`, and `'region' as const`. Nothing else in these files changes.
    - `packages/story-core/src/`: `frame-labels.ts`, `lint.ts`, `name-advice.ts`, `nesting.ts`, `validate-maps.ts`, `maps/label-ink.ts`, `maps/paint.ts`, `maps/project-maps.ts`, `maps/raise.ts`, `maps/tilt.ts`, `voice/arrivals.ts`, `verbs/back.ts`, `verbs/children.ts`, `verbs/decompose.ts`, `verbs/free-space.ts`, `verbs/highlight.ts`, `verbs/map-corner.ts`, `verbs/map-elements.ts`, `verbs/map-layout.ts`, `verbs/map-look.ts`, `verbs/map-return.ts`, `verbs/map-sizes.ts`, `verbs/open-map.ts`, `verbs/place-plan.ts`, `verbs/place-size.ts`, `verbs/swap.ts`, `verbs/tilt-map.ts`, `verbs/variety-items.ts`, `verbs/zoom-region.ts`.
    - `apps/story/`: `hyperframes/seek.ts`, `src/components/label-color.ts`, `map-layer.ts`, `map-view.ts`, `MapFace.tsx`, `marker-ink.ts`, `photos.ts`, `RegionFace.tsx`, `SlotFace.tsx`, `Stage.tsx`, `tilt/TiltedMapFace.tsx`, `tilt/TiltedRegionFace.tsx`.
    - `apps/web/src/components/dev/story-structure.ts` (`case 'map-region':`).
    - Tests and helpers: `packages/story-core/src/__tests__/` `acceptance/maps-angled.test.ts`, `acceptance/maps-helpers.ts`, `acceptance/maps-legend.test.ts`, `acceptance/maps-regions.test.ts`, `acceptance/maps-world.test.ts`, `map-chains.test.ts`, `map-elements.test.ts`, `map-helpers.ts`, `map-layout.test.ts`, `map-look.test.ts`, `map-photo.test.ts`, `timeline-nesting.test.ts`, `validate-maps.test.ts`, `verbs-highlight.test.ts`, `verbs-raise.test.ts`, `verbs-tilt.test.ts`; `apps/story/src/components/__tests__/map-layer.test.ts` (the kinds list `['map-region', 'marker', 'text']` and the comparisons), `map-stage.test.ts`; `apps/web/src/components/dev/__tests__/story-structure.test.ts`.
    - Messages that print the kind: `packages/story-core/src/__tests__/legend.test.ts` (about line 137) expects `'"europe-fr" is a map-region, not a legend'`; `zoom-region.test.ts` (about line 322) expects `/"europe-fr" is a map-region; only numbers/`. Any other assertion that fails only because a message prints the kind changes `region` to `map-region` in that printed kind, nothing else.
    - Do NOT change: `verbs/spec-cast-types.ts` (`Spot['region']`, spec v2), `verbs/place-regions.ts`, `verbs/spec-fit.ts`, `apps/story/src/components/__tests__/tilted-stage.test.ts` (`data-region` is a DOM attribute), any `content.region` field access, any `regions` field.
  - `docs/product-modules/story/use-cases/maps.md` (change): in every `| Elements |` row, `` `region` `` → `` `map-region` `` (14 rows). Needed in this commit: the story-core `lint` reads the kinds from `types.ts`.
  - `packages/story-core/src/__tests__/map-region-kind.test.ts` (create). Imports: `loadProject`, `parseProject` from `../load`; `validateProject` from `../validate`; `RENAMED_KINDS`, `KIND_REGISTRY`, `withCurrentKind` from `../kinds`; `mapElements` from `../verbs/map-elements`; `light`, `mapStory` from `./map-helpers`; `compile` from `./place-helpers`; type `ScriptElement` from `../verbs/cards`.
- Tests: `packages/story-core/src/__tests__/map-region-kind.test.ts`:
  - `withCurrentKind`: `{ kind: 'region', region: 'western-europe/CH', value: 3 }` → `{ kind: 'map-region', region: 'western-europe/CH', value: 3 }`, and the input object still has `kind: 'region'` (not mutated).
  - `withCurrentKind` returns the same reference for `{ kind: 'map-region', region: 'western-europe/CH' }`, `{ kind: 'text', text: 'A' }`, `{}`, `{ kind: 'toString' }`, `{ kind: 'constructor' }`, `{ kind: 3 }`; and returns `null`, `'region'`, `['region']` and `undefined` unchanged.
  - `RENAMED_KINDS.get('region')` is `'map-region'`, and every value of `RENAMED_KINDS` is a key of `KIND_REGISTRY` while no key of `RENAMED_KINDS` is.
  - An old project loads: compile `mapStory([light('europe-fr')])` (from `./map-helpers`); make `old` = the project through `JSON.parse(JSON.stringify(...))` with every element whose `content.kind` is `'map-region'` given `kind: 'region'`; `loadProject(JSON.stringify(old))` deep-equals the compiled project, and `parseProject(old)` too; `validateProject(old)` is `ok` and its project has no element of kind `'region'`.
  - An old script compiles: as in the test *highlight in a script* of `verbs-highlight.test.ts`, take `[map, region]` from `mapElements({ id: 'm', content: { kind: 'map', map: 'western-europe', regions: ['CH'] } })`, replace the region's content by `{ kind: 'region', region: 'western-europe/CH' }` (cast `as unknown as ScriptElement`), `compile([map, legacy], [light('m-ch')], { show: ['m'], line: 'Here.' })`: the element `m-ch` in `project.story.elements` has `content.kind === 'map-region'`, and the last snapshot has `highlight` 1 on `m-ch`.
  - A wrong kind is still refused: `validateProject` of the compiled project with one region's kind set to `'regions'` is not `ok`, and an issue names `content.kind` (path contains `content`).
- Docs: `docs/product-modules/story/use-cases/maps.md` as above. The rest in P1.3.
- Acceptance: `pnpm check` passes (story-core `lint` = use-case check, typecheck in story-core, story and web, all tests). `git grep -nE "['\"]region['\"]" -- packages apps` lists only `verbs/spec-cast-types.ts` (`Spot['region']`), `kinds.ts` (`RENAMED_KINDS`), `map-region-kind.test.ts` and `tilted-stage.test.ts`. By hand: `pnpm dev:story`, open `http://localhost:3001/lab?script=uc-map-001` and `uc-map-009`: countries light up and a tilted map shows as before.
- Parallel: no

### [x] P1.2 Code names: `MapRegionFace`, `TiltedMapRegionFace`, `MapRegionFlag` and the kind-bound helpers

- Files:
  - `apps/story/src/components/RegionFace.tsx` → `apps/story/src/components/MapRegionFace.tsx` (`git mv`, then change): `RegionFace` → `MapRegionFace`, `RegionFaceProps` → `MapRegionFaceProps`, `CloseRegion` → `CloseMapRegion` (and the comment that names it). `FLAG_EDGE` and `ShownFlag` keep their names.
  - `apps/story/src/components/tilt/TiltedRegionFace.tsx` → `apps/story/src/components/tilt/TiltedMapRegionFace.tsx` (`git mv`, then change): `TiltedRegionFace` → `TiltedMapRegionFace`; import from `'../MapRegionFace'`; comments that name `RegionFace` say `MapRegionFace`.
  - `apps/story/src/components/Stage.tsx` (change): imports from `./MapRegionFace` and `./tilt/TiltedMapRegionFace`; JSX `<MapRegionFace` and `<TiltedMapRegionFace`.
  - `apps/story/src/components/tilt/TiltedMapFace.tsx`, `tilt/TiltedRegionOnMap.tsx`, `tilt/use-tilted-paths.ts` (change): import paths `'../MapRegionFace'`; comments that name `RegionFace` say `MapRegionFace`.
  - `apps/story/src/components/__tests__/map-stage.test.ts` (change): `import { MapRegionFace } from '../MapRegionFace'` and `createElement(MapRegionFace, ...)`.
  - `packages/story-core/src/types.ts` (change): `export type MapRegionFlag = true | 'close';` replaces `RegionFlag`; the `map-region` member's `flag?: MapRegionFlag`.
  - `packages/story-core/src/index.ts` (change): export `MapRegionFlag` in place of `RegionFlag`.
  - `packages/story-core/src/maps/flags.ts`, `packages/story-core/src/verbs/map-elements.ts` (change): `RegionFlag` → `MapRegionFlag`.
  - `packages/story-core/src/verbs/builder.ts` (change): `withRegionsReady` → `withMapRegionsReady`, `withRegionsReadyFor` → `withMapRegionsReadyFor` (definitions and the internal calls).
  - `packages/story-core/src/verbs/back.ts`, `packages/story-core/src/verbs/decompose.ts` (change): imports and calls of the two renamed builder functions.
  - `packages/story-core/src/verbs/free-space.ts` (change): `hasCornerRegion` → `hasCornerMapRegion` (definition and its one call).
  - `packages/story-core/src/verbs/highlight.ts` (change): local `interface Region` → `MapRegionElement`, `isRegion` → `isMapRegion`, and their uses in the file (`regionsOf` keeps its name and returns `MapRegionElement[]`).
  - Nothing else is renamed (see the Design table).
- Tests: no new cases; a pure rename. The existing `map-stage.test.ts`, `tilted-*.test.ts`, `raised-paths.test.ts`, `flag-stage.test.ts`, `verbs-corner.test.ts`, `verbs-swap.test.ts`, `verbs-highlight.test.ts`, `map-chains.test.ts` and `acceptance/maps-*.test.ts` must pass unchanged apart from the import in `map-stage.test.ts`.
- Docs: `AGENTS.md` (change): Feature map, row *Story maps*, code column: `RegionFace` → `MapRegionFace`.
- Acceptance: `pnpm check` passes. `git grep -nwE "RegionFace|RegionFaceProps|TiltedRegionFace|RegionFlag|CloseRegion|hasCornerRegion|withRegionsReady|withRegionsReadyFor|isRegion" -- packages apps AGENTS.md` finds nothing (`-w` matches whole words, so `MapRegionFace` and the like do not count). By hand: `/lab?script=uc-map-008` (photo in a country), `map-flag-zoom` (flag), `uc-map-010` (raised countries) look as before.
- Parallel: no

### [ ] P1.3 Docs that name the kind

No fixture, script or gallery file writes the kind (see Context), so this step changes docs only.

- Files:
  - `docs/product-modules/story/maps.md` (change): in *How to write a map*, after the sentence "A map is written inline in a story script. ...", add: "The engine makes one element of kind `map-region` for each entry of `regions`, a child of the map, with its name and figure as `text` children. Stories saved before the kind had this name say `region`; they still load and play." Nothing else.
  - `docs/product-modules/story/element-library.md` (change): the kind table row `` | `region` | `region`, optional ... `` → `` | `map-region` | `region`, optional ... `` (the second column names the field and stays `region`); the status row `` `map`, `region`, `legend` `` → `` `map`, `map-region`, `legend` ``.
  - `docs/product-modules/story/model.md` (change): in the *Snapshot* row, `` `highlight` of a `region` `` and `` `closeUp` on a `region` `` → `` `map-region` ``.
  - `docs/product-modules/story/vocabulary-and-theme.md` (change): the row `` | `region` | One region of a map ... `` → `` | `map-region` | ... `` with the rest of the row as it is.
  - `docs/technical-architecture/adr-004-story-maps.md` (change, wording only where it names the kind): row *Elements*: "Kind `region` `{ region: 'western-europe/CH' }`" → "Kind `map-region` (named `region` until FA P1, [ADR-008](./adr-008-frame-areas.md)) `{ region: 'western-europe/CH' }`"; row *Photo in a region*: "`photo` on the kind `region`" → "`photo` on the kind `map-region`". The ADR-008 link resolves once P0 is in `dev`; if P1 merges first, the link points to a file that P0 adds.
  - `AGENTS.md` (change): Feature map, row *Story maps*, tests column: add `map-region-kind.test.ts` after `validate-maps.test.ts`.
  - Do NOT change: `docs/product-modules/story/roadmap.md` (MP1 row is history), `motion-verbs.md` (`region` there is the field of `open` and `zoom`), the phase files under `plans/story-maps/` and `plans/key-snapshot-layouts/` (history), spec v2 docs.
- Tests: none new.
- Acceptance: `pnpm check` passes (the story-core `lint` reads `use-cases/maps.md` and the roadmap). `git grep -n '`region`' -- docs/product-modules/story/element-library.md docs/product-modules/story/model.md docs/product-modules/story/vocabulary-and-theme.md` finds only the field (`region`, optional ...) in element-library. By hand: read the changed rows; they name `map-region` as the kind and `region` only as the field or the old name.
- Parallel: no

## Risks and edge cases

- **Projects that skip the schema.** A few app paths cast raw JSON to `Project` without parsing (`apps/story/scripts/judge-run.ts`, `mixed-join.ts`). They read gallery and mixed answers, which hold no maps today. A stored project with `region` that went that way would draw its regions as nothing. Not changed in this phase; P2 and P3 move free answers into story-core and parse them there.
- **Zod `preprocess` in a union.** `elementSchema` is one option of `z.union([inlineCardElement, inlineListElement, inlineMapElement, elementSchema])` in `storyScriptSchema`; the preprocess runs inside that option only, so an inline map is not touched. The test *An old script compiles* covers it.
- **Prototype keys.** `RENAMED_KINDS` is a `Map`, so `kind: "toString"` or `"constructor"` is not taken for a renamed kind; tested.
- **Saved stories keep `region` on disk.** Nothing rewrites them; they turn into `map-region` each time they load. Saving a loaded project writes `map-region`. `SCHEMA_VERSION` stays, so an older build reading a new save would refuse `map-region`: acceptable, there is no older build in use.
- **Messages.** Messages that print `content.kind` now say `map-region` ("is a map-region, not a legend"); messages written in words keep "region". Two test assertions change for that (P1.1).
- **Docs link to ADR-008** (P1.3) is broken until P0 is merged into `dev`. P0 is in review and goes in first in the plan's order; check the link after both merges.

## Deviations from the master plan

1. **P1.1 also changes every comparison and test, and `use-cases/maps.md`.** The master plan puts "map verbs and tests" in P1.2. But the type change makes every `content.kind === 'region'` a type error, and the use-case lint refuses an unknown kind in the *Elements* field, so `pnpm check` passes only when the literal changes everywhere in the same commit. P1.2 keeps the identifier renames (components, `MapRegionFlag`, builder and free-space helpers).
2. **P1.3 changes docs only.** No fixture, script, gallery or saved run in the repository writes the kind: inline maps make the region elements at compile time, and the test fixtures that write it are TypeScript, changed in P1.1.
3. **Scope of identifier renames is narrower than "region helpers in maps/ and verbs/".** Map-data names (`getRegion`, `splitRegionRef`, `regionPaint`, `regionBox`, ...) and map verb file names stay: inside map code "region" means a region of the map, and `MapRegion` already names the map-data record in `maps/types.ts`. Only names that stand for the kind, or that sit outside map code (`builder.ts`, `free-space.ts`, the per-kind faces, the exported `RegionFlag`), are renamed.

## Review
