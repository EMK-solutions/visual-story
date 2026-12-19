// @vitest-environment jsdom
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ESTIMATE_MEASURING } from '@visual-flow/story-core';
import type { FontId, Project } from '@visual-flow/story-core';
import { CANVAS_MEASURER_ID } from '@/lib/measure/canvas-measurer';
import { frameAreaStory } from '../frame-area-demos';
import { useLayoutChoice } from '../use-layout-choice';

const PROJECT = frameAreaStory('fa-launch-review');

let answer: unknown;

beforeAll(async () => {
  answer = JSON.parse(await readFile(path.join(process.cwd(), 'frame-areas', 'fa-launch-review.answer.json'), 'utf8'));
});

const px = (font: string) => Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 0);

beforeEach(() => {
  // Every face loaded; a canvas whose characters are half the font size wide.
  Object.defineProperty(document, 'fonts', { configurable: true, value: { check: () => true, load: () => Promise.resolve([]) } });
  const context = {
    font: '',
    measureText(text: string) {
      return { width: text.length * px(this.font) * 0.5 };
    },
  };
  vi.stubGlobal('OffscreenCanvas', class { getContext() { return context; } });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, 'fonts');
});

const choose = (project: Project, layoutAnswer: unknown) =>
  renderHook((props: { project: Project; answer: unknown }) => useLayoutChoice(props.project, props.answer, 'inter'), { initialProps: { project, answer: layoutAnswer } });

describe('useLayoutChoice: the measuring of the shown layout', () => {
  it('is the estimate without an answer', () => {
    const { result } = choose(PROJECT, undefined);
    expect(result.current.measuring).toBe(ESTIMATE_MEASURING);
  });

  it('is the measured layout’s canvas measurer and font once it is ready and chosen', () => {
    const { result } = choose(PROJECT, answer);
    expect(result.current.shown).toBe('measured');
    const { measured, measuring } = result.current;
    expect(measured.status).toBe('ready');
    expect(measuring.measurer.id).toBe(CANVAS_MEASURER_ID);
    expect(measured.status === 'ready' && measuring.measurer).toBe(measured.status === 'ready' ? measured.measurer : null);
    expect(measuring.font).toBe('inter');
  });

  it('is the estimate when the stored layout is chosen', () => {
    const { result } = choose(PROJECT, answer);
    act(() => result.current.setChoice('stored'));
    expect(result.current.shown).toBe('stored');
    expect(result.current.measuring).toBe(ESTIMATE_MEASURING);
  });

  it('keeps the same object over a rerender with the same props', () => {
    const { result, rerender } = choose(PROJECT, answer);
    const first = result.current.measuring;
    rerender({ project: PROJECT, answer });
    expect(result.current.measuring).toBe(first);
  });
});

describe('while new letters load (TM P7.3)', () => {
  const waiting: Array<() => void> = [];
  let isCyrillicLoaded = false;
  let isLoraLoaded = false;

  /** A font set where any Cyrillic letter, and every Lora face, load only after `release()`. */
  function stubLoadingFonts() {
    waiting.length = 0;
    isCyrillicLoaded = false;
    isLoraLoaded = false;
    const fonts = {
      check: (font: string, text = '') => (font.includes('Lora') ? isLoraLoaded : isCyrillicLoaded || !/[Ѐ-ӿ]/.test(text)),
      load: () => new Promise<unknown>((resolve) => waiting.push(() => resolve([]))),
    };
    Object.defineProperty(document, 'fonts', { configurable: true, value: fonts });
  }
  const release = async () =>
    act(async () => {
      isCyrillicLoaded = true;
      isLoraLoaded = true;
      waiting.splice(0).forEach((resolve) => resolve());
    });

  /** The answer with the title's words changed. */
  function retitled(text: string): unknown {
    const copy = structuredClone(answer) as { elements: Array<{ id: string; content: { text: string } }> };
    const title = copy.elements.find((element) => element.id === 'title');
    if (!title) throw new Error('no title');
    title.content.text = text;
    return copy;
  }

  const choosing = (font: FontId) =>
    renderHook((props: { answer: unknown; font: FontId }) => useLayoutChoice(PROJECT, props.answer, props.font), { initialProps: { answer, font } });

  it('keeps the earlier ready layout drawn while the new letters load, then draws the new layout', async () => {
    stubLoadingFonts();
    const { result, rerender } = choosing('inter');
    const before = result.current.measured;
    expect(before.status).toBe('ready');
    expect(result.current.isRefreshing).toBe(false);

    rerender({ answer: retitled('Запуск'), font: 'inter' });
    expect(result.current.measured).toBe(before);
    expect(result.current.isRefreshing).toBe(true);
    expect(result.current.base).toBe(before.status === 'ready' ? before.project : null);
    expect(result.current.shown).toBe('measured');

    await release();
    const after = result.current.measured;
    expect(after).not.toBe(before);
    expect(after.status).toBe('ready');
    expect(result.current.isRefreshing).toBe(false);
    expect(JSON.stringify(result.current.base)).toContain('Запуск');
  });

  it('draws the stored layout when the font changes and its faces load', () => {
    stubLoadingFonts();
    const { result, rerender } = choosing('inter');
    expect(result.current.measured.status).toBe('ready');
    rerender({ answer, font: 'lora' });
    expect(result.current.measured.status).toBe('waiting');
    expect(result.current.base).toBe(PROJECT);
    expect(result.current.isRefreshing).toBe(false);
  });
});
