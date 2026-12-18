// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { estimateMeasurer, measureStyle } from '@visual-flow/story-core';
import type { FontId } from '@visual-flow/story-core';
import { sampleChars } from '../font-loading';
import type { FontSet } from '../font-loading';
import type { GlyphProbe } from '../tabular-widths';
import { useTextMeasurer } from '../use-text-measurer';

interface Pending {
  font: string;
  text: string | undefined;
  resolve(): void;
  reject(): void;
}

function fakeFonts(loaded: string[] = []) {
  const set = new Set(loaded);
  const pending: Pending[] = [];
  const fonts: FontSet = {
    check: (font) => set.has(font) || set.has('*'),
    load: (font, text) =>
      new Promise((resolve, reject) => {
        pending.push({
          font,
          text,
          resolve: () => {
            set.add(font);
            resolve(undefined);
          },
          reject: () => reject(new Error('failed')),
        });
      }),
  };
  return { fonts, pending, set };
}

async function settleAll(pending: Pending[], how: 'resolve' | 'reject' = 'resolve') {
  await act(async () => {
    for (const item of pending.splice(0)) item[how]();
    await Promise.resolve();
  });
}

interface Props {
  fontId: FontId;
  sample: string;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** A canvas whose every glyph is 10 wide at any size. */
function stubCanvas(): void {
  vi.stubGlobal('OffscreenCanvas', class { getContext(): unknown { return { font: '', measureText: (text: string) => ({ width: text.length * 10 }) }; } });
}

describe('useTextMeasurer', () => {
  it('stays on the estimate without a font set (jsdom)', () => {
    const { result } = renderHook(() => useTextMeasurer('inter', 'Revenue'));
    expect(result.current).toBe(estimateMeasurer);
  });

  it('renders the estimate first even when everything is loaded, and does not load', () => {
    const { fonts, pending } = fakeFonts(['*']);
    const results: string[] = [];
    renderHook(() => {
      const measurer = useTextMeasurer('inter', 'Revenue', { fonts });
      results.push(measurer.id);
      return measurer;
    });
    expect(results[0]).toBe('estimate');
    expect(results[results.length - 1]).toBe('canvas');
    expect(pending).toHaveLength(0);
  });

  it('gives the estimate until the faces load, then one canvas measurer', async () => {
    const { fonts, pending } = fakeFonts();
    const { result, rerender } = renderHook(() => useTextMeasurer('inter', 'Revenue', { fonts }));
    expect(result.current).toBe(estimateMeasurer);
    expect(pending).toHaveLength(7);
    expect(pending[0]?.text).toBe(sampleChars('Revenue'));
    await settleAll(pending);
    expect(result.current.id).toBe('canvas');
    const first = result.current;
    rerender();
    expect(result.current).toBe(first);
  });

  it('counts a rejected load as settled', async () => {
    const { fonts, pending } = fakeFonts();
    const { result } = renderHook(() => useTextMeasurer('inter', 'Revenue', { fonts }));
    await settleAll(pending, 'reject');
    expect(result.current.id).toBe('canvas');
  });

  it('waits again for another font and then gives a new measurer', async () => {
    const { fonts, pending } = fakeFonts();
    const { result, rerender } = renderHook((props: Props) => useTextMeasurer(props.fontId, props.sample, { fonts }), {
      initialProps: { fontId: 'inter', sample: 'Revenue' } as Props,
    });
    await settleAll(pending);
    const inter = result.current;
    rerender({ fontId: 'lora', sample: 'Revenue' });
    expect(result.current).toBe(estimateMeasurer);
    await settleAll(pending);
    expect(result.current.id).toBe('canvas');
    expect(result.current).not.toBe(inter);
  });

  it('keeps the measurer when new characters are already loaded', async () => {
    const { fonts, pending } = fakeFonts();
    const { result, rerender } = renderHook((props: Props) => useTextMeasurer(props.fontId, props.sample, { fonts }), {
      initialProps: { fontId: 'inter', sample: 'Revenue' } as Props,
    });
    await settleAll(pending);
    const before = result.current;
    rerender({ fontId: 'inter', sample: 'Revenue and more' });
    expect(result.current).toBe(before);
    expect(pending).toHaveLength(0);
  });

  it('ignores a load that finishes after the font changed', async () => {
    const { fonts, pending } = fakeFonts();
    const { result, rerender } = renderHook((props: Props) => useTextMeasurer(props.fontId, props.sample, { fonts }), {
      initialProps: { fontId: 'inter', sample: 'Revenue' } as Props,
    });
    const inter = pending.splice(0);
    rerender({ fontId: 'lora', sample: 'Revenue' });
    await settleAll(pending, 'reject');
    const before = result.current;
    await act(async () => {
      for (const item of inter) item.resolve();
      await Promise.resolve();
    });
    expect(result.current).toBe(before);
  });
  describe('tabular numbers', () => {
    const stat = measureStyle('stat-number', 'inter', {}, { slack: 1 });

    it('reads the tabular widths once the faces are loaded and measures numbers with them', () => {
      stubCanvas();
      const { fonts } = fakeFonts(['*']);
      const glyphWidths = vi.fn((probes: readonly GlyphProbe[]) => probes.map((probe) => (/\d/.test(probe.text) ? 80 : 50)));
      const { result, rerender } = renderHook(() => useTextMeasurer('inter', '1,200', { fonts, glyphWidths }));
      expect(result.current.id).toBe('canvas');
      expect(glyphWidths).toHaveBeenCalledTimes(1);
      expect(glyphWidths.mock.calls[0]?.[0].every((probe) => probe.weight === 750)).toBe(true);
      // The tabular glyphs read from the page: 4 digits × 0.8 em and ',' × 0.5 em at 150 px (the canvas would give 50).
      expect(result.current.lineWidth('1,200', stat)).toBe(4 * 0.8 * 150 + 0.5 * 150);
      rerender();
      expect(glyphWidths).toHaveBeenCalledTimes(1);
    });

    it('reads the page only once the load settles, once per font, never while rendering', async () => {
      stubCanvas();
      const { fonts, pending } = fakeFonts();
      let isRendering = false;
      const readWhileRendering: boolean[] = [];
      const glyphWidths = vi.fn(() => {
        readWhileRendering.push(isRendering);
        return null;
      });
      const { result, rerender } = renderHook(
        (props: Props) => {
          isRendering = true;
          const measurer = useTextMeasurer(props.fontId, props.sample, { fonts, glyphWidths });
          isRendering = false;
          return measurer;
        },
        { initialProps: { fontId: 'inter', sample: '1' } as Props },
      );
      rerender({ fontId: 'inter', sample: '1' });
      expect(result.current).toBe(estimateMeasurer);
      expect(glyphWidths).not.toHaveBeenCalled();
      await settleAll(pending);
      expect(result.current.id).toBe('canvas');
      expect(glyphWidths).toHaveBeenCalledTimes(1);
      rerender({ fontId: 'inter', sample: '1' });
      expect(glyphWidths).toHaveBeenCalledTimes(1);
      rerender({ fontId: 'lora', sample: '1' });
      expect(glyphWidths).toHaveBeenCalledTimes(1);
      await settleAll(pending);
      expect(glyphWidths).toHaveBeenCalledTimes(2);
      expect(readWhileRendering).toEqual([false, false]);
    });

    it('reads again for another font', () => {
      stubCanvas();
      const { fonts } = fakeFonts(['*']);
      const glyphWidths = vi.fn(() => null);
      const { result, rerender } = renderHook((props: Props) => useTextMeasurer(props.fontId, props.sample, { fonts, glyphWidths }), {
        initialProps: { fontId: 'inter', sample: '1' } as Props,
      });
      const inter = result.current;
      rerender({ fontId: 'lora', sample: '1' });
      expect(glyphWidths).toHaveBeenCalledTimes(2);
      expect(result.current).not.toBe(inter);
    });

    it('keeps the widest-digit rule where the page has no layout (jsdom)', () => {
      stubCanvas();
      const { fonts } = fakeFonts(['*']);
      const { result } = renderHook(() => useTextMeasurer('inter', '1,200', { fonts }));
      expect(result.current.lineWidth('1,200', stat)).toBe(50);
    });
  });
});
