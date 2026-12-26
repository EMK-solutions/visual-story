# P5: make single scenes of a draft again

**Status:** `Done`, not yet tried with a real model. Asked for by the product owner on 2026-12-25, after P4.

## Goal

*Create* on an animated draft makes the ticked scenes again, with their moves, and keeps every other scene exactly: pictures, moves, notes and approvals. The result is an animated draft.

## Decisions

| # | Decision |
|---|----------|
| 1 | The main action of *Create* makes what the version shown is: key frames on a storyboard, animated scenes on a draft. This replaces the rule of P4 (a run on a draft made a new storyboard). The other kind, for the whole story, is under *Other options*. |
| 2 | Kept scenes keep the moves inside them, and the move between two kept scenes that still follow each other. |
| 3 | A **joint** is a kept scene's first frame that comes after another frame now. The model writes the move into it; code makes a plain one (1 s) when it does not. The reveal of that frame stays. |
| 4 | What is sent for the moves of kept scenes is left out without a fault: nothing the author wants can be in it. |
| 5 | A kept scene that cannot stay exactly is refused before the model is paid, as for a storyboard. So is one that shows a picture of a scene that goes. |
| 6 | All scenes ticked, or another shape: an ordinary animated draft of the ticked scenes. |
| 7 | Faults that the kept scenes have already are counted, not sent. |

## Steps

| Step | What | Where |
|------|------|-------|
| DN5.1 | The draft cut to its kept scenes: transitions, stills that moves cross, the written order, segments | `key-frames/scene-run.ts`, `scene-run-draft.ts` |
| DN5.2 | The model's scenes and moves merged in | `scene-run-merge.ts` |
| DN5.3 | The request and the retry note in the words of a draft | `scene-run-request.ts`, `draft-words.ts` |
| DN5.4 | Plan, check, version, estimate, route (mode `animated` with `sceneIds`) | `lib/server/storyboard-scenes-*.ts`, `storyboard-estimate.ts`, `app/api/storyboard-agent/` |
| DN5.5 | *Create* and *Review*: actions, ticks, words, *Create again* | `components/create/` |
| DN5.6 | Docs | spec, ADR-022, feature map |

The requests for storyboards stay byte for byte (golden test).

## Acceptance

- **AC-DN-11** With one scene of a draft ticked, every frame and every move of the other scenes is the same in the new version, but for the move into a joint.
- **AC-DN-12** The new version is an animated draft and carries the notes and approvals of the kept scenes.
- **AC-DN-13** A scene that cannot stay is named before anything is paid.

## As built

- `basedOn` with an animated draft goes with mode `animated`, else the route answers 400 before anything is paid. Without `basedOn` a run is refused as soon as there is any version.
- A joint that opens with `"reveal": "one by one"` gets its steps written out, since they depend on the picture before it.
- A picture that several scenes show belongs to the first of them. A kept scene stays when only a later scene that shows it goes.
- When the kept scenes do not assemble, the first one without which they do is named, not all of them.
- Faults of motion that the author's draft did not have are sent to the model. The plain moves of code never hide them.
- *Review* offers *Create again* and *1 scene needs key frames* on a draft too.

Checked without a paid call: every choice of scenes on the two trial drafts (30 choices on 5 versions, each with and without moves in the answer) was built with no fault. In the browser, one scene of a copy of the hiring draft was made again from a prepared answer. An independent review found one blocking problem (*one by one*) and six smaller ones, all fixed. **Open:** a run with a real model.
