import type { ProposalRow as Proposed } from '@/lib/voice-proposal';
import { proposalStateWords, replacesWords } from './recording-words';

export interface ProposalRowProps {
  row: Proposed;
  /** The scene's number, from 1, and its title. */
  number: number;
  title: string;
  /** Which part of which recording it gets, one line each. */
  parts: readonly string[];
  isTicked: boolean;
  isPlaying: boolean;
  onTick: (isTicked: boolean) => void;
  onPlay: () => void;
}

/** One scene of the question which scenes a recording voices: its tick, what it would play, how that fits, and what it replaces. */
export function ProposalRow({ row, number, title, parts, isTicked, isPlaying, onTick, onPlay }: ProposalRowProps) {
  const state = proposalStateWords(row.state);
  const replaces = replacesWords(row.replaces);
  return (
    <li className="grid grid-cols-[2rem_2.125rem_minmax(0,1fr)] items-center gap-x-3 gap-y-0.5 py-2 sm:grid-cols-[2rem_2.125rem_minmax(0,1fr)_14rem_11rem]">
      <label className="flex min-h-9 cursor-pointer items-center justify-center self-stretch">
        <input
          type="checkbox"
          aria-label={`Use for scene ${number}`}
          checked={isTicked}
          onChange={(event) => onTick(event.target.checked)}
          className="size-5 cursor-pointer accent-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        />
      </label>
      <button type="button" aria-label={`${isPlaying ? 'Stop' : 'Play'} the part for scene ${number}`} onClick={onPlay} className="size-[34px] rounded-md text-sm text-slate-700 hover:bg-slate-100">
        <span aria-hidden>{isPlaying ? '■' : '▶'}</span>
      </button>
      <span className="text-sm font-semibold break-words text-slate-900">{title}</span>
      <span className="flex flex-col text-[13px] break-all text-slate-600 tabular-nums max-sm:col-start-3">
        {parts.map((part, index) => (
          <span key={index}>{part}</span>
        ))}
      </span>
      <span className="flex flex-col text-[13px] text-slate-600 max-sm:col-start-3">
        <span className={state.isToDo ? 'text-amber-800' : ''}>{state.text}</span>
        {replaces === null ? null : <span className={row.replaces === 'own' ? 'text-amber-800' : ''}>{replaces}</span>}
      </span>
    </li>
  );
}
