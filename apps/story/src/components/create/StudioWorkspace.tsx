'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { StoryboardDoc } from '@/lib/storyboard-doc';
import type { ScriptNow } from '@/lib/version-scenes';
import { EditionMenu } from './EditionMenu';
import { hasSeveral } from './edition-words';
import { mayLeaveStoryboard } from './leave-storyboard';
import { LiveTextStepsContext, useDocTextSteps } from './live-text-steps';
import { OutsideNotice } from './OutsideNotice';
import { conflictWords } from './part-words';
import { ReviewStep } from './ReviewStep';
import type { ReviewScript } from './review-scenes';
import { openIndex } from './scene-list';
import { withTicks } from './scene-ticks';
import { SeveralVariants } from './ScopeMark';
import { StudioHead } from './StudioHead';
import { StudioStepBody } from './StudioStepBody';
import { StudioStepPage } from './StudioStepPage';
import type { StudioStep } from './studio-steps';
import type { StoryboardState } from './use-storyboard';
import { useEstimates } from './use-estimates';
import { useReviewPlaces, type ReviewPlaces } from './use-review-places';
import { useScriptPlace, type ScriptPlace } from './use-script-place';
import { useStudioVersions, type StudioVersions } from './use-studio-versions';
import { useUpdateTabs } from './use-update-tabs';
import { useWorkspaceEditions } from './use-workspace-editions';
import { useWorkspaceSounds } from './use-workspace-sounds';
import { reviewActions } from './workspace-actions';

/** Opens a variant; `step`: where, else at the step of now; `sceneId`: the scene the author is at. */
export type OpenEdition = (editionId: string, step: StudioStep | undefined, sceneId: string | null) => void;

export interface StudioWorkspaceProps {
  doc: StoryboardDoc;
  editionId: string;
  isSwitched: boolean;
  state: StoryboardState;
  step: StudioStep;
  onStep: (step: StudioStep) => void;
  /** The scene to begin with: the one the author was at in another variant. */
  startSceneId: string | null;
  onEdition: OpenEdition;
  onClose: () => void;
}

/** What a change of step does to the scene the author is at: Script leaves the one that is open there, and Review is asked to show it. */
function useSceneKept(scenes: StoryboardDoc['scenes'], { sceneId, select }: ScriptPlace, places: ReviewPlaces) {
  const now = useRef({ scenes, sceneId });
  now.current = { scenes, sceneId };
  /** The scene the author is at while a step is shown. Without a choice the first one is open in Script. */
  const activeIn = useCallback((step: StudioStep): string | null => {
    const { scenes: all, sceneId: last } = now.current;
    return step === 2 ? (all[openIndex(all, last)]?.id ?? null) : last;
  }, []);
  const onLeave = useCallback(
    (from: StudioStep, to: StudioStep) => {
      const active = activeIn(from);
      if (from === 2) select(active);
      if (to === 4 && from !== 4) places.ask(active);
    },
    [select, places, activeIn],
  );
  return { activeIn, onLeave };
}

/** The ways between the steps. Review without a version leads to Create. */
function useStepWays(step: StudioStep, hasNoVersions: boolean, onStep: (step: StudioStep) => void, onLeave: (from: StudioStep, to: StudioStep) => void) {
  /** How often Create was entered; its estimates refresh on it. */
  const [entries, setEntries] = useState(0);
  const [takesFocus, setTakesFocus] = useState(false);
  const stepRef = useRef(step);
  stepRef.current = step;
  const go = useCallback(
    (next: StudioStep) => {
      onLeave(stepRef.current, next);
      if (next === 3 && stepRef.current !== 3) setEntries((count) => count + 1);
      setTakesFocus(false);
      onStep(next);
    },
    [onStep, onLeave],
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
function useReviewScript({ scenes, format }: ScriptNow, { base, setTickChoice }: StudioVersions, lead: (step: StudioStep) => void, openScene: ScriptPlace['select']): ReviewScript {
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
      onShow: openScene,
    }),
    [scenes, format, baseId, lead, setTickChoice, openScene],
  );
}

