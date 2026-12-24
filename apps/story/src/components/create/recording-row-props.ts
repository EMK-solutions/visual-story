import type { Recording, VoiceView } from '@/lib/story-voice';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { deleteRecordingWords, originalWords } from './recording-words';
import type { RecordingRowProps } from './RecordingRow';
import type { RecordingsState } from './use-recordings';
import { playKey, type VoicePlayer } from './use-voice-player';

/** What the two lists of own recordings have: in the Voice panel, and on the page *Scenes from recordings*. */
export interface RecordingListContext {
  scenes: readonly StoryboardScene[];
  view: VoiceView;
  recordings: RecordingsState;
  player: VoicePlayer;
}

/** The part of a row that is the same in both lists. */
export function recordingRowProps({ scenes, view, recordings, player }: RecordingListContext, recording: Recording, index: number): Omit<RecordingRowProps, 'use' | 'onChooseScenes' | 'choice'> {
  const { id, durationSeconds } = recording;
  const key = playKey.recording(id);
  const isAdding = recordings.items.some(({ recordingId, stage }) => recordingId === id && stage !== 'failed');
  const remove = (): void => {
    if (!window.confirm(deleteRecordingWords(view.voice, scenes, recording))) return;
    // Also a scene that uses it: its button goes away with the voice.
    player.stopRecording(id);
    void recordings.remove(id);
  };
  return {
    recording,
    number: index + 1,
    hasWords: Object.hasOwn(view.transcripts, id),
    original: originalWords(recording, recordings.originals[id], isAdding),
    originalState: recordings.originals[id],
    isPlaying: player.target === key,
    isLocked: recordings.batch !== null,
    onPlay: () => player.toggle(key, [[{ recordingId: id, fromSeconds: 0, toSeconds: durationSeconds }]]),
    onFindWords: () => recordings.findWords(recording),
    onRetryOriginal: () => recordings.retryOriginal(id),
    onDelete: remove,
  };
}
