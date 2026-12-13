'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  captionAt,
  choiceForTrigger,
  choiceSnapshot,
  directedMove,
  frameAt,
  heldSnapshotId,
  menuForSnapshot,
  nextStop,
  previousStop,
  projectDuration,
  stopTime,
  storylineOutline,
  type OutlineBeat,
  type Project,
} from '@visual-flow/story-core';
import { Captions } from './Captions';
import { Stage } from './Stage';
import { StorylineStrip } from './StorylineStrip';
import { useMapOutlines } from './use-map-outlines';
import { usePlayhead } from './use-playhead';

/**
 * Plays one project: the stage, the storyline strip, and the controls.
 * It starts paused. Play goes to the next key snapshot, or to the end when "Play all" is on.
 * Its controls and keys wait until the outlines of the story's maps are loaded; a jump on the strip before that keeps its time.
 * Give it a `key` per project so a new story starts from the beginning.
 */
export function StoryViewer({ project }: { project: Project }) {
  const [playAll, setPlayAll] = useState(false);
  // The pictures come first; a voice is easier to follow with its words.
  const [captions, setCaptions] = useState(project.voice !== undefined);
  const [menuChoiceByStory, setMenuChoiceByStory] = useState<Record<string, string>>({});
  const [pose, setPose] = useState<{ fromSnapshotId: string; toSnapshotId: string; progress: number } | null>(null);
  const duration = useMemo(() => projectDuration(project), [project]);
  const outline = useMemo(() => storylineOutline(project), [project]);
  const firstStop = outline.stops[0];
  /** Where a paused story starts: on its first picture, so the first step makes a visible move. */
  const restSeconds = firstStop?.startSeconds === 0 ? stopTime(firstStop) : 0;
  const { timeSeconds, setTimeSeconds, playing, setPlaying, playTo } = usePlayhead(duration, restSeconds);
  const isWaiting = useMapOutlines(project).status !== 'ready';
  const frame = frameAt(project, timeSeconds);
  const heldId = heldSnapshotId(project, timeSeconds);
  const menu = (heldId ? menuForSnapshot(project.story, heldId) : undefined) ?? project.story.menu;
  const menuLive = !playing && !!menu && heldId === menu.snapshotId;
  const menuChoiceId = menu ? (menuChoiceByStory[project.story.id] ?? menu.defaultChoiceId) : undefined;
  const shownSnapshotId = menu?.choices.find((choice) => choice.id === menuChoiceId)?.snapshotId;
  const stagePose =
    menuLive && menu?.presentation === 'rearrange' && (pose || shownSnapshotId)
      ? {
          ...(pose ?? {
            fromSnapshotId: shownSnapshotId ?? menu.snapshotId,
            toSnapshotId: shownSnapshotId ?? menu.snapshotId,
            progress: 1,
          }),
          motion: menu.motion,
        }
      : undefined;
  const frameLabel = frame
    ? frame.parent
      ? `Sub-frame of ${frame.parent.title}: ${frame.snapshot.title}`
      : `Frame: ${frame.snapshot.title}`
    : '';

  const jumpTo = useCallback(
    (stop: OutlineBeat) => {
      setPose(null);
      setPlaying(false);
      setTimeSeconds(stopTime(stop));
    },
    [setPlaying, setTimeSeconds],
  );

  const stepForward = useCallback(() => {
    const stop = nextStop(outline, timeSeconds);
    setPose(null);
    if (stop) playTo(stopTime(stop));
    else playTo(duration);
  }, [outline, timeSeconds, playTo, duration]);

  const stepBack = useCallback(() => {
    const stop = previousStop(outline, timeSeconds);
    if (stop) jumpTo(stop);
  }, [outline, timeSeconds, jumpTo]);

  const returnToStart = useCallback(() => {
    setPose(null);
    setTimeSeconds(playAll ? 0 : restSeconds);
    setPlaying(playAll);
  }, [playAll, restSeconds, setPlaying, setTimeSeconds]);

  const togglePlay = useCallback(() => {
    if (playing) setPlaying(false);
    else if (timeSeconds >= duration) returnToStart();
    else if (playAll) setPlaying(true);
    else stepForward();
  }, [playAll, playing, stepForward, returnToStart, timeSeconds, duration, setPlaying]);

  useEffect(() => {
    if (isWaiting) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
      // Space on a section header opens or closes it.
      if (event.key === ' ' && target instanceof Element && target.closest('summary')) return;
      if (event.key === 'ArrowRight' || event.key === 'PageDown') stepForward();
      else if (event.key === 'ArrowLeft' || event.key === 'PageUp') stepBack();
      else if (event.key === ' ') togglePlay();
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isWaiting, stepForward, stepBack, togglePlay]);

  useEffect(() => {
    if (!pose || pose.progress >= 1 || pose.fromSnapshotId === pose.toSnapshotId) return;
    const durationSeconds = directedMove(project.story, pose.fromSnapshotId, pose.toSnapshotId).durationSeconds;
    let handle = 0;
    const started = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - started) / 1000 / durationSeconds);
      setPose((current) => (current ? { ...current, progress } : current));
      if (progress < 1) handle = requestAnimationFrame(tick);
    };
    handle = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(handle);
  }, [pose?.fromSnapshotId, pose?.toSnapshotId, project]);

  function showElement(elementId: string) {
    if (!menuLive || !menu) return;
    const choice = choiceForTrigger(menu, elementId);
    if (!choice) return;
    if (menu.presentation === 'rearrange' && choice.snapshotId) {
      const from = pose ? pose.toSnapshotId : (shownSnapshotId ?? menu.snapshotId);
      const toSnapshotId = choiceSnapshot(choice, from) ?? choice.snapshotId;
      setPose({ fromSnapshotId: from, toSnapshotId, progress: 0 });
    }
    setMenuChoiceByStory((current) => ({ ...current, [project.story.id]: choice.id }));
  }

  return (
    <>
      <Stage
        project={project}
        timeSeconds={timeSeconds}
        menu={menuLive ? menu : undefined}
        menuChoiceId={menuLive ? menuChoiceId : undefined}
        pose={stagePose}
        onSelect={showElement}
        wholeText={!playing && outline.stops.some((stop) => Math.abs(stopTime(stop) - timeSeconds) < 1e-6)}
      />
      {captions ? <Captions caption={captionAt(project, timeSeconds)} /> : null}
      <StorylineStrip outline={outline} timeSeconds={timeSeconds} onJump={jumpTo} />
      <div className="flex flex-wrap items-center gap-3">
        <label
          className="flex cursor-pointer select-none items-center gap-2 rounded-md bg-white px-3 py-1.5 text-sm"
          title="On: play the whole story. Off: play one step, to the next key snapshot."
        >
          <input
            type="checkbox"
            role="switch"
            checked={playAll}
            onChange={(event) => {
              setPlayAll(event.target.checked);
              setPlaying(false);
            }}
            className="peer sr-only"
          />
          <span
            aria-hidden
            className="relative h-4 w-7 rounded-full bg-slate-300 transition-colors after:absolute after:left-0.5 after:top-0.5 after:size-3 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-slate-900 peer-checked:after:translate-x-3 peer-focus-visible:ring-2 peer-focus-visible:ring-slate-500 peer-focus-visible:ring-offset-1"
          />
          Play all
        </label>
        <button type="button" aria-label="Previous key snapshot" className="rounded-md bg-white px-3 py-1.5 text-sm disabled:opacity-50" disabled={isWaiting} onClick={stepBack}>
          ←
        </button>
        <button type="button" className="rounded-md bg-slate-900 px-3 py-1.5 text-sm text-white disabled:opacity-50" disabled={isWaiting} onClick={togglePlay}>
          {playing ? 'Pause' : 'Play'}
        </button>
        <button type="button" aria-label="Next key snapshot" className="rounded-md bg-white px-3 py-1.5 text-sm disabled:opacity-50" disabled={isWaiting} onClick={stepForward}>
          →
        </button>
        <button
          type="button"
          className="rounded-md bg-white px-3 py-1.5 text-sm disabled:opacity-50"
          disabled={isWaiting}
          onClick={() => {
            setMenuChoiceByStory((current) => {
              const next = { ...current };
              delete next[project.story.id];
              return next;
            });
            returnToStart();
          }}
        >
          Restart
        </button>
        <input
          aria-label="Time"
          type="range"
          min={0}
          max={duration}
          step={0.01}
          value={timeSeconds}
          disabled={isWaiting}
          onChange={(event) => {
            setPlaying(false);
            setPose(null);
            setTimeSeconds(Number(event.target.value));
          }}
          className="min-w-48 flex-1"
        />
        <span data-testid="time" className="tabular-nums text-sm">
          {timeSeconds.toFixed(1)}s / {duration.toFixed(1)}s
        </span>
        <label className="flex items-center gap-1.5 text-sm">
          <input type="checkbox" checked={captions} onChange={(event) => setCaptions(event.target.checked)} />
          Captions
        </label>
      </div>
      <p data-testid="frame" className="text-sm text-slate-600">
        {frameLabel}
      </p>
      {menuLive ? (
        <p data-testid="menu-hint" className="text-sm text-slate-500">
          {menu?.presentation === 'rearrange'
            ? 'Paused on the last frame. Choose a card on the left. It travels into the content, and the note slides back.'
            : 'Paused on the last frame. Choose an item on the left. The picture stays, and the note on the right changes.'}
        </p>
      ) : null}
    </>
  );
}
