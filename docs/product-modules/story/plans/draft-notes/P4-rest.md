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

## As built

> [P5](./P5-scene-runs.md) replaced the rule for runs of scenes on 2026-12-25: they keep the other scenes of a draft. The rest of this section still holds.

- `keyFramesVersion` takes the version shown, else the newest, of either kind. So *Create* shows the stills and states of a draft, a variant with drafts only has a standing (*2 scenes out of date*), and a new variant can start with a copy of a draft, which stays a draft.
- **Runs of scenes are not refused on a draft, unlike the table above.** A refusal would leave the main button of *Create* dead whenever a draft is shown. `planScenes` makes a new storyboard of the ticked scenes, the path a change of shape takes, and keeps nothing of the draft. One new or changed scene ticks all of them at first. The author may still untick scenes, so a run never makes more than what is ticked; the panel then names the scenes that stay without key frames. It always names the newest storyboard that could keep its key frames, since a run on that one needs fewer scenes.
- *Compare* offers every version. Two drafts are compared with their moves. A draft beside a storyboard is compared by the pictures alone. By default a version stands beside the one it was made from, else the newest earlier one of its kind, else the newest of its kind.
- *Apply new look* draws the stored project of a draft in the new theme and font; only `theme` differs. Only faults that its present look does not have are added to its count: a draft can have some that are older than the check that finds them.
- Names: *Animated draft · update of v2* in the lists, *Animated draft · update* on the version button; the same for *new look* and *copy*. The update button says *Update draft*, and the title of a run on *Create* says *Updating from your notes* for both kinds.
- *Review* hid *Create again* and *Scenes to create* for a draft, until P5.

Browser check on a copy of the trial's warehouse draft: *Compare* of v5 with v2 (3 of 6 frames changed) and with a storyboard, *Create* with one scene ticked, *Apply new look* from Midnight to Daylight: v6 differs from v5 in `theme` only, and the approval came along. No model was asked.

## Done when

No `mode === 'animated'` check is left that asks what a version is, and `pnpm check` is green.
