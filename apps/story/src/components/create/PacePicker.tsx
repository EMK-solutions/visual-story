'use client';

import { PACE_PRESETS, type PacePresetId } from '@/lib/guide-presets';
import type { PresetChoice } from '@/lib/storyboard-doc';
import { PresetCards } from './PresetCards';
import { PresetInstructions } from './PresetInstructions';
import { titleOfPreset } from './preset-words';
import type { PresetTextsState } from './use-preset-texts';

export interface PacePickerProps {
  pace: PresetChoice<PacePresetId>;
  presets: PresetTextsState;
  onChange: (pace: PresetChoice<PacePresetId>) => void;
}

/** All pace presets, and the instructions of the chosen one. */
export function PacePicker({ pace, presets, onChange }: PacePickerProps) {
  const { presetId, text } = pace;
  return (
    <>
      <PresetCards legend="Pace" name="pace" presets={PACE_PRESETS} choice={pace} columns="grid-cols-1 md:grid-cols-3" onChange={onChange} />
      <PresetInstructions
        key={presetId}
        kind="pace"
        presetTitle={titleOfPreset(PACE_PRESETS, presetId)}
        presetText={presets.texts?.paces.find((preset) => preset.id === presetId)?.text ?? null}
        ownText={text}
        loadError={presets.error}
        onChange={(next) => onChange(next === undefined ? { presetId } : { presetId, text: next })}
      />
    </>
  );
}
