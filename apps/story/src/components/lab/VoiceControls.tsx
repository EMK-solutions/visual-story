import { MAX_VOICE_SECONDS } from '@/lib/wav';
import { formatClock } from './voice-text';

const WARN_FROM_SECONDS = MAX_VOICE_SECONDS - 30;

export const PRIMARY_BUTTON = 'rounded-md bg-slate-900 px-3 py-1.5 text-sm text-white disabled:opacity-40';
export const SECONDARY_BUTTON = 'rounded-md bg-white px-3 py-1.5 text-sm disabled:opacity-40';

/**
 * The story's lines to read from, numbered without gaps; a beat without words is left out.
 * `isReading`: tall, so that the speaker rarely has to scroll while talking.
 */
export function LineList({ lines, isReading = false }: { lines: readonly string[]; isReading?: boolean }) {
  const spoken = lines.filter((line) => line.trim() !== '');
  if (spoken.length === 0) return <p className="text-xs text-slate-500">This story has no words to read.</p>;
  return (
    <ol aria-label="Lines to read" className={`${isReading ? 'max-h-[70vh]' : 'max-h-56'} flex flex-col gap-1 overflow-y-auto rounded-md border border-slate-200 bg-white p-2 text-sm text-slate-800`}>
      {spoken.map((line, index) => (
        <li key={index} className="flex gap-2">
          <span className="w-5 shrink-0 text-right text-xs leading-5 text-slate-400">{index + 1}</span>
          <span>{line}</span>
        </li>
      ))}
    </ol>
  );
}

/** Stop button, clock and level bar while recording. */
export function RecordingBar({ seconds, level, onStop }: { seconds: number; level: number; onStop: () => void }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2">
        <button type="button" onClick={onStop} className={PRIMARY_BUTTON}>
          Stop
        </button>
        <span role="timer" className="text-sm tabular-nums text-slate-700">
          {formatClock(seconds)} / {formatClock(MAX_VOICE_SECONDS)}
        </span>
        {seconds >= WARN_FROM_SECONDS ? <span className="text-xs text-amber-700">{Math.max(1, Math.ceil(MAX_VOICE_SECONDS - seconds))} seconds left</span> : null}
      </div>
      <div aria-hidden className="h-2 overflow-hidden rounded-full bg-slate-200">
        <div className="h-full bg-emerald-500" style={{ width: `${Math.round(Math.min(1, Math.max(0, level)) * 100)}%` }} />
      </div>
    </div>
  );
}

/** The saved words as plain text (clickable from VS1.5). */
export function WordsText({ words }: { words: readonly { text: string }[] }) {
  return <p className="max-h-40 overflow-y-auto rounded-md border border-slate-200 bg-white p-2 text-sm text-slate-800">{words.map((word) => word.text).join(' ')}</p>;
}
