export interface RecordingMovesProps {
  /** Of the recording in the list, from 1. */
  number: number;
  isFirst: boolean;
  isLast: boolean;
  isLocked: boolean;
  onMove: (delta: -1 | 1) => void;
}

const ARROW = 'size-8 rounded-md text-sm text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40';

/** One place up or down; the first has no ↑ and the last no ↓. `data-move`: the focus is looked for by it after a move. */
export function RecordingMoves({ number, isFirst, isLast, isLocked, onMove }: RecordingMovesProps) {
  return (
    <span className="grid grid-cols-2">
      {isFirst ? null : (
        <button type="button" data-move="-1" aria-label={`Move recording ${number} up`} disabled={isLocked} onClick={() => onMove(-1)} className={ARROW}>
          <span aria-hidden>↑</span>
        </button>
      )}
      {isLast ? null : (
        <button type="button" data-move="1" aria-label={`Move recording ${number} down`} disabled={isLocked} onClick={() => onMove(1)} className={`${ARROW} col-start-2`}>
          <span aria-hidden>↓</span>
        </button>
      )}
    </span>
  );
}
