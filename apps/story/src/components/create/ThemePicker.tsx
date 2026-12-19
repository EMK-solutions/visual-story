'use client';

import { THEME_PRESETS, THEME_PRESET_IDS } from '@visual-flow/story-core';
import { THEME_CHOICE_MODEL, type ThemeChoice } from '@/lib/storyboard-doc';
import { ThemeSwatch } from './ThemeSwatch';

export interface ThemePickerProps {
  value: ThemeChoice;
  onChange: (value: ThemeChoice) => void;
}

export function ThemePicker({ value, onChange }: ThemePickerProps) {
  const card = (isChosen: boolean, extra = '') => `has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-slate-500 flex cursor-pointer flex-col gap-1 rounded-md border p-2 text-xs ${isChosen ? 'border-slate-900' : 'border-slate-200'} ${extra}`;
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-semibold text-slate-900">Colours</legend>
      <div className="grid grid-cols-3 gap-2">
        {THEME_PRESET_IDS.map((id) => {
          const preset = THEME_PRESETS[id];
          return (
            <label key={id} className={card(value === id)}>
              <input type="radio" name="theme" value={id} checked={value === id} onChange={() => onChange(id)} className="sr-only" />
              <ThemeSwatch preset={preset} />
              <span className="text-slate-600">{preset.description}</span>
            </label>
          );
        })}
        <label className={card(value === THEME_CHOICE_MODEL, 'border-dashed')}>
          <input type="radio" name="theme" value={THEME_CHOICE_MODEL} checked={value === THEME_CHOICE_MODEL} onChange={() => onChange(THEME_CHOICE_MODEL)} className="sr-only" />
          <span className="text-sm font-medium text-slate-900">Let the model choose</span>
          <span className="text-slate-600">The model picks the colours of each story.</span>
        </label>
      </div>
    </fieldset>
  );
}
