import { MAX_RECORDING_SECONDS } from '@/lib/wav';
import { formatElapsed } from './create-outcome';
import { PRIMARY_BUTTON } from './page-field';
import { plural } from './scene-list';

export interface RecorderBarProps {
  seconds: number;
  /** How loud it is, 0 to 1. */
  level: number;
  onStop: () => void;
}

const LAST_SECONDS = 30;
const PERCENT = 100;

/** While the microphone is on: *Stop*, the time, how loud it is, and a warning before the end. */
export function RecorderBar({ seconds, level, onStop }: RecorderBarProps) {
  const isEnding = seconds >= MAX_RECORDING_SECONDS - LAST_SECONDS;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <button type="button" onClick={onStop} className={PRIMARY_BUTTON}>
        Stop
      </button>
      <span role="timer" className="text-sm text-slate-700 tabular-nums">
        {`${formatElapsed(seconds)} / ${formatElapsed(MAX_RECORDING_SECONDS)}`}
      </span>
      <span aria-hidden className="h-2 w-40 overflow-hidden rounded-full bg-slate-200">
        <span className="block h-full bg-emerald-500" style={{ width: `${Math.round(Math.min(1, Math.max(0, level)) * PERCENT)}%` }} />
      </span>
      {isEnding ? (
        <span aria-hidden className="text-sm text-amber-800 tabular-nums">
          {`${plural(Math.max(1, Math.ceil(MAX_RECORDING_SECONDS - seconds)), 'second')} left`}
        </span>
      ) : null}
      {/* Said once, not every second. */}
      <span role="status" className="sr-only">
        {isEnding ? `${LAST_SECONDS} seconds left` : ''}
      </span>
    </div>
  );
}
