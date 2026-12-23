'use client';

import { memo } from 'react';
import type { OutlineBeat, Project } from '@visual-flow/story-core';
import { Stage } from './Stage';
import { isPortrait, stageVars } from './stage-shape';

/** The key frames of a story as small stills in a row; a click jumps there. */
export function KeyFrameRail({
  project,
  stops,
  timeOf,
  currentIndex,
  onPick,
}: {
  project: Project;
  stops: readonly OutlineBeat[];
  /** Where each still is drawn. */
  timeOf: (stop: OutlineBeat) => number;
  currentIndex: number;
  onPick: (index: number) => void;
}) {
  if (stops.length === 0) return null;
  return (
    <div role="list" aria-label="Key frames" data-testid="key-frame-rail" className="flex gap-2 overflow-x-auto pb-1">
      {stops.map((stop, index) => (
        <Thumb
          key={`${stop.beatId}-${index}`}
          project={project}
          seconds={timeOf(stop)}
          title={stop.title}
          index={index}
          isCurrent={index === currentIndex}
          onPick={onPick}
        />
      ))}
    </div>
  );
}

/** Kept while the story plays: it changes only with its project, time or selection. */
const Thumb = memo(function Thumb({
  project,
  seconds,
  title,
  index,
  isCurrent,
  onPick,
}: {
  project: Project;
  seconds: number;
  title: string;
  index: number;
  isCurrent: boolean;
  onPick: (index: number) => void;
}) {
  return (
    <button
      type="button"
      role="listitem"
      aria-current={isCurrent ? 'true' : undefined}
      title={title}
      onClick={() => onPick(index)}
      className={`flex ${isPortrait(project.frame) ? 'w-24' : 'w-36'} shrink-0 flex-col gap-1 rounded-md bg-white p-1 text-left ${isCurrent ? 'ring-2 ring-slate-900' : 'ring-1 ring-slate-200 hover:ring-slate-400'}`}
    >
      <span style={stageVars(project.frame)} className="storyboard-still still-shape pointer-events-none block overflow-hidden rounded bg-slate-200 [&_.stage-frame]:!w-full">
        <Stage project={project} timeSeconds={seconds} wholeText />
      </span>
      <span className="truncate px-1 text-xs text-slate-700">
        {index + 1}. {title}
      </span>
    </button>
  );
});
