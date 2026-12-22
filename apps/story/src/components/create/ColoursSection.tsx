'use client';

import { THEME_PRESETS } from '@visual-flow/story-core';
import { THEME_CHOICE_MODEL, type ThemeChoice } from '@/lib/storyboard-doc';
import { BriefSection } from './BriefSection';
import { ThemePicker } from './ThemePicker';
import { ThemeSwatch } from './ThemeSwatch';
import type { SectionToggle } from './use-section-toggle';

export interface ColoursSectionProps extends SectionToggle {
  themeId: ThemeChoice;
  onChange: (themeId: ThemeChoice) => void;
}

const MODEL_LINE = 'The model picks colours that suit the story. You see them with the first key frames.';

export function ColoursSection({ themeId, onChange, ...toggle }: ColoursSectionProps) {
  const preset = themeId === THEME_CHOICE_MODEL ? null : THEME_PRESETS[themeId];
  const summary =
    preset === null ? (
      <p className="text-[15px] text-slate-700">{MODEL_LINE}</p>
    ) : (
      <div className="w-full max-w-80">
        <ThemeSwatch preset={preset} />
      </div>
    );
  return (
    <BriefSection title="Colours" value={preset?.title ?? 'chosen by the model'} level={3} summary={summary} {...toggle}>
      <ThemePicker value={themeId} onChange={onChange} />
    </BriefSection>
  );
}
