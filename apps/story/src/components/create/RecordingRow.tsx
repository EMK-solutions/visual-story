import type { Recording } from '@/lib/story-voice';
import { TEXT_BUTTON } from './option-card';
import { RecordingMenu, type RecordingMenuProps } from './RecordingMenu';
import { RecordingMoves, type RecordingMovesProps } from './RecordingMoves';
import { formatDuration } from './scene-list';
import type { OriginalState } from './use-originals';

/** On the page *Scenes from recordings*: whether its sentences are used, and its place. */
export interface RecordingChoice extends Pick<RecordingMovesProps, 'isFirst' | 'isLast' | 'onMove'> {
  isTicked: boolean;
  canTick: boolean;
  onTick: (isTicked: boolean) => void;
}

/** `number`: its number in the list, from 1. `isLocked`: something is under way, or waits for an answer: only playing works. */
export interface RecordingRowProps extends RecordingMenuProps {
  recording: Recording;
  /** Which scenes play it. */
  use: string;
  /** What became of the file it was made from; null: nothing to say. */
  original: string | null;
  originalState: OriginalState | undefined;
  isPlaying: boolean;
  onPlay: () => void;
  onRetryOriginal: () => void;
  choice?: RecordingChoice;
}

const PLAIN = {
  grid: 'grid-cols-[2.125rem_minmax(0,1fr)_auto_2.75rem] sm:grid-cols-[2.125rem_minmax(0,1fr)_12rem_5.5rem_2.75rem]',
  use: 'max-sm:col-start-2',
  time: 'max-sm:col-start-3',
  original: 'col-start-2',
};
/** With a tick before it, and the arrows after its length. */
const CHOSEN: typeof PLAIN = {
  grid: 'grid-cols-[1.5rem_2.125rem_minmax(0,1fr)_auto_4rem_2.75rem] sm:grid-cols-[1.5rem_2.125rem_minmax(0,1fr)_10rem_3.5rem_4rem_2.75rem]',
  use: 'max-sm:col-start-3',
  time: 'max-sm:col-start-4',
  original: 'col-start-3',
};

/** One of the author's own recordings: the button to hear it, its name, which scenes play it, how long it is, and its menu. */
export function RecordingRow({ recording, use, original, originalState, isPlaying, onPlay, onRetryOriginal, choice, ...menu }: RecordingRowProps) {
  const { number, isLocked } = menu;
  const place = choice === undefined ? PLAIN : CHOSEN;
  return (
    <li data-recording={recording.id} className={`grid items-center gap-x-3 py-1 ${place.grid}`}>
      {choice === undefined ? null : (
        <label className="flex min-h-9 items-center justify-center self-stretch">
          <input
            type="checkbox"
            aria-label={`Use recording ${number}`}
            checked={choice.isTicked}
            disabled={!choice.canTick}
            onChange={(event) => choice.onTick(event.target.checked)}
            className="size-5 accent-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          />
        </label>
      )}
      <button type="button" aria-label={`${isPlaying ? 'Stop' : 'Play'} recording ${number}`} onClick={onPlay} className="size-[34px] rounded-md text-sm text-slate-700 hover:bg-slate-100">
        <span aria-hidden>{isPlaying ? '■' : '▶'}</span>
      </button>
      <span className="text-sm font-semibold break-all text-slate-900">{`${number} ${recording.name}`}</span>
      <span className={`text-[13px] text-slate-600 max-sm:row-start-2 ${place.use}`}>{use}</span>
      <span className={`text-right text-[13px] text-slate-600 tabular-nums max-sm:row-start-1 ${place.time}`}>{formatDuration(recording.durationSeconds)}</span>
      {choice === undefined ? null : <RecordingMoves number={number} isFirst={choice.isFirst} isLast={choice.isLast} isLocked={isLocked} onMove={choice.onMove} />}
      <RecordingMenu {...menu} />
      {original === null ? null : (
        <p className={`col-span-3 flex flex-wrap items-baseline gap-x-3 text-[13px] ${place.original} ${originalState?.status === 'failed' ? 'text-amber-800' : 'text-slate-600'}`}>
          {original}
          {originalState?.status === 'failed' ? (
            <button type="button" aria-label={`Try again to keep the original file of recording ${number}`} disabled={isLocked} onClick={onRetryOriginal} className={`${TEXT_BUTTON} disabled:cursor-not-allowed disabled:opacity-40`}>
              Try again
            </button>
          ) : null}
        </p>
      )}
    </li>
  );
}
