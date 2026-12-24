'use client';

import type { KeyboardEvent } from 'react';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { sceneCard } from './scene-card';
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
  /** How its voice stands; left out while no scene has one. */
  voice?: { text: string; isToDo: boolean };
  isCurrent: boolean;
  /** The list shows numbers only. */
  isCollapsed: boolean;
  onSelect: () => void;
  onMove: (delta: -1 | 1) => void;
}

const FOCUS = 'outline-none focus-visible:ring-2 focus-visible:ring-slate-500 focus-visible:ring-offset-1';

/** One scene of the list: opens it, and Alt+↑ / Alt+↓ move it. */
export function SceneListItem({ scene, position, time, hasProblems, ownLayout, voice, isCurrent, isCollapsed, onSelect, onMove }: SceneListItemProps) {
  const n = position + 1;
  const isBlank = scene.title.trim() === '';

  const onKeyDown = (event: KeyboardEvent) => {
    const delta = sceneMoveOf(event);
    if (delta === null) return;
    event.preventDefault();
    onMove(delta);
  };
  const shared = { type: 'button' as const, 'aria-current': isCurrent ? ('true' as const) : undefined, onClick: onSelect, onKeyDown };
  const border = `${sceneCard(isCurrent)} ${FOCUS} ${isCurrent ? '' : 'hover:border-slate-500'}`;

  if (isCollapsed) {
    const name = `Scene ${n}${isBlank ? '' : ` ${scene.title}`}${ownLayout === null ? '' : `, ${ownLayout}`}${hasProblems ? ', check the words' : ''}${voice?.isToDo === true ? `, ${voice.text.charAt(0).toLowerCase()}${voice.text.slice(1)}` : ''}`;
    return (
      <button {...shared} aria-label={name} title={sceneLabel(scene, position)} className={`relative min-h-11 w-11 text-sm font-semibold ${border}`}>
        {n}
        {hasProblems || voice?.isToDo === true ? <span aria-hidden className="absolute top-1 right-1 size-2 rounded-full bg-amber-600" /> : null}
      </button>
    );
  }
  return (
    <button {...shared} className={`flex w-full flex-col gap-1 px-3 py-2.5 text-left ${border}`}>
      <span className="w-full text-sm font-semibold break-words">{isBlank ? sceneLabel(scene, position) : `${n} ${scene.title}`}</span>{' '}
      <span className="text-[13px] text-slate-600">{time ?? NO_WORDS}</span>{' '}
      {/* Without words the line above says all. */}
      {voice === undefined || time === null ? null : <span className={`text-[13px] ${voice.isToDo ? 'font-medium text-amber-800' : 'text-slate-600'}`}>{voice.text}</span>}{' '}
      {ownLayout === null ? null : <span className="text-[13px] text-slate-600">{`${ownLayout.charAt(0).toUpperCase()}${ownLayout.slice(1)}`}</span>}{' '}
      {hasProblems ? <span className="text-[13px] font-medium text-amber-800">Check the words</span> : null}
    </button>
  );
}
