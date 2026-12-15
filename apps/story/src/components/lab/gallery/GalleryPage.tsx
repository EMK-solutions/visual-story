'use client';

import { useEffect, useState } from 'react';
import type { GalleryList } from '@/lib/gallery-types';
import { fetchGallery } from './gallery-api';
import { VERDICT_COLOUR, chosenPattern, groupPatterns, summarizeMarks } from './gallery-view';
import { PatternView } from './PatternView';

type Loaded = GalleryList & { problems?: string[] };

/** The pattern gallery: patterns on the left, grouped, and the chosen one with its versions on the right. */
export function GalleryPage({ patternId }: { patternId: string | null }) {
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [chosenId, setChosenId] = useState<string | null>(patternId);

  useEffect(() => {
    fetchGallery()
      .then(setData)
      .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : String(caught)));
  }, []);

  if (error) return <main className="p-8 text-sm text-red-700">{error}</main>;
  if (!data) return <main className="p-8 text-sm text-slate-600">Loading…</main>;

  const chosen = chosenPattern(data.patterns, chosenId);
  const choose = (id: string) => {
    setChosenId(id);
    window.history.pushState(null, '', `?pattern=${encodeURIComponent(id)}`);
  };

  return (
    <main className="mx-auto flex max-w-[1800px] gap-6 p-6">
      <nav aria-label="Patterns" className="sticky top-6 flex max-h-[calc(100vh-3rem)] w-72 shrink-0 flex-col gap-4 self-start overflow-y-auto">
        <h1 className="text-xl font-semibold">Pattern gallery</h1>
        {data.problems && data.problems.length > 0 ? (
          <ul data-testid="gallery-problems" className="list-disc pl-5 text-xs text-amber-800">
            {data.problems.map((problem, index) => (
              <li key={index}>{problem}</li>
            ))}
          </ul>
        ) : null}
        {groupPatterns(data.patterns).map((entry) => (
          <section key={entry.group} className="flex flex-col gap-1">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">{entry.group}</h2>
            {entry.patterns.map((pattern) => {
              const summary = summarizeMarks(pattern, data.marks);
              return (
                <button
                  key={pattern.id}
                  type="button"
                  aria-current={chosen?.id === pattern.id}
                  onClick={() => choose(pattern.id)}
                  className={`flex flex-col gap-0.5 rounded-md px-2 py-1 text-left text-sm ${chosen?.id === pattern.id ? 'bg-slate-900 text-white' : 'bg-white text-slate-800'}`}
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
            })}
          </section>
        ))}
      </nav>
      <div className="min-w-0 flex-1">
        {chosen ? (
          <PatternView key={chosen.id} pattern={chosen} marks={data.marks} onMarks={(marks) => setData({ ...data, marks })} />
        ) : (
          <p className="text-sm text-slate-600">No pattern in the gallery yet.</p>
        )}
      </div>
    </main>
  );
}
