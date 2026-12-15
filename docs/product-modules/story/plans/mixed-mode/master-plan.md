# Mixed mode, use cases v2 and the key-frame gallery — master plan

Status: InProgress (started 2026-12-15)

## Goal

1. **Mixed mode.** The model drafts a story from a script, scene by scene, in either of two ways:
   - **layouts**: a scene of the storyboard spec, made of the catalogue's layouts. The engine places it and works out the motion.
   - **free**: a scene the model writes itself: boxes, drawings, camera and moves.

   It chooses per scene, with no push towards people, cards or drawings.
2. **Use cases v2.** Every story of the player's *Use cases* section is drafted again in mixed mode:
   - 8 stories are rebuilt (their v1 leaves the player);
   - 16 keep their v1 beside the new v2, for comparison.
3. **Key-frame gallery**, as in [the proposal](../key-frame-gallery/proposal.md). It leaves out the frames of the v1 stories that were removed.

## Use cases: what happens to each

| Group | Story | v1 | v2 |
|---|---|---|---|
| Whole stories | AI Media Library (`c01-media-library`) | removed | mixed |
| Whole stories | Departments and org chart (`c02-departments-org`) | removed | mixed |
| Arrange | Now, next, later (`kl2-06`) | removed | mixed |
| Arrange | Four-corner assessment (`kl2-13`) | kept | mixed |
| Arrange | Logo in the corner (`kl2-17`) | removed | mixed |
| Move | Zoom into Genetics (`kl3-04`) | kept | mixed |
| Move | Platform and back (`kl3-10`) | removed | mixed |
| Move | Goal stays visible (`kl3-06`) | removed | mixed |
| Numbers and emphasis | Quarterly results (`c05`) | kept | mixed |
| Numbers and emphasis | Migration status (`kl4-05`) | kept | mixed |
| Numbers and emphasis | Keep Pro bright (`kl4-11`) | removed | mixed |
| Steps and time | Onboarding steps (`c03`) | kept | mixed |
| Steps and time | Food bank history (`kl5-02`, opens with "Our story") | kept, **marked Best** | mixed |
| Steps and time | Feedback loop (`kl5-16`) | removed | mixed |
| Structure | all 4 (`kl5-04`, `kl5-08`, `kl5-10`, `kl5-14`) | kept | mixed |
| Voice | all 6 (`uc-voice-001` to `-007`) | kept | mixed, with the same recording |

"Removed" means the story leaves the player and the gallery. Its stored spec stays, because the engine's tests replay it (`replay.test.ts`).

The words of each v2 are those of its v1: the `say` lines of the stored spec, or the script of a voice demo. So the two can be compared picture by picture.

## How mixed mode works

- **Input:** the script as numbered speech segments, as in *Draft animation*.
- **System prompt:** a short part on choosing between the two modes, then the guide for each mode:
  - the storyboard spec guide for a given script, as *Draft animation* uses it today;
  - the free guide, without its suggestions of what to draw.
- **The answer:**

  ```json
  { "title": "…", "palette": { … }, "icons": { … },
    "scenes": [
      { "title": "…", "mode": "layouts", "snapshots": [ … ] },
      { "title": "…", "mode": "free", "elements": [ … ], "snapshots": [ … ], "beats": [ … ], "transitions": [ … ] }
    ] }
  ```

  - A layouts scene is one scene of the spec draft, with segment numbers in `say`.
  - A free scene names its segments `s1`, `s2`, … as in the free guide.
  - The segments go through the scenes in order: each scene speaks the next run of them.
- **Assembly** (code, `apps/story/src/lib/server/mixed-story.ts`):
  - A layouts scene is checked and compiled on its own (`checkNarrationDraft` and `compileStoryboardSpec`).
  - A free scene is assembled on its own (`assembleFreeProject`).
  - The scenes are joined into one project:
    - each scene's ids get a prefix;
    - each scene lies further right on the canvas than the one before;
    - between two scenes, the camera travels while the old scene leaves and the new one comes in.
- **Checks:** faults are reported per scene, with up to 3 attempts in one chat:
  - every scene: the spec checks or the free checks, the segments, overlaps and cut-offs;
  - free scenes: also the design checks.
