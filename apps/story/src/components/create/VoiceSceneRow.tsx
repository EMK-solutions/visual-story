import type { StoryboardScene } from '@/lib/storyboard-doc';
import type { SceneVoiceRow } from '@/lib/voice-needs';
import { formatDuration, sceneLabel } from './scene-list';
import { voiceStateWords } from './voice-words';

export interface VoiceSceneRowProps {
  scene: StoryboardScene;
  position: number;
  row: SceneVoiceRow;
}

/** The time of the voice, also of one that is out of date: it is what plays. Without one, about how long the words take. */
function timeOf({ hasWords, voiceSeconds, estimateSeconds }: SceneVoiceRow): string {
  if (voiceSeconds !== null) return formatDuration(voiceSeconds);
  return hasWords ? `about ${formatDuration(estimateSeconds)}` : '';
}

/** One scene of the Voice panel: its name, how its voice stands, and how long it is. */
export function VoiceSceneRow({ scene, position, row }: VoiceSceneRowProps) {
  const state = voiceStateWords(row);
  const label = sceneLabel(scene, position);
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 py-2 sm:grid-cols-[minmax(0,1fr)_12rem_5.5rem]">
      <span className="text-sm font-semibold break-words text-slate-900">{scene.title.trim() === '' ? label : `${position + 1} ${label}`}</span>
      <span className={`text-[13px] max-sm:col-start-1 max-sm:row-start-2 ${state.isToDo ? 'text-amber-800' : 'text-slate-600'}`}>{state.text}</span>
      <span className="text-right text-[13px] text-slate-600 tabular-nums max-sm:col-start-2 max-sm:row-start-1">{timeOf(row)}</span>
    </li>
  );
}
