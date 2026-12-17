'use client';

import { useState } from 'react';
import type { GalleryJudgement, Verdict } from '@/lib/gallery-types';

const VERDICT_STYLE: Record<Verdict, string> = {
  good: 'bg-green-100 text-green-800',
  fix: 'bg-amber-100 text-amber-800',
  bad: 'bg-red-100 text-red-800',
};

/** The judge model's latest notes on a version: verdict and summary, with the issues behind a toggle. */
export function JudgeNotes({ judgement }: { judgement: GalleryJudgement }) {
  const [isOpen, setIsOpen] = useState(false);
  const count = judgement.issues.length;
  return (
    <div data-testid="judge-notes" className="flex flex-col gap-1 rounded-md border border-slate-200 p-2 text-sm">
      <p className="flex flex-wrap items-baseline gap-2">
        <span className="text-xs font-semibold text-slate-500">Judge</span>
        <span data-testid="judge-verdict" className={`rounded-full px-2 py-0.5 text-xs font-semibold ${VERDICT_STYLE[judgement.verdict]}`}>
          {judgement.verdict}
        </span>
        <span className="text-xs text-slate-500">
          {judgement.model}, {judgement.at}
        </span>
      </p>
      {judgement.scores ? (
        <ul data-testid="judge-scores" className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
          {Object.entries(judgement.scores).map(([name, { score, reason }]) => (
            <li key={name} title={reason}>
              <span className="text-slate-500">{name}</span> <span className={`font-semibold ${score >= 4 ? 'text-green-700' : score >= 3 ? 'text-amber-700' : 'text-red-700'}`}>{score}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <p>{judgement.summary}</p>
      {count > 0 ? (
        <button type="button" onClick={() => setIsOpen(!isOpen)} aria-expanded={isOpen} className="self-start text-xs text-slate-700 underline">
          {isOpen ? 'Hide issues' : `Show ${count} ${count === 1 ? 'issue' : 'issues'}`}
        </button>
      ) : null}
      {isOpen ? (
        <ul data-testid="judge-issues" className="flex flex-col gap-1 text-xs">
          {judgement.issues.map((issue, index) => (
            <li key={index}>
              <span className="font-semibold">{issue.still}</span> <span className={issue.severity === 'major' ? 'text-red-700' : 'text-slate-500'}>({issue.severity})</span>: {issue.note}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
