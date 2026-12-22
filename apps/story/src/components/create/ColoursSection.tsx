'use client';

import { THEME_PRESETS, type FontId } from '@visual-flow/story-core';
import { THEME_CHOICE_MODEL, type ThemeChoice } from '@/lib/storyboard-doc';
import { BriefSection } from './BriefSection';
import { ColourSamples } from './ColourSamples';
import { ThemePicker } from './ThemePicker';
import type { SectionToggle } from './use-section-toggle';

export interface ColoursSectionProps extends SectionToggle {
  themeId: ThemeChoice;
  /** The font the samples are drawn in. */
  font: FontId;
  onChange: (themeId: ThemeChoice) => void;
}

export function ColoursSection({ themeId, font, onChange, ...toggle }: ColoursSectionProps) {
  const value = themeId === THEME_CHOICE_MODEL ? 'chosen by the model' : THEME_PRESETS[themeId].title;
  return (
    <BriefSection title="Colours" value={value} level={3} summary={<ColourSamples themeId={themeId} font={font} layout="row" />} {...toggle}>
      <ThemePicker value={themeId} font={font} onChange={onChange} />
    </BriefSection>
  );
}
