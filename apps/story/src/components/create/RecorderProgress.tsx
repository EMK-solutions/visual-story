import type { RecordingsState } from './use-recordings';
import { PAGE_BUTTON } from './page-field';
import { RecorderBar } from './RecorderBar';

export interface RecorderProgressProps {
  recorder: Pick<RecordingsState['recorder'], 'state' | 'stop'>;
}

/** What the microphone is doing, with the way to end it. Nothing while it is off. */
export function RecorderProgress({ recorder: { state, stop } }: RecorderProgressProps) {
  switch (state.kind) {
    case 'idle':
      return null;
    case 'asking':
      return (
        <div className="flex flex-wrap items-center gap-3">
          <p role="status" className="text-sm text-slate-700">
            Allow the microphone in the browser.
          </p>
          <button type="button" onClick={stop} className={PAGE_BUTTON}>
            Cancel
          </button>
        </div>
      );
    case 'recording':
      return <RecorderBar seconds={state.seconds} level={state.level} onStop={stop} />;
    case 'converting':
      return (
        <p role="status" className="text-sm text-slate-700">
          Preparing the recording…
        </p>
      );
  }
}
