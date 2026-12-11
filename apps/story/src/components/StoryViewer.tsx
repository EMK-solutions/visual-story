'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  choiceForTrigger,
  choiceSnapshot,
  directedMove,
  frameAt,
  heldSnapshotId,
  menuForSnapshot,
  nextStop,
  previousStop,
  projectDuration,
  speechAt,
  stopTime,
  storylineOutline,
  type OutlineBeat,
  type Project,
} from '@visual-flow/story-core';
import { Stage } from './Stage';
import { StorylineStrip } from './StorylineStrip';
import { usePlayhead } from './use-playhead';

/**
 * Plays one project: the stage, the storyline strip, and auto-play and step controls.
 * Give it a `key` per project so a new story starts from the beginning.
 */
export function StoryViewer({ project }: { project: Project }) {
  const [mode, setMode] = useState<'auto' | 'step'>('auto');
  const [captions, setCaptions] = useState(false);
  const [menuChoiceByStory, setMenuChoiceByStory] = useState<Record<string, string>>({});
  const [pose, setPose] = useState<{ fromSnapshotId: string; toSnapshotId: string; progress: number } | null>(null);
  const duration = useMemo(() => projectDuration(project), [project]);
  const outline = useMemo(() => storylineOutline(project), [project]);
  const { timeSeconds, setTimeSeconds, playing, setPlaying, playTo } = usePlayhead(duration);
  const speech = speechAt(project, timeSeconds);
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

  const togglePlay = useCallback(() => {
    if (mode === 'step') {
      if (playing) setPlaying(false);
      else stepForward();
      return;
    }
    if (timeSeconds >= duration) setTimeSeconds(0);
    setPlaying((value) => !value);
  }, [mode, playing, stepForward, timeSeconds, duration, setPlaying, setTimeSeconds]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
      if (event.key === 'ArrowRight' || event.key === 'PageDown') stepForward();
      else if (event.key === 'ArrowLeft' || event.key === 'PageUp') stepBack();
      else if (event.key === ' ') togglePlay();
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stepForward, stepBack, togglePlay]);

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
      <StorylineStrip outline={outline} timeSeconds={timeSeconds} onJump={jumpTo} />
      <div className="flex flex-wrap items-center gap-3">
        <div role="group" aria-label="Playback mode" className="flex overflow-hidden rounded-md bg-white text-sm">
          {(['auto', 'step'] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={mode === value}
              onClick={() => {
                setMode(value);
                setPlaying(false);
              }}
              className={`px-3 py-1.5 ${mode === value ? 'bg-slate-900 text-white' : 'text-slate-800'}`}
            >
              {value === 'auto' ? 'Auto-play' : 'Step'}
            </button>
          ))}
        </div>
        <button type="button" aria-label="Previous key snapshot" className="rounded-md bg-white px-3 py-1.5 text-sm" onClick={stepBack}>
          ←
        </button>
        <button type="button" className="rounded-md bg-slate-900 px-3 py-1.5 text-sm text-white" onClick={togglePlay}>
          {playing ? 'Pause' : mode === 'step' ? 'Next' : 'Play'}
        </button>
        <button type="button" aria-label="Next key snapshot" className="rounded-md bg-white px-3 py-1.5 text-sm" onClick={stepForward}>
          →
        </button>
        <button
          type="button"
          className="rounded-md bg-white px-3 py-1.5 text-sm"
          onClick={() => {
            setMenuChoiceByStory((current) => {
              const next = { ...current };
              delete next[project.story.id];
              return next;
            });
            setPose(null);
            setTimeSeconds(0);
            setPlaying(mode === 'auto');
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
      <p data-testid="speech" className="min-h-6 text-base">
        {captions ? (speech?.text ?? '') : ''}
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
