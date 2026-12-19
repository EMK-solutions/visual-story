'use client';

import type { Project } from '@visual-flow/story-core';
import { StoryViewer } from '../StoryViewer';

/** The kept storyboard played in the app's player, with the moves code made from the hints. No model is called. */
export function RoughPlay({ project, versionId }: { project: Project; versionId: string }) {
  return (
    <section aria-label="Rough play" className="space-y-2">
      <p className="text-sm text-slate-600">Moves made by code from the hints, at no model cost.</p>
      <StoryViewer key={versionId} project={project} />
    </section>
  );
}
