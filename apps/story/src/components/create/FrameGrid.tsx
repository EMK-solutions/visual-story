'use client';

import type { Project } from '@visual-flow/story-core';
import { FrameStill } from './FrameStill';
import type { StoryboardView } from './storyboard-view';

/** The grid: every key frame as a thumbnail, four to a row. */
export function FrameGrid({ project, view }: { project: Project; view: StoryboardView }) {
  const frames = view.scenes.flatMap((scene) => scene.frames);
  return (
    <ol aria-label="Key frames" className="grid grid-cols-4 gap-3">
      {frames.map((frame) => (
        <li key={frame.snapshotId} data-snapshot-id={frame.snapshotId} className="space-y-1 text-sm text-slate-800">
          <FrameStill project={project} seconds={frame.seconds} label={`Frame ${frame.label} ${frame.title}`} />
          <p className="font-medium text-slate-900">
            {frame.label} {frame.title}
          </p>
          {frame.segments[0] && <p className="line-clamp-2 text-xs text-slate-600">{frame.segments[0].text}</p>}
        </li>
      ))}
    </ol>
  );
}
