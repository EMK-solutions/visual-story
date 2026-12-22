'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { type StoryboardDoc, type StoryboardScene, type StoryboardSettings } from '@/lib/storyboard-doc';
import { removeNote, withApproval, withApprovalsOf, withNote, writeNote } from '@/lib/storyboard-notes';
import { BriefStep } from './BriefStep';
import { keptStoryboard } from './create-scenes';
import { CreateStep } from './CreateStep';
import { ReviewStep } from './ReviewStep';
import type { ReviewActions } from './review-actions';
import { ScenesStep } from './ScenesStep';
import { StudioHead } from './StudioHead';
import { StudioStepPage } from './StudioStepPage';
import { restoreStoryboardVersion } from './studio-api';
import type { StudioStep } from './studio-steps';
import type { StoryboardState } from './use-storyboard';
import { useCreateRun, type CreateRun } from './use-create-run';
import { useEstimates } from './use-estimates';
import { useScriptPlace } from './use-script-place';
import { useUpdateTabs } from './use-update-tabs';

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
    writeNote: (note) => {
      if (writeNote(doc.notes, note, new Date()) === doc.notes) return;
      change((edit) => ({ ...edit, notes: writeNote(edit.notes, note, new Date()) }));
    },
    removeNote: (id) => {
      if (removeNote(doc.notes, id) === doc.notes) return;
      change((edit) => ({ ...edit, notes: removeNote(edit.notes, id) }));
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

/** A loaded storyboard: one page for every step, with one top row and the current step under it. Create run, estimates, the viewed version and the open scene live here, so they survive step changes. */
export function StudioWorkspace({ doc, state, step, onStep, onClose }: StudioWorkspaceProps) {
  const { save, change, retry, flush, adopt, hasUnsaved } = state;
  const [viewedVersionId, setViewedVersionId] = useState<string | null>(null);
  const [entries, setEntries] = useState(0);
  const stepRef = useRef(step);
  stepRef.current = step;
  const updateTabs = useUpdateTabs();
  const script = useScriptPlace();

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
      if (server.versions.find((version) => version.id === versionId)?.mode === 'update') updateTabs.open(versionId);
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

  const head = <StudioHead doc={doc} step={step} save={save} onRetry={retry} onRename={rename} onClose={() => void close()} onStep={go} />;

  return (
    <main className="review-page mx-auto flex w-full max-w-[120rem] flex-col gap-3 px-4 py-3 review-wide:min-h-0 review-wide:flex-1">
      {step === 4 && shownVersionId !== null ? (
        <ReviewStep
          storyboardId={doc.id}
          versions={doc.versions}
          currentVersionId={doc.currentVersionId}
          versionId={shownVersionId}
          onView={setViewedVersionId}
          outcome={outcome}
          onHideOutcome={run.clear}
          actions={actions}
          updateTabs={updateTabs}
          head={head}
        />
      ) : (
        <StudioStepPage step={step} head={head} onStep={go}>
          {(goTo) => (
            <>
              {step === 1 && <BriefStep settings={doc.settings} update={updateSettings} />}
              {step === 2 && <ScenesStep scenes={doc.scenes} update={updateScenes} name={doc.name} rename={rename} place={script} />}
              {step === 3 && (
                <CreateStep storyboardId={doc.id} settings={doc.settings} scenes={doc.scenes} version={keptStoryboard(doc.versions, shownVersionId)} onScript={() => goTo(2)} estimates={estimates} run={run} />
              )}
            </>
          )}
        </StudioStepPage>
      )}
    </main>
  );
}
