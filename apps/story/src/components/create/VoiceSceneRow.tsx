import type { ReactNode } from 'react';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import type { SceneVoiceRow } from '@/lib/voice-needs';
import { TEXT_BUTTON } from './option-card';
import { formatDuration, numberedLabel } from './scene-list';
import { voiceStateWords } from './voice-words';

export interface VoiceSceneRowProps {
  scene: StoryboardScene;
  position: number;
  row: SceneVoiceRow;
  /** Its sound is loading or playing. */
  isPlaying: boolean;
  onPlay: () => void;
  menu: ReactNode;
  /** The words that differ, under the row; null: closed. */
  differences: ReactNode;
  /** Opens and closes them. */
  onDifferences: () => void;
}

/** The time of the voice, also of one that is out of date: it is what plays. Without one, about how long the words take. */
function timeOf({ hasWords, voiceSeconds, estimateSeconds }: SceneVoiceRow): string {
  if (voiceSeconds !== null) return formatDuration(voiceSeconds);
  return hasWords ? `about ${formatDuration(estimateSeconds)}` : '';
}

/** One scene of the Voice panel: the button to hear it, its name, how its voice stands, how long it is, and its menu. Words that differ open under it. */
export function VoiceSceneRow({ scene, position, row, isPlaying, onPlay, menu, differences, onDifferences }: VoiceSceneRowProps) {
  const state = voiceStateWords(row);
  return (
    <li className="grid min-h-[3.25rem] grid-cols-[2.125rem_minmax(0,1fr)_auto_2.75rem] items-center gap-x-3 py-1 sm:grid-cols-[2.125rem_minmax(0,1fr)_12rem_5.5rem_2.75rem]">
      {row.voiceSeconds === null ? (
        <span />
      ) : (
        <button type="button" aria-label={`${isPlaying ? 'Stop' : 'Play'} scene ${position + 1}`} onClick={onPlay} className="size-[34px] rounded-md text-sm text-slate-700 hover:bg-slate-100">
          <span aria-hidden>{isPlaying ? '■' : '▶'}</span>
        </button>
      )}
      <span className="text-sm font-semibold break-words text-slate-900">{numberedLabel(scene, position)}</span>
      <span className={`text-[13px] max-sm:col-start-2 max-sm:row-start-2 ${state.isToDo ? 'text-amber-800' : 'text-slate-600'}`}>
        {(row.state.kind === 'differs' || row.state.kind === 'out-of-date') && row.hasWords ? (
          <button type="button" aria-label={`${state.text} in scene ${position + 1}`} aria-expanded={differences !== null} onClick={onDifferences} className={`${TEXT_BUTTON} text-left text-[13px] text-amber-800`}>
            {state.text}
          </button>
        ) : (
          state.text
        )}
      </span>
      <span className="text-right text-[13px] text-slate-600 tabular-nums max-sm:col-start-3 max-sm:row-start-1">{timeOf(row)}</span>
      {menu}
      {differences === null ? null : <div className="col-start-2 col-end-[-1] min-w-0">{differences}</div>}
    </li>
  );
}
