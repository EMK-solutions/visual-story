'use client';

import type { GalleryPatternSummary, MarksFile } from '@/lib/gallery-types';
import { VERDICT_COLOUR, summarizeMarks } from './gallery-view';

/** One pattern in the list on the left: its id, title and one dot per version. */
export function PatternButton({ pattern, marks, isChosen, onChoose }: { pattern: GalleryPatternSummary; marks: MarksFile; isChosen: boolean; onChoose: (id: string) => void }) {
  const summary = summarizeMarks(pattern, marks);
  return (
    <button
      type="button"
      aria-current={isChosen}
      onClick={() => onChoose(pattern.id)}
      className={`flex flex-col gap-0.5 rounded-md px-2 py-1 text-left text-sm ${isChosen ? 'bg-slate-900 text-white' : 'bg-white text-slate-800'}`}
    >
      <span className="font-mono text-xs opacity-70">{pattern.id}</span>
      <span>{pattern.title}</span>
      <span className="flex items-center gap-1" aria-label="Marks">
        {summary.dots.map((dot) => (
          <span key={dot.versionId} title={`${dot.label}: ${dot.verdict ?? 'no mark'}`} className={`inline-block size-2.5 rounded-full ${VERDICT_COLOUR[dot.verdict ?? 'none']}`} />
        ))}
        {summary.best ? <span className="text-amber-500">★</span> : null}
      </span>
    </button>
  );
}
