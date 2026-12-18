# P1 — Key frames show best stories only

Master plan: [master-plan.md](./master-plan.md) · Status: in review

## Context

The author marks one version of a gallery pattern as **best** in the pattern gallery (`apps/story/gallery/marks.json`, field `best`: pattern id → version id; read and written by `src/lib/server/gallery-marks.ts`). Seven patterns have one today:

| Pattern | Best version | Built from | Key frames source |
|---|---|---|---|
| GAL-CIN-01 | `c` | fixture `gold-warehouse` | `demo:gold-warehouse` |
| GAL-DATA-02 | `c` | file | `gallery:GAL-DATA-02/c` |
| GAL-EMPH-01 | `c` | file | `gallery:GAL-EMPH-01/c` |
| GAL-FLOW-01 | `c` | file | `gallery:GAL-FLOW-01/c` |
| GAL-STRUCT-01 | `d-sol` | file | `gallery:GAL-STRUCT-01/d-sol` |
| GAL-UC-13 | `v1` | fixture `kl5-02-timeline-history` | `demo:kl5-02-timeline-history` |
| GAL-UC-22 | `free-first` | file (byte-equal to `use-cases/v2/uc-voice-005.project.json`) | `gallery:GAL-UC-22/free-first` |

The key frames page (`/review/frames`) reads none of this: its sources (`src/lib/server/key-frames.ts`) are the player's demos (`demo:<id>`), the v2 of the use cases (`v2:<id>`) and the gallery versions that are files (`gallery:<pattern>/<version>`). Gallery versions that are fixtures are not gallery sources; their story is the demo source `demo:<fixture>`.

The player's star (`src/components/UseCaseRow.tsx`) reads a hard-coded `BEST_VERSION` in `src/components/use-case-versions.ts` (`{ 'kl5-02-timeline-history': 'v1' }`), which misses GAL-UC-22 (the v2 of `uc-voice-005`).

Rules: `AGENTS.md` (coding standards, testing), `packages/story-core/AGENTS.md` does not apply (app-only change).

## Design

### Server: best versions (new `src/lib/server/best-versions.ts`)

```ts
/** The key-frames source key of each best version: a file version is `gallery:<pattern>/<version>`, a fixture version is `demo:<fixture>`. A best id that names no version is skipped. */
export async function bestSourceKeys(root = galleryRoot()): Promise<Set<string>>;

/** The player use cases whose best version is v1 or v2: v1 when the best version's fixture is the use case's demo id;
 *  v2 when the best version is a file byte-equal (after JSON parse + stringify) to `use-cases/v2/<useCase>.project.json`. */
export async function bestUseCaseVersions(root = galleryRoot(), v2 = v2Dir()): Promise<Partial<Record<string, 'v1' | 'v2'>>>;
```

Both read `readMarks(root)` and `findPatterns(root)` (`gallery.ts`). A pattern without `useCase` gives no use-case entry. Today's data gives `{ 'kl5-02-timeline-history': 'v1', 'uc-voice-005': 'v2' }`.

### Key frames

- `FrameSource` gets `best: boolean` (`src/lib/key-frame-types.ts`).
- `listKeyFrames` reads the best keys once (`readBestSourceKeys(root)`: `{ keys, problem }`) and passes them to `frameSources(root, best)`, which sets `best` on every source (demo, v2, gallery). `KeyFrameList.bestProblem` is true when `marks.json` cannot be read, a best key names no source, or a best source fails to build; the page then says the best stories could not be found. A `v2:` source is never best (its gallery copy is the one marked), so a story is not shown twice.
- `KeyFramesPage`: new state `bestOnly`, default `true`. `filterFrames` stays pure; the page first narrows `allFrames` to frames whose source is best when `bestOnly` is on, and every count (header "x of y frames", facets) uses that narrowed list as its whole. When `bestOnly` is on and no source is best, the page shows: *No story is marked best yet. Mark one in the [pattern gallery](/lab/gallery), or turn off "Best stories only".*
- `FrameFilters` gets `bestOnly` / `onBestOnly` and a checkbox "Best stories only" before "Unmarked only". *Clear* clears filters and "Unmarked only" but leaves "Best stories only" as it is.

