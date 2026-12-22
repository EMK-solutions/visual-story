'use client';

import { memo, useMemo } from 'react';
import type { FontId } from '@visual-flow/story-core';
import type { ThemeChoice } from '@/lib/storyboard-doc';
import { sampleProject, type SampleSource } from '@/lib/style-samples';
import { Stage } from '../Stage';

export interface StyleSampleProps {
  sample: SampleSource;
  theme: ThemeChoice;
  font: FontId;
  /** What it shows, in words. Omitted: decoration beside a label (`aria-hidden`). */
  label?: string;
}

/** A sample picture drawn by the player in a theme and font, as wide as its parent. */
export const StyleSample = memo(function StyleSample({ sample, theme, font, label }: StyleSampleProps) {
  const project = useMemo(() => sampleProject(sample, theme, font), [sample, theme, font]);
  const access = label === undefined ? { 'aria-hidden': true } : { role: 'img', 'aria-label': label };
  return (
    // The ring: a light stage on a white page has no edge otherwise.
    <div {...access} className="storyboard-still overflow-hidden rounded-md ring-1 ring-slate-200 [&_.stage-frame]:!w-full">
      <Stage project={project} timeSeconds={0} wholeText />
    </div>
  );
});
