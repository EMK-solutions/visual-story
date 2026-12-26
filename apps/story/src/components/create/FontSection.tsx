'use client';

import { FONT_CATALOGUE, type FontId } from '@visual-flow/story-core';
import { BriefSection } from './BriefSection';
import { FontOptions } from './FontOptions';
import { FontSample } from './FontSample';
import { lookRowPlace } from './look-row';
import type { SectionToggle } from './use-section-toggle';

export interface FontSectionProps extends SectionToggle {
  font: FontId;
  onChange: (font: FontId) => void;
}

export function FontSection({ font, onChange, ...toggle }: FontSectionProps) {
  return (
    <BriefSection title="Font" value={FONT_CATALOGUE[font].label} level={3} className={lookRowPlace(toggle.isOpen)} summary={<FontSample font={font} />} {...toggle}>
      <FontOptions font={font} onChange={onChange} />
    </BriefSection>
  );
}
