'use client';

import { useRef, type ChangeEvent } from 'react';
import { ORIGINAL_EXTENSIONS } from '@/lib/story-voice';
import { AddingList } from './AddingList';
import { PAGE_BUTTON } from './page-field';
import { RECORDINGS_HINT } from './recording-words';
import type { RecordingsState } from './use-recordings';

export interface AddRecordingsProps {
  recordings: RecordingsState;
  /** The voice is there to add to. */
  isReady: boolean;
  /** Something else is under way. */
  isLocked?: boolean;
  /** Opens the page to record. */
  onRecord: () => void;
}

const ACCEPTED = ORIGINAL_EXTENSIONS.map((extension) => `.${extension}`).join(',');

/** The ways to a new recording, what they cost, and how far the sounds under way are. */
export function AddRecordings({ recordings, isReady, isLocked = false, onRecord }: AddRecordingsProps) {
  const { items, batch, recorder, addFiles } = recordings;
  const isBusy = batch !== null || isLocked;
  const input = useRef<HTMLInputElement>(null);
  const choose = (event: ChangeEvent<HTMLInputElement>) => {
    // Copied, because emptying the field empties its list too. Emptied, so that the same file can be chosen again.
    const files = [...(event.target.files ?? [])];
    event.target.value = '';
    addFiles(files);
  };
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={isBusy || !isReady} onClick={onRecord} className={`${PAGE_BUTTON} disabled:cursor-not-allowed`}>
          Record
        </button>
        <button type="button" disabled={isBusy || !isReady} onClick={() => input.current?.click()} className={`${PAGE_BUTTON} disabled:cursor-not-allowed`}>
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
      <AddingList items={items} isLocked={isBusy} onRetry={recordings.retry} onHide={recordings.hide} />
    </>
  );
}
