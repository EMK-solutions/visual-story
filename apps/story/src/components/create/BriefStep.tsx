'use client';

import type { StoryboardSettings } from '@/lib/storyboard-doc';

export type SettingsUpdate = (change: (settings: StoryboardSettings) => StoryboardSettings) => void;

export interface BriefStepProps {
  settings: StoryboardSettings;
  update: SettingsUpdate;
}

/** Step 1 placeholder; the next step builds it. */
export function BriefStep(_props: BriefStepProps) {
  return (
    <section aria-label="Brief and look">
      <h2 className="text-base font-semibold text-slate-900">Brief and look</h2>
      <p className="text-sm text-slate-500">Built in the next step.</p>
    </section>
  );
}
