# Story playback

> **Status:** `InProgress`
> **MVP:** Yes

The story player plays a narrative as a sequence of stills. A transition moves the same slots from one still to the next. The browser preview and the video export both sample the picture at a time, so a move is a function of progress, not a running clock. The project, and how it sits beside the deck editor, is the [story model](./model.md).

| Feature | What it covers | Status |
|---------|----------------|--------|
| [Story model](./model.md) | Project, scenes, beats, and snapshots, beside the deck editor | `Done` |
| [Motion curves](./motion.md) | Settle, arrive, depart, and linear moves, plus an optional arc | `Done` |
| [Frame layout](../../technical-architecture/story-frame-layout.md) | Grid and flex stills measured into boxes before playback | `Done` |
| [Sequence recipe](./sequence.md) | A row or column that grows, and an optional zoom, compiled into a story | `Done` |
| [Camera and path strokes](./camera-and-paths.md) | A window that moves apart from the boxes, and strokes that draw or flow | `Done` |
| [Story authoring](../../technical-architecture/story-authoring.md) | User intent, a later agent, the sequence recipe, and a project of free boxes | `InProgress` |
| Editor frames | Beats, sub-frames, static menu, and Play / Pause inside the slide editor | `Done` |
| Story groups | Grouped stories, Story / Group / All playback, and All, Group, and Story rulers | `Done` |

Playback of the demo stories is `http://localhost:3001` while `apps/story` is running. Topics, Topic details, the swap pair, Chapters, and Launch review open in the slide editor at `http://localhost:3000/en/slide-editor`. The previous deck is at `http://localhost:3000/en/slide-editor-old`.

## Code

| Kind | Path |
|------|------|
| Engine | `packages/story-core/src/` (rules: `packages/story-core/AGENTS.md`) |
| Engine tests | `packages/story-core/src/__tests__/` |
| Editor frames and story groups | `apps/web/src/components/slide-editor/story/` (`StoryCanvas`, `StoryBeatList`, `StoryRuler`, `use-story-playback.ts`) |
| Preview app | `apps/story/src/components/` (`Player`, `Stage`, `Strokes`) |
| Video export | `apps/story/hyperframes/` (see its README) |
