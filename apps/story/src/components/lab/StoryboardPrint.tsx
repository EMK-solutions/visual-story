'use client';

import { useEffect, useState } from 'react';
import { fetchOptional, fetchScript } from './lab-api';
import { EMPTY_REVIEW, parseReview, type StoryReview } from './review';
import { Storyboard } from './Storyboard';
import { useCompiled } from './use-compiled';

/**
 * A read-only storyboard for the static export: every section's key frames with
 * their lines, ready for the browser's Print → Save as PDF.
 */
export function StoryboardPrint({ name }: { name: string | null }) {
  const [text, setText] = useState('');
  const [review, setReview] = useState<StoryReview>(EMPTY_REVIEW);
  const [error, setError] = useState<string | null>(name ? null : 'Open a script with ?script=<name>.');
  const compiled = useCompiled(text);

  useEffect(() => {
    if (!name) return;
    Promise.all([fetchScript(name), fetchOptional(name, 'review')])
      .then(([script, reviewText]) => {
        setText(script);
        setReview(parseReview(reviewText));
      })
      .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : String(caught)));
  }, [name]);

  if (error) return <div className="p-8 text-sm text-red-700">{error}</div>;
  if (!compiled.ok) return <div className="p-8 text-sm text-slate-600">{text ? compiled.issues.join(' · ') : 'Loading…'}</div>;
  const script = compiled.script as { title?: unknown };
  const title = typeof script.title === 'string' ? script.title : name;

  return (
    <div className="storyboard-print mx-auto flex w-full max-w-6xl shrink-0 flex-col gap-4 p-8">
      <header className="flex items-baseline gap-4">
        <h2 className="text-2xl font-semibold">{title}</h2>
        <span className="text-sm text-slate-500">Storyboard · {compiled.summary}</span>
        <button type="button" onClick={() => window.print()} className="no-print ml-auto rounded-md bg-slate-900 px-3 py-1 text-sm text-white">
          Print
        </button>
      </header>
      <Storyboard project={compiled.project} script={compiled.script} review={review} />
    </div>
  );
}
