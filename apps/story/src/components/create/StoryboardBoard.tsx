'use client';

import { useMemo, useState } from 'react';
import type { Project } from '@visual-flow/story-core';
import type { StoryboardVersion } from '@/lib/storyboard-doc';
import { FrameGrid } from './FrameGrid';
import { KeyVisualsStrip } from './KeyVisualsStrip';
import { SceneRows } from './SceneRows';
import { VersionBar, type VersionBarProps } from './VersionBar';
import { ViewToggle, type BoardLayout } from './ViewToggle';
import { sheetOfVersion, storyboardView } from './storyboard-view';

export interface StoryboardBoardProps extends Omit<VersionBarProps, 'children' | 'version'> {
  version: StoryboardVersion;
  project: Project;
  answer: string | null;
}

/** A storyboard: its version bar with the view toggle, the key visuals, then the sheet or the grid of key frames. */
export function StoryboardBoard({ project, answer, ...bar }: StoryboardBoardProps) {
  const [layout, setLayout] = useState<BoardLayout>('sheet');
  const view = useMemo(() => storyboardView(project, sheetOfVersion(project, answer)), [project, answer]);
  return (
    <div className="space-y-6">
      <VersionBar {...bar}>
        <ViewToggle layout={layout} onChange={setLayout} />
      </VersionBar>
      <KeyVisualsStrip project={project} view={view} />
      {layout === 'sheet' ? <SceneRows project={project} view={view} /> : <FrameGrid project={project} view={view} />}
    </div>
  );
}
