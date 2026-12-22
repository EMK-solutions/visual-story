'use client';

import { useMemo } from 'react';
import type { KeyFramesSheet, Project } from '@visual-flow/story-core';
import type { StoryboardVersion } from '@/lib/storyboard-doc';
import { sheetOfVersion, storyboardView, type StoryboardView } from './storyboard-view';
import type { VersionView } from './use-storyboard-version';

/** A loaded storyboard or update version with its sheet. */
export interface LoadedBoard {
  version: StoryboardVersion;
  project: Project;
  answer: string | null;
  sheet: KeyFramesSheet;
  view: StoryboardView;
}

/** Null while loading, after a failure, for an animated draft, and for a version without pictures (no project, or no key frame). */
export function useLoadedBoard(view: VersionView): LoadedBoard | null {
  const ready = view.status === 'ready' ? view : null;
  const version = ready?.version ?? null;
  const project = ready?.project ?? null;
  const answer = ready?.answer ?? null;
  return useMemo(() => {
    if (version === null || project === null || version.mode === 'animated') return null;
    const sheet = sheetOfVersion(project, answer);
    const sheetView = storyboardView(project, sheet);
    if (sheetView.scenes.every((scene) => scene.frames.length === 0)) return null;
    return { version, project, answer, sheet, view: sheetView };
  }, [version, project, answer]);
}
