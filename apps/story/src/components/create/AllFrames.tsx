'use client';

import { useDeferredValue } from 'react';
import type { Project } from '@visual-flow/story-core';
import { sceneLabel } from './create-outcome';
import { FrameTile } from './FrameTile';
import type { BoardStates } from './frame-states';
import type { StoryboardView } from './storyboard-view';

export interface AllFramesProps {
  project: Project;
  view: StoryboardView;
  states: BoardStates;
  frameId: string | null;
  onOpen: (frameId: string) => void;
}

const NO_STATE = { isApproved: false, notes: 0 };

/** Every key frame as a grid under its scene, with the states of the band; a click opens one. */
export function AllFrames({ project, view, states, frameId, onOpen }: AllFramesProps) {
  const stills = useDeferredValue<Project | null>(project, null);
  return (
    <section aria-label="All key frames" className="min-h-0 space-y-4 overflow-y-auto p-0.5">
      {view.scenes.map((scene) => (
        <div key={scene.sceneId} className="space-y-2">
          <h3 className="text-sm font-semibold text-slate-900">{sceneLabel(scene.number, scene.title)}</h3>
          <ol className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-3">
            {scene.frames.map((frame) => (
              <li key={frame.snapshotId}>
                <FrameTile project={stills} frame={frame} state={states.frames.get(frame.snapshotId) ?? NO_STATE} isCurrent={frame.snapshotId === frameId} hasTitle onOpen={onOpen} />
              </li>
            ))}
          </ol>
        </div>
      ))}
    </section>
  );
}
