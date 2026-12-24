'use client';

import { useDeferredValue } from 'react';
import type { Project } from '@visual-flow/story-core';
import { isPortrait } from '../stage-shape';
import { sceneLabel } from './create-outcome';
import { BandPlace } from './BandPlace';
import { FrameTile } from './FrameTile';
import { frameGrid } from './frame-grid';
import type { BoardStates } from './frame-states';
import type { BandEntry } from './review-scenes';
import { sceneCard } from './scene-card';
import { SceneMarkLine } from './SceneMarkLine';

export interface AllFramesProps {
  project: Project;
  entries: readonly BandEntry[];
  states: BoardStates;
  frameId: string | null;
  onOpen: (frameId: string) => void;
  /** Opens the place of a scene without key frames. */
  onPlace: (sceneId: string) => void;
}

const NO_STATE = { isApproved: false, notes: 0 };

/** Every key frame as a grid under its scene, with the states of the band, and the places of scenes without; a click opens one. */
export function AllFrames({ project, entries, states, frameId, onOpen, onPlace }: AllFramesProps) {
  const stills = useDeferredValue<Project | null>(project, null);
  const isVertical = isPortrait(project.frame);
  return (
    <section aria-label="All key frames" className="min-h-0 space-y-4 overflow-y-auto p-0.5">
      {entries.map((entry) =>
        entry.kind === 'place' ? (
          <BandPlace key={entry.place.sceneId} place={entry.place} isCurrent={false} isInGrid isPortrait={isVertical} onOpen={onPlace} />
        ) : (
          <div key={entry.scene.sceneId} className={`space-y-2 p-3 ${sceneCard(entry.scene.frames.some(({ snapshotId }) => snapshotId === frameId))}`}>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">{sceneLabel(entry.scene.number, entry.scene.title)}</h3>
              <SceneMarkLine mark={entry.mark} />
            </div>
            <ol className={frameGrid(isVertical)}>
              {entry.scene.frames.map((frame) => (
                <li key={frame.snapshotId}>
                  <FrameTile project={stills} frame={frame} state={states.frames.get(frame.snapshotId) ?? NO_STATE} isCurrent={frame.snapshotId === frameId} hasTitle onOpen={onOpen} />
                </li>
              ))}
            </ol>
          </div>
        ),
      )}
    </section>
  );
}
