'use client';

import { memo, useMemo } from 'react';
import type { Project } from '@visual-flow/story-core';
import { Stage } from '../Stage';
import type { CreateSceneRow } from './create-scenes';
import { NO_WORDS, plural } from './scene-list';

export interface CreateSceneItemProps {
  row: CreateSceneRow;
  /** The storyboard's project; null: the still is drawn later. */
  still: Project | null;
  /** Of the storyboard whose pictures are shown; `none`: there is no storyboard. */
  status: 'none' | 'loading' | 'failed' | 'ready';
}

const NO_FRAMES = 'No key frames yet';

function stateOf({ row, status }: Pick<CreateSceneItemProps, 'row' | 'status'>): string | null {
  if (status === 'loading' || status === 'failed') return null;
  if (row.made !== null) return plural(row.made.frames.length, 'key frame');
  return row.first === '' ? NO_WORDS : NO_FRAMES;
}

/** One scene of the *Create* page: its first key frame, its words, and what there is of it. */
export const CreateSceneItem = memo(function CreateSceneItem({ row, still, status }: CreateSceneItemProps) {
  const seconds = row.made?.frames[0]?.seconds ?? null;
  // Kept when only the words change: a save that brings new scenes draws no still again.
  const picture = useMemo(() => (still === null || seconds === null ? null : <Stage project={still} timeSeconds={seconds} wholeText />), [still, seconds]);
  const isEmpty = status === 'none' || (status === 'ready' && row.made === null);
  const state = stateOf({ row, status });
  return (
    <li className="grid grid-cols-[7rem_minmax(0,1fr)_auto] items-center gap-4 px-5 py-3 sm:grid-cols-[7rem_minmax(0,1fr)_12.5rem]">
      <div
        aria-hidden
        className={`storyboard-still pointer-events-none aspect-video overflow-hidden rounded [&_.stage-frame]:!w-full ${isEmpty ? 'border border-dashed border-slate-500' : 'bg-slate-200'}`}
      >
        {picture}
      </div>
      <div className="min-w-0">
        <p className="text-[15px] font-semibold break-words text-slate-900">{row.title === `Scene ${row.number}` ? row.title : `${row.number} ${row.title}`}</p>
        {row.first === '' ? null : <p className="truncate text-sm text-slate-600">{row.first}</p>}
      </div>
      <p className="text-right text-[13px] text-slate-600">{state}</p>
    </li>
  );
});
