'use client';

import { useState } from 'react';
import type { StoryboardSettings } from '@/lib/storyboard-doc';
import { withDefaultLook } from './brief-look';
import type { BriefSectionId } from './BriefSection';
import { ColoursSection } from './ColoursSection';
import { EditionCards } from './EditionCards';
import { FontSection } from './FontSection';
import { FormatSection } from './FormatSection';
import { GoalSection } from './GoalSection';
import { LookHeading } from './LookHeading';
import { LookShare } from './LookShare';
import { PaceSection } from './PaceSection';
import { StudioAdvanced } from './StudioAdvanced';
import { StyleSection } from './StyleSection';
import { STEP_SCROLL } from './studio-steps';
import { usePresetTexts } from './use-preset-texts';
import type { SectionToggle } from './use-section-toggle';
import type { WorkspaceEditions } from './use-workspace-editions';

export type SettingsUpdate = (change: (settings: StoryboardSettings) => StoryboardSettings) => void;

export interface BriefStepProps {
  settings: StoryboardSettings;
  update: SettingsUpdate;
  /** The variants of the story; null: there is only one. */
  variants: (WorkspaceEditions & { editionId: string }) | null;
}

/** Step 1: the goal, the variants, the format and the look. The page shows what is chosen; *Change* opens the options of one section at a time. */
export function BriefStep({ settings, update, variants }: BriefStepProps) {
  const presets = usePresetTexts();
  const [open, setOpen] = useState<BriefSectionId | null>(null);
  const toggle = (id: BriefSectionId): SectionToggle => ({ isOpen: open === id, onToggle: () => setOpen((current) => (current === id ? null : id)) });
  // An open text editor would keep showing the dropped text, so the open section closes.
  const resetLook = () => {
    update(withDefaultLook);
    setOpen(null);
  };

  return (
    <div className={STEP_SCROLL}>
      <div className="mx-auto flex w-full max-w-[70rem] flex-col gap-3.5 px-1 pb-7">
        <h2 className="sr-only">Brief</h2>
        <GoalSection goal={settings.goal} onChange={(goal) => update((current) => ({ ...current, goal }))} {...toggle('goal')} />
        {variants === null ? null : <EditionCards {...variants} />}
        <FormatSection format={settings.format} onChange={(format) => update((current) => ({ ...current, format }))} {...toggle('format')} />
        <LookHeading settings={settings} share={variants === null ? null : <LookShare {...variants} settings={settings} onSwitched={() => setOpen(null)} />} onReset={resetLook} />
        <ColoursSection themeId={settings.themeId} font={settings.font} onChange={(themeId) => update((current) => ({ ...current, themeId }))} {...toggle('colours')} />
        <div className="flex flex-wrap gap-3.5">
          <FontSection font={settings.font} onChange={(font) => update((current) => ({ ...current, font }))} {...toggle('font')} />
          <StyleSection style={settings.style} themeId={settings.themeId} font={settings.font} presets={presets} onChange={(style) => update((current) => ({ ...current, style }))} {...toggle('style')} />
          <PaceSection pace={settings.pace} presets={presets} onChange={(pace) => update((current) => ({ ...current, pace }))} {...toggle('pace')} />
        </div>
        <StudioAdvanced settings={settings} update={update} {...toggle('advanced')} />
      </div>
    </div>
  );
}
