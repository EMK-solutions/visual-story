'use client';

import { useId, useMemo } from 'react';
import type { Project } from '@visual-flow/story-core';
import { NOTE_TARGET_LIMIT } from '@/lib/storyboard-doc';
import { BlockLinks, LINK } from './BlockLinks';
import { BlockNote } from './BlockNote';
import type { BoardReview } from './board-review';
import { scrollToFrame } from './block-links';
import { FrameStill } from './FrameStill';
import { keyVisualProject } from './key-visual-still';
import type { BlockView } from './storyboard-view';

export interface BlockTileProps {
  project: Project;
  item: BlockView;
  /** Snapshot id to frame label ('1.2'). */
  labelOf: ReadonlyMap<string, string>;
  review?: BoardReview;
  /** Used by the frame links instead of scrolling to the frame. */
  onFrame?: (frameId: string) => void;
}

/** One building block: its element or one copy drawn alone, its name and role, where it is used (each a link to its key frame), and a note. */
export function BlockTile({ project, item, labelOf, review, onFrame = scrollToFrame }: BlockTileProps) {
  const { block, stillSeconds } = item;
  const nameId = useId();
  const { still } = block;
  const closeUp = useMemo(
    () => (still === null ? null : keyVisualProject(project, still.snapshotId, still.elementId, { alone: true })),
    [project, still],
  );
  return (
    <li className="w-48 shrink-0 space-y-1">
      {closeUp !== null && stillSeconds !== null && <FrameStill project={closeUp} seconds={stillSeconds} label={`Close-up of ${block.name}`} />}
      <p id={nameId} className="text-sm font-semibold text-slate-900">
        {block.name}
      </p>
      {block.role !== undefined && <p className="text-xs text-slate-600">{block.role}</p>}
      {block.kind === 'template' ? (
        <>
          <p className="text-xs text-slate-500">{item.copies.length === 1 ? '1 copy' : `${item.copies.length} copies`}</p>
          <BlockLinks title="Used by">
            {item.copies.map((copy) => (
              <button key={copy.elementId} type="button" disabled={copy.frames.length === 0} onClick={() => onFrame(copy.frames[0] ?? '')} className={LINK}>
                {copy.name}
              </button>
            ))}
          </BlockLinks>
        </>
      ) : (
        <>
          {block.shows !== 'other' && <p className="text-xs text-slate-500">{block.shows === 'drawing' ? 'Drawing' : 'Icon'}</p>}
          <BlockLinks title="In frames">
            {block.frames.map((id) => (
              <button key={id} type="button" onClick={() => onFrame(id)} className={LINK}>
                {labelOf.get(id) ?? id}
              </button>
            ))}
          </BlockLinks>
        </>
      )}
      {review && block.id.length <= NOTE_TARGET_LIMIT && <BlockNote block={block} labelOf={labelOf} review={review} nameId={nameId} />}
    </li>
  );
}
