'use client';

import { useMemo } from 'react';
import type { Project } from '@visual-flow/story-core';
import { FrameStill } from './FrameStill';
import { keyVisualProject } from './key-visual-still';
import type { KeyVisualView, StoryboardView } from './storyboard-view';

function KeyVisualCard({ project, view, visual }: { project: Project; view: StoryboardView; visual: KeyVisualView }) {
  const firstId = visual.frames[0];
  const frame = view.scenes.flatMap((scene) => scene.frames).find((one) => one.snapshotId === firstId);
  const closeUp = useMemo(() => (firstId === undefined ? null : keyVisualProject(project, firstId, visual.elementId)), [project, firstId, visual.elementId]);
  return (
    <li className="w-48 shrink-0 space-y-1">
      {closeUp !== null && frame !== undefined && <FrameStill project={closeUp} seconds={frame.seconds} label={`Close-up of ${visual.name}`} />}
      <p className="text-sm font-semibold text-slate-900">{visual.name}</p>
      <p className="text-xs text-slate-600">{visual.role}</p>
      <p className="text-xs text-slate-500">{visual.frameLabels.length === 0 ? 'not seen in a frame' : `in frames ${visual.frameLabels.join(', ')}`}</p>
    </li>
  );
}

/** The key visuals of a storyboard, each with a close-up and the frames it is seen in. */
export function KeyVisualsStrip({ project, view }: { project: Project; view: StoryboardView }) {
  return (
    <section aria-label="Key visuals" className="space-y-2">
      <h3 className="text-sm font-semibold text-slate-900">Key visuals</h3>
      {view.keyVisuals.length === 0 ? (
        <p className="text-sm text-slate-600">No key visuals in this storyboard.</p>
      ) : (
        <ul className="flex gap-3 overflow-x-auto pb-1">
          {view.keyVisuals.map((visual) => (
            <KeyVisualCard key={visual.id} project={project} view={view} visual={visual} />
          ))}
        </ul>
      )}
    </section>
  );
}
