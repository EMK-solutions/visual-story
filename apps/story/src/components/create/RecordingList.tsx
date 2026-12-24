import type { Recording, VoiceView } from '@/lib/story-voice';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { deleteRecordingWords, originalWords, ownRecordings, recordingUseWords } from './recording-words';
import { RecordingRow } from './RecordingRow';
import type { RecordingsState } from './use-recordings';
import { playKey, type VoicePlayer } from './use-voice-player';

export interface RecordingListProps {
  scenes: readonly StoryboardScene[];
  view: VoiceView;
  recordings: RecordingsState;
  player: VoicePlayer;
}

/** The author's own recordings, in the order they were added. Nothing without one. */
export function RecordingList({ scenes, view, recordings, player }: RecordingListProps) {
  const own = ownRecordings(view.voice);
  if (own.length === 0) return null;
  const isAdding = (id: string): boolean => recordings.items.some(({ recordingId, stage }) => recordingId === id && stage !== 'failed');
  const remove = (recording: Recording) => {
    if (!window.confirm(deleteRecordingWords(view.voice, scenes, recording))) return;
    // Its button goes away with it.
    player.stop(playKey.recording(recording.id));
    void recordings.remove(recording.id);
  };
  return (
    <ol aria-label="My recordings" className="flex flex-col divide-y divide-slate-200 border-y border-slate-300">
      {own.map((recording, index) => {
        const { id, durationSeconds } = recording;
        const key = playKey.recording(id);
        return (
          <RecordingRow
            key={id}
            recording={recording}
            number={index + 1}
            use={recordingUseWords(view, scenes, id)}
            hasWords={Object.hasOwn(view.transcripts, id)}
            original={originalWords(recording, recordings.originals[id], isAdding(id))}
            originalState={recordings.originals[id]}
            isPlaying={player.target === key}
            isLocked={recordings.batch !== null}
            onPlay={() => player.toggle(key, [[{ recordingId: id, fromSeconds: 0, toSeconds: durationSeconds }]])}
            onChooseScenes={() => recordings.chooseScenes(id)}
            onFindWords={() => recordings.findWords(recording)}
            onRetryOriginal={() => recordings.retryOriginal(id)}
            onDelete={() => remove(recording)}
          />
        );
      })}
    </ol>
  );
}
