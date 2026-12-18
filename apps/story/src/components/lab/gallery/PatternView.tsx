'use client';

import { useMemo, useState } from 'react';
import { inputDifferences, type GenerationInput } from '@/lib/generation-input';
import type { GalleryPatternSummary, MarksFile } from '@/lib/gallery-types';
import { sectionInfo } from '@/lib/sections';
import { markOf } from './gallery-view';
import { VersionBlock } from './VersionBlock';

/** One pattern: what it is, its words, and its versions stacked. Only one version plays at a time. */
export function PatternView({ pattern, marks, onMarks, onDeleted }: { pattern: GalleryPatternSummary; marks: MarksFile; onMarks: (marks: MarksFile) => void; onDeleted: (marks: MarksFile) => void }) {
  const [playing, setPlaying] = useState<string | null>(null);
  // The variants of one script: what each version's record differs in from the others.
  const differences = useMemo(
    () => inputDifferences(new Map(pattern.versions.flatMap((version): Array<[string, GenerationInput]> => (version.input ? [[version.id, version.input]] : [])))),
    [pattern.versions],
  );
  return (
    <article className="flex min-w-0 flex-col gap-4">
      <header className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">{pattern.title}</h2>
        <p className="text-xs text-slate-600">
          <span className="font-mono">{pattern.id}</span> · {sectionInfo(pattern.section).title} / {pattern.group} · {pattern.phase} · {pattern.useCase ?? 'no use case'}
        </p>
        {pattern.about ? <p className="text-sm text-slate-700">{pattern.about}</p> : null}
      </header>
      <blockquote data-testid="gallery-words" className="whitespace-pre-line rounded-md border-l-4 border-slate-300 bg-white p-3 text-sm text-slate-800">
        {pattern.words}
      </blockquote>
      {pattern.versions.length === 0 ? <p data-testid="gallery-no-versions" className="text-sm text-slate-500">No version yet: run one with <code>mixed-run</code>.</p> : null}
      {pattern.versions.map((version) => (
        <VersionBlock
          key={`${pattern.id}-${version.id}`}
          patternId={pattern.id}
          version={version}
          words={pattern.words}
          differences={differences.get(version.id) ?? []}
          mark={markOf(marks, pattern.id, version.id)}
          isBest={marks.best[pattern.id] === version.id}
          onMarks={onMarks}
          onDeleted={onDeleted}
          isPlaying={playing === version.id}
          onPlay={() => setPlaying(version.id)}
          onClose={() => setPlaying(null)}
        />
      ))}
    </article>
  );
}
