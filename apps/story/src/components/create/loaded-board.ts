'use client';

import { useMemo } from 'react';
import type { KeyFramesSheet, Project } from '@visual-flow/story-core';
import type { StoryboardVersion } from '@/lib/storyboard-doc';
import { versionKind, type VersionKind } from '@/lib/version-kind';
import type { HandEdits } from './edited-version';
import { sheetOfVersion, storyboardView, type StoryboardView } from './storyboard-view';
import type { VersionView } from './use-storyboard-version';

/** A loaded version with its sheet: a storyboard or an animated draft. */
export interface LoadedBoard {
  version: StoryboardVersion;
  kind: VersionKind;
  project: Project;
  answer: string | null;
  sheet: KeyFramesSheet;
  view: StoryboardView;
  /** The author's text edits, which `project` and `answer` have; absent or null: not known. */
  hand?: HandEdits | null;
}

/** Null while loading, after a failure, and for a version without pictures (no project, or no key frame). */
export function useLoadedBoard(view: VersionView): LoadedBoard | null {
  const ready = view.status === 'ready' ? view : null;
  const version = ready?.version ?? null;
  const project = ready?.project ?? null;
  const answer = ready?.answer ?? null;
  const hand = ready?.hand ?? null;
  return useMemo(() => {
    if (version === null || project === null) return null;
    const sheet = sheetOfVersion(project, answer);
    const sheetView = storyboardView(project, sheet);
    if (sheetView.scenes.every((scene) => scene.frames.length === 0)) return null;
    return { version, kind: versionKind(version), project, answer, sheet, view: sheetView, hand };
  }, [version, project, answer, hand]);
}
