import type { Recording } from '@/lib/story-voice';
import { TEXT_BUTTON } from './option-card';
import { formatDuration } from './scene-list';
import { TopBarMenu } from './TopBarMenu';
import type { OriginalState } from './use-originals';

export interface RecordingRowProps {
  recording: Recording;
  /** Its number in the list, from 1. */
  number: number;
  /** Which scenes play it. */
  use: string;
  hasWords: boolean;
  /** What became of the file it was made from; null: nothing to say. */
  original: string | null;
  originalState: OriginalState | undefined;
  isPlaying: boolean;
  /** Something is under way, or waits for an answer: only playing works. */
  isLocked: boolean;
  onPlay: () => void;
  onChooseScenes: () => void;
  onFindWords: () => void;
  onRetryOriginal: () => void;
  onDelete: () => void;
}

const ITEM = 'min-h-9 rounded px-2 text-left text-sm text-slate-800 hover:bg-slate-100 disabled:opacity-40';

/** One of the author's own recordings: the button to hear it, its name, which scenes play it, how long it is, and its menu. */
export function RecordingRow({ recording, number, use, hasWords, original, originalState, isPlaying, isLocked, onPlay, onChooseScenes, onFindWords, onRetryOriginal, onDelete }: RecordingRowProps) {
  return (
    <li className="grid grid-cols-[2.125rem_minmax(0,1fr)_auto_2.75rem] items-center gap-x-3 py-1 sm:grid-cols-[2.125rem_minmax(0,1fr)_12rem_5.5rem_2.75rem]">
      <button type="button" aria-label={`${isPlaying ? 'Stop' : 'Play'} recording ${number}`} onClick={onPlay} className="size-[34px] rounded-md text-sm text-slate-700 hover:bg-slate-100">
        <span aria-hidden>{isPlaying ? '■' : '▶'}</span>
      </button>
      <span className="text-sm font-semibold break-all text-slate-900">{`${number} ${recording.name}`}</span>
      <span className="text-[13px] text-slate-600 max-sm:col-start-2 max-sm:row-start-2">{use}</span>
      <span className="text-right text-[13px] text-slate-600 tabular-nums max-sm:col-start-3 max-sm:row-start-1">{formatDuration(recording.durationSeconds)}</span>
      <TopBarMenu label="⋯" name={`Actions for recording ${number}`} isNarrow>
        {(close) => {
          // Closing puts the focus on the menu's button; the action comes after it and has the last word.
          const closeAnd = (act: () => void) => () => {
            close();
            act();
          };
          return (
            <div className="flex flex-col">
              <button type="button" disabled={isLocked} onClick={closeAnd(hasWords ? onChooseScenes : onFindWords)} className={ITEM}>
                {hasWords ? 'Choose scenes' : 'Find the words'}
              </button>
              <button type="button" disabled={isLocked} onClick={closeAnd(onDelete)} className={ITEM}>
                Delete
              </button>
            </div>
          );
        }}
      </TopBarMenu>
      {original === null ? null : (
        <p className={`col-span-3 col-start-2 flex flex-wrap items-baseline gap-x-3 text-[13px] ${originalState?.status === 'failed' ? 'text-amber-800' : 'text-slate-600'}`}>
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
