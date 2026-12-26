import type { RefObject } from 'react';
import { recordingsHereWords, START_HINT, UNSAVED_TAKE } from './draft-words';
import { PAGE_BUTTON } from './page-field';

export interface StartFromRecordingsProps {
  /** How many own recordings the storyboard has. */
  count: number;
  /** One that is not saved waits. */
  hasTake: boolean;
  button: RefObject<HTMLButtonElement | null>;
  onStart: () => void;
}

/** For an empty storyboard: the way to the page *Scenes from recordings*. */
export function StartFromRecordings({ count, hasTake, button, onStart }: StartFromRecordingsProps) {
  const words = [START_HINT, ...(count > 0 ? [recordingsHereWords(count)] : []), ...(hasTake ? [UNSAVED_TAKE] : [])];
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <button ref={button} type="button" onClick={onStart} className={PAGE_BUTTON}>
        Start from recordings
      </button>
      <p className="text-sm text-slate-600">{words.join(' ')}</p>
    </div>
  );
}
