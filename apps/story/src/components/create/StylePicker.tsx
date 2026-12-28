'use client';

import { DEFAULT_THEME_PRESET, THEME_PRESETS, type FontId } from '@visual-flow/story-core';
import { STYLE_PRESETS, type StylePresetId } from '@/lib/guide-presets';
import { THEME_CHOICE_MODEL, type PresetChoice, type ThemeChoice } from '@/lib/storyboard-doc';
import { STYLE_SAMPLES } from '@/lib/style-samples';
import { PresetCards } from './PresetCards';
import { PresetInstructions } from './PresetInstructions';
import { StyleSample } from './StyleSample';
import { titleOfPreset } from './preset-words';
import type { PresetTextsState } from './use-preset-texts';

export interface StylePickerProps {
  style: PresetChoice<StylePresetId>;
  /** The colours and the font the samples are drawn in. */
  themeId: ThemeChoice;
  font: FontId;
  presets: PresetTextsState;
  onChange: (style: PresetChoice<StylePresetId>) => void;
}

const MODEL_LINE = `Shown in ${THEME_PRESETS[DEFAULT_THEME_PRESET].title}. The model picks the colours.`;

/** All style presets with a picture each, and the instructions of the chosen one. */
export function StylePicker({ style, themeId, font, presets, onChange }: StylePickerProps) {
  const { presetId, text } = style;
  return (
    <>
      <PresetCards
        legend="Style"
        name="style"
        presets={STYLE_PRESETS}
        choice={style}
        columns="grid-cols-2 md:grid-cols-3 xl:grid-cols-5"
        picture={(id) => <StyleSample sample={STYLE_SAMPLES[id]} theme={themeId} font={font} />}
        onChange={onChange}
      />
      {themeId === THEME_CHOICE_MODEL ? <p className="text-[13px] text-slate-600">{MODEL_LINE}</p> : null}
      <PresetInstructions
        kind="style"
        presetTitle={titleOfPreset(STYLE_PRESETS, presetId)}
        presetText={presets.texts?.styles.find((preset) => preset.id === presetId)?.text ?? null}
        ownText={text}
        loadError={presets.error}
        onChange={(next) => onChange(next === undefined ? { presetId } : { presetId, text: next })}
      />
    </>
  );
}
