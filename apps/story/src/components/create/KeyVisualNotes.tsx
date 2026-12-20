'use client';

import type { BoardReview } from './board-review';
import type { StoryboardView } from './storyboard-view';

/** The notes written on key visuals before building blocks: listed, each with *Remove note*; an update still sends them. Nothing when there are none. */
export function KeyVisualNotes({ view, review }: { view: StoryboardView; review: BoardReview }) {
  const written = view.keyVisuals
    .map((visual) => ({ visual, place: { scope: 'key-visual', target: visual.id } as const }))
    .map((entry) => ({ ...entry, text: review.noteText(entry.place) }))
    .filter((entry) => entry.text !== '');
  if (written.length === 0) return null;
  return (
    <section aria-label="Older notes on key visuals" className="space-y-1">
      <h4 className="text-xs font-semibold text-slate-700">Older notes on key visuals</h4>
      <p className="text-xs text-slate-600">Written on key visuals before building blocks; an update still sends them.</p>
      <ul className="space-y-1 text-sm text-slate-800">
        {written.map(({ visual, place, text }) => (
          <li key={visual.id} className="flex flex-wrap items-center gap-2">
            <span>{`${visual.name}: “${text}”`}</span>
            <button
              type="button"
              disabled={review.isLocked}
              onClick={() => review.setNote(place, '')}
              className="rounded-md border border-slate-300 px-2 py-0.5 text-xs text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Remove note
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
