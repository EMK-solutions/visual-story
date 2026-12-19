'use client';

import { useId } from 'react';
import type { Project } from '@visual-flow/story-core';
import type { BoardReview } from './board-review';
import { FrameReview } from './FrameReview';
import { FrameStill } from './FrameStill';
import { hintWords, segmentRange, type FrameView } from './storyboard-view';

function HintColumn({ frame }: { frame: FrameView }) {
  const { hint } = frame;
  if (frame.isFirst) return <p className="text-slate-600">Start of the story</p>;
  if (hint === null) return <p className="text-slate-600">No hint that reads: rough play uses move.</p>;
  return (
    <div className="space-y-1">
      <p>
        <span className="font-semibold text-slate-900">{hintWords(hint)}</span> · {hint.text}
      </p>
      {frame.keeps.length > 0 && <p className="text-xs text-slate-500">keeps: {frame.keeps.join(', ')}</p>}
    </div>
  );
}

export interface FrameRowProps {
  project: Project;
  frame: FrameView;
  /** Approve and note controls under the hint; absent: view only. */
  review?: BoardReview;
}

/** One key frame of the sheet: the still, the words spoken into it, and the hint into it. */
export function FrameRow({ project, frame, review }: FrameRowProps) {
  const titleId = useId();
  return (
    <li data-snapshot-id={frame.snapshotId} className="grid grid-cols-[2fr_2fr_1fr] gap-4 py-3 text-sm text-slate-800">
      <FrameStill project={project} seconds={frame.seconds} label={`Frame ${frame.label} ${frame.title}`} />
      <div className="space-y-1">
        <p id={titleId} className="font-medium text-slate-900">
          {frame.label} {frame.title}
        </p>
        <p className="text-xs text-slate-500">{segmentRange(frame.segments)}</p>
        <ol aria-label="Speech segments" className="space-y-1">
          {frame.segments.map((segment) => (
            <li key={segment.number}>
              <span className="text-xs text-slate-500">s{segment.number}</span> {segment.text}
            </li>
          ))}
        </ol>
      </div>
      <div className="space-y-3">
        <HintColumn frame={frame} />
        {review && <FrameReview frameId={frame.snapshotId} label={frame.label} titleId={titleId} review={review} />}
      </div>
    </li>
  );
}
