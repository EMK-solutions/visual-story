'use client';

import { useMemo, type ReactNode } from 'react';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { sceneProblems, sceneStats } from '@/lib/storyboard-scenes';
import type { SceneVoiceRow } from '@/lib/voice-needs';
import type { StoryFormat } from '@/lib/story-format';
import { formatDuration } from './scene-list';
import { sceneLayoutView } from './scene-layout';
import { SceneListEnd } from './SceneListEnd';
import { SceneListHead } from './SceneListHead';
import { SceneListItem } from './SceneListItem';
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

/** Beside the scene. In a low window, where the page scrolls, it stays in sight and is at most as high as the window. */
const SIDE = 'min-[56.25rem]:sticky min-[56.25rem]:top-3 min-[56.25rem]:max-h-[calc(100dvh-1.5rem)]';
/** The part that scrolls. `relative`: the items' places count from it; the padding leaves room for the focus ring. */
const LIST = 'relative flex max-h-64 gap-2 overflow-y-auto p-1 min-[56.25rem]:max-h-none min-[56.25rem]:min-h-0';
const OPEN = 'flex-col';
/** Numbers only: a scrollbar would cover them. */
const COLLAPSED = 'flex-row flex-wrap [scrollbar-width:none] min-[56.25rem]:flex-col min-[56.25rem]:flex-nowrap';

interface SceneRow {
  /** Null without words. */
  time: string | null;
  seconds: number;
  hasProblems: boolean;
  ownLayout: string | null;
  voice?: { text: string; isToDo: boolean };
}

/** What each item says. A voice that says the words of its scene also says how long it is. */
function sceneRows(scenes: StoryboardScene[], format: StoryFormat, voices: readonly SceneVoiceRow[] | null): SceneRow[] {
  return scenes.map((scene, index) => {
    const { words, seconds: estimate } = sceneStats(scene);
    const seconds = (voices === null ? undefined : fittingSeconds(voices[index])) ?? estimate;
    const layout = sceneLayoutView(scene, format);
    return {
      time: words === 0 ? null : formatDuration(seconds),
      seconds,
      hasProblems: sceneProblems(scene, index).length > 0,
      ownLayout: layout.isUsual ? null : layout.words,
      voice: voices === null ? undefined : voiceStateWords(voices[index]),
    };
  });
}

/** The scenes of the script beside the open one; collapsed, only their numbers. */
export function SceneList({ scenes, format, current, isOpen, onOpen, onSelect, onMove, onAdd, voiceRows, children }: SceneListProps) {
  const voices = voiceRows !== undefined && hasAnyVoice(voiceRows) ? voiceRows : null;
  const rows = useMemo(() => sceneRows(scenes, format, voices), [scenes, format, voices]);
  const list = useItemInSight(current, `${isOpen} ${scenes.map((scene) => scene.id).join(' ')}`);
  return (
    <nav aria-label="Scenes" className={`flex shrink-0 flex-col gap-2 ${SIDE} review-wide:min-h-0 ${isOpen ? 'min-[56.25rem]:w-52' : 'min-[56.25rem]:w-[3.25rem]'}`}>
      <SceneListHead isOpen={isOpen} onOpen={onOpen} />
      <ol ref={list} className={`${LIST} ${isOpen ? OPEN : COLLAPSED}`}>
        {scenes.map((scene, index) => (
          <li key={scene.id}>
            <SceneListItem
              scene={scene}
              position={index}
              time={rows[index].time}
              hasProblems={rows[index].hasProblems}
              ownLayout={rows[index].ownLayout}
              voice={rows[index].voice}
              isCurrent={index === current}
              isCollapsed={!isOpen}
              onSelect={() => onSelect(scene.id)}
              onMove={(delta) => onMove(index, delta)}
            />
          </li>
        ))}
      </ol>
      {isOpen ? (
        <SceneListEnd scenes={scenes} seconds={voices === null ? undefined : rows.reduce((sum, { seconds }) => sum + seconds, 0)} onAdd={onAdd}>
          {children}
        </SceneListEnd>
      ) : null}
    </nav>
  );
}
