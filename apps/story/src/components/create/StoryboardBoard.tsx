'use client';

import { useMemo } from 'react';
import type { Project } from '@visual-flow/story-core';
import { FrameGrid } from './FrameGrid';
import { KeyVisualsStrip } from './KeyVisualsStrip';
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
}

/** A storyboard under its version bar: the rough play when on, the key visuals, then the sheet or the grid of key frames. */
export function StoryboardBoard({ versionId, project, answer, layout, isPlaying }: StoryboardBoardProps) {
  const view = useMemo(() => storyboardView(project, sheetOfVersion(project, answer)), [project, answer]);
  return (
    <div className="space-y-6">
      {isPlaying && <RoughPlay project={project} versionId={versionId} />}
      <KeyVisualsStrip project={project} view={view} />
      {layout === 'sheet' ? <SceneRows project={project} view={view} /> : <FrameGrid project={project} view={view} />}
    </div>
  );
}
