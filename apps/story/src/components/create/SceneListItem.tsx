'use client';

import type { KeyboardEvent } from 'react';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { NO_WORDS, sceneLabel, sceneMoveOf } from './scene-list';

export interface SceneListItemProps {
  scene: StoryboardScene;
  position: number;
  /** '38 s'; null without words. */
  time: string | null;
  /** The words hold something to check. */
  hasProblems: boolean;
  /** 'speaker only'; null: as the story. */
  ownLayout: string | null;
  isCurrent: boolean;
  /** The list shows numbers only. */
  isCollapsed: boolean;
  onSelect: () => void;
  onMove: (delta: -1 | 1) => void;
}

const FOCUS = 'outline-none focus-visible:ring-2 focus-visible:ring-slate-500 focus-visible:ring-offset-1';

/** One scene of the list: opens it, and Alt+↑ / Alt+↓ move it. */
export function SceneListItem({ scene, position, time, hasProblems, ownLayout, isCurrent, isCollapsed, onSelect, onMove }: SceneListItemProps) {
  const n = position + 1;
  const isBlank = scene.title.trim() === '';

  const onKeyDown = (event: KeyboardEvent) => {
    const delta = sceneMoveOf(event);
    if (delta === null) return;
    event.preventDefault();
    onMove(delta);
  };
  const shared = { type: 'button' as const, 'aria-current': isCurrent ? ('true' as const) : undefined, onClick: onSelect, onKeyDown };
  const border = `rounded-md border-2 bg-white text-slate-900 ${FOCUS} ${isCurrent ? 'border-slate-900' : 'border-slate-300 hover:border-slate-500'}`;

  if (isCollapsed) {
    const name = `Scene ${n}${isBlank ? '' : ` ${scene.title}`}${ownLayout === null ? '' : `, ${ownLayout}`}${hasProblems ? ', check the words' : ''}`;
    return (
      <button {...shared} aria-label={name} title={sceneLabel(scene, position)} className={`relative min-h-11 w-11 text-sm font-semibold ${border}`}>
        {n}
        {hasProblems ? <span aria-hidden className="absolute top-1 right-1 size-2 rounded-full bg-amber-600" /> : null}
      </button>
    );
  }
  return (
    <button {...shared} className={`flex w-full flex-col gap-1 px-3 py-2.5 text-left ${border}`}>
      <span className="w-full text-sm font-semibold break-words">{isBlank ? sceneLabel(scene, position) : `${n} ${scene.title}`}</span>{' '}
      <span className="text-[13px] text-slate-600">{time ?? NO_WORDS}</span>{' '}
      {ownLayout === null ? null : <span className="text-[13px] text-slate-600">{`${ownLayout.charAt(0).toUpperCase()}${ownLayout.slice(1)}`}</span>}{' '}
      {hasProblems ? <span className="text-[13px] font-medium text-amber-800">Check the words</span> : null}
    </button>
  );
}
