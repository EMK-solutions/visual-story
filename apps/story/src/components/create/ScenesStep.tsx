'use client';

import type { StoryboardScene } from '@/lib/storyboard-doc';

export type ScenesUpdate = (change: (scenes: StoryboardScene[]) => StoryboardScene[]) => void;

export interface ScenesStepProps {
  scenes: StoryboardScene[];
  update: ScenesUpdate;
  /** The storyboard's name and a rename, for *Start from an example*. */
  name: string;
  rename: (name: string) => void;
}

/** Step 2 placeholder; the next steps build it. */
export function ScenesStep(_props: ScenesStepProps) {
  return (
    <section aria-label="Scenes and script">
      <h2 className="text-base font-semibold text-slate-900">Scenes and script</h2>
      <p className="text-sm text-slate-500">Built in the next step.</p>
    </section>
  );
}
