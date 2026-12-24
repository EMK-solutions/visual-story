'use client';

import { useEffect, useId, useRef, type ChangeEvent } from 'react';
import { ORIGINAL_EXTENSIONS, type VoiceView } from '@/lib/story-voice';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { AddingList } from './AddingList';
import { PAGE_BUTTON } from './page-field';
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
}

const ACCEPTED = ORIGINAL_EXTENSIONS.map((extension) => `.${extension}`).join(',');

/** The part of the Voice panel with the author's own recordings: adds files, shows how far they are, and lists what is there. */
export function MyRecordings({ scenes, view, recordings, player }: MyRecordingsProps) {
  const { items, batch, message, addFiles, endBatch } = recordings;
  const headingId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const onFocus = useLostFocus(heading);
  const isAnswered = batch !== null && batch.recordingIds !== null;
  useEffect(() => {
    if (isAnswered) endBatch();
  });

  if (view === null && items.length === 0) return null;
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
      <button type="button" disabled={batch !== null || view === null} onClick={() => input.current?.click()} className={`${PAGE_BUTTON} w-fit disabled:cursor-not-allowed`}>
        Add files
      </button>
      <input ref={input} type="file" multiple hidden accept={ACCEPTED} aria-label="Sound or video files" onChange={choose} />
      <p className="text-[13px] text-slate-600">{RECORDINGS_HINT}</p>
      <AddingList items={items} isLocked={batch !== null} onRetry={recordings.retry} onHide={recordings.hide} />
      {message === null ? null : (
        <p role="alert" className="text-sm text-amber-800">
          {message}
        </p>
      )}
      {view === null ? null : <RecordingList scenes={scenes} view={view} recordings={recordings} player={player} />}
    </section>
  );
}
