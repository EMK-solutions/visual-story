'use client';

import type { FramePart, FramePartRef, Project } from '@visual-flow/story-core';
import type { BoardReview } from './board-review';
import { ReviewFrame } from './ReviewFrame';
import { ReviewPanel } from './ReviewPanel';
import type { ReviewTab } from './review-view';
import { SelectionLayer } from './SelectionLayer';
import type { FrameView, SceneView, StoryboardView } from './storyboard-view';
import type { ReviewPlayback } from './use-review-playback';
import type { SelectionState } from './use-selection';

export interface OneFrameProps {
  project: Project;
  view: StoryboardView;
  /** All key frames in story order. */
  frames: readonly FrameView[];
  scene: SceneView;
  frame: FrameView;
  /** The parts of the frame shown. */
  parts: readonly FramePart[];
  selection: SelectionState;
  /** Absent: view only. */
  review?: BoardReview;
  playback: ReviewPlayback;
  isEnlarged: boolean;
  onEnlarge: (isEnlarged: boolean) => void;
  tab: ReviewTab;
  onTab: (tab: ReviewTab) => void;
  onOpen: (frameId: string) => void;
}

/** *One frame*: the frame that plays, whose parts can be selected while it rests, and its panel. */
export function OneFrame({ project, view, frames, scene, frame, parts, selection, review, playback, isEnlarged, onEnlarge, tab, onTab, onOpen }: OneFrameProps) {
  const { selection: selected, select } = selection;
  const onSelect = (part: FramePartRef | null) => select(part && { kind: 'part', part });
  return (
    <>
      <ReviewFrame project={project} frames={frames} playback={playback} isEnlarged={isEnlarged} onEnlarge={onEnlarge}>
        {review && playback.status === 'still' && (
          <SelectionLayer
            frameId={frame.snapshotId}
            label={frame.label}
            parts={parts}
            selected={selected.target.kind === 'part' ? selected.target.part : null}
            onSelect={onSelect}
            onWriteNote={() => onTab('notes')}
          />
        )}
      </ReviewFrame>
      <ReviewPanel
        project={project}
        view={view}
        scene={scene}
        frame={frame}
        review={review}
        status={playback.status}
        tab={tab}
        onTab={onTab}
        onOpen={onOpen}
        onPlayMove={playback.playMove}
      />
    </>
  );
}
