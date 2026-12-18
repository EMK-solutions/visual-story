'use client';

import { useEffect, useMemo, useState } from 'react';
import { estimateMeasurer } from '@visual-flow/story-core';
import type { FontId, TextMeasurer } from '@visual-flow/story-core';
import { createCanvasMeasurer } from './canvas-measurer';
import { browserFonts, isFontLoaded, loadFont, sampleChars } from './font-loading';
import type { FontSet } from './font-loading';
import { domGlyphWidths, readTabularWidths } from './tabular-widths';
import type { GlyphWidthsFn } from './tabular-widths';

export interface TextMeasurerOptions {
  /** The font set to check and load; omitted: `browserFonts()`. Tests pass a fake. */
  fonts?: FontSet | null;
  /** Reads glyph widths for the tabular table once the faces are loaded; omitted: `domGlyphWidths()`. Tests pass a fake. */
  glyphWidths?: GlyphWidthsFn | null;
}

interface Settled {
  key: string;
  generation: number;
}

/**
 * The measurer for texts drawn in `fontId`: `estimateMeasurer` (the same object) on the server, on the first render in
 * the browser, and until the faces for `sample` (the story's texts) are loaded; then a canvas measurer with the font's
 * tabular widths read from the page, the same object until the font changes or another load settles. Use it only for styles in `fontId`.
 */
export function useTextMeasurer(fontId: FontId, sample?: string, options?: TextMeasurerOptions): TextMeasurer {
  const chars = sampleChars(sample ?? '');
  const key = `${fontId}|${chars}`;
  const [isMounted, setIsMounted] = useState(false);
  const [settled, setSettled] = useState<Settled>({ key: '', generation: 0 });
  useEffect(() => setIsMounted(true), []);
  const fonts = isMounted ? (options?.fonts !== undefined ? options.fonts : browserFonts()) : null;

  useEffect(() => {
    if (fonts === null || isFontLoaded(fonts, fontId, chars)) return;
    let isCurrent = true;
    const settle = () => {
      if (isCurrent) setSettled((previous) => ({ key, generation: previous.generation + 1 }));
    };
    loadFont(fonts, fontId, chars).then(settle, settle);
    return () => {
      isCurrent = false;
    };
  }, [fonts, fontId, chars, key]);

  const isReady = fonts !== null && (settled.key === key || isFontLoaded(fonts, fontId, chars));
  const glyphWidths = options?.glyphWidths;
  // The tabular widths are read from the page here, after the faces load, once per font and load.
  const canvas = useMemo(
    () => (isReady ? createCanvasMeasurer({ tabular: readTabularWidths(fontId, glyphWidths !== undefined ? glyphWidths : domGlyphWidths()) }) : null),
    [isReady, fontId, glyphWidths, settled.generation],
  );
  return canvas ?? estimateMeasurer;
}
