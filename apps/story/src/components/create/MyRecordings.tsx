'use client';

import { useId, useRef, type ChangeEvent } from 'react';
import { ORIGINAL_EXTENSIONS, type SceneVoiceChanges, type VoiceView } from '@/lib/story-voice';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { AddingList } from './AddingList';
import { PAGE_BUTTON } from './page-field';
import { PlaceProposal } from './PlaceProposal';
import { RECORDINGS_HINT } from './recording-words';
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

const ACCEPTED = ORIGINAL_EXTENSIONS.map((extension) => `.${extension}`).join(',');

/** The recordings to ask about; null: none, or the words of one that is still there are not on the page yet. */
function askedRecordings({ batch }: RecordingsState, { voice, transcripts }: VoiceView): readonly string[] | null {
  const ids = batch?.recordingIds ?? null;
  const isMissing = (id: string): boolean => voice.recordings.some((recording) => recording.id === id) && !Object.hasOwn(transcripts, id);
  return ids === null || ids.some(isMissing) ? null : ids;
}

/** The part of the Voice panel with the author's own recordings: adds files, shows how far they are, asks which scenes they voice, and lists what is there. */
export function MyRecordings({ scenes, view, recordings, player, onRecord, onUse }: MyRecordingsProps) {
  const { items, batch, message, recorder, addFiles, endBatch } = recordings;
  const isLocked = batch !== null || view === null;
  const headingId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const onFocus = useLostFocus(heading);
  const asked = view === null ? null : askedRecordings(recordings, view);

  if (view === null && items.length === 0 && recorder.problem === null) return null;
  const choose = (event: ChangeEvent<HTMLInputElement>) => {
    // Copied, because emptying the field empties its list too. Emptied, so that the same file can be chosen again.
    const files = [...(event.target.files ?? [])];
    event.target.value = '';
    addFiles(files);
  };
  return (
    <section aria-labelledby={headingId} onFocus={onFocus} className="flex flex-col gap-3">
      <h3 ref={heading} id={headingId} tabIndex={-1} className="w-fit rounded text-base font-semibold text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-slate-500">
        My recordings
      </h3>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={isLocked} onClick={onRecord} className={`${PAGE_BUTTON} disabled:cursor-not-allowed`}>
          Record
        </button>
        <button type="button" disabled={isLocked} onClick={() => input.current?.click()} className={`${PAGE_BUTTON} disabled:cursor-not-allowed`}>
          Add files
        </button>
      </div>
      <input ref={input} type="file" multiple hidden accept={ACCEPTED} aria-label="Sound or video files" onChange={choose} />
      <p className="text-[13px] text-slate-600">{RECORDINGS_HINT}</p>
      {/* A recording that ended when the author went elsewhere may have failed after that. */}
      {recorder.problem === null ? null : (
        <p role="alert" className="text-sm text-amber-800">
          {recorder.problem}
        </p>
      )}
      <AddingList items={items} isLocked={batch !== null} onRetry={recordings.retry} onHide={recordings.hide} />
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
