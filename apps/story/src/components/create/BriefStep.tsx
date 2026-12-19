'use client';

import { FONT_CATALOGUE } from '@visual-flow/story-core';
import { FontPicker } from '@/components/FontPicker';
import type { StoryboardSettings } from '@/lib/storyboard-doc';
import { GoalFields } from './GoalFields';
import { PacePicker } from './PacePicker';
import { StudioAdvanced } from './StudioAdvanced';
import { StylePicker } from './StylePicker';
import { ThemePicker } from './ThemePicker';
import { usePresetTexts } from './use-preset-texts';

export type SettingsUpdate = (change: (settings: StoryboardSettings) => StoryboardSettings) => void;

export interface BriefStepProps {
  settings: StoryboardSettings;
  update: SettingsUpdate;
}

/** Step 1: goal, style, pace, colours, font, frame, advanced. */
export function BriefStep({ settings, update }: BriefStepProps) {
  const presets = usePresetTexts();
  return (
    <form aria-label="Brief and look" onSubmit={(event) => event.preventDefault()} className="flex flex-col gap-5">
      <GoalFields goal={settings.goal} onChange={(goal) => update((current) => ({ ...current, goal }))} />
      <StylePicker style={settings.style} presets={presets} onChange={(style) => update((current) => ({ ...current, style }))} />
      <PacePicker pace={settings.pace} onChange={(pace) => update((current) => ({ ...current, pace }))} />
      <ThemePicker value={settings.themeId} onChange={(themeId) => update((current) => ({ ...current, themeId }))} />
      <fieldset className="text-xs">
        <legend className="mb-1 text-sm font-semibold text-slate-900">Font</legend>
        <FontPicker
          own={FONT_CATALOGUE[settings.font]}
          chosen={settings.font}
          issues={[]}
          label="Font"
          withOwnOption={false}
          footnote={null}
          onChange={(id) => {
            if (id !== null) update((current) => ({ ...current, font: id }));
          }}
        />
      </fieldset>
      <fieldset className="text-xs text-slate-700">
        <legend className="mb-1 text-sm font-semibold text-slate-900">Frame</legend>
        <label className="flex items-center gap-2">
          <input type="radio" name="frame" checked disabled readOnly />
          16:9
        </label>
        <p className="text-slate-500">Other shapes come later.</p>
      </fieldset>
      <StudioAdvanced settings={settings} update={update} presets={presets} />
    </form>
  );
}
