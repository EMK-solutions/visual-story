'use client';

import { useObjectUrl } from '../lab/use-object-url';
import { TEXT_BUTTON } from './option-card';
import { PRIMARY_BUTTON } from './page-field';
import { recordingFileName } from './recording-file';

export interface UnpreparedBarProps {
  /** What the browser recorded. */
  file: Blob;
  onRetry: () => void;
  /** Null: another recording that waits has this button. */
  onRecordAgain: (() => void) | null;
  onThrowAway: () => void;
}

/** A recording that could not be prepared: its file is only in this page, so the author can try again or save it. */
export function UnpreparedBar({ file, onRetry, onRecordAgain, onThrowAway }: UnpreparedBarProps) {
  const url = useObjectUrl(file);
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-slate-700">The file of a recording is not saved yet. Try again, or save the file and add it with Add files.</p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="button" onClick={onRetry} className={PRIMARY_BUTTON}>
          Try again
        </button>
        {url === null ? null : (
          <a href={url} download={recordingFileName(file)} className={TEXT_BUTTON}>
            Save the file
          </a>
        )}
        {onRecordAgain === null ? null : (
          <button type="button" onClick={onRecordAgain} className={TEXT_BUTTON}>
            Record again
          </button>
        )}
        {/* The second click of a double click would meet the next file. */}
        <button type="button" onClick={({ detail }) => (detail > 1 ? undefined : onThrowAway())} className={TEXT_BUTTON}>
          Throw the file away
        </button>
      </div>
    </div>
  );
}
