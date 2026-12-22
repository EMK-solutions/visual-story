'use client';

import type { FontId } from '@visual-flow/story-core';
import { THEME_CHOICE_MODEL, type ThemeChoice } from '@/lib/storyboard-doc';
import { COLOUR_SAMPLES } from '@/lib/style-samples';
import { StyleSample } from './StyleSample';

export interface ColourSamplesProps {
  themeId: ThemeChoice;
  font: FontId;
  layout: 'row' | 'column';
}

const MODEL_LINE = 'The model picks colours that suit the story. You see them with the first key frames.';
const LAYOUTS = { row: 'grid-cols-1 sm:grid-cols-2', column: 'grid-cols-1' } as const;

/** Two pictures in the chosen colours and font: words on the background and on a card, and the colours at work. */
export function ColourSamples({ themeId, font, layout }: ColourSamplesProps) {
  if (themeId === THEME_CHOICE_MODEL) return <p className="rounded-lg border border-dashed border-slate-300 p-4 text-[15px] text-slate-700">{MODEL_LINE}</p>;
  return (
    <div className={`grid gap-3.5 ${LAYOUTS[layout]}`}>
      {COLOUR_SAMPLES.map((sample) => (
        <StyleSample key={sample.id} sample={sample} theme={themeId} font={font} />
      ))}
    </div>
  );
}
