'use client';

import { useRef } from 'react';
import { pauseOtherSounds } from '../single-sound';
import { PAGE_BUTTON, PRIMARY_BUTTON } from './page-field';
import { RecorderBar } from './RecorderBar';
import { TakeBar } from './TakeBar';
import { useLostFocus } from './use-lost-focus';
import type { RecordingsState } from './use-recordings';

export interface RecordControlsProps {
  recordings: RecordingsState;
  /** What *Record* reads; null: nothing, the author speaks freely. */
  sceneIds: readonly string[] | null;
  onUse: () => void;
}

/** What can be done now: record, stop, or decide about the recording that waits. */
export function RecordControls({ recordings, sceneIds, onUse }: RecordControlsProps) {
  const { recorder, take, batch, record, dropTake } = recordings;
  const { state, problem } = recorder;
  const box = useRef<HTMLDivElement>(null);
  const onFocus = useLostFocus(box);
  const start = (ids: readonly string[] | null) => {
    // The microphone would hear them.
    pauseOtherSounds(document, null);
    record(ids);
  };
  const recordAgain = (ids: readonly string[] | null) => {
    dropTake();
    start(ids);
  };
  return (
    <div ref={box} role="group" aria-label="Recorder" tabIndex={-1} onFocus={onFocus} className="flex flex-col gap-2 rounded outline-none focus-visible:ring-2 focus-visible:ring-slate-500">
      {state.kind === 'asking' ? (
        <div className="flex flex-wrap items-center gap-3">
          <p role="status" className="text-sm text-slate-700">
            Allow the microphone in the browser.
          </p>
          <button type="button" onClick={recorder.stop} className={PAGE_BUTTON}>
            Cancel
          </button>
        </div>
      ) : null}
      {state.kind === 'recording' ? <RecorderBar seconds={state.seconds} level={state.level} onStop={recorder.stop} /> : null}
      {state.kind === 'converting' ? (
        <p role="status" className="text-sm text-slate-700">
          Preparing the recording…
        </p>
      ) : null}
      {state.kind === 'idle' && take !== null ? (
        <TakeBar sound={take.sound} isLocked={batch !== null} onUse={onUse} onRecordAgain={() => recordAgain(take.sceneIds)} onThrowAway={dropTake} />
      ) : null}
      {state.kind === 'idle' && take === null ? (
        <button type="button" onClick={() => start(sceneIds)} className={PRIMARY_BUTTON}>
          Record
        </button>
      ) : null}
      {problem === null ? null : (
        <p role="alert" className="text-sm text-amber-800">
          {problem}
        </p>
      )}
    </div>
  );
}
