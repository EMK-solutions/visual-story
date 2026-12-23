import type { OutlookLines } from './outlook-words';

/** What a run with the ticked scenes would do: what to look out for, what stays, and the rest smaller. */
export function RunOutlookLines({ warnings, lines, details }: OutlookLines) {
  const parts = [
    { className: 'text-sm text-amber-800', all: warnings },
    { className: 'text-sm text-slate-700', all: lines },
    { className: 'text-[13px] text-slate-600', all: details },
  ];
  return parts.flatMap(({ className, all }) =>
    all.map((line) => (
      <p key={line} className={className}>
        {line}
      </p>
    )),
  );
}
