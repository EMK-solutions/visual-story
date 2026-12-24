'use client';

import { useMemo, type ReactNode } from 'react';
import { SCENE_LIMITS, type StoryboardScene } from '@/lib/storyboard-doc';
import { sceneProblems, sceneStats } from '@/lib/storyboard-scenes';
import type { SceneVoiceRow } from '@/lib/voice-needs';
import type { StoryFormat } from '@/lib/story-format';
import { PAGE_BUTTON } from './page-field';
import { canAddScene, formatDuration } from './scene-list';
import { sceneLayoutView } from './scene-layout';
import { SceneListItem } from './SceneListItem';
import { SceneTotals } from './SceneTotals';
import { ScopeMark } from './ScopeMark';
import { useItemInSight } from './use-item-in-sight';
import { fittingSeconds, hasAnyVoice, voiceStateWords } from './voice-words';

export interface SceneListProps {
  scenes: StoryboardScene[];
  format: StoryFormat;
  /** The open scene's place; -1: none (the import page shows). */
  current: number;
  isOpen: boolean;
  onOpen: (isOpen: boolean) => void;
  onSelect: (sceneId: string) => void;
  onMove: (index: number, delta: -1 | 1) => void;
  onAdd: () => void;
  /** How the voice of each scene stands, in the same order; said only when some scene has one. */
  voiceRows?: readonly SceneVoiceRow[];
  /** Between *Add scene* and the totals. */
  children?: ReactNode;
}

const FLIP = 'min-h-[34px] min-w-[34px] rounded-md text-slate-700 hover:bg-white';
/** Beside the scene. In a low window, where the page scrolls, it stays in sight and is at most as high as the window. */
const SIDE = 'min-[56.25rem]:sticky min-[56.25rem]:top-3 min-[56.25rem]:max-h-[calc(100dvh-1.5rem)]';
/** The part that scrolls. `relative`: the items' places count from it; the padding leaves room for the focus ring. */
const LIST = 'relative flex max-h-64 gap-2 overflow-y-auto p-1 min-[56.25rem]:max-h-none min-[56.25rem]:min-h-0';
const OPEN = 'flex-col';
/** Numbers only: a scrollbar would cover them. */
const COLLAPSED = 'flex-row flex-wrap [scrollbar-width:none] min-[56.25rem]:flex-col min-[56.25rem]:flex-nowrap';

/** The scenes of the script beside the open one; collapsed, only their numbers. */
export function SceneList({ scenes, format, current, isOpen, onOpen, onSelect, onMove, onAdd, voiceRows, children }: SceneListProps) {
  const rows = useMemo(
    () => scenes.map((scene, index) => {
      const { words, seconds } = sceneStats(scene);
      const layout = sceneLayoutView(scene, format);
      return { words, seconds, hasProblems: sceneProblems(scene, index).length > 0, ownLayout: layout.isUsual ? null : layout.words };
    }),
    [scenes, format],
  );
  const voices = voiceRows !== undefined && hasAnyVoice(voiceRows) ? voiceRows : null;
  const secondsOf = (index: number): number => (voices === null ? undefined : fittingSeconds(voices[index])) ?? rows[index].seconds;
  const canAdd = canAddScene(scenes);
  const list = useItemInSight(current, `${isOpen} ${scenes.map((scene) => scene.id).join(' ')}`);
  return (
    <nav aria-label="Scenes" className={`flex shrink-0 flex-col gap-2 ${SIDE} review-wide:min-h-0 ${isOpen ? 'min-[56.25rem]:w-52' : 'min-[56.25rem]:w-[3.25rem]'}`}>
      <div className="flex min-h-[34px] shrink-0 items-center justify-between px-1">
        {isOpen ? <h2 className="text-base font-bold text-slate-900">Scenes</h2> : null}
        {isOpen ? <ScopeMark of="all" /> : null}
        {/* One button for both, so the focus stays on it. */}
        <button key="flip" type="button" aria-label={isOpen ? 'Hide the scene list' : 'Show the scene list'} title={isOpen ? 'Hide the scene list' : 'Show the scene list'} onClick={() => onOpen(!isOpen)} className={FLIP}>
          <span aria-hidden>{isOpen ? '«' : '»'}</span>
        </button>
      </div>
      <ol ref={list} className={`${LIST} ${isOpen ? OPEN : COLLAPSED}`}>
        {scenes.map((scene, index) => (
          <li key={scene.id}>
            <SceneListItem
              scene={scene}
              position={index}
              time={rows[index].words === 0 ? null : formatDuration(secondsOf(index))}
              hasProblems={rows[index].hasProblems}
              ownLayout={rows[index].ownLayout}
              voice={voices === null ? undefined : voiceStateWords(voices[index])}
              isCurrent={index === current}
              isCollapsed={!isOpen}
              onSelect={() => onSelect(scene.id)}
              onMove={(delta) => onMove(index, delta)}
            />
          </li>
        ))}
      </ol>
      {isOpen ? (
        <div className="flex shrink-0 flex-col gap-2 px-1 pb-1">
          <button type="button" disabled={!canAdd} onClick={onAdd} className={PAGE_BUTTON}>
            Add scene
          </button>
          {canAdd ? null : <p className="text-xs text-slate-600">{`A storyboard holds at most ${SCENE_LIMITS.scenes} scenes.`}</p>}
          {children}
          <SceneTotals scenes={scenes} seconds={voices === null ? undefined : scenes.reduce((sum, _, index) => sum + secondsOf(index), 0)} />
        </div>
      ) : null}
    </nav>
  );
}
