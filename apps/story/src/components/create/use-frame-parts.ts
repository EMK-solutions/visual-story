'use client';

import { useMemo } from 'react';
import { frameParts, type FramePart, type KeyFramesSheet, type Project } from '@visual-flow/story-core';

/** The parts of each key frame of a version; a frame's tree is made once, when it is first asked for. */
export function useFrameParts(project: Project, sheet: KeyFramesSheet): (frameId: string) => readonly FramePart[] {
  return useMemo(() => {
    const made = new Map<string, readonly FramePart[]>();
    return (frameId: string) => {
      const parts = made.get(frameId) ?? frameParts({ project, sheet }, frameId);
      made.set(frameId, parts);
      return parts;
    };
  }, [project, sheet]);
}
