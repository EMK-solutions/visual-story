'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  branchStory,
  chaptersRailStory,
  chaptersStory,
  choiceForTrigger,
  choiceSnapshot,
  columnZoomStory,
  directedMove,
  drawLinkStory,
  flowLinkStory,
  followRouteStory,
  fourCardsStory,
  frameAt,
  gatherStory,
  heldSnapshotId,
  lanesStory,
  menuForSnapshot,
  panStripStory,
  pointsStory,
  projectDuration,
  rowGrowthStory,
  shrinkRailNextStory,
  shrinkRailStory,
  shrinkRailSwapNextStory,
  shrinkRailSwapStory,
  slideOnStory,
  speechAt,
  twoSceneStory,
  zoomViewStory,
  type Project,
} from '@visual-flow/story-core';
import { Stage } from './Stage';

type FixtureId =
  | 'pan-strip'
  | 'zoom-view'
  | 'follow-route'
  | 'draw-link'
  | 'flow-link'
  | 'branch'
  | 'lanes'
  | 'four-cards'
  | 'slide-on'
  | 'shrink-rail'
  | 'shrink-rail-next'
  | 'shrink-rail-swap'
  | 'shrink-rail-swap-next'
  | 'chapters'
  | 'chapters-rail'
  | 'points'
  | 'gather'
  | 'two-scenes'
  | 'row-growth'
  | 'column-zoom';

const FIXTURES: Record<FixtureId, { label: string; project: Project }> = {
  'pan-strip': { label: 'Pan the strip', project: panStripStory() },
  'zoom-view': { label: 'Zoom the view', project: zoomViewStory() },
  'follow-route': { label: 'Follow the route', project: followRouteStory() },
  'draw-link': { label: 'Draw the link', project: drawLinkStory() },
  'flow-link': { label: 'Flow', project: flowLinkStory() },
  branch: { label: 'Branch', project: branchStory() },
  lanes: { label: 'Lanes', project: lanesStory() },
  'four-cards': { label: 'Four cards', project: fourCardsStory() },
  'slide-on': { label: 'Slide on', project: slideOnStory() },
  'shrink-rail': { label: 'Topics', project: shrinkRailStory() },
  'shrink-rail-next': { label: 'Topic details', project: shrinkRailNextStory() },
  'shrink-rail-swap': { label: 'Topics (swap)', project: shrinkRailSwapStory() },
  'shrink-rail-swap-next': { label: 'Topic details (swap)', project: shrinkRailSwapNextStory() },
  chapters: { label: 'Chapters', project: chaptersStory() },
  'chapters-rail': { label: 'Launch review', project: chaptersRailStory() },
  points: { label: 'Points', project: pointsStory() },
  gather: { label: 'Gather', project: gatherStory() },
  'two-scenes': { label: 'Two scenes', project: twoSceneStory() },
  'row-growth': { label: 'Row growth', project: rowGrowthStory() },
  'column-zoom': { label: 'Column zoom', project: columnZoomStory() },
};

const SECTIONS: Array<{ title: string; groups: Array<{ title?: string; items: FixtureId[] }> }> = [
  {
    title: 'Camera',
    groups: [{ items: ['pan-strip', 'zoom-view', 'follow-route'] }],
  },
  {
    title: 'Paths',
    groups: [{ items: ['draw-link', 'flow-link', 'branch', 'lanes'] }],
  },
  {
    title: 'Growth',
    groups: [{ items: ['row-growth', 'column-zoom'] }],
  },
  {
    title: 'Stories',
    groups: [
      { title: 'Cards', items: ['four-cards', 'slide-on', 'gather', 'two-scenes'] },
      { title: 'Topics', items: ['shrink-rail', 'shrink-rail-next', 'shrink-rail-swap', 'shrink-rail-swap-next'] },
      { title: 'Chapters', items: ['chapters', 'chapters-rail', 'points'] },
    ],
  },
];

export function Player() {
  const [fixtureId, setFixtureId] = useState<FixtureId>('four-cards');
  const [timeSeconds, setTimeSeconds] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [menuChoiceByStory, setMenuChoiceByStory] = useState<Record<string, string>>({});
  const [pose, setPose] = useState<{ fromSnapshotId: string; toSnapshotId: string; progress: number } | null>(null);
  const project = FIXTURES[fixtureId].project;
  const duration = useMemo(() => projectDuration(project), [project]);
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

  function selectFixture(next: FixtureId) {
    setFixtureId(next);
    setPose(null);
    setTimeSeconds(0);
    setPlaying(true);
  }

  return (
    <main className="flex min-h-screen gap-4 px-4 py-4">
      <nav aria-label="Demos" data-testid="demo-nav" className="flex w-56 shrink-0 flex-col gap-5 overflow-y-auto">
        {SECTIONS.map((section) => (
          <section key={section.title}>
            <h2 className="mb-1 px-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{section.title}</h2>
            {section.groups.map((group) => (
              <div key={group.title ?? section.title} className="mb-2">
                {group.title ? <h3 className="px-2 pt-1 text-xs text-slate-500">{group.title}</h3> : null}
                {group.items.map((id) => (
                  <button
                    key={id}
                    type="button"
                    aria-current={fixtureId === id ? 'true' : undefined}
                    onClick={() => selectFixture(id)}
                    className={`block w-full rounded-md px-2 py-1 text-left text-sm ${
                      fixtureId === id ? 'bg-slate-900 text-white' : 'text-slate-800 hover:bg-white'
                    }`}
                  >
                    {FIXTURES[id].label}
                  </button>
                ))}
              </div>
            ))}
          </section>
        ))}
      </nav>
      <div className="flex min-w-0 flex-1 flex-col gap-4">
      <header>
        <h1 className="text-lg font-semibold">Visual Story</h1>
      </header>
      <Stage
        project={project}
        timeSeconds={timeSeconds}
        menu={menuLive ? menu : undefined}
        menuChoiceId={menuLive ? menuChoiceId : undefined}
        pose={stagePose}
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
            setPose(null);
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
            setPose(null);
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
          {menu?.presentation === 'rearrange'
            ? 'Paused on the last frame. Choose a card on the left. It travels into the content, and the note slides back.'
            : 'Paused on the last frame. Choose an item on the left. The picture stays, and the note on the right changes.'}
        </p>
      ) : null}
      </div>
    </main>
  );
}
