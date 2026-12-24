'use client';

import { useId, useRef } from 'react';
import type { SceneVoiceChanges, VoiceView } from '@/lib/story-voice';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { AddRecordings } from './AddRecordings';
import { PlaceProposal } from './PlaceProposal';
import { RecordingList } from './RecordingList';
import { useLostFocus } from './use-lost-focus';
import type { RecordingsState } from './use-recordings';
import type { VoicePlayer } from './use-voice-player';

export interface MyRecordingsProps {
  scenes: readonly StoryboardScene[];
  /** Null while the voice cannot be read: only what is on its way is shown. */
  view: VoiceView | null;
  recordings: RecordingsState;
  player: VoicePlayer;
  /** Opens the page to record. */
  onRecord: () => void;
  /** Gives scenes their parts. Rejects with a sentence. */
  onUse: (changes: SceneVoiceChanges) => Promise<void>;
}

/** The recordings to ask about; null: none, or the words of one that is still there are not on the page yet. */
function askedRecordings({ batch }: RecordingsState, { voice, transcripts }: VoiceView): readonly string[] | null {
  const ids = batch?.recordingIds ?? null;
  const isMissing = (id: string): boolean => voice.recordings.some((recording) => recording.id === id) && !Object.hasOwn(transcripts, id);
  return ids === null || ids.some(isMissing) ? null : ids;
}

/** The part of the Voice panel with the author's own recordings: adds files, shows how far they are, asks which scenes they voice, and lists what is there. */
export function MyRecordings({ scenes, view, recordings, player, onRecord, onUse }: MyRecordingsProps) {
  const { items, batch, message, recorder, endBatch } = recordings;
  const headingId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const onFocus = useLostFocus(heading);
  const asked = view === null ? null : askedRecordings(recordings, view);

  if (view === null && items.length === 0 && recorder.problem === null) return null;
  return (
    <section aria-labelledby={headingId} onFocus={onFocus} className="flex flex-col gap-3">
      <h3 ref={heading} id={headingId} tabIndex={-1} className="w-fit rounded text-base font-semibold text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-slate-500">
        My recordings
      </h3>
      <AddRecordings recordings={recordings} isReady={view !== null} onRecord={onRecord} />
      {view === null || asked === null || batch === null ? null : (
        <PlaceProposal key={asked.join()} scenes={scenes} view={view} batch={{ recordingIds: asked, sceneIds: batch.sceneIds }} player={player} onUse={onUse} onClose={endBatch} />
      )}
      {message === null ? null : (
        <p role="alert" className="text-sm text-amber-800">
          {message}
        </p>
      )}
      {view === null ? null : <RecordingList scenes={scenes} view={view} recordings={recordings} player={player} />}
    </section>
  );
}
