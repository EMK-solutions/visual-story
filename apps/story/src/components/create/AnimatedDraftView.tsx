'use client';

import type { Project } from '@visual-flow/story-core';
import { StoryViewer } from '../StoryViewer';

/** An animated draft opens in the player as soon as its version is loaded. */
export function AnimatedDraftView({ project, versionId }: { project: Project; versionId: string }) {
  return (
    <section aria-label="Animated draft" className="space-y-2">
      <p className="text-sm text-slate-600">Every picture and every move from one model call.</p>
      <StoryViewer key={versionId} project={project} />
    </section>
  );
}
