'use client';

import { STYLE_PRESETS, type StylePresetId } from '@/lib/guide-presets';
import type { PresetChoice } from '@/lib/storyboard-doc';
import { BriefSection } from './BriefSection';
import { lookRowPlace } from './look-row';
import { StylePicker } from './StylePicker';
import { presetHeading, presetMeaning, titleOfPreset } from './preset-words';
import type { PresetTextsState } from './use-preset-texts';
import type { SectionToggle } from './use-section-toggle';

export interface StyleSectionProps extends SectionToggle {
  style: PresetChoice<StylePresetId>;
  presets: PresetTextsState;
  onChange: (style: PresetChoice<StylePresetId>) => void;
}

export function StyleSection({ style, presets, onChange, ...toggle }: StyleSectionProps) {
  const summary = <p className="text-[15px] text-slate-700">{presetMeaning(STYLE_PRESETS, style)}</p>;
  return (
    <BriefSection title="Style" value={presetHeading(titleOfPreset(STYLE_PRESETS, style.presetId), style.text)} level={3} className={lookRowPlace(toggle.isOpen)} summary={summary} {...toggle}>
      <StylePicker style={style} presets={presets} onChange={onChange} />
    </BriefSection>
  );
}
