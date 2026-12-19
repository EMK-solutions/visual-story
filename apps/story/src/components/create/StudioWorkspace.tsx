'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { STORYBOARD_NAME_LIMIT, type StoryboardDoc, type StoryboardScene, type StoryboardSettings } from '@/lib/storyboard-doc';
import { withApproval, withApprovalsOf, withNote } from '@/lib/storyboard-notes';
import { BriefStep } from './BriefStep';
import { CreateStep } from './CreateStep';
import { ReviewStep } from './ReviewStep';
import type { ReviewActions } from './review-actions';
import { SaveStatus } from './SaveStatus';
import { ScenesStep } from './ScenesStep';
import { StepNav } from './StepNav';
import { StudioStepper } from './StudioStepper';
import { restoreStoryboardVersion } from './studio-api';
import type { StudioStep } from './studio-steps';
import type { StoryboardState } from './use-storyboard';
import { useCreateRun, type CreateRun } from './use-create-run';
import { useEstimates } from './use-estimates';

export interface StudioWorkspaceProps {
  doc: StoryboardDoc;
  state: StoryboardState;
  step: StudioStep;
  onStep: (step: StudioStep) => void;
  onClose: () => void;
}

/** Step 4's actions: notes and approvals go into the local edit (saved by the autosave), *Restore* through its route. Nothing that changes nothing is sent. */
function reviewActions(doc: StoryboardDoc, change: StoryboardState['change'], run: CreateRun, restore: ReviewActions['restore']): ReviewActions {
  return {
    notes: doc.notes,
    approvals: doc.approvals,
    scenes: doc.scenes,
    setNote: (versionId, place, text) => {
      if (withNote(doc.notes, versionId, place, text, new Date()) === doc.notes) return;
      change((edit) => ({ ...edit, notes: withNote(edit.notes, versionId, place, text, new Date()) }));
    },
    setApproved: (versionId, frameId, approved) => {
      if (withApproval(doc.approvals, versionId, frameId, approved, new Date()) === doc.approvals) return;
      change((edit) => ({ ...edit, approvals: withApproval(edit.approvals, versionId, frameId, approved, new Date()) }));
    },
    run,
    restore,
  };
}

/** An update starts with the approvals of the frames that stayed fixed: the server wrote them, the local edit lacks them. */
function carryApprovals(doc: StoryboardDoc, server: StoryboardDoc, versionId: string, change: StoryboardState['change']): void {
  if (withApprovalsOf(doc.approvals, server.approvals, versionId) === doc.approvals) return;
  change((edit) => ({ ...edit, approvals: withApprovalsOf(edit.approvals, server.approvals, versionId) }));
}

const BUTTON = 'rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50';

/** A loaded storyboard: header, stepper and the current step. Create run, estimates and the viewed version live here, so they survive step changes. */
export function StudioWorkspace({ doc, state, step, onStep, onClose }: StudioWorkspaceProps) {
  const { save, change, retry, flush, adopt, hasUnsaved } = state;
  const [viewedVersionId, setViewedVersionId] = useState<string | null>(null);
  const [entries, setEntries] = useState(0);
  const stepRef = useRef(step);
  stepRef.current = step;

  const go = useCallback(
    (next: StudioStep) => {
      if (next === 3 && stepRef.current !== 3) setEntries((count) => count + 1);
      onStep(next);
    },
    [onStep],
  );
  const run = useCreateRun({
    storyboardId: doc.id,
    flush,
    hasUnsaved,
    onKept: (server, versionId) => {
      adopt(server);
      carryApprovals(doc, server, versionId, change);
      setViewedVersionId(versionId);
      if (stepRef.current === 3) go(4);
    },
  });
  const estimates = useEstimates(doc.id, flush, run.kept + entries);

  const hasNoVersions = doc.versions.length === 0;
  useEffect(() => {
    if (step === 4 && hasNoVersions) go(3);
  }, [step, hasNoVersions, go]);

  const updateSettings = (next: (settings: StoryboardSettings) => StoryboardSettings): void => change((edit) => ({ ...edit, settings: next(edit.settings) }));
  const updateScenes = (next: (scenes: StoryboardScene[]) => StoryboardScene[]): void => change((edit) => ({ ...edit, scenes: next(edit.scenes) }));
  const rename = (name: string): void => change((edit) => ({ ...edit, name }));
  const close = async (): Promise<void> => {
    await flush();
    onClose();
  };
  const restore = async (versionId: string): Promise<void> => {
    adopt(await restoreStoryboardVersion(doc.id, versionId));
    // The restored version is now the current one; a view of another version stays.
    setViewedVersionId((viewed) => (viewed === versionId ? null : viewed));
  };
  const actions = reviewActions(doc, change, run, restore);
  const shownVersionId = viewedVersionId ?? doc.currentVersionId ?? doc.versions.at(-1)?.id ?? null;
  const outcome = run.state.kind === 'done' ? run.state.outcome : null;

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center gap-3">
        <button type="button" className={BUTTON} onClick={() => void close()}>
          All storyboards
        </button>
        <input
          aria-label="Storyboard name"
          value={doc.name}
          maxLength={STORYBOARD_NAME_LIMIT}
          onChange={(event) => rename(event.target.value)}
          className="min-w-64 flex-1 rounded-md border border-slate-300 px-2 py-1.5 text-base font-semibold text-slate-900"
        />
        <SaveStatus save={save} onRetry={retry} />
      </header>
      <StudioStepper step={step} doc={doc} onStep={go} />
      <main className="space-y-4">
        {step === 1 && <BriefStep settings={doc.settings} update={updateSettings} />}
        {step === 2 && <ScenesStep scenes={doc.scenes} update={updateScenes} name={doc.name} rename={rename} />}
        {step === 3 && <CreateStep doc={doc} estimates={estimates} run={run} />}
        {step === 4 && shownVersionId !== null && (
          <ReviewStep
            storyboardId={doc.id}
            versions={doc.versions}
            currentVersionId={doc.currentVersionId}
            versionId={shownVersionId}
            onView={setViewedVersionId}
            outcome={outcome}
            onHideOutcome={run.clear}
            actions={actions}
          />
        )}
        <StepNav step={step} canReview={!hasNoVersions} onStep={go} />
      </main>
    </div>
  );
}
