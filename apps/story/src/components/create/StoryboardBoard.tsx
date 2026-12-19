'use client';

import { useMemo } from 'react';
import type { Project } from '@visual-flow/story-core';
import type { BoardReview } from './board-review';
import { FrameGrid } from './FrameGrid';
import { KeyVisualsStrip } from './KeyVisualsStrip';
import { NoteBox } from './NoteBox';
import { RoughPlay } from './RoughPlay';
import { SceneRows } from './SceneRows';
import type { BoardLayout } from './ViewToggle';
import { sheetOfVersion, storyboardView } from './storyboard-view';

export interface StoryboardBoardProps {
  versionId: string;
  project: Project;
  answer: string | null;
  layout: BoardLayout;
  isPlaying: boolean;
  /** Notes and approvals of this version; absent: view only. */
  review?: BoardReview;
}

const STORY_PLACE = { scope: 'story' } as const;

/** A storyboard under its version bar: the rough play when on, the key visuals, then the sheet (with the story note) or the grid of key frames. */
export function StoryboardBoard({ versionId, project, answer, layout, isPlaying, review }: StoryboardBoardProps) {
  const view = useMemo(() => storyboardView(project, sheetOfVersion(project, answer)), [project, answer]);
  return (
    <div className="space-y-6">
      {isPlaying && <RoughPlay project={project} versionId={versionId} />}
      <KeyVisualsStrip project={project} view={view} review={review} />
      {layout === 'sheet' ? <SceneRows project={project} view={view} review={review} /> : <FrameGrid project={project} view={view} review={review} />}
      {layout === 'sheet' && review && (
        <NoteBox label="Note on the story" value={review.noteText(STORY_PLACE)} onChange={(text) => review.setNote(STORY_PLACE, text)} disabled={review.isLocked} />
      )}
    </div>
  );
}
