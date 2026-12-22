'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type StoryboardDoc, type StoryboardScene, type StoryboardSettings } from '@/lib/storyboard-doc';
import { BriefStep } from './BriefStep';
import { keptStoryboard } from './create-scenes';
import { CreateStep } from './CreateStep';
import { ReviewStep } from './ReviewStep';
import type { ReviewScript } from './review-scenes';
import { withTicks, type TickChoice } from './scene-ticks';
import { ScenesStep } from './ScenesStep';
import { StudioHead } from './StudioHead';
import { StudioStepPage } from './StudioStepPage';
import { restoreStoryboardVersion } from './studio-api';
import type { StudioStep } from './studio-steps';
import type { StoryboardState } from './use-storyboard';
import { useCreateRun } from './use-create-run';
import { useNewLook } from './use-new-look';
import { useEstimates } from './use-estimates';
import { useScriptPlace } from './use-script-place';
import { useUpdateTabs } from './use-update-tabs';
import { carryMarks, reviewActions } from './workspace-actions';

export interface StudioWorkspaceProps {
  doc: StoryboardDoc;
  state: StoryboardState;
  step: StudioStep;
  onStep: (step: StudioStep) => void;
  onClose: () => void;
}

/** The ways of Review into Create, with exactly the named scenes ticked, and into Script; the step there gets the focus. None starts a run. */
function useReviewScript(
  scenes: readonly StoryboardScene[],
  baseId: string | null,
  go: (step: StudioStep) => void,
  setTickChoice: (choice: TickChoice) => void,
  openScene: (sceneId: string) => void,
  setTakesFocus: (takesFocus: boolean) => void,
): ReviewScript {
  return useMemo(() => {
    const lead = (step: StudioStep) => {
      go(step);
      setTakesFocus(true);
    };
    return {
      scenes,
      onCreate: (sceneIds) => {
        setTickChoice(withTicks(null, baseId, Object.fromEntries(scenes.map(({ id }) => [id, sceneIds.includes(id)]))));
        lead(3);
      },
      onEdit: (sceneId) => {
        openScene(sceneId);
        lead(2);
      },
    };
  }, [scenes, baseId, go, setTickChoice, openScene, setTakesFocus]);
}

/** A loaded storyboard: one page for every step, with one top row and the current step under it. Create run, estimates, the viewed version, the ticked scenes and the open scene live here, so they survive step changes. */
export function StudioWorkspace({ doc, state, step, onStep, onClose }: StudioWorkspaceProps) {
  const { save, change, retry, flush, adopt, hasUnsaved } = state;
  const [viewedVersionId, setViewedVersionId] = useState<string | null>(null);
  const [tickChoice, setTickChoice] = useState<TickChoice | null>(null);
  const [entries, setEntries] = useState(0);
  const stepRef = useRef(step);
  stepRef.current = step;
  const updateTabs = useUpdateTabs();
  const place = useScriptPlace();
  const [takesFocus, setTakesFocus] = useState(false);

  const go = useCallback(
    (next: StudioStep) => {
      if (next === 3 && stepRef.current !== 3) setEntries((count) => count + 1);
      setTakesFocus(false);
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
      carryMarks(doc, server, versionId, change);
      setViewedVersionId(versionId);
      if (server.versions.find((version) => version.id === versionId)?.mode === 'update') updateTabs.open(versionId);
      if (stepRef.current === 3) go(4);
    },
  });
  const newLook = useNewLook({
    storyboardId: doc.id,
    flush,
    hasUnsaved,
    onKept: (server, versionId) => {
      adopt(server);
      carryMarks(doc, server, versionId, change);
      setViewedVersionId(versionId);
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
  const base = keptStoryboard(doc.versions, shownVersionId);
  const script = useReviewScript(doc.scenes, base?.id ?? null, go, setTickChoice, place.select, setTakesFocus);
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
          script={script}
          look={{ settings: doc.settings, newLook }}
          head={head}
        />
      ) : (
        <StudioStepPage step={step} head={head} onStep={go} takesFocus={takesFocus}>
          {(goTo) => (
            <>
              {step === 1 && <BriefStep settings={doc.settings} update={updateSettings} />}
              {step === 2 && <ScenesStep scenes={doc.scenes} update={updateScenes} name={doc.name} rename={rename} place={place} />}
              {step === 3 && (
                <CreateStep
                  storyboardId={doc.id}
                  settings={doc.settings}
                  scenes={doc.scenes}
                  notes={doc.notes}
                  approvals={doc.approvals}
                  version={base}
                  choice={tickChoice}
                  onChoice={setTickChoice}
                  flush={flush}
                  onScript={() => goTo(2)}
                  estimates={estimates}
                  run={run}
                  newLook={newLook}
                />
              )}
            </>
          )}
        </StudioStepPage>
      )}
    </main>
  );
}
