'use client';

import { useMemo, useState } from 'react';
import type { Project } from '@visual-flow/story-core';
import type { BoardReview } from './board-review';
import { BuildingBlocksPanel } from './BuildingBlocksPanel';
import type { FrameView, StoryboardView } from './storyboard-view';

export interface BlocksTabProps {
  project: Project;
  view: StoryboardView;
  frame: FrameView;
  /** Absent: view only. */
  review?: BoardReview;
  onOpen: (frameId: string) => void;
}

/** The *Blocks* tab: the building blocks of the frame shown, or all of the storyboard. */
export function BlocksTab({ project, view, frame, review, onOpen }: BlocksTabProps) {
  const [isAll, setAll] = useState(false);
  const shown = useMemo(
    () => (isAll ? view : { ...view, blocks: view.blocks.filter((item) => item.block.frames.includes(frame.snapshotId)) }),
    [isAll, view, frame.snapshotId],
  );
  return (
    <div className="space-y-3">
      <button
        type="button"
        aria-pressed={isAll}
        onClick={() => setAll(!isAll)}
        className={`rounded-md border border-slate-300 px-3 py-1 text-xs ${isAll ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-50'}`}
      >
        Show all
      </button>
      <BuildingBlocksPanel project={project} view={shown} review={review} onFrame={onOpen} emptyText={isAll ? undefined : 'No building blocks in this frame.'} />
    </div>
  );
}
