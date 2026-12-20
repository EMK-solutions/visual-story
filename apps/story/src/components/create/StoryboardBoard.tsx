'use client';

import { useMemo } from 'react';
import type { Project } from '@visual-flow/story-core';
import type { StoryboardVersion } from '@/lib/storyboard-doc';
import type { BoardReview } from './board-review';
import { BuildingBlocksPanel } from './BuildingBlocksPanel';
import { FrameGrid } from './FrameGrid';
import { NoteBox } from './NoteBox';
import type { ReviewActions } from './review-actions';
import { RoughPlay } from './RoughPlay';
import { SceneRows } from './SceneRows';
import { UpdateBar } from './UpdateBar';
import { UpdateNotesPanel } from './UpdateNotesPanel';
import type { BoardLayout } from './ViewToggle';
import { sheetOfVersion, storyboardView } from './storyboard-view';

/** What *Update storyboard* needs besides the board's own review. */
export interface BoardUpdate {
  actions: Pick<ReviewActions, 'notes' | 'approvals' | 'scenes'>;
  onUpdate: () => void;
}

export interface StoryboardBoardProps {
  version: StoryboardVersion;
  project: Project;
  answer: string | null;
  layout: BoardLayout;
  isPlaying: boolean;
  /** Notes and approvals of this version; absent: view only. */
  review?: BoardReview;
  /** *Update storyboard* below the story note; absent: no update bar. */
  update?: BoardUpdate;
}

const STORY_PLACE = { scope: 'story' } as const;

/**
 * A storyboard under its version bar: the rough play when on, the notes of an update version, the building blocks, then
 * the sheet (with the story note and *Update storyboard*) or the grid of key frames.
 */
export function StoryboardBoard({ version, project, answer, layout, isPlaying, review, update }: StoryboardBoardProps) {
  const sheet = useMemo(() => sheetOfVersion(project, answer), [project, answer]);
  const view = useMemo(() => storyboardView(project, sheet), [project, sheet]);
  const isSheet = layout === 'sheet';
  return (
    <div className="space-y-6">
      {isPlaying && <RoughPlay project={project} versionId={version.id} />}
      {version.mode === 'update' && <UpdateNotesPanel version={version} view={view} />}
      <BuildingBlocksPanel project={project} view={view} review={review} />
      {isSheet ? <SceneRows project={project} view={view} review={review} /> : <FrameGrid project={project} view={view} review={review} />}
      {isSheet && review && (
        <NoteBox label="Note on the story" value={review.noteText(STORY_PLACE)} onChange={(text) => review.setNote(STORY_PLACE, text)} disabled={review.isLocked} />
      )}
      {isSheet && review && update && (
        <UpdateBar version={version} sheet={sheet} view={view} actions={update.actions} isLocked={review.isLocked} onUpdate={update.onUpdate} />
      )}
    </div>
  );
}
