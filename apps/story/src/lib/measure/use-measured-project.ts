'use client';

import { useMemo } from 'react';
import { estimateMeasurer } from '@visual-flow/story-core';
import type { FontId, Project } from '@visual-flow/story-core';
import { answerText, assembleMeasured } from './measured-layout';
import type { LayoutSource, MeasuredLayout } from './measured-layout';
import { useTextMeasurer } from './use-text-measurer';
import type { TextMeasurerOptions } from './use-text-measurer';

const NONE: MeasuredLayout = Object.freeze({ status: 'none' });

/**
 * The stored project laid out again here, in `font`, with the browser measurer: `none` without a source, `waiting`
 * on the server, on the first render and until the faces are loaded, then the assembly, once per measurer, source and
 * font (memoised). It never assembles with the estimate: that is the stored layout already.
 */
export function useMeasuredProject(stored: Project, source: LayoutSource | null, font: FontId, options?: TextMeasurerOptions): MeasuredLayout {
  const sample = useMemo(() => (source === null ? '' : answerText(source.answer)), [source]);
  const measurer = useTextMeasurer(font, sample, source === null ? { fonts: null } : options);
  return useMemo<MeasuredLayout>(() => {
    if (source === null) return NONE;
    if (measurer === estimateMeasurer) return { status: 'waiting', font };
    return assembleMeasured(source, stored, measurer, font);
  }, [stored, source, measurer, font]);
}
