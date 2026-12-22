'use client';

import { useMemo, type ReactNode } from 'react';
import { SCENE_LIMITS, type StoryboardScene } from '@/lib/storyboard-doc';
import { sceneProblems, sceneStats } from '@/lib/storyboard-scenes';
import { canAddScene, formatDuration } from './scene-list';
import { SceneListItem } from './SceneListItem';
import { SceneTotals } from './SceneTotals';

export interface SceneListProps {
  scenes: StoryboardScene[];
  /** The open scene's place; -1: none (the import page shows). */
  current: number;
  isOpen: boolean;
  onOpen: (isOpen: boolean) => void;
  onSelect: (sceneId: string) => void;
  onMove: (index: number, delta: -1 | 1) => void;
  onAdd: () => void;
  /** Between *Add scene* and the totals. */
  children?: ReactNode;
}

const FLIP = 'min-h-[34px] min-w-[34px] rounded-md text-slate-700 hover:bg-white';
const ADD = 'min-h-[34px] rounded-md border border-slate-400 bg-white px-3 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-40';
/** `relative` keeps hidden elements inside the part that scrolls; the padding leaves room for the focus ring. */
const LIST = 'relative flex gap-2 overflow-y-auto p-1 max-h-64 min-[56.25rem]:max-h-none review-wide:min-h-0';

/** The scenes of the script beside the open one; collapsed, only their numbers. */
export function SceneList({ scenes, current, isOpen, onOpen, onSelect, onMove, onAdd, children }: SceneListProps) {
  const rows = useMemo(
    () => scenes.map((scene, index) => {
      const stats = sceneStats(scene);
      return { time: stats.words === 0 ? null : formatDuration(stats.seconds), hasProblems: sceneProblems(scene, index).length > 0 };
    }),
    [scenes],
  );
  const canAdd = canAddScene(scenes);
  return (
    <nav aria-label="Scenes" className={`flex shrink-0 flex-col gap-2 review-wide:min-h-0 ${isOpen ? 'min-[56.25rem]:w-52' : 'min-[56.25rem]:w-[3.25rem]'}`}>
      <div className="flex min-h-[34px] shrink-0 items-center justify-between px-1">
        {isOpen ? <h2 className="text-base font-bold text-slate-900">Scenes</h2> : null}
        {/* One button for both, so the focus stays on it. */}
        <button key="flip" type="button" aria-label={isOpen ? 'Hide the scene list' : 'Show the scene list'} title={isOpen ? 'Hide the scene list' : 'Show the scene list'} onClick={() => onOpen(!isOpen)} className={FLIP}>
          <span aria-hidden>{isOpen ? '«' : '»'}</span>
        </button>
      </div>
      <ol className={`${LIST} ${isOpen ? 'flex-col' : 'flex-row flex-wrap min-[56.25rem]:flex-col min-[56.25rem]:flex-nowrap'}`}>
        {scenes.map((scene, index) => (
          <li key={scene.id}>
            <SceneListItem scene={scene} position={index} {...rows[index]} isCurrent={index === current} isCollapsed={!isOpen} onSelect={() => onSelect(scene.id)} onMove={(delta) => onMove(index, delta)} />
          </li>
        ))}
      </ol>
      {isOpen ? (
        <div className="flex shrink-0 flex-col gap-2 px-1 pb-1">
          <button type="button" data-first-scene disabled={!canAdd} onClick={onAdd} className={ADD}>
            Add scene
          </button>
          {canAdd ? null : <p className="text-xs text-slate-600">{`A storyboard holds at most ${SCENE_LIMITS.scenes} scenes.`}</p>}
          {children}
          <SceneTotals scenes={scenes} />
        </div>
      ) : null}
    </nav>
  );
}
