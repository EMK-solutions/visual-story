# P4: the rest treats drafts alike

## Places that leave drafts out today

| Place | Change |
|---|---|
| `lib/story-editions.ts` `keyFramesVersion` (used by *Create*'s scene states) | A draft counts, so its scenes no longer read "No key frames yet". Check every caller: variant summaries, out-of-date counts |
| `components/create/storyboard-compare.ts` | Drafts are offered; moves appear in the rows |
| `lib/server/storyboard-look.ts`, `components/create/new-look.ts` | *Apply new look* redraws the stored project of a draft; a test shows motion unchanged |
| `components/create/VersionMenu.tsx`, `storyboard-view.ts` | An updated draft is named "Animated draft · update" |
| `lib/server/storyboard-scenes-run.ts` | Stays refused until P5, but says so by `versionKind` |

*Create* must not keep a draft's frames as if they were key frames in a scene run. Until P5, ticking some scenes over a draft says that the run makes key frames for all scenes.

## Steps

- **DN4.1** to **DN4.4**, one per row of the table except the last, each with tests.
- **DN4.5** Scene runs: the message and the guard.
- **DN4.6** Docs: `storyboard-studio.md`, `storyboard-review.md`, statuses, the feature map in `AGENTS.md`.

## Done when

No `mode === 'animated'` check is left that asks what a version is, and `pnpm check` is green.
