// @vitest-environment jsdom
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FontId, Project } from '@visual-flow/story-core';
import { frameAreaStory } from '@/components/frame-area-demos';
import type { FontSet } from '../font-loading';
import { layoutSourceOf } from '../measured-layout';
import type { LayoutSource, MeasuredLayout } from '../measured-layout';
import { useMeasuredProject } from '../use-measured-project';

interface Pending {
  resolve(): void;
}

function fakeFonts(loaded: string[] = []) {
  const set = new Set(loaded);
  const pending: Pending[] = [];
  const fonts: FontSet = {
    check: vi.fn((font: string) => set.has(font) || set.has('*')),
    load: vi.fn(
      (font: string) =>
        new Promise<unknown>((resolve) => {
          pending.push({
            resolve: () => {
              set.add(font);
              resolve(undefined);
            },
          });
        }),
    ),
  };
  return { fonts, pending };
}

const px = (font: string) => Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 0);

let stored: Project;
let source: LayoutSource;

beforeAll(async () => {
  stored = frameAreaStory('fa-launch-review');
  const answer: unknown = JSON.parse(await readFile(path.join(process.cwd(), 'frame-areas', 'fa-launch-review.answer.json'), 'utf8'));
  const found = layoutSourceOf(stored, answer);
  if (found === null) throw new Error('no source');
  source = found;
});

beforeEach(() => {
  const context = {
    font: '',
    measureText(text: string) {
      return { width: text.length * px(this.font) * 0.5 };
    },
  };
  vi.stubGlobal('OffscreenCanvas', class { getContext() { return context; } });
});

afterEach(() => vi.unstubAllGlobals());

interface Props {
  font: FontId;
}

describe('useMeasuredProject', () => {
  it('is none without a source and never checks or loads a font', () => {
    const { fonts } = fakeFonts(['*']);
    const { result } = renderHook(() => useMeasuredProject(stored, null, 'inter', { fonts }));
    expect(result.current).toEqual({ status: 'none' });
    expect(fonts.check).not.toHaveBeenCalled();
    expect(fonts.load).not.toHaveBeenCalled();
  });

  it('waits on the first render, then lays out once', () => {
    const { fonts } = fakeFonts(['*']);
    const seen: MeasuredLayout[] = [];
    const { result, rerender } = renderHook(() => {
      const layout = useMeasuredProject(stored, source, 'inter', { fonts });
      seen.push(layout);
      return layout;
    });
    expect(seen[0]?.status).toBe('waiting');
    expect(result.current.status).toBe('ready');
    expect(result.current.status === 'ready' && result.current.project).toBeTruthy();
    const ready = result.current;
    rerender();
    expect(result.current).toBe(ready);
  });

  it('waits while the faces load, then lays out', async () => {
    const { fonts, pending } = fakeFonts();
    const { result } = renderHook(() => useMeasuredProject(stored, source, 'inter', { fonts }));
    expect(result.current).toEqual({ status: 'waiting', font: 'inter' });
    expect(pending.length).toBeGreaterThan(0);
    await act(async () => {
      for (const item of pending.splice(0)) item.resolve();
      await Promise.resolve();
    });
    expect(result.current.status).toBe('ready');
  });

  it('lays out again in another font', () => {
    const { fonts } = fakeFonts(['*']);
    const { result, rerender } = renderHook((props: Props) => useMeasuredProject(stored, source, props.font, { fonts }), {
      initialProps: { font: 'inter' } as Props,
    });
    const inter = result.current;
    rerender({ font: 'lora' });
    expect(result.current.status).toBe('ready');
    expect(result.current.status === 'ready' && result.current.project.theme?.font).toBe('lora');
    expect(result.current).not.toBe(inter);
  });
});
