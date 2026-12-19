'use client';

import type { StoryboardVersion } from '@/lib/storyboard-doc';
import { AnimatedDraftView } from './AnimatedDraftView';
import { CreateProgress } from './CreateProgress';
import type { CreateOutcome } from './create-outcome';
import { StoryboardBoard } from './StoryboardBoard';
import { VersionBar } from './VersionBar';
import { useStoryboardVersion, type VersionView } from './use-storyboard-version';

export interface ReviewStepProps {
  storyboardId: string;
  versions: readonly StoryboardVersion[];
  currentVersionId: string | null;
  /** The version shown. */
  versionId: string;
  onView: (versionId: string) => void;
  /** What the last create run did, shown above the version until hidden. */
  outcome: CreateOutcome | null;
  onHideOutcome: () => void;
}

type Ready = Extract<VersionView, { status: 'ready' }>;

function Version({ view, bar }: { view: Ready; bar: Omit<ReviewStepProps, 'storyboardId' | 'versionId' | 'outcome' | 'onHideOutcome'> }) {
  const { version, project, answer } = view;
  if (project === null) {
    return (
      <>
        <VersionBar {...bar} version={version} />
        <p className="text-sm text-slate-600">This version has no pictures.</p>
      </>
    );
  }
  if (version.mode === 'animated') {
    return (
      <>
        <VersionBar {...bar} version={version} />
        <AnimatedDraftView project={project} versionId={version.id} />
      </>
    );
  }
  return <StoryboardBoard {...bar} version={version} project={project} answer={answer} />;
}

/** Step 4: a kept version, shown by its mode. */
export function ReviewStep({ storyboardId, versions, currentVersionId, versionId, onView, outcome, onHideOutcome }: ReviewStepProps) {
  const view = useStoryboardVersion(storyboardId, versionId);
  const bar = { versions, currentVersionId, onView };
  return (
    <div className="space-y-4">
      {outcome !== null && <CreateProgress state={{ kind: 'done', mode: outcome.mode, outcome }} sceneTitles={[]} estimateSeconds={null} onHide={onHideOutcome} />}
      {view.status === 'loading' && <p className="text-sm text-slate-600">Loading the version…</p>}
      {view.status === 'failed' && (
        <div className="space-y-2">
          <p role="alert" className="text-sm text-amber-800">
            {view.message}
          </p>
          <button type="button" onClick={view.retry} className="rounded-md border border-slate-300 px-3 py-1 text-sm text-slate-800 hover:bg-slate-50">
            Try again
          </button>
        </div>
      )}
      {view.status === 'ready' && <Version view={view} bar={bar} />}
    </div>
  );
}
