'use client';

import { useEffect, useState } from 'react';
import type { GalleryCounts, GalleryJudgement, GalleryVersionSummary, Mark, MarksFile } from '@/lib/gallery-types';
import type { Project } from '@visual-flow/story-core';
import { StoryViewer } from '../../StoryViewer';
import { GalleryApiError, fetchVersion } from './gallery-api';
import { countParts } from './gallery-view';
import { JudgeNotes } from './JudgeNotes';
import { KeyStills } from './KeyStills';
import { MarkControls } from './MarkControls';

interface VersionBlockProps {
  patternId: string;
  version: GalleryVersionSummary;
  mark: Mark | undefined;
  isBest: boolean;
  onMarks: (marks: MarksFile) => void;
  isPlaying: boolean;
  onPlay: () => void;
  onClose: () => void;
}

type Loaded = { state: 'loading' } | { state: 'ready'; project: Project; counts: GalleryCounts; judgement?: GalleryJudgement } | { state: 'failed'; issues: string[] };

/** One version of a pattern: its marks, counts, key stills and a player. The project loads when the block mounts. */
export function VersionBlock({ patternId, version, mark, isBest, onMarks, isPlaying, onPlay, onClose }: VersionBlockProps) {
  const [loaded, setLoaded] = useState<Loaded>({ state: 'loading' });

  useEffect(() => {
    let isCurrent = true;
    setLoaded({ state: 'loading' });
    fetchVersion(patternId, version.id)
      .then((answer) => isCurrent && setLoaded({ state: 'ready', project: answer.project, counts: answer.counts, judgement: answer.judgement }))
      .catch((error: unknown) => {
        if (!isCurrent) return;
        const issues = error instanceof GalleryApiError && error.issues.length > 0 ? error.issues : [error instanceof Error ? error.message : String(error)];
        setLoaded({ state: 'failed', issues });
      });
    return () => {
      isCurrent = false;
    };
  }, [patternId, version.id]);

  return (
    <section data-testid="gallery-version" data-version-id={version.id} className="flex flex-col gap-3 rounded-lg bg-white p-4">
      <header className="flex flex-wrap items-baseline gap-2">
        <h3 className="text-base font-semibold">
          {isBest ? <span aria-label="Best version">★ </span> : null}
          {version.label}
        </h3>
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700">{version.style}</span>
        {version.source ? <span className="text-xs text-slate-500">{version.source}</span> : null}
        {loaded.state === 'ready' ? (
          <button type="button" onClick={isPlaying ? onClose : onPlay} className="ml-auto rounded-md bg-slate-900 px-3 py-1 text-sm text-white">
            {isPlaying ? 'Close' : 'Play'}
          </button>
        ) : null}
      </header>
      <MarkControls patternId={patternId} versionId={version.id} mark={mark} isBest={isBest} onMarks={onMarks} />
      <Body loaded={loaded} isPlaying={isPlaying} />
    </section>
  );
}

function Body({ loaded, isPlaying }: { loaded: Loaded; isPlaying: boolean }) {
  if (loaded.state === 'loading') return <p className="text-sm text-slate-500">Loading…</p>;
  if (loaded.state === 'failed') {
    return (
      <div data-testid="gallery-issues" className="text-sm text-amber-800">
        <p className="font-semibold">This version does not compile.</p>
        <ul className="list-disc pl-5">
          {loaded.issues.map((issue, index) => (
            <li key={index}>{issue}</li>
          ))}
        </ul>
      </div>
    );
  }
  return (
    <>
      <p data-testid="gallery-counts" className="flex flex-wrap gap-x-3 text-xs text-slate-600">
        {countParts(loaded.counts).map((part) => (
          <span key={part}>{part}</span>
        ))}
        {loaded.counts.wordsMatch ? null : <span className="font-semibold text-red-700">words differ</span>}
      </p>
      {loaded.judgement ? <JudgeNotes judgement={loaded.judgement} /> : null}
      {isPlaying ? (
        <div className="max-w-4xl">
          <StoryViewer project={loaded.project} />
        </div>
      ) : null}
      <KeyStills project={loaded.project} />
    </>
  );
}
