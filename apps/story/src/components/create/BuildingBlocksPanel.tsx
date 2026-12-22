'use client';

import { useMemo } from 'react';
import { BLOCK_GROUPS, type BlockGroup, type Project } from '@visual-flow/story-core';
import { BlockTile } from './BlockTile';
import type { BoardReview } from './board-review';
import { KeyVisualNotes } from './KeyVisualNotes';
import type { StoryboardView } from './storyboard-view';

export interface BuildingBlocksPanelProps {
  project: Project;
  view: StoryboardView;
  review?: BoardReview;
  /** Opens a key frame from a tile's link; absent: the link scrolls to it on the page. */
  onFrame?: (frameId: string) => void;
  /** Said when there is no block to show. */
  emptyText?: string;
}

const GROUP_TITLES: Readonly<Record<BlockGroup, string>> = { templates: 'Templates', recurring: 'Recurring elements', drawings: 'Drawings and icons' };

/** The building blocks of a storyboard in three groups, each drawn alone with where it is used; with a review, a note per block and the older key-visual notes. */
export function BuildingBlocksPanel({ project, view, review, onFrame, emptyText = 'No building blocks in this storyboard.' }: BuildingBlocksPanelProps) {
  const labelOf = useMemo(() => new Map(view.scenes.flatMap((scene) => scene.frames.map((frame) => [frame.snapshotId, frame.label] as const))), [view]);
  return (
    <section aria-label="Building blocks" className="space-y-3">
      <h3 className="text-sm font-semibold text-slate-900">Building blocks</h3>
      {view.blocks.length === 0 && <p className="text-sm text-slate-600">{emptyText}</p>}
      {BLOCK_GROUPS.map((group) => {
        const items = view.blocks.filter((item) => item.block.group === group);
        if (items.length === 0) return null;
        return (
          <section key={group} aria-label={GROUP_TITLES[group]} className="space-y-1">
            <h4 className="text-xs font-semibold text-slate-700">{GROUP_TITLES[group]}</h4>
            <ul className="flex gap-3 overflow-x-auto pb-1">
              {items.map((item) => (
                <BlockTile key={item.block.id} project={project} item={item} labelOf={labelOf} review={review} onFrame={onFrame} />
              ))}
            </ul>
          </section>
        );
      })}
      {review && <KeyVisualNotes view={view} review={review} />}
    </section>
  );
}
