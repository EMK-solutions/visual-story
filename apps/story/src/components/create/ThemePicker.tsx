'use client';

import { THEME_PRESETS, THEME_PRESET_IDS, type FontId } from '@visual-flow/story-core';
import { THEME_CHOICE_MODEL, type ThemeChoice } from '@/lib/storyboard-doc';
import { COLOUR_SAMPLES } from '@/lib/style-samples';
import { ColourSamples } from './ColourSamples';
import { optionCard } from './option-card';
import { StyleSample } from './StyleSample';

export interface ThemePickerProps {
  value: ThemeChoice;
  /** The font the samples are drawn in. */
  font: FontId;
  onChange: (value: ThemeChoice) => void;
}

/** On a small card the picture with the large coloured shapes says more than the one with words. */
const CARD_SAMPLE = COLOUR_SAMPLES[1];

/** The chosen colours large, beside all themes and the model's choice. */
export function ThemePicker({ value, font, onChange }: ThemePickerProps) {
  const isModel = value === THEME_CHOICE_MODEL;
  return (
    <div className="flex flex-wrap gap-5">
      <div className="min-w-0 flex-[3_1_420px]">
        <ColourSamples themeId={value} font={font} layout="column" />
      </div>
      <fieldset className="min-w-0 flex-[2_1_340px]">
        <legend className="sr-only">Colours</legend>
        <div className="grid grid-cols-2 gap-3">
          {THEME_PRESET_IDS.map((id) => (
            <label key={id} className={optionCard(value === id)}>
              <input type="radio" name="theme" value={id} checked={value === id} onChange={() => onChange(id)} className="sr-only" />
              <StyleSample sample={CARD_SAMPLE} theme={id} font={font} />
              <span className="text-sm font-semibold">{THEME_PRESETS[id].title}</span>
              <span className="sr-only">{THEME_PRESETS[id].description}</span>
            </label>
          ))}
          <label className={`${optionCard(isModel)} col-span-2 ${isModel ? '' : 'border-dashed'}`}>
            <input type="radio" name="theme" value={THEME_CHOICE_MODEL} checked={isModel} onChange={() => onChange(THEME_CHOICE_MODEL)} className="sr-only" />
            <span className="text-sm font-semibold">Let the model choose the colours</span>
          </label>
        </div>
      </fieldset>
    </div>
  );
}