- **Not in this round:** an element that moves on from one scene into the next. A scene starts fresh.

### Instruction variants

The same answer format, with different advice on choosing:

| Variant | Advice |
|---|---|
| `open` | No preference: choose per scene whatever shows the words best |
| `layouts-first` | Use a layout where one fits; write a free scene where none does |
| `free-first` | Write free scenes; use a layout where a standard picture (a timeline, a grid, a comparison) is the best one |

The filled prompts are written to `prompts/` beside this plan: the three mixed variants and the earlier spec-only prompt, for the author to read.

## Steps

| Step | What | Status |
|---|---|---|
| MX.1 | Mixed answer: types, assembly, faults, tests on invented answers | Done |
| MX.2 | Guide: the choice part (three variants); the free guide without its suggestions; prompts written to `prompts/` | Done |
| MX.3 | Route `/api/mixed-agent` and runner `scripts/mixed-run.ts` (use case id → words → answer → project file); `--gallery` adds a draft as a version of `gallery/use-cases/<id>/` (set up by `scripts/mixed-gallery.ts`) | Done |
| MX.4 | Trial: the 8 rebuilt use cases with all three variants, as gallery versions (group *Use cases (mixed mode)*); judge; look at the stills | Done |
| MX.5 | v2 of all 24 with the best variant. The player gets v1 and v2 switches; the 8 v1 leave it; Food bank v1 is marked Best | Done (variant `free-first`) |
| MX.6 | ⏸ The author reviews the trial and v2 | ToDo |
| KF1 | Frame labels in story-core (`frame-labels.ts`, Sonnet sub-agent) | Done |
| KF2 | The key-frame page: v1 kept and v2 stories, the gallery versions; filters, grouping (`/review/frames`, Sonnet sub-agent) | Done |
| KF3 | Marking: select, the 1–4 keys, notes, `frame-marks.json` | Done |
| KF4 | The top bar: Watch, Make, Review (`SiteBar`; the pages keep their addresses) | Done |

**Budget** for model calls in this plan:
- **$12** for drafts and revisions;
- **$2** for the judge.

## Results and lessons (2026-12-15)

**Trial (MX.4):** 23 drafts (8 rebuilt use cases × 3 variants, Goal stays visible `open` run earlier), each passed on its first attempt, $0.95 in all. Stories that have at least one free scene: `open` 2 of 8, `free-first` 4 of 8, `layouts-first` 1 of 8. The judge (gpt-6.2-sol, $0.97) says *fix* for all 24 versions with 6 to 12 issues each, so it does not tell the variants apart; the choice was made on the stills.

**Choice:** `free-first`, the only variant that gives free scenes often. Free scenes draw the things the words name (a library window with a face, a picture and a sound wave; a face being recognised); layout scenes still look like v1 (one white card, one number).

**v2 (MX.5):** all 24 in `apps/story/use-cases/v2/`, $1.75 for the 16 kept ones. Short use cases mostly stay layouts; long stories and the voice demos go free (4 of the 6 voice demos are all or mostly free). Free answers need a second or third attempt more often (6 of 16; faults sent back to the model), and take 100 to 190 s instead of 6 to 12 s. A voice demo's v2 is put on the demo's own recording (`withDemoVoice`).

**Lessons**
- The layouts part is two thirds of the prompt and fits a numbered script well; a model told *prefer free* still takes layouts for short, list-like words.
- The judge counts issues but does not rank; to rank variants it needs to compare two versions side by side.
- Mixed scenes start fresh: nothing carries from one scene into the next. A later step could let a free scene start from the last picture of a layout scene.

## Advice: main key snapshots (not built)

A story often builds one picture in several key snapshots, for example four icons that come one by one. The gallery needs only the last, full picture.

**Suggestion:** call a key snapshot a *build step* when the next key snapshot shows the same picture with more in it:
- the camera is the same;
- everything already there stays in place;
- something is added.

The last snapshot of such a run is the **main** one. Code can work this out, so no new field is needed in the data and no model has to set it.

A field (`Snapshot.main` or a `group`) is worth adding only if the automatic rule goes wrong too often. The gallery's marks will show whether it does. It would also help the player: step mode could stop on main pictures only.
