'use client';

import { useMemo } from 'react';
import type { EditionSummary } from '@/lib/story-editions';
import type { StoryboardVersion } from '@/lib/storyboard-doc';
import { AnimatedDraftView } from './AnimatedDraftView';
import { comparableEditions } from './compare-variants';
import type { CreateOutcome } from './create-outcome';
import { CompareView } from './CompareView';
import { useLoadedBoard } from './loaded-board';
import { reviewScenes } from './review-scenes';
import { openingPlace } from './review-view';
import { ReviewBoard } from './ReviewBoard';
import { ReviewStepBar, type ReviewStepBarInput } from './ReviewStepBar';
import { RunProgress } from './RunProgress';
import { useBaseVersion } from './use-base-version';
import { useCompare } from './use-compare';
import { useReviewPlaces, type ReviewPlaces } from './use-review-places';
import { useStoryboardVersion, type VersionView } from './use-storyboard-version';
import { useVoicedVersion, type HeldVoice, type ReviewVoice } from './use-voiced-version';

export interface ReviewStepProps extends ReviewStepBarInput {
  storyboardId: string;
  /** All variants of the storyboard and the open one; absent: *Compare* knows this one only. */
  variants?: { editionId: string; editions: readonly EditionSummary[] };
  /** What the last create run did, shown above the version until hidden (without `actions`; with them, the run's own state is shown). */
  outcome: CreateOutcome | null;
  onHideOutcome: () => void;
  /** Where the author is in each version, kept by the caller through a change of step; absent: kept here. */
  places?: ReviewPlaces;
  /** The voice of the storyboard; absent: it plays without one. */
  voice?: ReviewVoice;
}

type Ready = Extract<VersionView, { status: 'ready' }>;

const LOADING = <p className="text-sm text-slate-600">Loading the version…</p>;
const ANIMATED_LINE = 'Notes and updates are for storyboards. Make a new animated draft in step 3.';

/** A version without a board: an animated draft in its player with its frames, or one without pictures. */
function Version({ view, actions, script, places, storyboardId, voice, shownVoice }: { view: Ready; places: ReviewPlaces; shownVoice: HeldVoice } & Pick<ReviewStepProps, 'actions' | 'script' | 'storyboardId' | 'voice'>) {
  const { version, project } = view;
  if (project === null || version.mode !== 'animated') return <p className="text-sm text-slate-600">This version has no pictures.</p>;
  const { isWaiting, voiced, playKey, onPlaying } = shownVoice;
  if (isWaiting) return LOADING;
  return <AnimatedDraftView key={playKey} version={version} project={project} voiced={voiced && { storyboardId, version: voiced, voice }} script={script} places={places} onPlaying={onPlaying} note={actions && ANIMATED_LINE} />;
}

function VersionFailed({ message, retry }: { message: string; retry: () => void }) {
  return (
    <div className="space-y-2">
      <p role="alert" className="text-sm text-amber-800">
        {message}
      </p>
      <button type="button" onClick={retry} className="rounded-md border border-slate-300 px-3 py-1 text-sm text-slate-800 hover:bg-slate-50">
        Try again
      </button>
    </div>
  );
}

/** The version shown, its scenes beside the script, what it is compared with, and its voice. */
function useReview(props: ReviewStepProps) {
  const { storyboardId, variants, versions, versionId, script } = props;
  const view = useStoryboardVersion(storyboardId, versionId);
  const board = useLoadedBoard(view);
  const scriptScenes = script?.scenes;
  const format = script?.format;
  const scenes = useMemo(
    () => (board === null ? null : reviewScenes(scriptScenes === undefined || format === undefined ? null : { scenes: scriptScenes, format }, board)),
    [scriptScenes, format, board],
  );
  const base = useBaseVersion(storyboardId, board);
  const shown = versions.find((one) => one.id === versionId) ?? (view.status === 'ready' ? view.version : null);
  const others = useMemo(() => (variants === undefined ? [] : comparableEditions(variants.editions, variants.editionId)), [variants]);
  const compare = useCompare(versions, shown, others);
  const own = useReviewPlaces();
  const draft = view.status === 'ready' && view.version.mode === 'animated' && view.project !== null ? { version: view.version, project: view.project } : null;
  const shownVoice = useVoicedVersion(board ?? draft, scriptScenes, props.voice);
  return { view, board, scenes, base, shown, others, compare, places: props.places ?? own, shownVoice };
}

type Review = ReturnType<typeof useReview>;

/** In place of the board: what is loading or failed, the comparison, or a version without a board. */
function WithoutBoard({ step, review }: { step: ReviewStepProps; review: Review }) {
  const { storyboardId, variants, versions, currentVersionId, actions, script, voice } = step;
  const { view, board, others, compare, places, shownVoice } = review;
  const { compareWith } = compare;
  return (
    <div className="relative min-h-0 flex-1 overflow-y-auto">
      {(view.status === 'loading' || (board !== null && compareWith === null)) && LOADING}
      {view.status === 'failed' && <VersionFailed message={view.message} retry={view.retry} />}
      {board !== null && compareWith !== null && (
        <CompareView storyboardId={storyboardId} versions={versions} currentVersionId={currentVersionId} shown={board} compareWith={compareWith} others={others} ownName={variants?.editions.find(({ id }) => id === variants.editionId)?.name ?? ''} onCompareWith={compare.choose} />
      )}
      {view.status === 'ready' && board === null && <Version view={view} actions={actions} script={script} places={places} storyboardId={storyboardId} voice={voice} shownVoice={shownVoice} />}
    </div>
  );
}

/** Step 4: the top bar, the run, then a kept version by its mode; a storyboard can be compared with another one (read-only). */
export function ReviewStep(props: ReviewStepProps) {
  const { storyboardId, outcome, onHideOutcome, actions, updateTabs, script, voice } = props;
  const review = useReview(props);
  const { board, scenes, base, shown, compare, places } = review;
  const { isWaiting, voiced, playKey, onPlaying } = review.shownVoice;
  return (
    <>
      <ReviewStepBar {...props} shown={shown} board={board} toCreate={scenes?.toCreate ?? []} compare={compare} />
      <RunProgress outcome={outcome} onHideOutcome={onHideOutcome} actions={actions} />
      {board !== null && compare.compareWith === null && !isWaiting ? (
        // Mounted anew for another version or voice: it starts at that version's first frame, or where `openingPlace` says.
        <ReviewBoard
          key={playKey}
          board={board}
          voiced={voiced && { storyboardId, version: voiced, voice }}
          entries={scenes?.entries}
          script={script}
          actions={actions}
          start={openingPlace(board.version, board.view, scenes?.entries ?? [], places)}
          onPlace={places.keep}
          onPlaying={onPlaying}
          updateTabs={updateTabs}
          base={base}
        />
      ) : (
        <WithoutBoard step={props} review={review} />
      )}
    </>
  );
}
