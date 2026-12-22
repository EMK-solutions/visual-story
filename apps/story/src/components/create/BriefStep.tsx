'use client';

import { useState } from 'react';
import type { StoryboardSettings } from '@/lib/storyboard-doc';
import type { BriefSectionId } from './BriefSection';
import { ColoursSection } from './ColoursSection';
import { FontSection } from './FontSection';
import { GoalSection } from './GoalSection';
import { PaceSection } from './PaceSection';
import { StudioAdvanced } from './StudioAdvanced';
import { StyleSection } from './StyleSection';
import { STEP_SCROLL } from './studio-steps';
import { usePresetTexts } from './use-preset-texts';
import type { SectionToggle } from './use-section-toggle';

export type SettingsUpdate = (change: (settings: StoryboardSettings) => StoryboardSettings) => void;

export interface BriefStepProps {
  settings: StoryboardSettings;
  update: SettingsUpdate;
}

/** Step 1: the goal and the look. The page shows what is chosen; *Change* opens the options of one section at a time. */
export function BriefStep({ settings, update }: BriefStepProps) {
  const presets = usePresetTexts();
  const [open, setOpen] = useState<BriefSectionId | null>(null);
  const toggle = (id: BriefSectionId): SectionToggle => ({ isOpen: open === id, onToggle: () => setOpen((current) => (current === id ? null : id)) });

  return (
    <div className={STEP_SCROLL}>
      <div className="mx-auto flex w-full max-w-[70rem] flex-col gap-3.5 px-1 pb-7">
        <h1 className="sr-only">Brief</h1>
        <GoalSection goal={settings.goal} onChange={(goal) => update((current) => ({ ...current, goal }))} {...toggle('goal')} />
        <h2 className="pt-1 text-xl font-bold text-slate-900">Look</h2>
        <ColoursSection themeId={settings.themeId} onChange={(themeId) => update((current) => ({ ...current, themeId }))} {...toggle('colours')} />
        <div className="flex flex-wrap gap-3.5">
          <FontSection font={settings.font} onChange={(font) => update((current) => ({ ...current, font }))} {...toggle('font')} />
          <StyleSection style={settings.style} presets={presets} onChange={(style) => update((current) => ({ ...current, style }))} {...toggle('style')} />
          <PaceSection pace={settings.pace} presets={presets} onChange={(pace) => update((current) => ({ ...current, pace }))} {...toggle('pace')} />
        </div>
        <StudioAdvanced settings={settings} update={update} {...toggle('advanced')} />
      </div>
    </div>
  );
}
