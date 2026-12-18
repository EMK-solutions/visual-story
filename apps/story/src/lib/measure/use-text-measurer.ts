'use client';

import { useEffect, useMemo, useState } from 'react';
import { estimateMeasurer } from '@visual-flow/story-core';
import type { FontId, TextMeasurer } from '@visual-flow/story-core';
import { createCanvasMeasurer } from './canvas-measurer';
import { browserFonts, isFontLoaded, loadFont, sampleChars } from './font-loading';
import type { FontSet } from './font-loading';

export interface TextMeasurerOptions {
  /** The font set to check and load; omitted: `browserFonts()`. Tests pass a fake. */
  fonts?: FontSet | null;
}

interface Settled {
  key: string;
  generation: number;
}

/**
 * The measurer for texts drawn in `fontId`: `estimateMeasurer` (the same object) on the server, on the first render in
 * the browser, and until the faces for `sample` (the story's texts) are loaded; then a canvas measurer, the same object
 * until another load settles. Use it only for styles in `fontId`.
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

  const canvas = useMemo(() => createCanvasMeasurer(), [settled.generation]);
  const isReady = fonts !== null && (settled.key === key || isFontLoaded(fonts, fontId, chars));
  return isReady ? canvas : estimateMeasurer;
}
