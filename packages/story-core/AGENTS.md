# Story engine (`@visual-flow/story-core`)

> Scoped rules for the story engine. Project-wide rules: root `AGENTS.md`. Decision record: `docs/technical-architecture/adr-002-story-engine.md`.

## What lives here

A framework-free TypeScript package (no React, no DOM, no Node APIs). Consumers: `apps/story` (preview + Hyperframes export) and `apps/web/src/components/slide-editor/story/` (story frames in the slide editor).

| File | Responsibility | Product doc |
|------|----------------|-------------|
| `types.ts` | Project, Story, Element, Snapshot, Scene, Beat, Speech, Transition, Camera | `docs/product-modules/story/model.md` |
| `load.ts`, `validate.ts` | `loadProject` / `parseProject` — migrate schema 1, Zod schema + reference checks (`validateProject`) | `story/vocabulary-and-theme.md` |
| `outline.ts`, `speech.ts` | `storylineOutline`, step-mode stops; estimated speech timing | `story/storyline-playback.md` |
| `authoring-outline.ts` | The author's plain-text outline (authoring step 2): `parseOutline`, `formatOutline`, `outlineToPrompt`, `outlineBeatCounts`. `verbs/generate-outline.ts` drafts one from a brief (`generateOutline`); `verbs/from-outline.ts` builds its baseline script (`outlineToScript`). Not the same as `storylineOutline` | `story/authoring-experience.md` |
| `storyboard-spec.ts`, `spec-items.ts`, `spec-fields.ts`, `spec-draft.ts` | The storyboard spec v2 (authoring step 2): a key snapshot is the whole picture (title, layout, items). Types, `parseStoryboardSpec`, `formatStoryboardSpec`, `layoutOf`, `bodyItems`; the item syntax with quotes (`spec-items.ts`); one `SPEC_FIELDS` entry per field (`spec-fields.ts`); the JSON draft the model answers in: zod schema, JSON Schema, `toSpec`, `toDraft`, `normaliseDraft` (`spec-draft.ts`) | `story/plans/key-snapshot-layouts/vocabulary.md`, `story/storyboard-spec-guide.md` |
| `layouts/` | `SPEC_LAYOUTS`, the layout registry (`catalogue.ts`: picture, brief words, fields read, defaults, examples; a layout in a file of its own in `entries/`); `layoutCatalogueText` fills `{{LAYOUTS}}` in the guide and `viaTableText` `{{VIA}}` (`catalogue-text.ts`) | `story/storyboard-spec-guide.md` |
| `verbs/from-spec.ts`, `verbs/spec-*.ts` | `compileStoryboardSpec`: `castSpec` (`spec-cast.ts`: who is who across key snapshots, what is on screen, look-ahead; `spec-views.ts`: the pictures the camera left, for `via: back`, and what is pinned; it must agree with `StoryDraft.views`; `spec-content.ts`, `spec-elements.ts`: element content, forms; `spec-fit.ts`: shapes that fill the cells; `spotlight.ts`: a highlight with `others: dim`), `checkSnapshot` (`spec-check.ts`: one function per field rule, messages in spec words), with one file per word of the spec in `features/` (caption, status, numbers, stat, headers, highlight), then one `place` step per key snapshot, after a camera step with a `via` (`from-spec.ts`, which also turns engine messages back into spec words). `verbs/generate-spec.ts` drafts a spec from a brief; `verbs/revise-spec.ts` revises it from notes (`spec-compare.ts`: is a picture the same; `drawn-words.ts`: are its words drawn the same; `notApplied` entries with `partly`, `attemptIssues`) | `story/key-snapshot-storyboard-plan.md`, `story/plans/key-snapshot-layouts/P2-spec-v2.md` |
| `theme.ts` | `DEFAULT_PALETTE`, the colours of the tone roles a theme leaves out; `stageBackground` and `stageLook` (a dark or a light stage) | `story/vocabulary-and-theme.md` |
| `maps/` | Built-in maps without outlines: `index.ts` (`MAP_IDS`, `getMap`, `getRegion`), `types.ts` (`MapIndex`), `projection.ts` (longitude and latitude to map units), `project-maps.ts` (which maps a project shows), `scale.ts` (`resolveScale`: steps and limits from the values), `colors.ts` and `paint.ts` (`scaleColors`: the colours of the steps; `mapColors`: land, border and "no data" in the theme; `regionPaint`: a region's colour when lit; `legendModel`: what a legend shows; `regionFill`: its fill at a `highlight` and a `dim`), `label-size.ts` (size and lines of a name, from the land it lies on), `label-ink.ts` (`regionInk`: white or dark names on a light stage). `generated/` is written by the build in `packages/story-maps`; never edit it by hand | `story/maps.md` |
| `verbs/map-*.ts`, `validate-maps.ts` | Maps in a story: boxes of regions, their labels and legends (`map-layout.ts`), a script's inline form with `regions` (`map-elements.ts`), `highlight` and `dim` on every still, carried from the one before (`map-look.ts`), reference checks (`validate-maps.ts`, part of `validateProject`) | `story/maps.md`, `story/vocabulary-and-theme.md` |
| `kinds.ts` | `KIND_REGISTRY`: per content kind base size, card / stroke flags, may hold children, title and icon | `story/element-library.md` |
| `nesting.ts` | Nested elements: `parentOrder`, relative ↔ world boxes, `resolveWorldStates`, `blendNested` (used by the timeline) | `story/element-library.md` |
| `lint.ts` | `offFrameConnectors`: design-rule check that no still draws a line to an end outside the camera window. `pictureIssues`, `crowdedSnapshots`: overlap and cut-off check of a still (run by `place`; `compile-script` prints the project's warnings) | `docs/product-summary/competitive-analysis.md` §8, `story/motion-verbs.md` |
| `motion-lint.ts` | `motionIssues` (a crossing of two seen elements or an empty view while the picture moves) and `silences` (over 2.5 s without a spoken word). Report only: never part of `pictureIssues`, the checker or the retry loop. Read by `run-briefs measure` and the contact sheet's `&steps=1` | `story/test-plans/storyboard-briefs.md` |
| `name-advice.ts` | `nameAdvice`: advice to the author about key pictures with too many names on a map (`NAME_LIMITS`), with suggestions. Report only, printed by `compile-script`; never part of validation, `pictureIssues` or a retry | `story/maps.md` |
| `layout.ts` | `measureLayout` — grid/flex still → boxes, measured once | `docs/technical-architecture/story-frame-layout.md` |
| `timeline.ts` | `resolveTimeline`, `stateAt`, `frameAt` — the picture at a time; per-element timing windows (`Transition.timing`) | `story/model.md`, `story/motion.md` |
| `interpolate.ts` | Easing and per-element interpolation (settle, arrive, depart, linear, arc) | `story/motion.md` |
| `camera.ts` | Camera window that moves apart from the boxes | `story/camera-and-paths.md` |
| `stroke.ts` | Connector paths that draw or flow | `story/camera-and-paths.md` |
| `sequence.ts` | `compileSequence` — a growing row/column recipe → story | `story/sequence.md`, `story-authoring.md` |
| `verbs/` | Motion verbs (`start`, `grow`, `reshape`, `zoom` (alias `drill`), `travel`, `explain`, `focus`, `decompose`/`recompose`, `count`, `connect`, `highlight` (regions of a map), `place` (and `place-*.ts`: the whole picture, title and body regions, derived motion; `geometry/`: one file per later layout, `place-headed.ts`: headers), `back` (to the picture before the latest zoom or travel) with `carry.ts` (what keeps its place on the frame)); inline cards and lists (`cards.ts`); composite layout and natural size (`children.ts`) on an immutable `StoryDraft`; entrances, exits and stagger windows (`common.ts`); `StoryScript` + `compileScript`; `arrange` geometry; `free-space` placement; `agentScriptSchema`; `generateScript` (model-agnostic generate → check → retry loop) | `story/motion-verbs.md` |
| `menu.ts`, `frames.ts` | Static scene menu; parent frames and sub-frames | `story/README.md` (Editor frames) |
| `preset.ts`, `catalog.ts` | Presets that fill slots with content; `STORY_PRESETS` | `story/README.md` |
| `voice/` | `transcript.ts`: `SpokenWord`, `Transcript`, `transcriptSchema` (times in seconds from the start of the sound); `lines.ts`: `storyLines`, one `StoryLine` per hold of the timeline (the text to read for each beat); `word-units.ts`: words made comparable (`wordUnits`: contractions, signs, numbers), `lineWords` (how a line's words are counted), `hasSameWords`; `align.ts`: `alignWords`, spoken words to lines; `match.ts`: `matchVoice`, from a transcript to `Project.voice` and a report per line; `project-voice.ts`: schema and reference checks of `Project.voice`, `withoutVoice`; `retime.ts`: `retimed`, the timeline on the time of a voice (called by `resolveTimeline`); `captions.ts`: `captionAt`, the part of the line that shows at a time with the word being said, `captionParts` | `story/voice.md` |
| `fixtures/` | Demo stories used by tests, `apps/story` and the slide editor. `fixtures/projects/*.json` are plain project documents (the agent output form). `fixtures/data-sets/` holds the invented test data sets of the use-case acceptance criteria (`index.ts`: Zod schema, explicit JSON imports; `voice.ts`: a voice set as a `Transcript`) | `story/beyond-slides-demo.md` |

## Rules

- **Never import deck types** (`apps/web` slide, scene, widget-layer) or deck libraries (motion.dev, Remotion). Words like *scene* and *transition* mean different things here — see the Glossary in the root `AGENTS.md`.
- **Playback is a pure function of time.** `stateAt(project, t)` must be deterministic and side-effect free; preview and export both seek it. No clocks, `Date.now()`, or randomness in engine code.
- **Snapshots are referenced, not copied.** Scenes and beats store ids; editing a snapshot changes every beat that uses it.
- Element ids are stable for the whole story; transitions match elements by id.
- Everything public goes through `src/index.ts`; consumers import `@visual-flow/story-core`, never deep paths.
- A new fixture that a consumer shows must also be exported from `index.ts` and covered by a test.

## Tests

- Vitest, `environment: 'node'`, files in `src/__tests__/*.test.ts`. Pattern reference: `timeline.test.ts` (builds a small `Project` inline and asserts boxes at times).
- Run: `pnpm --filter @visual-flow/story-core test` and `pnpm --filter @visual-flow/story-core typecheck`.
- Compile one script file: `pnpm --silent --filter @visual-flow/story-core compile-script <file>` (`scripts/compile-script.ts`, run with tsx; Node is allowed in `scripts/`, never in `src/`).
- When behaviour changes, update the matching doc in `docs/product-modules/story/` and its status.
