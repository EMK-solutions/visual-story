'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { StoryboardDoc } from '@/lib/storyboard-doc';
import type { ScriptNow } from '@/lib/version-scenes';
import { EditionMenu } from './EditionMenu';
import { hasSeveral } from './edition-words';
import { ReviewStep } from './ReviewStep';
import type { ReviewScript } from './review-scenes';
import { withTicks } from './scene-ticks';
import { SeveralVariants } from './ScopeMark';
import { StudioHead } from './StudioHead';
import { StudioStepBody } from './StudioStepBody';
import { StudioStepPage } from './StudioStepPage';
import type { StudioStep } from './studio-steps';
import type { StoryboardState } from './use-storyboard';
import type { EditionsOptions } from './use-editions';
import { useEstimates } from './use-estimates';
import { useScriptPlace } from './use-script-place';
import { useStudioVersions, type StudioVersions } from './use-studio-versions';
import { useUpdateTabs } from './use-update-tabs';
import { useWorkspaceEditions } from './use-workspace-editions';
import { reviewActions } from './workspace-actions';

export interface StudioWorkspaceProps {
  doc: StoryboardDoc;
  editionId: string;
  isSwitched: boolean;
  state: StoryboardState;
  step: StudioStep;
  onStep: (step: StudioStep) => void;
  onEdition: EditionsOptions['onOpen'];
  onClose: () => void;
}

/** The ways between the steps. Review without a version leads to Create. */
function useStepWays(step: StudioStep, hasNoVersions: boolean, onStep: (step: StudioStep) => void) {
  /** How often Create was entered; its estimates refresh on it. */
  const [entries, setEntries] = useState(0);
  const [takesFocus, setTakesFocus] = useState(false);
  const stepRef = useRef(step);
  stepRef.current = step;
  const go = useCallback(
    (next: StudioStep) => {
      if (next === 3 && stepRef.current !== 3) setEntries((count) => count + 1);
      setTakesFocus(false);
      onStep(next);
    },
    [onStep],
  );
  useEffect(() => {
    if (step === 4 && hasNoVersions) go(3);
  }, [step, hasNoVersions, go]);
  /** Goes there and gives the step the focus. */
  const lead = useCallback(
    (next: StudioStep) => {
      go(next);
      setTakesFocus(true);
    },
    [go],
  );
  const leaveCreate = () => {
    if (stepRef.current === 3) go(4);
  };
  return { entries, takesFocus, go, lead, leaveCreate };
}

/** The ways of Review into Create, with exactly the named scenes ticked, and into Script. None starts a run. */
function useReviewScript({ scenes, format }: ScriptNow, { base, setTickChoice }: StudioVersions, lead: (step: StudioStep) => void, openScene: (sceneId: string) => void): ReviewScript {
  const baseId = base?.id ?? null;
  return useMemo(
    () => ({
      scenes,
      format,
      onCreate: (sceneIds) => {
        setTickChoice(withTicks(null, baseId, Object.fromEntries(scenes.map(({ id }) => [id, sceneIds.includes(id)]))));
        lead(3);
      },
      onEdit: (sceneId) => {
        openScene(sceneId);
        lead(2);
      },
    }),
    [scenes, format, baseId, lead, setTickChoice, openScene],
  );
}

/** A loaded variant of a storyboard: one page for every step, with one top row and the current step under it. Create run, estimates, the viewed version, the ticked scenes and the open scene live here, so they survive step changes. */
export function StudioWorkspace({ doc, editionId, isSwitched, state, step, onStep, onEdition, onClose }: StudioWorkspaceProps) {
  const { save, change, retry, flush } = state;
  const updateTabs = useUpdateTabs();
  const place = useScriptPlace();
  const { entries, takesFocus, go, lead, leaveCreate } = useStepWays(step, doc.versions.length === 0, onStep);
  const versions = useStudioVersions({
    doc,
    editionId,
    state,
    step,
    onMade: (version) => {
      if (version?.mode === 'update') updateTabs.open(version.id);
      leaveCreate();
    },
  });
  const { shownVersionId, run, newLook } = versions;
  const variants = useWorkspaceEditions(doc, editionId, state, step, versions, onEdition);
  const estimates = useEstimates(doc.id, editionId, flush, run.kept + entries);
  const script = useReviewScript({ scenes: doc.scenes, format: doc.settings.format }, versions, lead, place.select);

  const menu = <EditionMenu {...variants} editionId={editionId} takesFocus={isSwitched} />;
  const head = <StudioHead doc={doc} shownVersionId={shownVersionId} step={step} editions={menu} save={save} onRetry={retry} onRename={(name) => change((edit) => ({ ...edit, name }))} onClose={() => void flush().then(onClose)} onStep={go} />;

  return (
    <SeveralVariants value={hasSeveral(variants.editions)}>
      <main className="review-page mx-auto flex w-full max-w-[120rem] flex-col gap-3 px-4 py-3 review-wide:min-h-0 review-wide:flex-1">
        {step === 4 && shownVersionId !== null ? (
          <ReviewStep
            storyboardId={doc.id}
            versions={doc.versions}
            currentVersionId={doc.currentVersionId}
            variants={{ editionId, editions: variants.editions }}
            versionId={shownVersionId}
            onView={versions.view}
            outcome={run.state.kind === 'done' ? run.state.outcome : null}
            onHideOutcome={run.clear}
            actions={reviewActions(doc, change, run, versions.restore)}
            updateTabs={updateTabs}
            script={script}
            look={{ settings: doc.settings, newLook }}
            head={head}
          />
        ) : (
          <StudioStepPage step={step} head={head} onStep={go} takesFocus={takesFocus}>
            {(goTo) => <StudioStepBody step={step} doc={doc} editionId={editionId} change={change} flush={flush} place={place} versions={versions} estimates={estimates} onStep={goTo} />}
          </StudioStepPage>
        )}
      </main>
    </SeveralVariants>
  );
}
