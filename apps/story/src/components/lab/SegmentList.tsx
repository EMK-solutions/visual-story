import type { SegmentView } from './narration-view';

interface SegmentListProps {
  segments: readonly SegmentView[];
  /** A click on a segment with a time. */
  onPlayFrom: (seconds: number) => void;
}

const ROW = 'flex w-full items-baseline gap-2 rounded px-1 py-0.5 text-left';

/** The script cut into speech segments, each with its start and length. A segment with a time plays from there. */
export function SegmentList({ segments, onPlayFrom }: SegmentListProps) {
  return (
    <ol aria-label="Speech segments" className="flex max-h-72 flex-col gap-0.5 overflow-y-auto rounded-md border border-slate-200 bg-white p-1 text-sm text-slate-800">
      {segments.map((segment, index) => {
        const { time, status } = segment;
        const number = <span className="w-4 shrink-0 text-right text-xs text-slate-400">{index + 1}</span>;
        if (status === 'missing') {
          return (
            <li key={index} className={ROW}>
              {number}
              <span className="w-18 shrink-0 text-xs text-amber-700">not heard</span>
              <span>{segment.text}</span>
            </li>
          );
        }
        const body = (
          <>
            {number}
            <span className="flex w-18 shrink-0 gap-1 text-xs tabular-nums text-slate-500">
              <span className="w-8 shrink-0 text-right">{time ? time.startSeconds.toFixed(1) : ''}</span>
              <span className="whitespace-nowrap">{time ? `${time.durationSeconds.toFixed(1)} s` : ''}</span>
            </span>
            <span>
              {segment.text}
              {status === 'weak' ? <span className="ml-1 text-xs text-amber-700">partly heard</span> : null}
            </span>
          </>
        );
        return (
          <li key={index}>
            {time ? (
              <button type="button" onClick={() => onPlayFrom(time.startSeconds)} className={`${ROW} cursor-pointer hover:bg-amber-100`}>
                {body}
              </button>
            ) : (
              <div className={ROW}>{body}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
