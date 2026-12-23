'use client';

import { memo, useMemo } from 'react';
import type { Project } from '@visual-flow/story-core';
import { Stage } from '../Stage';
import { isPortrait, stageVars } from '../stage-shape';
import { changeWords } from './change-words';
import type { CreateSceneRow } from './create-scenes';
import { NO_WORDS, plural } from './scene-list';
import { canTick } from './scene-ticks';

export interface CreateSceneItemProps {
  row: CreateSceneRow;
  /** The storyboard's project; null: the still is drawn later. */
  still: Project | null;
  /** Of the storyboard whose pictures are shown; `none`: there is no storyboard. */
  status: 'none' | 'loading' | 'failed' | 'ready';
  /** The next run makes its key frames. */
  isTicked: boolean;
  onTick: (sceneId: string, isTicked: boolean) => void;
}

const NO_FRAMES = 'No key frames yet';

/** How the scene stands, in words; null: nothing to say, or not known. */
function stateOf({ status }: CreateSceneRow): { words: string; className: string } | null {
  switch (status?.state) {
    case 'no-words':
      return { words: NO_WORDS, className: 'text-slate-600' };
    case 'no-key-frames':
      return { words: NO_FRAMES, className: 'text-slate-600' };
    case 'script-changed':
      return { words: changeWords(status.changes), className: 'font-medium text-amber-800' };
    case 'approved':
      return { words: 'All approved', className: 'font-medium text-emerald-800' };
    default:
      return null;
  }
}

/** One scene of the *Create* page: its tick, its first key frame, its words, and how it stands. */
export const CreateSceneItem = memo(function CreateSceneItem({ row, still, status, isTicked, onTick }: CreateSceneItemProps) {
  const seconds = row.made?.frames[0]?.seconds ?? null;
  // Kept when only the words change: a save that brings new scenes draws no still again.
  const picture = useMemo(() => (still === null || seconds === null ? null : <Stage project={still} timeSeconds={seconds} wholeText />), [still, seconds]);
  const isEmpty = status === 'none' || (status === 'ready' && row.made === null);
  const state = stateOf(row);
  return (
    <li className="grid grid-cols-[2.75rem_7rem_minmax(0,1fr)_auto] items-center gap-3 py-3 pr-5 pl-2 sm:grid-cols-[2.75rem_7rem_minmax(0,1fr)_8rem]">
      {/* As high as the row: a large place to press. */}
      <label className="-my-3 flex min-h-11 cursor-pointer items-center justify-center self-stretch has-[:disabled]:cursor-not-allowed">
        <input
          type="checkbox"
          aria-label={`Include scene ${row.number}`}
          checked={isTicked}
          disabled={status === 'loading' || !canTick(row)}
          onChange={(event) => onTick(row.sceneId, event.target.checked)}
          className="size-5 cursor-pointer accent-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:cursor-not-allowed"
        />
      </label>
      <div
        aria-hidden
        style={still === null ? undefined : stageVars(still.frame)}
        className={`storyboard-still still-shape pointer-events-none overflow-hidden rounded ${still !== null && isPortrait(still.frame) ? 'mx-auto w-1/2' : 'w-full'} [&_.stage-frame]:!w-full ${isEmpty ? 'border border-dashed border-slate-500' : 'bg-slate-200'}`}
      >
        {picture}
      </div>
      <div className="min-w-0">
        <p className="text-[15px] font-semibold break-words text-slate-900">{row.title === `Scene ${row.number}` ? row.title : `${row.number} ${row.title}`}</p>
        {row.first === '' ? null : <p className="truncate text-sm text-slate-600">{row.first}</p>}
      </div>
      <div className="text-right text-[13px] text-slate-600">
        {state === null ? null : <p className={state.className}>{state.words}</p>}
        {row.made === null ? null : <p>{plural(row.made.frames.length, 'key frame')}</p>}
      </div>
    </li>
  );
});
