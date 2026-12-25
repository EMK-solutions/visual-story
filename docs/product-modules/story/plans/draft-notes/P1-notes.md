# P1: notes and approvals on a draft

A draft opens in the same Review page as a storyboard. *Update* stays off for it. No model call and no server change.

## Design

**Kind of a version.** New `apps/story/src/lib/version-kind.ts`:

```ts
export type VersionKind = 'storyboard' | 'animated';
export const versionKind = (version: Pick<StoryboardVersion, 'input'>): VersionKind =>
  version.input.format === 'v3' ? 'animated' : 'storyboard';
```

It replaces `mode === 'animated'` wherever the question is what the version *is*. A `mode` check stays where the question is how it was made (estimates, the *Update* tab).

A copy keeps its source's `input` but has mode `copy`. Today a draft cannot be the source of one (`copySource` in `lib/server/storyboards.ts` leaves it out), but once [P4](./P4-rest.md) lets a draft count, its copy must still be read as animated.

**Frames of a draft.** A reveal writes steps: interim snapshots `<frame>--step-N`, each with one segment of the beat (`free/reveal.ts`, `splitBeats`). `draftView` drops the interims and with them their words. New `draftSheet(project, answer)` beside `keyFramesSheet` in `story-core/src/key-frames/sheet.ts`: one row per key snapshot, its `segmentIds` those of its steps and its own, in order.

**Board.** `useLoadedBoard` gives a board for both kinds, with `kind` on `LoadedBoard`. `AnimatedDraftView` goes away once the board does all it did (voice, place kept, scene shown in Script, opening frame).

## What differs on the page for a draft

| Part | For a draft |
|---|---|
| *Play as* | The same four choices; hints say "moves", not "simulated moves" (`use-review-choices.ts`) |
| *Motion* tab | No hint exists: "The move into this frame" with *Play this move*. Today it would say "No hint that reads" |
| *Update storyboard* | Disabled: "Updates of animated drafts are not there yet" (removed in P3) |
| *Make this scene again*, *Create* from a scene's place | Hidden until P5 |
| *Compare* | Off until P4 |
| *Apply new look* | Not offered until P4 |

## Steps

- **DN1.1** `versionKind` and its tests, with a `copy` record of format `v3`.
- **DN1.2** `draftSheet` and tests: a reveal of three steps gives one row with three segments; a draft without reveal gives the rows of `keyFramesSheet`.
- **DN1.3** `loaded-board.ts`: boards for drafts; `ReviewStep.tsx`: drop the `Version` branch for drafts.
- **DN1.4** The differences above. Also check *Blocks*: `buildingBlocks` reads a draft's answer.
- **DN1.5** Voice and playback on the board for a draft; remove `AnimatedDraftView.tsx` and move its tests (`animated-draft-voice.test.ts`, `active-scene.test.ts`).
- **DN1.6** Browser check on a stored draft ("Speaker room repeat · hiring-change") and on a stored storyboard. Update the docs.

## Tests

`review-*.test.ts` in `components/create/__tests__/`: the board of a draft has the panel; a note is kept; *Update* is disabled; a storyboard's page is as before.

## As built

- No new `draftSheet`: `keyFramesSheet` itself gives the words of interim pictures to the frame after them. A storyboard of key frames has none, so it is unchanged.
- The line "Every picture and every move from one model call." went with the old view; the version button says *Animated draft*.
- Without a voice a draft opens on *With speech timing*, and *Play* does not turn it to *Motion only*.
- A picture shown again keeps one row, which also takes the words of the later visit.
- In the player, the steps of a reveal belong to the frame they lead to, and *Pause* stops on a step. *Blocks* lists no steps as frames.

## Done when

AC-DN-1 to 3 hold, and `pnpm check` is green.
