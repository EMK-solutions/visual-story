'use client';

import { useCallback, useMemo, type ReactNode } from 'react';
import type { Project } from '@visual-flow/story-core';
import { StoryViewer, type ViewerPlace } from '../StoryViewer';
import { stageVars } from '../stage-shape';
import { FrameBand } from './FrameBand';
import { boardStates } from './frame-states';
import { plainEntries } from './review-scenes';
import { draftView } from './storyboard-view';

export interface AnimatedDraftViewProps {
  project: Project;
  /** A line under the player. */
  note?: string;
}

/** A draft has no places to open: its frames stand alone, without the script. */
const noPlace = (): void => undefined;

/** An animated draft in the player, as soon as its version is loaded, with the band of its key frames at the left: view only, a click jumps there. */
export function AnimatedDraftView({ project, note }: AnimatedDraftViewProps) {
  const board = useMemo(() => {
    const view = draftView(project);
    return { view, entries: plainEntries(view), states: boardStates(view, undefined) };
  }, [project]);
  const around = useCallback(
    (viewer: ReactNode, { snapshotId, onPick }: ViewerPlace) => (
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 review-wide:h-full review-wide:min-h-0 review-wide:grid-cols-[11rem_minmax(0,1fr)] review-wide:grid-rows-[minmax(0,1fr)]" style={stageVars(project.frame)}>
        <FrameBand project={project} {...board} frameId={snapshotId} placeId={null} selectedSceneId={null} layout="one" onOpen={onPick} onPlace={noPlace} />
        <section aria-label="Animated draft" className="relative min-h-0 min-w-0 review-wide:overflow-y-auto">
          <div className="mx-auto max-w-5xl space-y-2">
            <p className="text-sm text-slate-600">Every picture and every move from one model call.</p>
            {viewer}
            {note && <p className="text-sm text-slate-600">{note}</p>}
          </div>
        </section>
      </div>
    ),
    [project, board, note],
  );
  return <StoryViewer project={project} around={around} />;
}
