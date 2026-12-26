'use client';

import { useRef } from 'react';
import { withTick } from '@/lib/scene-draft';
import type { VoiceView } from '@/lib/story-voice';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { AddRecordings } from './AddRecordings';
import { draftUseWords, UNSAVED_TAKE } from './draft-words';
import { recordingRowProps } from './recording-row-props';
import { RecordingRow } from './RecordingRow';
import type { DraftRecording } from './use-draft-sentences';
import { useLostFocus } from './use-lost-focus';
import { useRecordingMoves } from './use-recording-moves';
import { hasWaiting, type RecordingsState } from './use-recordings';
import type { SceneDraftState } from './use-scene-draft';
import type { StoryVoiceState } from './use-story-voice';
import type { VoicePlayer } from './use-voice-player';

export interface DraftRecordingsProps {
  scenes: readonly StoryboardScene[];
  /** Null while the voice cannot be read: only what is on its way is shown. */
  view: VoiceView | null;
  /** All own recordings. */
  own: readonly DraftRecording[];
  recordings: RecordingsState;
  sceneDraft: Pick<SceneDraftState, 'change' | 'isMaking'>;
  orderRecordings: StoryVoiceState['orderRecordings'];
  player: VoicePlayer;
  onRecord: () => void;
}

/** The recordings the scenes are made of: adds them, ticks them and puts them in order. */
export function DraftRecordings({ scenes, view, own, recordings, sceneDraft, orderRecordings, player, onRecord }: DraftRecordingsProps) {
  const { change, isMaking } = sceneDraft;
  const { message } = recordings;
  const box = useRef<HTMLElement>(null);
  const onFocus = useLostFocus(box);
  const moves = useRecordingMoves(own.map(({ recording }) => recording.id), orderRecordings, box);
  const problems = [message, moves.message].filter((problem) => problem !== null);
  return (
    <section ref={box} aria-label="Recordings" tabIndex={-1} onFocus={onFocus} className="flex flex-col gap-3 rounded outline-none focus-visible:ring-2 focus-visible:ring-slate-500">
      <AddRecordings recordings={recordings} isReady={view !== null} isLocked={isMaking} onRecord={onRecord} />
      {hasWaiting(recordings) ? <p className="text-sm text-amber-800">{UNSAVED_TAKE}</p> : null}
      {problems.map((problem) => (
        <p key={problem} role="alert" className="text-sm text-amber-800">
          {problem}
        </p>
      ))}
      {view === null || own.length === 0 ? null : (
        <ol aria-label="Recordings to use" className="flex flex-col divide-y divide-slate-200 border-y border-slate-300">
          {own.map(({ recording, sentences, isTicked }, index) => {
            const row = recordingRowProps({ scenes, view, recordings, player }, recording, index);
            const choice = {
              isTicked,
              canTick: sentences.length > 0 && !isMaking,
              onTick: (next: boolean) => change((draft) => withTick(draft, recording.id, next)),
              isFirst: index === 0,
              isLast: index === own.length - 1,
              onMove: (delta: -1 | 1) => moves.move(index, delta),
            };
            return <RecordingRow key={recording.id} {...row} isLocked={row.isLocked || isMaking} use={draftUseWords(view.voice, scenes, recording.id, { hasWords: row.hasWords, sentences: sentences.length })} choice={choice} />;
          })}
        </ol>
      )}
    </section>
  );
}
