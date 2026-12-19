'use client';

import { useMemo, useState } from 'react';
import type { Project } from '@visual-flow/story-core';
import type { StoryboardVersion } from '@/lib/storyboard-doc';
import { FrameGrid } from './FrameGrid';
import { KeyVisualsStrip } from './KeyVisualsStrip';
import { RoughPlay } from './RoughPlay';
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
  const [isPlaying, setPlaying] = useState(false);
  const view = useMemo(() => storyboardView(project, sheetOfVersion(project, answer)), [project, answer]);
  return (
    <div className="space-y-6">
      <VersionBar {...bar}>
        <div className="flex items-center gap-2">
          <button type="button" aria-pressed={isPlaying} onClick={() => setPlaying((on) => !on)} className={`rounded-md border border-slate-300 px-3 py-1 text-xs ${isPlaying ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-50'}`}>
            Rough play
          </button>
          <ViewToggle layout={layout} onChange={setLayout} />
        </div>
      </VersionBar>
      {isPlaying && <RoughPlay project={project} versionId={bar.version.id} />}
      <KeyVisualsStrip project={project} view={view} />
      {layout === 'sheet' ? <SceneRows project={project} view={view} /> : <FrameGrid project={project} view={view} />}
    </div>
  );
}
