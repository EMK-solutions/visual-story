// @vitest-environment jsdom
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ESTIMATE_MEASURING } from '@visual-flow/story-core';
import type { Project } from '@visual-flow/story-core';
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
