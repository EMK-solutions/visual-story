# VisualStory — Project Rules

> Cross-tool AI rules consumed by Claude Code, Cursor, Codex, and Gemini CLI.
> Folder-specific rules live in nested `AGENTS.md` files next to the code (see [Scoped rules](#scoped-rules)).
> `CLAUDE.md` files only import these; `.cursor/rules/` only point at them.

## Product

VisualStory is a SaaS platform for animated, interactive presentations with synchronized voice-over. Users input a script, the system generates animated visuals, and exports to video or an interactive web player.

**The product is the story animation engine**, whose elements are not bound to slides ([Change 002](docs/product-summary/key-product-changes.md#change-002--animation-engine-not-slides)). The slide-based deck is **parked**: it stays runnable, gets no new work, and will probably be deleted.

| Product | What it is | Where |
|---------|-----------|-------|
| **Story** (active) | Project → Story (storyline) → Scenes → Beats → Snapshots. Elements move from snapshot to snapshot over a canvas larger than the frame; `stateAt(t)` drives the web player (auto-play and key-snapshot step mode) | `packages/story-core` (engine), `apps/story` (web player), `apps/web/src/components/slide-editor/story/` (editor integration) |
| **Deck** (parked) | Presentation → slides → `SlideItem` tree, Scenes + Widget State Layers, motion.dev web player, Remotion video | `apps/web` |

The story engine never imports the deck's slide, scene, or widget-layer types.

- **Primary ICP:** business users (PMs, team leads, analysts) at SMBs who create recurring presentations.
- **Secondary ICP:** individual content creators.
- **Naming:** the product is **VisualStory**. Package names `visual-flow` / `@visual-flow/*` and older "VisualFlow" text are historical; don't rename packages casually.

## Technology Stack

| Layer | Technology | Notes |
|-------|-----------|-------|
| Monorepo | Turborepo 2 + pnpm 10 | Workspaces: `apps/*`, `packages/*`. pnpm only — never npm/yarn/bun |
| Frontend | Next.js 16 (App Router) | Vercel |
| Language | TypeScript 5 (strict) | No `any` |
| Styling / UI | Tailwind CSS 4, shadcn/ui (Radix) | |
| State | Zustand 5 | Stores by domain |
| Web animation | motion.dev 12 | Deck web player only |
| Video | Remotion 4 (deck, lazy-loaded); Hyperframes (story) | |
| Data / Auth | Supabase Postgres + RLS, Supabase Auth (`@supabase/ssr`) | |
| AI | OpenAI (script analysis), ElevenLabs (TTS) | |
| Storage / Payments | Cloudflare R2, Stripe | |
| i18n | next-intl | `[locale]/...` routes |
| Testing | Vitest + Testing Library | |

## Workspace

| Package | Path | Dev URL | Notes |
|---------|------|---------|-------|
| `@visual-flow/web` | `apps/web` | http://localhost:3000 | Deck app, editor (incl. story frames), player, marketing, API |
| `@visual-flow/story` | `apps/story` | http://localhost:3001 | Story web player; `hyperframes/` video export (parked, not in the MVP) |
| `@visual-flow/story-core` | `packages/story-core` | — | Story engine: model, layout, timeline, camera, strokes, sequence recipe |
| `@visual-flow/story-maps` | `packages/story-maps` | — | Map outlines for the story player, loaded on demand, and the script that builds maps from Natural Earth data (`build:maps`, by hand, never in CI) |
| `@visual-flow/shared` | `packages/shared` | — | Empty scaffold |
| `@visual-flow/db` | `packages/db` | — | Empty scaffold |

`apps/web/src`: `app/` routes (`[locale]/(app)`, `(marketing)`, `(auth)`, `play/`, `embed/`, `api/`) · `components/` by feature · `stores/` Zustand · `types/` deck data model · `lib/` integrations (supabase, db, auth, ai, tts, stripe, storage, sharing, usage) · `services/` business logic · `remotion/` video compositions · `config/` demo data and widget schemas · `i18n/` messages.

## Commands

| Command | Description |
|---------|-------------|
| `pnpm dev:web` / `pnpm dev:story` | Start one app (ports above) |
| `pnpm check` | Lint + typecheck + test across the workspace — run before finishing |
| `pnpm typecheck` | `tsc --noEmit` in every package |
| `pnpm test` / `pnpm lint` / `pnpm build` | Workspace-wide via Turborepo |
| `pnpm --filter @visual-flow/<pkg> test` | One package (e.g. `story-core`) |
| `pnpm --filter @visual-flow/web add <pkg>` | Add a dependency |

## Feature map

Start here to find a feature. Docs carry status and user stories; code columns are entry points, not exhaustive.

| Feature | Docs | Code entry points | Tests |
|---------|------|-------------------|-------|
| Slide editor (deck) — *parked* | `docs/product-modules/slide-editor/` | `app/[locale]/(app)/slide-editor/`, `components/slide-editor/`, `components/editor/`, `stores/editor-store.ts`, `stores/undo-redo-store.ts` | `stores/__tests__/` |
| Slide visuals (atoms, molecules, widgets, layouts) — *parked* | `docs/product-modules/slide-visuals/` | `components/slide-ui/` (`atoms/`, `molecules/`, `widgets/`, `layouts/`), `config/widget-schemas.ts` | `components/slide-ui/**/__tests__/` |
| Deck rendering + animation — *parked* | `docs/technical-architecture/overview.md` §3.3, `smart-cards-and-menu-layouts.md` | `components/animation/` (`SlideFrame`, `ItemRenderer`, `AnimationLayer`), `services/animation/` | `components/animation/__tests__/` |
| Web player / sharing — *parked* (the `/slide-play` route was removed) | `docs/product-modules/slide-player/` | `app/[locale]/play/`, `app/[locale]/embed/`, `components/player/`, `lib/sharing/` | — |
| Video export (deck) — *parked* | `docs/product-modules/slide-editor/preview-and-export/` | `app/[locale]/(app)/slide-play-video/`, `components/slide-play-video/`, `remotion/`, `services/export/`, `app/api/exports/` | — |
| Voice / narration | `docs/product-modules/slide-editor/narration-and-voice/` | `lib/tts/`, `services/sync/`, `components/slide-editor/ScriptPanel.tsx` | — |
| AI assistant | `docs/product-modules/slide-editor/ai-assistant/` | `lib/ai/`, `app/api/ai/`, `components/ai/` | — |
| Story engine | `docs/product-modules/story/`, ADR-002, `story-frame-layout.md`, `story-authoring.md` | `packages/story-core/src/` (`timeline.ts`, `outline.ts`, `speech.ts`, `validate.ts`, `layout.ts`, `camera.ts`, `stroke.ts`, `sequence.ts`, `free/` (free scenes: helpers, assembly, checks), `fixtures/`) | `packages/story-core/src/__tests__/` |
| Story element library: kind registry, nested elements, `group`, `card`, `decompose` | `docs/product-modules/story/element-library.md` | `packages/story-core/src/kinds.ts`, `nesting.ts`, `verbs/children.ts`, `verbs/cards.ts`, `verbs/decompose.ts`, `verbs/count.ts`, `verbs/connect.ts`, `lint.ts` (off-frame lines), `stroke.ts` (elbows); `apps/story/src/components/Stage.tsx`, `SlotFace.tsx`, `Strokes.tsx` | `packages/story-core/src/__tests__/kinds.test.ts`, `nesting.test.ts`, `timeline-nesting.test.ts`, `verbs-group.test.ts`, `composites.test.ts`, `stats-lists.test.ts`, `card-look.test.ts` |
| Story authoring UX and roadmap | `docs/product-modules/story/authoring-experience.md`, `roadmap.md`, `element-library.md` | — (product docs) | — |
| Story use-case catalogue | `docs/product-modules/story/use-cases/` (README: categories, fields, waves) | `packages/story-core/scripts/check-use-cases.ts`, `scripts/use-cases/` (`acceptance.ts`: criteria checks, `STRICT_CATEGORIES`; runs as story-core `lint`), acceptance criteria in `docs/product-modules/story/use-cases/acceptance/`, data sets in `packages/story-core/src/fixtures/data-sets/` | `packages/story-core/src/__tests__/use-cases-catalogue.test.ts`, `use-cases-acceptance.test.ts`, `data-sets.test.ts` |
| Story motion verbs (story script) | `docs/product-modules/story/motion-verbs.md` | `packages/story-core/src/verbs/` (`script.ts`, `builder.ts`, `common.ts` (entrances, exits, stagger), `grow`, `reshape`, `zoom` (was `drill`), `travel`, `explain`, `focus`, `decompose`, `count`, `connect`, `children.ts`, `cards.ts`, `free-space.ts`, `regroup.ts`, `fade-first.ts`, `boxes.ts`, `typing.ts`, `generate.ts`, `place*.ts` (the `place` verb: whole picture, regions, derived motion)), `lint.ts` (picture overlap and cut-off lint), `fixtures/verb-demos.ts`, `apps/story/scripts/` | `packages/story-core/src/__tests__/verbs*.test.ts`, `timeline-stagger.test.ts`, `boxes.test.ts`, `fade-first.test.ts`, `regroup.test.ts`, `typing.test.ts`, `place*.test.ts`, `picture-lint.test.ts` |
| Story in the slide editor | `docs/product-modules/story/README.md` (Editor frames, Story groups) | `apps/web/src/components/slide-editor/story/` | — |
| Story brief → storyboard spec / outline → storyboard (authoring steps 2–3) | `docs/product-modules/story/key-snapshot-storyboard-plan.md` (master plan, status), `docs/product-modules/story/plans/key-snapshot-layouts/` (master plan, `vocabulary.md`, `tests/`), ADR-003 (`docs/technical-architecture/adr-003-key-snapshot-picture.md`), `storyboard-spec-guide.md`, `authoring-experience.md`, `outline-authoring-guide.md`, `roadmap.md` (M3) | `packages/story-core/src/storyboard-spec.ts` (spec v2: types, parse, format), `spec-items.ts`, `spec-fields.ts`, `spec-draft.ts` (JSON draft), `layouts/` (`catalogue.ts` layout registry, `entries/`, `catalogue-text.ts`, `via.ts` camera moves, `via-picture.ts`), `verbs/spec-cast.ts`, `spec-content.ts`, `spec-elements.ts`, `spec-fit.ts`, `spec-check.ts`, `spec-compare.ts`, `verbs/from-spec.ts` (`compileStoryboardSpec` → `place`), `verbs/place*.ts` (the `place` verb), `verbs/generate-spec.ts`, `verbs/revise-spec.ts`, `fixtures/specs.ts`, `apps/story/scripts/run-briefs.ts` + `scripts/briefs/cases.json` and `scripts/briefs/kl2…kl5.json` (brief batch runner: `draft`, `revise`, `show`, `measure`; test plan, list of tested use cases (`tested-use-cases.md`) and reports in `docs/product-modules/story/test-plans/`, KL sets in `docs/product-modules/story/plans/key-snapshot-layouts/tests/`), `packages/story-core/src/authoring-outline.ts`, `verbs/generate-outline.ts` (`generateOutline`), `verbs/from-outline.ts` (`outlineToScript` baseline), `verbs/generate.ts` (`outline` input, `outlineShapeIssues`), `fixtures/outlines.ts`; `apps/story/src/app/api/spec-agent/`, `revise-agent/`, `outline-agent/`, `test-runs/`, `models/`; `apps/story/src/lib/server/models/` (model providers: Anthropic, OpenAI, Google, Ollama; `.env.example`) (test log, files in `apps/story/test-runs/`); `apps/story/src/components/lab/` (`StoryboardSheet` (contact sheet of a test set), `BriefPanel`, `SpecPanel`, `TestRunsPanel`, `test-runs.ts`, `PanelSection`, `OutlineEditor`, `OutlineSupport`, `Storyboard`, `StoryboardSection`, `StoryboardFrame`, `StoryboardPrint`, `review.ts`, `revision.ts`), `apps/story/src/app/lab/storyboard/` | `packages/story-core/src/__tests__/storyboard-spec.test.ts`, `replay.test.ts` (specs of the KL6 round in `src/fixtures/replay-specs/`; 18 of them are player demos, `fixtures/use-case-demos.ts`), `spec-text.test.ts`, `layout-catalogue.test.ts`, `spec-draft.test.ts`, `spec-cast.test.ts`, `spec-check.test.ts`, `from-spec.test.ts`, `place*.test.ts`, `generate-spec.test.ts`, `revise-spec.test.ts`, `authoring-outline.test.ts`, `generate-outline.test.ts`, `from-outline.test.ts`, `verbs-generate.test.ts`; `apps/story/src/lib/server/models/__tests__/` |
| Story script lab (dev) | `docs/product-modules/story/motion-verbs.md#script-lab`, `script-authoring-guide.md` | `apps/story/src/app/lab/`, `apps/story/src/components/lab/`, `apps/story/src/app/api/` (`scripts`, `story-agent`), `apps/story/src/lib/server/`, `apps/story/scripts/`, `.claude/skills/story-agent/` | `packages/story-core/src/__tests__/verbs-script.test.ts`, `verbs-generate.test.ts` |
| Story maps (MP1 to MP5 done: the world, Western Europe, all of Europe, Swiss cantons, German states; highlight, colour by value, markers, zoom into a country with numbers, a region that opens into its map or stands in a corner, a map that tips back, countries that rise out of it, a photo in a country) | `docs/product-modules/story/maps.md`, ADR-004 (`docs/technical-architecture/adr-004-story-maps.md`), `docs/product-modules/story/plans/story-maps/` (master plan, phase files), `use-cases/maps.md`, `use-cases/acceptance/` | `packages/story-core/src/maps/` (index, projection, colour scale, paint, name sizes, `stack.ts`: which map lies on which, `tilt.ts`: where things are seen on a tilted map, `raise.ts`: heights, `photo.ts`: place and drift of a photo, `half.ts`: a map in one half of the view, `flags.ts`: flags of countries), `verbs/tilt-map.ts` (`tilt`), `verbs/raise-regions.ts` (`raise`), `verbs/highlight.ts`, `verbs/highlight-markers.ts`, `verbs/mark.ts`, `verbs/zoom-region.ts`, `verbs/region-numbers.ts`, `verbs/name-place.ts`, `verbs/exchange.ts` (`replace`), `verbs/open-map.ts` (`open`), `verbs/map-corner.ts` (`decompose` into a corner), `verbs/swap.ts`, `verbs/script-map-steps.ts` (step schemas), `verbs/map-side.ts` (`mapAt`: the map in one half of the frame), `verbs/map-*.ts`, `validate-maps.ts`, `name-advice.ts`; `packages/story-maps/` (map build in `scripts/`, coarse and fine outlines, `loadOutlines`); `apps/story/src/components/` (`MapFace`, `MapRegionFace`, `MarkerFace`, `MapHatch`, `LegendFace`, `map-layer.ts`, `map-border.ts`, `map-view.ts`, `marker-ink.ts`, `use-map-outlines.ts`, `photos.ts` and `PhotoFill` (photos in countries), `FlagFill`, `tilt/`: tilted maps and raised countries), `apps/story/scripts/uc-map-*.script.json`, `map-*.script.json`, `apps/story/public/photos/` with `scripts/photos/SOURCES.md`; `packages/story-core/src/fixtures/data-sets/` (`market-entry`, `sales-by-country`, `offices`, `customers-by-canton`, `sales-by-state`, loader `index.ts`), `packages/story-core/scripts/check-use-cases.ts` and `scripts/use-cases/` (checker with acceptance criteria) | `packages/story-core/src/__tests__/acceptance/` (tests named by criterion: `maps`, `maps-markers-zoom`, `maps-regions`, `maps-legend`, `maps-world`, `maps-angled`, `maps-photo`, `maps-split`), `map*.test.ts` (several maps in one story: `map-chains`), `validate-maps.test.ts`, `map-region-kind.test.ts`, `verbs-highlight.test.ts`, `zoom-region.test.ts`, `region-numbers.test.ts`, `name-place.test.ts`, `verbs-open.test.ts`, `verbs-corner.test.ts`, `verbs-swap.test.ts`, `verbs-tilt.test.ts`, `verbs-raise.test.ts`, `map-side.test.ts`, `legend.test.ts`, `label-*.test.ts`, `name-advice.test.ts`, `data-sets.test.ts`, `use-cases-*.test.ts`; `packages/story-maps/src/__tests__/`, `scripts/**/__tests__/`; `apps/story/src/components/__tests__/map-*.test.ts`, `tilted-*.test.ts`, `raised-paths.test.ts`, `photo*.test.ts`, `flag-stage.test.ts` |
| Story voice (VS1 done: record and transcribe in the Script lab; VS2 and VS3 built, test round to come: pictures, captions and items that a line names follow the recording in the lab's player; a picture can stay for several speech segments (TS2); six demos without sound) | `docs/product-modules/story/voice.md`, ADR-005 (`docs/technical-architecture/adr-005-voice-drives-the-story.md`), `docs/product-modules/story/plans/voice-sync/` (master plan, phase files), `use-cases/voice.md`, `use-cases/acceptance/voice.md` | `packages/story-core/src/fixtures/data-sets/voice-*.json` (test transcripts), `packages/story-core/src/voice/` (transcript, story lines, `align.ts` (words to lines), `match.ts` (`matchVoice`), `retime.ts`, `project-voice.ts`, `captions.ts`; items on their words: `item-names.ts`, `cues.ts`, `arrivals.ts`, `stretch.ts`, `pacing.ts`), `apps/story/scripts/uc-voice-001.script.json`, `uc-voice-003.script.json`, `uc-voice-005.script.json` to `-007`, `apps/story/src/components/` (`voice-demos.ts`, `use-media-playhead.ts`, `use-story-clock.ts`, `TimingSwitch.tsx`, `SoundSwitch.tsx`, `Captions.tsx`, `single-sound.ts`), `apps/story/src/lib/wav.ts`, `lib/voice-change.ts`, `lib/voice-record.ts`, `lib/server/voice-dir.ts` (one folder for all worktrees), `lib/server/transcribe/` (Google, starts and ends of words), `app/api/voice/`, `app/api/transcribe/`, `components/lab/VoicePanel.tsx`, `VoiceViews.tsx`, `VoiceTranscript.tsx`, `recording.ts`, `use-recorder.ts`, `use-saved-voice.ts`, `use-lab-voice.ts` | `packages/story-core/src/__tests__/data-sets.test.ts`, `voice-*.test.ts`, `acceptance/voice-001.test.ts`, `acceptance/voice-002.test.ts`, `acceptance/voice-003.test.ts`, `acceptance/voice-005.test.ts` to `-007`, `several-segments*.test.ts`, `line-breaks.test.ts`; `apps/story/src/components/__tests__/voice-demos.test.ts`, `story-viewer-voice.test.ts`, `use-media-playhead.test.ts`; `apps/story/src/lib/__tests__/wav.test.ts`, `lib/server/transcribe/__tests__/`, `lib/server/__tests__/voice-store.test.ts`, `voice-store-failures.test.ts`, `voice-dir.test.ts`, `app/api/voice/__tests__/`, `app/api/transcribe/__tests__/`, `components/lab/__tests__/recording.test.ts`, `voice-*.test.ts`, `use-*-voice.test.ts`, `script-lab-voice.test.ts` |
| Story script to draft (TS0 done; TS1 done: segments, generated voice, *Use my script* in the lab; TS2 built: pictures that stay while the speech goes on; TS3: *Draft animation* in the lab done, drafts accepted in a test round) | `docs/product-modules/story/script-to-draft.md`, `docs/product-modules/story/plans/script-to-draft/`, ADR-006 (`docs/technical-architecture/adr-006-script-to-draft.md`) (master plan, phase files), UC-VOICE-004 to 007 in `use-cases/voice.md` and `use-cases/acceptance/voice.md`, roadmap section *From script to draft* | `packages/story-core/src/voice/narration.ts` (`splitSegments`, `segmentTimes`), `voice/scene-notes.ts` (scenes the author describes in the script: `# title`, `> what it shows`, never spoken; `scenePlan`, `sceneRequest`), `speech.ts` (segments of a beat and of a line), `verbs/builder.ts`, `apps/story/src/lib/narration.ts`, `apps/story/src/lib/server/speak/`, `google-interactions.ts`, `lib/server/transcribe/script-end.ts` (a generated voice ends with the script), `apps/story/src/app/api/speak/`, `apps/story/src/components/lab/` (`NarrationPanel`, `SegmentList`, `StartPanel`, `use-narration.ts`, `narration-view.ts`, `beat-lines.ts`, `use-animation-draft.ts` (the flow of *Draft animation*), `animation-draft.ts`, `DraftProgress.tsx`, `story-files.ts`, `story-script.ts` (where the script of the story on screen is)); the draft in the engine: `packages/story-core/src/narration-draft.ts`, `verbs/generate-narration.ts`, `check-narration.ts`, `segment-marks.ts`, `narration-times.ts`, `narration-report.ts` (what can be counted in a draft), `revision-request.ts`; `apps/story/src/lib/server/narration-runs.ts` (`run-briefs report`), `apps/story/scripts/briefs/narrations.json` (the four scripts as a set), `lib/server/guide.ts` (`loadScriptSpecGuide`), `app/api/spec-agent/`, `app/api/revise-agent/` | `apps/story/scripts/script-*.narration.md` (four test scripts, TS0.2), `packages/story-core/src/__tests__/acceptance/txt-001.test.ts`, `acceptance/txt-002.test.ts`, `narration-draft.test.ts`, `segment-marks.test.ts`, `check-narration.test.ts`, `generate-narration.test.ts`, `narration-times.test.ts`, `narration-report.test.ts`, `revise-narration.test.ts`, `voice-narration.test.ts`, `acceptance/voice-004.test.ts`, `scene-notes.test.ts`; `apps/story/src/lib/__tests__/narration.test.ts`, `lib/server/speak/__tests__/`, `lib/server/transcribe/__tests__/script-end.test.ts`, `lib/server/__tests__/google-interactions.test.ts`, `narration-runs.test.ts`; `apps/story/src/components/lab/__tests__/narration-view.test.ts`, `use-narration.test.ts`, `narration-panel.test.ts`, `script-lab-narration.test.ts`, `script-lab-edits.test.ts`, `beat-lines.test.ts`, `storyboard-segments.test.ts`, `animation-draft.test.ts`, `use-animation-draft.test.ts`, `script-lab-draft.test.ts`, `story-files.test.ts`, `apps/story/src/app/api/speak/__tests__/`, `spec-agent/__tests__/`, `revise-agent/__tests__/` |
| Story visual standard (scorecard from outside films; Phase 1 of *why the drafts look plain*: counts, demo sorting, gold version) | `docs/product-modules/story/visual-standard.md`, `docs/product-modules/story/test-plans/visual-appeal-phase1.md`, `docs/product-modules/story/plans/visual-appeal/` (`to-fix.md`, `next-rounds.md`: motion style and judges, `authoring-levels.md`), `docs/product-modules/story/plans/pattern-gallery/` (`master-plan.md`, `gallery.md`: status per pattern and version) | `packages/story-core/src/verbs/variety-report.ts` (`varietyReport`), `variety-changes.ts`, `variety-items.ts`, `variety-source.ts`, `fixtures/gold-warehouse.ts`; `apps/story/src/lib/server/variety-table.ts`, `apps/story/scripts/run-briefs.ts` (command `variety`), `warehouse-spec-only.spec.md`, `apps/story/src/components/demo-stories.ts` (demos of the player); pattern gallery: `apps/story/gallery/` (entries, `marks.json`), `apps/story/src/lib/gallery-types.ts`, `lib/server/gallery.ts`, `gallery-marks.ts`, `gallery-delete.ts` (Delete a version, kept in `test-runs/gallery-deleted/`), `app/api/gallery/`, `app/lab/gallery/`, `components/lab/gallery/`; free stories by a model (version D): `apps/story/gallery/free-scene-guide.md`, `lib/server/free-story.ts` (prompt, retry and revise notes), checks in `packages/story-core/src/free/faults.ts`, `app/api/free-agent/`, `apps/story/scripts/free-run.ts` (answers in `test-runs/gallery-free/`), `scripts/briefs/gallery-g1.json`; design checks fed back to the model: `packages/story-core/src/free/design-faults.ts`; drawings a model makes itself (ADR-007): `packages/story-core/src/drawing.ts`, `apps/story/src/components/DrawingFace.tsx`, `Element.look` in `types.ts`; the judge model: `apps/story/gallery/judge-rubric.md`, `lib/judge-stills.ts`, `judge-types.ts`, `judge-report.ts`, `lib/server/judge.ts`, `judge-notes.ts`, `app/api/judge/`, `app/lab/gallery/still/`, `components/lab/gallery/JudgeStill.tsx`, `JudgeNotes.tsx`, `apps/story/scripts/judge-run.ts` (stills and answers in `test-runs/gallery-judge/`) | `packages/story-core/src/__tests__/variety-report.test.ts`, `gold-warehouse.test.ts`, `apps/story/src/lib/server/__tests__/variety-table.test.ts`, `gallery.test.ts`, `gallery-entries.test.ts`, `apps/story/src/app/api/gallery/__tests__/`, `apps/story/src/components/lab/gallery/__tests__/`, `lib/server/__tests__/free-story.test.ts`, `app/api/free-agent/__tests__/`, `judge.test.ts`, `judge-notes.test.ts`, `lib/__tests__/judge-*.test.ts`, `app/api/judge/__tests__/`, `packages/story-core/src/__tests__/free-design-faults.test.ts`, `free-assemble.test.ts`, `drawing.test.ts`, `apps/story/src/components/__tests__/drawing-face.test.ts` |
| Story mixed mode and key-frame gallery (a model picks layouts or free per scene; v2 of the use cases; key frames with labels and marks) | `docs/product-modules/story/plans/mixed-mode/master-plan.md` (results, lessons, advice on main key snapshots; `prompts/`: the instructions of each mode), `minimal-guide-proposal.md` (levels of presets, L0, rounds 1 and 2), `business-set-plan.md` (business use cases, a panel instead of the card, key frames first), `docs/product-modules/story/plans/key-frame-gallery/proposal.md` | `apps/story/mixed/` (guide, the three choice variants; `l0/`: the guide of free scenes with building blocks and their limits, `core.md` that never changes and `parts/` (style, pace, colours) chosen per run, `GUIDE_PARTS` in `mixed-guide.ts`, `mixed-run --pace`), `apps/story/src/lib/server/mixed-guide.ts`, `mixed-story.ts`, `mixed-join.ts`, helpers of a free scene, in the engine: `packages/story-core/src/free/` (`helpers.ts`: `expandFreeScene`, inline cards; panels and their presets: `panel.ts`; `arrange`: `arrange.ts`; `reveal` (was `build`): `reveal.ts`; the move helpers `slots` (was `fill`; snapshot) and `stagger` (transition): `moves.ts`; old field names: `aliases.ts`; templates the model defines: `templates.ts`; a free scene or answer as a project: `assemble.ts`), a panel's own look (corners, shadow, border, fill): `components/paper-look.ts`, `app/api/mixed-agent/`, `apps/story/scripts/mixed-run.ts`, `mixed-words.ts`, `mixed-gallery.ts`, `run-http.ts`, `apps/story/gallery/use-cases/` (pattern group *Use cases (mixed mode)*), `gallery/use-cases-l0/` (new words, group *Use cases L0 (new words)*; `mixed-run --group`), `gallery/business/` (group *Business*: 16 recurring presentations and process flows; sub-sets in `scripts/briefs/business.json`, `mixed-run --group business --set <name>`; `words.scenes.md` beside the words: the author's scenes, sent with them); v2 of the use cases: `apps/story/use-cases/v2/`, `lib/server/use-cases-v2.ts`, `app/api/use-cases/v2/`, `components/use-case-versions.ts`, `UseCaseRow.tsx`, `use-v2.ts`, `voice-demos.ts` (`withDemoVoice`); key frames: `packages/story-core/src/frame-labels.ts`, `apps/story/src/lib/key-frame-types.ts`, `lib/server/key-frames.ts`, `frame-marks.ts`, `app/api/key-frames/`, `app/review/frames/`, `components/review/`, marks in `apps/story/gallery/frame-marks.json`; top bar: `components/SiteBar.tsx`, `site-areas.ts`; player's key-frame rail and inspector: `components/KeyFrameRail.tsx`, `FrameInspector.tsx`, `JsonTree.tsx`, `lib/frame-origins.ts`, `lib/frame-layout.ts` (frame layout and panels), `lib/frame-motion.ts` (motion into a frame), answers beside each v2 (`use-cases/v2/<id>.answer.json`); the player's *Motion verbs* section (one demo per verb of the story script: `components/verb-demos.ts`, scripts in `apps/story/scripts/`, `verb-boxes` and `verb-regroup` written for it; test `components/__tests__/verb-demos.test.ts`); the player's *Growing boxes* demos (five forms of boxes that fill, grow, open and move, written as free-scene answers): `lib/server/box-demos.ts`, `scripts/box-demos.ts` (writes `components/box-demos/*.project.json`), `components/box-demos.ts` | `apps/story/src/lib/server/__tests__/mixed-story.test.ts`, `mixed-guide.test.ts`, `use-cases-v2.test.ts`, `key-frames.test.ts`, `gallery-entries.test.ts`, `box-demos.test.ts`, `apps/story/src/app/api/mixed-agent/__tests__/` (the question after an answer, `--ask-helpers`); `packages/story-core/src/__tests__/free-*.test.ts`, `frame-labels.test.ts`; `apps/story/src/lib/__tests__/frame-origins.test.ts`, `frame-layout-motion.test.ts`; `apps/story/src/components/__tests__/paper-look.test.ts`, `use-case-row.test.ts`, `voice-v2.test.ts`, `site-areas.test.ts`, `components/review/__tests__/` |
| Story frame areas (spec v3, `InProgress`, plan P0 to P7; P3 built: the areas engine, free scenes with areas; P4 and P5 built the twelve reference stories by hand in spec v3 (player section *Frame areas*, gallery versions `v3-hand`); P5 (in review): diagrams, the move presets `walkthrough`, `pin`, `dim`, `lit`, the compact look, the title morph, the view anchor; to come: the spec v3 guide) | `docs/product-modules/story/frame-areas/` (`README.md` with diagrams in `diagrams/`, `terms.md`, `migration.md`), `docs/product-modules/story/plans/frame-areas/` (master plan, phase files), ADR-008 (`docs/technical-architecture/adr-008-frame-areas.md`) | `packages/story-core/src/areas/` (`types.ts`, `schema.ts`, `roles.ts`, `templates.ts`, `parse.ts`, `tracks.ts`, `resolve.ts`, `contents.ts`, `needs.ts`, `continuity.ts`, `drawn.ts`, `picture.ts`, `free-fields.ts`, `move-timing.ts`, `checks.ts`, `stored.ts`, `leaf-fit.ts` (`loneTextBox`, `packedBoxes`, `insetBox`), `diagram.ts`, `fade.ts`, `compact.ts`, `walkthrough.ts`, `pin.ts`, `texts.ts`, `stat-widths.ts`, `anchor-fields.ts`), `packages/story-core/src/anchor.ts` (the view anchor in the timeline), `packages/story-core/src/free/steps.ts`, `free/timing.ts`, `free/still-faults.ts` (camera shape, texts that overlap, in every still), `free/fields.ts` (the fields a free answer may write), `packages/story-core/src/free/helpers.ts` (free scenes with pictures with areas; the other free helpers in `free/`), `packages/story-core/src/free/story.ts` (`assembleFreeStory`: an answer with several scenes as one project), `apps/story/frame-areas/` (hand-written v3 answers and their projects), `apps/story/scripts/frame-areas.ts`, `apps/story/src/components/frame-area-demos.ts`, `apps/story/src/components/view-layer.ts` (anchored elements drawn above the world), `apps/story/src/lib/server/frame-areas.ts` | `packages/story-core/src/__tests__/areas-*.test.ts` (P5: `areas-diagrams.test.ts`, `areas-anchor.test.ts`, `areas-fade.test.ts`, `areas-compact.test.ts`, `areas-walkthrough.test.ts`, `areas-pin.test.ts`, `areas-texts.test.ts`, `areas-gaps.test.ts`), `anchor.test.ts`, `area-*.test.ts`, `free-story.test.ts`, `free-malformed.test.ts`, `still-faults.test.ts`, `free-fields.test.ts`, `apps/story/src/lib/server/__tests__/frame-areas.test.ts`, `apps/story/src/components/__tests__/view-layer.test.ts` |
| Story web player | `docs/product-modules/story/storyline-playback.md`, `vocabulary-and-theme.md` | `apps/story/src/components/` (`Player`, `StoryViewer`, `Stage`, `StorylineStrip`, `IconGlyph`, `Strokes`), `apps/story/hyperframes/` (parked) | — |
| Story demo: Beyond slides | `docs/product-modules/story/beyond-slides-demo.md` | `packages/story-core/src/fixtures/projects/beyond-slides.json` | `packages/story-core/src/__tests__/beyond-slides.test.ts` |
| Story data structures (dev page, `/en/data-structures`) | `docs/product-modules/story/beyond-slides-demo.md` | `app/[locale]/(app)/data-structures/`, `components/dev/` | `components/dev/__tests__/` |
| Demos | `docs/product-modules/demo/` | `app/[locale]/(app)/demo/`, `transitions-demo/`, `components/demo/`, `components/transitions-demo/`, `config/demo-slides.ts` | `components/demo/__tests__/`, `components/transitions-demo/__tests__/` |
| Projects / presentations library | `docs/product-modules/user-profile/` | `app/[locale]/(app)/dashboard/`, `presentations/`, `components/projects/`, `components/presentations/`, `services/projects/`, `services/presentations/`, `app/api/presentations/` | — |
| Billing | `docs/product-modules/user-profile/subscription-billing.md`, `pricing/` | `lib/stripe/`, `lib/usage/`, `components/billing/`, `app/api/billing/`, `app/api/webhooks/stripe/` | — |
| Auth / tenants | `docs/product-modules/auth/` | `app/[locale]/(auth)/`, `app/[locale]/auth/`, `lib/auth/`, `lib/supabase/`, `components/auth/`, `app/api/tenants/` | — |
| Marketing / pricing pages | `docs/product-modules/home-page/`, `pricing/` | `app/[locale]/(marketing)/` | — |

Paths under `app/`, `components/`, `stores/`, `lib/`, `services/`, `config/`, `remotion/` are relative to `apps/web/src/`.

## Glossary

The deck and the story reuse some words with **different meanings** — check which product you are in.

| Term | Deck (`apps/web`, ADR-001, parked) | Story (`story-core`, ADR-002) |
|------|----------------------------|-------------------------------|
| Project | — | The presentation: one story, speech, theme, assets |
| Story | — | The storyline: elements, snapshots, scenes, transitions |
| Scene | Behaviour slice of one slide's widgets (`Slide.scenes`, `WidgetStateLayer`) | A part of the storyline (with a title): ordered list of beats |
| Snapshot | — | One still (the picture): a box per element, optional camera. Belongs to no scene; reusable |
| Key / interim snapshot | — | `Snapshot.kind`. Key = a "slide" the audience sees in step mode (default). Interim = an in-between step for the author; never a stop |
| Beat | — | One use of a snapshot inside exactly one scene, with one speech segment. Join and return reuse a snapshot |
| Element | Deprecated flat `SlideElement` | Stable id + content, persists across scenes |
| Transition | Slide-to-slide effect | Interpolated move between snapshots |

Deck-only: **SlideItem** = `LayoutItem | CardItem | AtomItem` tree in `Slide.items` (`Slide.elements` is deprecated); **WidgetStateLayer** = enter/exit/interaction behaviour per scene; **Section** = group of slides.

## Core deck architecture

- **SlideItem tree** — recursive discriminated union; see `apps/web/src/types/AGENTS.md`.
- **Scenes + Widget State Layers (ADR-001)** — content (scene) is separate from behaviour (layer). Changing animation mode only edits the layer; scene count and notes survive. Expand/collapse is widget behaviour, not a scene.
- **Three-layer web player** inside `SlideFrame`: Layout (z:0, `ItemRenderer`) → Animation (z:50, motion.dev flights) → HUD (z:100).
- **Remotion isolation** — Remotion only under `/slide-play-video`, lazy via `next/dynamic({ ssr: false })`, fed by `flattenItemsAsElements()`. Never import Remotion in the web player or motion.dev in compositions.

## Coding standards (all code)

- TypeScript strict; no `any` (use `unknown` + guards). `interface` for shapes, `type` for unions; discriminated unions for variants.
- **Immutable updates only** — never mutate state in place (React, Zustand, undo/redo depend on it).
- Imports: `@/` alias in `apps/web`; at most `../../`; named exports (default only for Next.js pages/layouts).
- Files 200–400 lines typical, **800 max**; functions < 50 lines; one component per file; feature-based folders.
- Naming: PascalCase components/types/component files; camelCase functions; kebab-case utility files; `UPPER_SNAKE` constants; booleans `is/has/should/can`.
- Errors handled explicitly; API routes return `{ error }` with proper status. Validate external input with Zod at boundaries.
- No `console.log`, commented-out code, magic values, or `// TODO` without an issue reference.

## Security

- No secrets in code; env vars only (see `.env.example`); never commit `.env*`.
- Protected API routes check `supabase.auth.getUser()` (401/403). Stripe webhooks verify signatures.
- Every user-data table has RLS; app code also filters by tenant. Admin Supabase client only in webhooks/migrations/scripts.
- Rate-limit mutations and expensive calls (AI, TTS, export). Signed, expiring R2 URLs. No internal details in error responses.

## Testing

- Vitest + Testing Library (`user-event` over `fireEvent`); Arrange-Act-Assert; mock external services, never call real APIs.
- Co-locate tests in `__tests__/` next to the code. Test business logic, behaviour, validation, type guards — not styling or library internals.
- Targets: 80%+ business logic (stores, lib, services, story-core), 60%+ components.
- Pattern references: `apps/web/src/stores/__tests__/undo-redo.test.ts`, `apps/web/src/components/animation/__tests__/ItemRenderer.test.tsx`, `packages/story-core/src/__tests__/timeline.test.ts`.

## Git

- Conventional Commits: `type(scope): description` — types `feat fix refactor docs test chore perf ci style`; scopes e.g. `editor player animation remotion story auth billing api types stores i18n ui`.
- Branches `type/short-description`; small focused commits; don't mix refactors with features.
- PRs: summary + test plan; squash-merge.

## Before you finish

1. `pnpm check` passes (or the package-filtered equivalent for what you touched).
2. Update the feature's doc in `docs/product-modules/` and its **Status** (`ToDo` / `InProgress` / `Done`), and roll status up to parent READMEs.
3. If you added a feature, entry folder, or test location, update the [Feature map](#feature-map).
4. Architecture changes → `docs/technical-architecture/` (new ADR if a decision was made).

## Documentation

- `docs/product-summary/` — vision, ICP, MVP scope (MVP doc predates the 2026-02 pivot and ADR-002; treat tech details there as historical).
- `docs/product-modules/` — feature specs by module; templates in `_templates/`. Slide-editor docs are grouped by **task cluster** (deck-management, element-editing, animation-and-timing, narration-and-voice, theming, ai-assistant, preview-and-export, `_reference/`); `slide-editor/README.md` has the feature-to-UI-zone matrix.
- `docs/technical-architecture/` — `overview.md`, ADRs (`architecture-decisions.md` index), story frame layout and authoring.

Status values everywhere: `ToDo`, `InProgress`, `Done`, and `Parked` (legacy deck docs: kept, not worked on). Feature tables carry a **Status** column; user stories carry it in the heading (e.g. `#### US-CVS-001: View Slide Preview — \`ToDo\``); parent READMEs show the aggregate.

## Scoped rules

Read the nested file before editing code in that folder (Claude Code loads them automatically through the sibling `CLAUDE.md`):

| Area | File |
|------|------|
| React components, shadcn, Tailwind, next-intl | `apps/web/src/components/AGENTS.md` |
| Deck data model (`SlideItem`, scenes, layouts) | `apps/web/src/types/AGENTS.md` |
| Zustand stores | `apps/web/src/stores/AGENTS.md` |
| Web animation layer | `apps/web/src/components/animation/AGENTS.md` |
| Remotion video | `apps/web/src/remotion/AGENTS.md` |
| API routes | `apps/web/src/app/api/AGENTS.md` |
| Supabase / data access | `apps/web/src/lib/supabase/AGENTS.md` |
| Story engine | `packages/story-core/AGENTS.md` |