### Player star

- `GET /api/use-cases/v2` answers `{ ids, best }` where `best = await bestUseCaseVersions()`.
- `use-v2.ts`: `useV2Ids()` becomes `useV2Index(): { ids: ReadonlySet<string>; best: Partial<Record<string, 'v1' | 'v2'>> }`; `Player.tsx` passes `best` to `UseCaseRow` (new prop `best?: 'v1' | 'v2'`).
- `BEST_VERSION` is deleted from `use-case-versions.ts`.

## Steps

### [x] P1.1 Best versions and `FrameSource.best`
- Files: `apps/story/src/lib/server/best-versions.ts` (create): both functions above. `src/lib/key-frame-types.ts` (change): `best` on `FrameSource`. `src/lib/server/key-frames.ts` (change): set `best`.
- Tests: `src/lib/server/__tests__/best-versions.test.ts` (create), with a temp `GALLERY_ROOT`-style folder like `gallery-marks` tests: a file best → `gallery:` key; a fixture best → `demo:` key; a best id naming no version → skipped; no `marks.json` → empty; use case v1 by fixture, v2 by equal file, a file that differs from the v2 → none. One test on the real gallery: `bestSourceKeys()` includes the seven keys of the table above. `key-frames.test.ts`: real sources include `demo:kl5-02-timeline-history` with `best: true` and `v2:uc-voice-005` with `best: false`.
- Acceptance: `pnpm --filter @visual-flow/story test` and typecheck green.
- Parallel: no

### [x] P1.2 "Best stories only" on the key frames page
- Files: `src/components/review/KeyFramesPage.tsx`, `FrameFilters.tsx` (change); `key-frames-view.ts` only if a pure helper (`onlyBest(frames, sources)`) is cleaner there.
- Tests: `src/components/review/__tests__/key-frames-page.test.ts`: on by default only best sources' frames show, and the count reads `n of n` over best frames; turning it off shows all; no best source shows the message with the gallery link; Clear leaves the switch on. Update existing tests whose synthetic sources have no `best` (give them `best: true` or turn the switch off).
- Acceptance: tests green; by hand at `/review/frames`: the seven stories only, about 40–60 frames.
- Parallel: no

### [x] P1.3 The player's star from `marks.json`
- Files: `src/app/api/use-cases/v2/route.ts`, `src/components/use-v2.ts`, `Player.tsx`, `UseCaseRow.tsx`, `use-case-versions.ts` (change).
- Tests: `src/components/__tests__/use-case-row.test.ts`: the star shows on the version given by `best`, none without it. The route test (find it under `src/app/api/use-cases/`; create `__tests__/route.test.ts` if none) checks `best` in the answer.
- Docs: `docs/product-modules/story/plans/key-frame-gallery/proposal.md`: a line under *Marking fast* that the page starts on the best stories.
- Acceptance: `pnpm check` green; by hand at `/`: ★ on Food bank v1 and on *Picture stays, speech goes on* v2.
- Parallel: no

## Risks and edge cases

- `marks.json` broken: `readMarks` throws; key frames then must still list frames. `readBestSourceKeys` returns no keys and a problem; `listKeyFrames` lists it in `problems` and sets `bestProblem`.
- A best version that is a fixture of a `fa-*` story maps to `demo:fa-…`, which is a source; fine.
- Players outside dev: `/api/use-cases/v2` is it dev-only? Keep its current guard; `best` empty on failure.

## Deviations from the master plan

None.

## Review

<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

Round 1: no blocking; nits 1–7 and 9 fixed in P1.fix; nit 8 (feature map) goes to P2.1.
Round 2 (fix range): no blocking; a best source that fails to build now sets `bestProblem`, and the message says the best stories could not be found (one-line nits, in the plan-status commit). Nit left: an old `fm-` temp folder in `key-frames.test.ts` is not cleaned up.
