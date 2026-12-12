# Feature: Storyline playback

> **Module:** Story playback
> **Status:** `Done`
> **Priority:** `P0-critical`
> **MVP:** Yes

## Overview

The web player shows a story the way an audience gets it: one continuous animation, with the key snapshots marked as the "slides" of the storyline. A story opens paused on its first picture. The **Play all** switch, off by default, sets how far Play goes.

- **Play all on** runs every beat to the end, interim snapshots included, at the speech timing.
- **Play all off** is step mode, the limited PowerPoint-like mode: **Play** takes one step.

In both, **→** (PageDown) plays the move into the next key snapshot and holds there. **←** (PageUp) goes back: from a held stop to the stop before it, and from partway through a move to the stop it left.

Space does the same as the Play button: it plays (one step, or everything) or pauses. **Restart** goes back to the first picture; with Play all on it also starts playing. Play at the end of the story does the same.

## Storyline strip

Under the stage, `StorylineStrip` draws:

- one segment per scene, labelled with `Scene.title`;
- a **dot per key snapshot stop**, which you can click to jump there (paused);
- a tick per interim snapshot, which you can also click to jump there (paused);
- the playhead.

The line below the strip reads "Key snapshot *n* of *N*: *title*". Captions (the current speech segment) are off by default, because the visuals come first; a checkbox turns them on.

## Outline

`storylineOutline(project)` returns the scenes, each beat with its snapshot kind, the time it is held, whether it is a join, and whether it is a stop. It also returns the ordered list of stops. `nextStop`, `previousStop` and `stopTime` drive step mode. A join (a scene that starts on the picture the last scene ended on) is not a second stop. A return to an earlier key snapshot is a stop again.

## Estimated speech timing

There is no audio yet. When a speech segment has no `durationSeconds`, `estimateSpeechSeconds(text)` gives its hold: 150 words a minute, at least 1.5 s. An explicit duration always wins, which is how a short interim hold or a silent beat is set. Real voice timing later fills `durationSeconds` from a recording's segments or from text-to-speech, and nothing else changes.

## Code

| Kind | Path |
|------|------|
| Engine | `packages/story-core/src/outline.ts`, `speech.ts`, `timeline.ts` |
| Player | `apps/story/src/components/Player.tsx`, `StoryViewer.tsx`, `StorylineStrip.tsx`, `use-playhead.ts` |
| Tests | `packages/story-core/src/__tests__/outline.test.ts` |