/** What lives as long as the workspace, so that it survives a change of step: the create run, estimates, the viewed version, the ticked scenes, the open scene, the voice, the recordings and the draft of scenes from them. */
function useWorkspace({ doc, editionId, startSceneId, state, step, onStep, onEdition }: StudioWorkspaceProps) {
  const updateTabs = useUpdateTabs();
  const place = useScriptPlace(startSceneId);
  const places = useReviewPlaces(startSceneId);
  const { activeIn, onLeave } = useSceneKept(doc.scenes, place, places);
  const { entries, leaveCreate, ...ways } = useStepWays(step, doc.versions.length === 0, onStep, onLeave);
  const versions = useStudioVersions({
    doc,
    editionId,
    state,
    step,
    onMade: (version) => {
      if (version?.mode === 'update') updateTabs.open(version.id);
      leaveCreate();
      // A new version opens at what is new in it.
      places.ask(null);
    },
    // Before the way out of an empty Review, so that Create gets the focus.
    onDeleted: () => ways.lead(3),
  });
  const { mayLeave, ...sounds } = useWorkspaceSounds(doc, state);
  const variants = useWorkspaceEditions(doc, editionId, state, step, versions, { mayLeave, onOpen: (id, to) => onEdition(id, to, activeIn(step)) });
  const estimates = useEstimates(doc.id, editionId, state.flush, versions.run.kept + entries);
  const script = useReviewScript({ scenes: doc.scenes, format: doc.settings.format }, versions, ways.lead, place.select);
  return { updateTabs, place, places, ways, versions, sounds, mayLeave, variants, estimates, script };
}

/** A loaded variant of a storyboard: one page for every step, with one top row and the current step under it. */
export function StudioWorkspace(props: StudioWorkspaceProps) {
  const { doc, editionId, isSwitched, state, step, onClose } = props;
  const { save, change, retry, flush } = state;
  const { updateTabs, place, places, ways, versions, sounds, mayLeave, variants, estimates, script } = useWorkspace(props);
  const { shownVersionId, run, newLook } = versions;
  const liveTextSteps = useDocTextSteps(doc);

  /** One question at a time, also after a double click. */
  const isLeaving = useRef(false);
  const menu = <EditionMenu {...variants} editionId={editionId} takesFocus={isSwitched} />;
  const close = () => {
    if (isLeaving.current) return;
    isLeaving.current = true;
    void mayLeaveStoryboard(state, mayLeave)
      .then((isFree) => isFree && onClose())
      .finally(() => (isLeaving.current = false));
  };
  const head = <StudioHead doc={doc} shownVersionId={shownVersionId} step={step} editions={menu} save={save} onRetry={retry} onRename={(name) => change((edit) => ({ ...edit, name }))} onClose={close} onStep={ways.go} />;

  return (
    <SeveralVariants value={hasSeveral(variants.editions)}>
    <LiveTextStepsContext value={liveTextSteps}>
      <div className="review-page mx-auto flex w-full max-w-[120rem] flex-col gap-3 px-4 py-3 review-wide:min-h-0 review-wide:flex-1">
        <OutsideNotice conflict={state.conflict && conflictWords(state.conflict, doc.scenes)} onReload={state.takeOver} version={versions.outside} onShow={versions.showCurrent} />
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
            actions={reviewActions(doc, change, run, versions)}
            updateTabs={updateTabs}
            script={script}
            places={places}
            voice={sounds.voice}
            look={{ settings: doc.settings, newLook }}
            head={head}
          />
        ) : (
          <StudioStepPage step={step} head={head} onStep={ways.go} takesFocus={ways.takesFocus}>
            {(goTo) => <StudioStepBody step={step} doc={doc} editionId={editionId} change={change} flush={flush} variants={variants} place={place} versions={versions} estimates={estimates} {...sounds} onStep={goTo} />}
          </StudioStepPage>
        )}
      </div>
    </LiveTextStepsContext>
    </SeveralVariants>
  );
}
