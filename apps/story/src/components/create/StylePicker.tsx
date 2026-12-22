'use client';

import { STYLE_PRESETS, type StylePresetId } from '@/lib/guide-presets';
import type { PresetChoice } from '@/lib/storyboard-doc';
import { PresetCards } from './PresetCards';
import { PresetInstructions } from './PresetInstructions';
import { titleOfPreset } from './preset-words';
import type { PresetTextsState } from './use-preset-texts';

export interface StylePickerProps {
  style: PresetChoice<StylePresetId>;
  presets: PresetTextsState;
  onChange: (style: PresetChoice<StylePresetId>) => void;
}

/** All style presets, and the instructions of the chosen one. */
export function StylePicker({ style, presets, onChange }: StylePickerProps) {
  const { presetId, text } = style;
  return (
    <>
      <PresetCards legend="Style" name="style" presets={STYLE_PRESETS} choice={style} columns="grid-cols-2 md:grid-cols-4" onChange={onChange} />
      <PresetInstructions
        key={presetId}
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
