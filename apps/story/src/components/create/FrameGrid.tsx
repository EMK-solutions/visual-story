'use client';

import type { Project } from '@visual-flow/story-core';
import type { BoardReview } from './board-review';
import { FrameStill } from './FrameStill';
import type { StoryboardView } from './storyboard-view';

function ReviewMarks({ frameId, review }: { frameId: string; review: BoardReview }) {
  const isApproved = review.isApproved(frameId);
  const hasNote = review.noteText({ scope: 'frame', target: frameId }) !== '';
  if (!isApproved && !hasNote) return null;
  return (
    <span className="ml-2 text-xs text-slate-600">
      {isApproved && (
        <span role="img" aria-label="Approved" className="text-emerald-700">
          ✓
        </span>
      )}
      {hasNote && (
        <span role="img" aria-label="Has a note">
          ✎
        </span>
      )}
    </span>
  );
}

/** The grid: every key frame as a thumbnail, four to a row; with a review, marks for approved frames and notes (no controls). */
export function FrameGrid({ project, view, review }: { project: Project; view: StoryboardView; review?: BoardReview }) {
  const frames = view.scenes.flatMap((scene) => scene.frames);
  return (
    <ol aria-label="Key frames" className="grid grid-cols-4 gap-3">
      {frames.map((frame) => (
        <li key={frame.snapshotId} data-snapshot-id={frame.snapshotId} className="space-y-1 text-sm text-slate-800">
          <FrameStill project={project} seconds={frame.seconds} label={`Frame ${frame.label} ${frame.title}`} />
          <p className="font-medium text-slate-900">
            {frame.label} {frame.title}
            {review && <ReviewMarks frameId={frame.snapshotId} review={review} />}
          </p>
          {frame.segments[0] && <p className="line-clamp-2 text-xs text-slate-600">{frame.segments[0].text}</p>}
        </li>
      ))}
    </ol>
  );
}
