'use client';

import { useMemo } from 'react';
import type { Project } from '@visual-flow/story-core';
import type { StoryboardVersion } from '@/lib/storyboard-doc';
import type { BoardReview } from './board-review';
import { BuildingBlocksPanel } from './BuildingBlocksPanel';
import { FrameGrid } from './FrameGrid';
import { NoteBox } from './NoteBox';
import { RoughPlay } from './RoughPlay';
import { SceneRows } from './SceneRows';
import type { BoardLayout } from './ViewToggle';
import { sheetOfVersion, storyboardView } from './storyboard-view';

export interface StoryboardBoardProps {
  version: StoryboardVersion;
  project: Project;
  answer: string | null;
  layout: BoardLayout;
  isPlaying: boolean;
  /** Notes and approvals of this version; absent: view only. */
  review?: BoardReview;
}

const STORY_PLACE = { scope: 'story' } as const;

/** A storyboard under the top bar: the rough play when on, the building blocks, then the sheet (with the story note) or the grid of key frames. */
export function StoryboardBoard({ version, project, answer, layout, isPlaying, review }: StoryboardBoardProps) {
  const sheet = useMemo(() => sheetOfVersion(project, answer), [project, answer]);
  const view = useMemo(() => storyboardView(project, sheet), [project, sheet]);
  const isSheet = layout === 'sheet';
  return (
    <div className="space-y-6">
      {isPlaying && <RoughPlay project={project} versionId={version.id} />}
      <BuildingBlocksPanel project={project} view={view} review={review} />
      {isSheet ? <SceneRows project={project} view={view} review={review} /> : <FrameGrid project={project} view={view} review={review} />}
      {isSheet && review && (
        <NoteBox label="Note on the story" value={review.noteText(STORY_PLACE)} onChange={(text) => review.setNote(STORY_PLACE, text)} disabled={review.isLocked} />
      )}
    </div>
  );
}
