'use client';

import { useEffect, useMemo, useState } from 'react';
import type { GalleryCounts, GalleryJudgement, GalleryVersionSummary, Mark, MarksFile } from '@/lib/gallery-types';
import type { Project } from '@visual-flow/story-core';
import { frameOrigins, type FrameSourceInput } from '@/lib/frame-origins';
import { StoryViewer } from '../../StoryViewer';
import { GalleryApiError, fetchVersion } from './gallery-api';
import { countParts } from './gallery-view';
import { JudgeNotes } from './JudgeNotes';
import { KeyStills } from './KeyStills';
import { GivenPanel } from './GivenPanel';
import { MarkControls } from './MarkControls';

interface VersionBlockProps {
  patternId: string;
  version: GalleryVersionSummary;
  /** The pattern's words, to say whether the version spoke them. */
  words: string;
  /** What its record differs in from the other versions' records. */
  differences: readonly string[];
  mark: Mark | undefined;
  isBest: boolean;
  onMarks: (marks: MarksFile) => void;
  onDeleted: (marks: MarksFile) => void;
  isPlaying: boolean;
  onPlay: () => void;
  onClose: () => void;
}

type Loaded = { state: 'loading' } | { state: 'ready'; project: Project; counts: GalleryCounts; judgement?: GalleryJudgement; source?: FrameSourceInput } | { state: 'failed'; issues: string[] };

/**
 * One version of a pattern: its marks, counts and either its key stills (Snapshots, the default) or the
 * player as on the start page, with the key-frame rail and how each frame was made (Play). The project
 * loads when the block mounts.
 */
export function VersionBlock({ patternId, version, words, differences, mark, isBest, onMarks, onDeleted, isPlaying, onPlay, onClose }: VersionBlockProps) {
  const [loaded, setLoaded] = useState<Loaded>({ state: 'loading' });

  useEffect(() => {
    let isCurrent = true;
    setLoaded({ state: 'loading' });
    fetchVersion(patternId, version.id)
      .then((answer) => isCurrent && setLoaded({ state: 'ready', project: answer.project, counts: answer.counts, judgement: answer.judgement, source: answer.source }))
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
          <div role="group" aria-label="View" className="ml-auto flex overflow-hidden rounded-md border border-slate-300 text-sm">
            {(['Snapshots', 'Play'] as const).map((view) => {
              const isOn = (view === 'Play') === isPlaying;
              return (
                <button key={view} type="button" aria-pressed={isOn} onClick={view === 'Play' ? onPlay : onClose} className={`px-3 py-1 ${isOn ? 'bg-slate-900 text-white' : 'bg-white text-slate-700'}`}>
                  {view}
                </button>
              );
            })}
          </div>
        ) : null}
      </header>
      <GivenPanel patternId={patternId} version={version} words={words} differences={differences} />
      <MarkControls patternId={patternId} versionId={version.id} mark={mark} isBest={isBest} onMarks={onMarks} onDeleted={onDeleted} />
      <Body loaded={loaded} isPlaying={isPlaying} patternId={patternId} versionId={version.id} />
    </section>
  );
}

function Body({ loaded, isPlaying, patternId, versionId }: { loaded: Loaded; isPlaying: boolean; patternId: string; versionId: string }) {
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
      {isPlaying ? <Played project={loaded.project} source={loaded.source} patternId={patternId} versionId={versionId} /> : <KeyStills project={loaded.project} />}
    </>
  );
}

/** The player as on the start page: stage, controls, key-frame rail and how each frame was made. */
function Played({ project, source, patternId, versionId }: { project: Project; source: FrameSourceInput | undefined; patternId: string; versionId: string }) {
  const frames = useMemo(() => ({ origins: frameOrigins(project, source ?? null) }), [project, source]);
  return (
    <div data-testid="gallery-player" className="max-w-5xl">
      <StoryViewer project={project} frames={frames} layoutAnswer={source?.kind === 'v3' ? source.answer : undefined} editKey={`gallery/${patternId}/${versionId}`} />
    </div>
  );
}
