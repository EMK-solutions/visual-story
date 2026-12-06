'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  chaptersStory,
  choiceForTrigger,
  fourCardsStory,
  frameAt,
  gatherStory,
  heldSnapshotId,
  pointsStory,
  projectDuration,
  shrinkRailStory,
  slideOnStory,
  speechAt,
  twoSceneStory,
  type Project,
} from '@visual-flow/story-core';
import { Stage } from './Stage';

type FixtureId = 'four-cards' | 'slide-on' | 'shrink-rail' | 'chapters' | 'points' | 'gather' | 'two-scenes';

const FIXTURES: Record<FixtureId, { label: string; project: Project }> = {
  'four-cards': { label: 'Four cards', project: fourCardsStory() },
  'slide-on': { label: 'Slide on', project: slideOnStory() },
  'shrink-rail': { label: 'Shrink rail', project: shrinkRailStory() },
  chapters: { label: 'Chapters', project: chaptersStory() },
  points: { label: 'Points', project: pointsStory() },
  gather: { label: 'Gather', project: gatherStory() },
  'two-scenes': { label: 'Two scenes', project: twoSceneStory() },
};

export function Player() {
  const [fixtureId, setFixtureId] = useState<FixtureId>('four-cards');
  const [timeSeconds, setTimeSeconds] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [menuChoiceByStory, setMenuChoiceByStory] = useState<Record<string, string>>({});
  const project = FIXTURES[fixtureId].project;
  const duration = useMemo(() => projectDuration(project), [project]);
  const speech = speechAt(project, timeSeconds);
  const frame = frameAt(project, timeSeconds);
  const menu = project.story.menu;
  const menuLive = !playing && !!menu && heldSnapshotId(project, timeSeconds) === menu.snapshotId;
  const menuChoiceId = menu ? (menuChoiceByStory[project.story.id] ?? menu.defaultChoiceId) : undefined;
  const frameLabel = frame
    ? frame.parent
      ? `Sub-frame of ${frame.parent.title}: ${frame.snapshot.title}`
      : `Frame: ${frame.snapshot.title}`
    : '';

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const delta = (now - last) / 1000;
      last = now;
      setTimeSeconds((current) => Math.min(duration, current + delta));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, duration]);

  useEffect(() => {
    if (playing && timeSeconds >= duration) setPlaying(false);
  }, [playing, timeSeconds, duration]);

  function showElement(elementId: string) {
    if (!menuLive || !menu) return;
    const choice = choiceForTrigger(menu, elementId);
    if (!choice) return;
    setMenuChoiceByStory((current) => ({ ...current, [project.story.id]: choice.id }));
  }

  function selectFixture(next: FixtureId) {
    setFixtureId(next);
    setTimeSeconds(0);
    setPlaying(true);
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col gap-4 px-4 py-4">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="text-lg font-semibold">Visual Story</h1>
        <div className="flex gap-2">
          {(Object.keys(FIXTURES) as FixtureId[]).map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => selectFixture(id)}
              className={`rounded-full px-3 py-1 text-sm ${
                fixtureId === id ? 'bg-slate-900 text-white' : 'bg-white text-slate-800'
              }`}
            >
              {FIXTURES[id].label}
            </button>
          ))}
        </div>
      </header>
      <Stage
        project={project}
        timeSeconds={timeSeconds}
        menu={menuLive ? menu : undefined}
        menuChoiceId={menuLive ? menuChoiceId : undefined}
        onSelect={showElement}
      />
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="rounded-md bg-slate-900 px-3 py-1.5 text-sm text-white"
          onClick={() => {
            if (timeSeconds >= duration) setTimeSeconds(0);
            setPlaying((value) => !value);
          }}
        >
          {playing ? 'Pause' : 'Play'}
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
            setTimeSeconds(0);
            setPlaying(true);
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
            setTimeSeconds(Number(event.target.value));
          }}
          className="min-w-48 flex-1"
        />
        <span data-testid="time" className="tabular-nums text-sm">
          {timeSeconds.toFixed(1)}s / {duration.toFixed(1)}s
        </span>
      </div>
      <p data-testid="frame" className="text-sm text-slate-600">
        {frameLabel}
      </p>
      <p data-testid="speech" className="min-h-6 text-base">
        {speech?.text ?? ''}
      </p>
      {menuLive ? (
        <p data-testid="menu-hint" className="text-sm text-slate-500">
          Paused on the last frame. Choose an item on the left. The picture stays, and the note on the right changes.
        </p>
      ) : null}
    </main>
  );
}
