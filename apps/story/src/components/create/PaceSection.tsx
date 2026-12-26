'use client';

import { PACE_PRESETS, type PacePresetId } from '@/lib/guide-presets';
import type { PresetChoice } from '@/lib/storyboard-doc';
import { BriefSection } from './BriefSection';
import { lookRowPlace } from './look-row';
import { PacePicker } from './PacePicker';
import { presetHeading, presetMeaning, titleOfPreset } from './preset-words';
import type { PresetTextsState } from './use-preset-texts';
import type { SectionToggle } from './use-section-toggle';

export interface PaceSectionProps extends SectionToggle {
  pace: PresetChoice<PacePresetId>;
  presets: PresetTextsState;
  onChange: (pace: PresetChoice<PacePresetId>) => void;
}

export function PaceSection({ pace, presets, onChange, ...toggle }: PaceSectionProps) {
  const summary = <p className="text-[15px] text-slate-700">{presetMeaning(PACE_PRESETS, pace)}</p>;
  return (
    <BriefSection title="Pace" value={presetHeading(titleOfPreset(PACE_PRESETS, pace.presetId), pace.text)} level={3} className={lookRowPlace(toggle.isOpen)} summary={summary} {...toggle}>
      <PacePicker pace={pace} presets={presets} onChange={onChange} />
    </BriefSection>
  );
}
