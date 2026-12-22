'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AllFrames } from './AllFrames';
import { boardReview } from './board-review';
import { FrameBand } from './FrameBand';
import { boardStates } from './frame-states';
import type { LoadedBoard } from './loaded-board';
import type { ReviewActions } from './review-actions';
import type { ReviewLayout, ReviewPlace, ReviewTab } from './review-view';
import { ReviewFrame } from './ReviewFrame';
import { ReviewPanel } from './ReviewPanel';
import type { StoryboardView } from './storyboard-view';
import { useReviewKeys } from './use-review-keys';
import { useReviewPlayback, type ReviewPlayback } from './use-review-playback';

export interface ReviewBoardProps {
  board: LoadedBoard;
  /** Absent: view only. */
  actions?: ReviewActions;
  /** Where it opens; absent: the first frame and the *Notes* tab. */
  start?: ReviewPlace;
  /** Called with each new frame and tab, so that the caller can open it there again. */
  onPlace?: (versionId: string, place: ReviewPlace) => void;
}

const COLUMNS: Readonly<Record<ReviewLayout, string>> = {
  one: 'review-wide:grid-cols-[11rem_minmax(0,1fr)_20rem]',
  all: 'review-wide:grid-cols-[11rem_minmax(0,1fr)]',
};

/** The frame the player is on (else the first) and its scene. */
function shownFrame(view: StoryboardView, frameId: string | null) {
  const all = view.scenes.flatMap((scene) => scene.frames.map((frame) => ({ scene, frame })));
  return all.find(({ frame }) => frame.snapshotId === frameId) ?? all[0];
}

/** *One frame* or *All*, *Enlarge* and the keys that go with them. */
function useBoardLayout({ pick, step, toggle, frameId }: ReviewPlayback) {
  const [layout, setLayout] = useState<ReviewLayout>('one');
  const [isEnlarged, setEnlarged] = useState(false);
  const openFrame = useCallback(
    (id: string) => {
      pick(id);
      setLayout('one');
    },
    [pick],
  );
  const chooseLayout = useCallback(
    (next: ReviewLayout) => {
      // To *All*: the player rests first, so that nothing plays unseen.
      if (next === 'all' && frameId !== null) pick(frameId);
      setLayout(next);
    },
    [pick, frameId],
  );
  const onEscape = () => {
    if (!isEnlarged) return false;
    setEnlarged(false);
    return true;
  };
  useReviewKeys({ onStep: step, onToggle: toggle, onEscape }, layout === 'one');
  return { layout, chooseLayout, openFrame, isEnlarged, setEnlarged };
}

/**
 * The page of one storyboard version: the band of frames, then the frame that plays with its panel,
 * or all frames. Mounted anew for another version.
 */
export function ReviewBoard({ board, actions, start, onPlace }: ReviewBoardProps) {
  const { project, view, version } = board;
  const playback = useReviewPlayback(project, start?.frameId);
  const { layout, chooseLayout, openFrame, isEnlarged, setEnlarged } = useBoardLayout(playback);
  const [tab, setTab] = useState<ReviewTab>(start?.tab ?? 'notes');
  const review = useMemo(() => (actions ? boardReview(actions, version.id) : undefined), [actions, version.id]);
  const states = useMemo(() => boardStates(view, review), [view, review]);
  const frames = useMemo(() => view.scenes.flatMap((scene) => scene.frames), [view]);
  const shown = shownFrame(view, playback.frameId);
  const shownId = shown?.frame.snapshotId ?? null;
  useEffect(() => {
    if (shownId !== null) onPlace?.(version.id, { frameId: shownId, tab });
  }, [onPlace, version.id, shownId, tab]);
  if (!shown) return null;
  // The band and the panel get single values: `playback` is new on every tick.
  const frameId = shown.frame.snapshotId;
  return (
    <div className={`grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] gap-4 review-wide:grid-rows-[minmax(0,1fr)] ${COLUMNS[layout]}`}>
      <FrameBand project={project} view={view} states={states} frameId={frameId} layout={layout} onLayout={chooseLayout} onOpen={openFrame} />
      {layout === 'all' ? (
        <AllFrames project={project} view={view} states={states} frameId={frameId} onOpen={openFrame} />
      ) : (
        <>
          <ReviewFrame project={project} frames={frames} playback={playback} isEnlarged={isEnlarged} onEnlarge={setEnlarged} />
          <ReviewPanel
            project={project}
            view={view}
            scene={shown.scene}
            frame={shown.frame}
            review={review}
            status={playback.status}
            tab={tab}
            onTab={setTab}
            onOpen={openFrame}
            onPlayMove={playback.playMove}
          />
        </>
      )}
    </div>
  );
}
