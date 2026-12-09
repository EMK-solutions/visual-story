# Story playback

> **Status:** `InProgress`
> **MVP:** Yes

The story engine is the product (see [Change 002](../../product-summary/key-product-changes.md#change-002--animation-engine-not-slides)). The story player plays a narrative as a sequence of stills. A transition moves the same slots from one still to the next. The browser preview and the video export both sample the picture at a time, so a move is a function of progress, not a running clock. The project, and how it sits beside the deck editor, is the [story model](./model.md).

| Feature | What it covers | Status |
|---------|----------------|--------|
| [Story model](./model.md) | Project, scenes, beats, and snapshots; key and interim snapshots; schema 2 | `Done` |
| [Storyline playback](./storyline-playback.md) | Storyline outline, estimated speech timing, auto-play and key-snapshot step mode | `Done` |
| [Vocabulary and theme](./vocabulary-and-theme.md) | Shapes, icon references (Lucide, custom SVG), tone roles and project theme | `Done` |
| [Project validation](./vocabulary-and-theme.md#validation) | Zod schema and reference checks for agent-written projects | `Done` |
| [Beyond slides demo](./beyond-slides-demo.md) | First end-to-end storyline: VisualStory vs. slides, one canvas, four scenes | `Done` |
| [Motion curves](./motion.md) | Settle, arrive, depart, and linear moves, plus an optional arc | `Done` |
| [Frame layout](../../technical-architecture/story-frame-layout.md) | Grid and flex stills measured into boxes before playback | `Done` |
| [Sequence recipe](./sequence.md) | A row or column that grows, and an optional zoom, compiled into a story | `Done` |
| [Camera and path strokes](./camera-and-paths.md) | A window that moves apart from the boxes, and strokes that draw or flow | `Done` |
| [Motion verbs](./motion-verbs.md) | `grow`, `reshape`, `zoom` (was `drill`), `travel`: a story script with no coordinates, compiled into a project | `Done` |
| [Motion verbs v2](./motion-verbs.md#entrances-and-exits) | `explain` (a main item and its parts), `focus` (a child becomes header or rail), entrances and exits from a frame side, the centre or an element, timing windows, lines that retract and meet box edges | `Done` |
| [Script lab](./motion-verbs.md#script-lab) | Intent → local model or Claude Code → story script, played in `/lab`; the [authoring guide](./script-authoring-guide.md) is the agents' instructions | `Done` |
| [Authoring experience](./authoring-experience.md) | The user journey: objective → outline → storyboard → visual vocabulary → animate → delivery mode → present; validation per section; delivery modes (presenter, review, narrated, recorded) | `InProgress` |
| [Roadmap](./roadmap.md) | Milestones M0–M7 from motion verbs to multi-topic projects | `InProgress` |
| [Use-case catalogue](./use-cases/README.md) | Presentation situations by category (lists, overview and details, structure, flow, timelines, comparison, data, relationships, emphasis, navigation), with review, engine support, demos and a checker | `InProgress` |
| [Element library](./element-library.md) | Built-in elements, nested elements that move as one and decompose, titled group boxes, custom widgets | `ToDo` |
| Delivery modes | Presenter notes, fixed-hold review, TTS, recorded voice ([authoring experience](./authoring-experience.md)) | `ToDo` |
| Multi-topic projects | Several storylines in one project, with a topic menu ([roadmap](./roadmap.md) M7) | `ToDo` |
| [Story authoring](../../technical-architecture/story-authoring.md) | User intent, a later agent, the sequence recipe, motion verbs, and a project of free boxes | `InProgress` |
| Editor frames | Beats, sub-frames, static menu, and Play / Pause inside the slide editor | `Done` |
| Story groups | Grouped stories, Story / Group / All playback, and All, Group, and Story rulers | `Done` |

Playback of the demo stories is `http://localhost:3001` while `apps/story` is running; **Beyond slides** opens first. Topics, Topic details, the swap pair, Chapters, and Launch review open in the slide editor at `http://localhost:3000/en/slide-editor`. The previous deck is at `http://localhost:3000/en/slide-editor-old`.

## Code

| Kind | Path |
|------|------|
| Engine | `packages/story-core/src/` (rules: `packages/story-core/AGENTS.md`) |
| Engine tests | `packages/story-core/src/__tests__/` |
| Editor frames and story groups | `apps/web/src/components/slide-editor/story/` (`StoryCanvas`, `StoryBeatList`, `StoryRuler`, `use-story-playback.ts`) |
| Web player | `apps/story/src/components/` (`Player`, `StoryViewer`, `Stage`, `StorylineStrip`, `IconGlyph`, `Strokes`, `use-playhead.ts`, `theme.ts`) |
| Demo project | `packages/story-core/src/fixtures/projects/beyond-slides.json` |
| Motion verbs and story script | `packages/story-core/src/verbs/` |
| Script lab and agent routes | `apps/story/src/app/lab/`, `apps/story/src/components/lab/`, `apps/story/src/app/api/`, `apps/story/scripts/` |
| Video export (parked, not in the MVP) | `apps/story/hyperframes/` (see its README) |
