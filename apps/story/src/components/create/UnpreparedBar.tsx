'use client';

import { useObjectUrl } from '../lab/use-object-url';
import { TEXT_BUTTON } from './option-card';
import { PRIMARY_BUTTON } from './page-field';
import { recordingFileName } from './recording-file';
import { ThrowAwayButton } from './ThrowAwayButton';

export interface UnpreparedBarProps {
  /** What the browser recorded. */
  file: Blob;
  /** The author has saved the file on the computer. */
  isSaved: boolean;
  onSaved: () => void;
  /** Two recordings wait already: there is no room for a third. */
  isFull: boolean;
  /** Nothing else can be recorded because of this file. */
  isBlocking: boolean;
  onRetry: () => void;
  /** Null: another recording that waits has this button. */
  onRecordAgain: (() => void) | null;
  onThrowAway: () => void;
}

const NOT_SAVED = 'The file of a recording is not saved yet. Try again, or save the file and add it with Add files.';
const SAVED = 'Check that the file is on your computer before you leave. Then add it with Add files, or try again here.';

/** A recording that could not be prepared: its file is only in this page, so the author can try again or save it. */
export function UnpreparedBar({ file, isSaved, onSaved, isFull, isBlocking, onRetry, onRecordAgain, onThrowAway }: UnpreparedBarProps) {
  const url = useObjectUrl(file);
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-slate-700">{isSaved ? SAVED : NOT_SAVED}</p>
      {isBlocking ? <p className="text-sm text-slate-700">To record something else, save this file or throw it away first.</p> : null}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="button" disabled={isFull} onClick={onRetry} className={PRIMARY_BUTTON}>
          Try again
        </button>
        {url === null ? null : (
          <a href={url} download={recordingFileName(file)} onClick={onSaved} className={TEXT_BUTTON}>
            Save the file
          </a>
        )}
        {onRecordAgain === null ? null : (
          <button type="button" onClick={onRecordAgain} className={TEXT_BUTTON}>
            Record again
          </button>
        )}
        <ThrowAwayButton onThrowAway={onThrowAway}>Throw the file away</ThrowAwayButton>
      </div>
      {isFull ? <p className="text-sm text-slate-700">Throw one of the two recordings away to try again.</p> : null}
    </div>
  );
}
