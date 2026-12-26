'use client';

import { memo, useMemo } from 'react';
import type { Project } from '@visual-flow/story-core';
import { Stage } from '../Stage';
import { CHANGE_MARKS } from './change-marks';
import { stateWords, type FrameState } from './frame-states';
import type { FrameView } from './storyboard-view';
import { SPACE_PLAYS } from './use-review-keys';

export interface FrameTileProps {
  /** Null: the still is drawn later. */
  project: Project | null;
  frame: FrameView;
  state: FrameState;
  isCurrent: boolean;
  hasTitle: boolean;
  /** A vertical still in the band: the tile keeps its width for its words, the still gets two thirds of it. */
  isNarrow?: boolean;
  onOpen: (frameId: string) => void;
}

/** *Changed* or *New*; the tile's name says it too. */
function ChangeMark({ change }: Pick<FrameState, 'change'>) {
  if (!change) return null;
  const { text, className } = CHANGE_MARKS[change];
  return (
    <span aria-hidden className={`shrink-0 rounded px-1 text-[0.65rem] font-semibold ${className}`}>
      {text}
    </span>
  );
}

/** The frame's state at the right of its label: approved, or its number of notes. */
function StateMark({ state }: { state: FrameState }) {
  if (state.isApproved) {
    return (
      <span aria-hidden className="ml-auto shrink-0 text-emerald-700">
        ✓
      </span>
    );
  }
  if (state.notes === 0) return null;
  return (
    <span aria-hidden className="ml-auto shrink-0">
      {state.notes} ✎
    </span>
  );
}

/** One key frame as a small still that opens it, in the band and in the grid of all frames. */
export const FrameTile = memo(function FrameTile({ project, frame, state, isCurrent, hasTitle, isNarrow = false, onOpen }: FrameTileProps) {
  const words = stateWords(state);
  // Kept when only the state changes: a note typed elsewhere draws no still again.
  const still = useMemo(() => (project === null ? null : <Stage project={project} timeSeconds={frame.seconds} wholeText />), [project, frame.seconds]);
  return (
    <button
      type="button"
      {...SPACE_PLAYS}
      aria-label={`Frame ${frame.label} ${frame.title}${words === '' ? '' : `, ${words}`}`}
      aria-current={isCurrent ? 'true' : undefined}
      onClick={() => onOpen(frame.snapshotId)}
      className={`flex w-full flex-col gap-1 rounded-md bg-white p-1 text-left focus-visible:outline-2 ${isCurrent ? 'ring-2 ring-slate-900' : 'ring-1 ring-slate-200 hover:ring-slate-400'}`}
    >
      {/* Its shape comes from the page, so that it is right before the still is drawn. */}
      <span className={`storyboard-still still-shape pointer-events-none block ${isNarrow ? 'mx-auto w-2/3' : 'w-full'} overflow-hidden rounded bg-slate-200 [&_.stage-frame]:!w-full`}>{still}</span>
      <span className="flex w-full items-center gap-1 px-1 text-xs text-slate-700">
        <span className="shrink-0 font-medium">{frame.label}</span>
        <ChangeMark change={state.change} />
        {hasTitle && <span className="min-w-0 truncate">{frame.title}</span>}
        <StateMark state={state} />
      </span>
    </button>
  );
});
