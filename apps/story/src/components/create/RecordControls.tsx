'use client';

import { useRef } from 'react';
import { pauseOtherSounds } from '../single-sound';
import { PRIMARY_BUTTON } from './page-field';
import { RecorderProgress } from './RecorderProgress';
import { TakeBar } from './TakeBar';
import { UnpreparedBar } from './UnpreparedBar';
import { useLostFocus } from './use-lost-focus';
import { hasWaiting, type RecordingsState } from './use-recordings';

export interface RecordControlsProps {
  recordings: RecordingsState;
  /** What *Record* reads; null: nothing, the author speaks freely. */
  sceneIds: readonly string[] | null;
  onUse: () => void;
}

/** What can be done now: record, stop, or decide about the recording that waits. */
export function RecordControls({ recordings, sceneIds, onUse }: RecordControlsProps) {
  const { recorder, take, unprepared, batch, dropTake } = recordings;
  const box = useRef<HTMLDivElement>(null);
  const onFocus = useLostFocus(box);
  const isIdle = recorder.state.kind === 'idle';
  const start = (record: () => void) => {
    // The microphone would hear them.
    pauseOtherSounds(document, null);
    record();
  };
  const recordAgain = () => start(recordings.recordAgain);
  return (
    <div ref={box} role="group" aria-label="Recorder" tabIndex={-1} onFocus={onFocus} className="flex flex-col gap-2 rounded outline-none focus-visible:ring-2 focus-visible:ring-slate-500">
      <RecorderProgress recorder={recorder} />
      {isIdle && take !== null ? <TakeBar sound={take.sound} isLocked={batch !== null} onUse={onUse} onRecordAgain={recordAgain} onThrowAway={dropTake} /> : null}
      {isIdle && !hasWaiting(recordings) ? (
        <button type="button" onClick={() => start(() => recordings.record(sceneIds))} className={PRIMARY_BUTTON}>
          Record
        </button>
      ) : null}
      {recorder.problem === null ? null : (
        <p role="alert" className="text-sm text-amber-800">
          {recorder.problem}
        </p>
      )}
      {isIdle && unprepared !== null ? (
        <UnpreparedBar file={unprepared} onRetry={recordings.prepareAgain} onRecordAgain={take === null ? recordAgain : null} onThrowAway={recordings.dropUnprepared} />
      ) : null}
    </div>
  );
}
