'use client';

import { useEffect, useMemo, useState } from 'react';
import { estimateMeasurer } from '@visual-flow/story-core';
import type { FontId, TextMeasurer } from '@visual-flow/story-core';
import { createCanvasMeasurer } from './canvas-measurer';
import { browserFonts, isFontLoaded, loadFont, sampleChars } from './font-loading';
import type { FontSet } from './font-loading';
import { domGlyphWidths, readTabularWidths } from './tabular-widths';
import type { GlyphWidthsFn, TabularWidths } from './tabular-widths';

export interface TextMeasurerOptions {
  /** The font set to check and load; omitted: `browserFonts()`. Tests pass a fake. */
  fonts?: FontSet | null;
  /** Reads glyph widths for the tabular table once the faces are loaded; omitted: `domGlyphWidths()`. Tests pass a fake. */
  glyphWidths?: GlyphWidthsFn | null;
}

/** The tabular table read for `fontId` once a load for `key` settled (or the faces were found loaded). */
interface Settled {
  key: string;
  fontId: FontId;
  generation: number;
  tabular: TabularWidths | null;
}

/**
 * The measurer for texts drawn in `fontId`: `estimateMeasurer` (the same object) on the server, on the first render in
 * the browser, and until the faces for `sample` (the story's texts) are loaded; then a canvas measurer with the font's
 * tabular widths read from the page, the same object until the font changes or another load settles. Use it only for styles in `fontId`.
 * The page is read in an effect, after the load settles, so render stays pure.
 */
export function useTextMeasurer(fontId: FontId, sample?: string, options?: TextMeasurerOptions): TextMeasurer {
  const chars = sampleChars(sample ?? '');
  const key = `${fontId}|${chars}`;
  const [isMounted, setIsMounted] = useState(false);
  const [settled, setSettled] = useState<Settled | null>(null);
  useEffect(() => setIsMounted(true), []);
  const fonts = isMounted ? (options?.fonts !== undefined ? options.fonts : browserFonts()) : null;
  const glyphWidths = options?.glyphWidths;
  const settledFont = settled?.fontId ?? null;

  useEffect(() => {
    if (fonts === null) return;
    let isCurrent = true;
    const settle = () => {
      if (!isCurrent) return;
      // Once per font and load: the tabular widths are read from the page here, after the faces load.
      const tabular = readTabularWidths(fontId, glyphWidths !== undefined ? glyphWidths : domGlyphWidths());
      setSettled((previous) => ({ key, fontId, generation: (previous?.generation ?? 0) + 1, tabular }));
    };
    if (!isFontLoaded(fonts, fontId, chars)) loadFont(fonts, fontId, chars).then(settle, settle);
    else if (settledFont !== fontId) settle();
    return () => {
      isCurrent = false;
    };
  }, [fonts, fontId, chars, key, glyphWidths, settledFont]);

  const isReady = fonts !== null && settled !== null && settled.fontId === fontId && (settled.key === key || isFontLoaded(fonts, fontId, chars));
  const canvas = useMemo(() => (isReady && settled !== null ? createCanvasMeasurer({ tabular: settled.tabular }) : null), [isReady, settled]);
  return canvas ?? estimateMeasurer;
}
