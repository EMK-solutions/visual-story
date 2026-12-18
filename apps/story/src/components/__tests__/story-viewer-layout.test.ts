// @vitest-environment jsdom
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCanvasMeasurer } from '@/lib/measure/canvas-measurer';
import { assembleMeasured, layoutSourceOf } from '@/lib/measure/measured-layout';
import { StoryViewer } from '../StoryViewer';
import { frameAreaStory } from '../frame-area-demos';

const PROJECT = frameAreaStory('fa-launch-review');
const FRAMES = { origins: new Map() };
const NAME = 'audience--name';

let answer: unknown;

beforeAll(async () => {
  answer = JSON.parse(await readFile(path.join(process.cwd(), 'frame-areas', 'fa-launch-review.answer.json'), 'utf8'));
});

const px = (font: string) => Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 0);

/** `document.fonts`: every face loaded, or every face loading until `release()`. */
function stubFonts(isLoaded: boolean) {
  const waiting: Array<() => void> = [];
  let loaded = isLoaded;
  const fonts = {
    check: () => loaded,
    load: () =>
      new Promise<unknown>((resolve) => {
        waiting.push(() => resolve([]));
      }),
  };
  Object.defineProperty(document, 'fonts', { configurable: true, value: fonts });
  return {
    release() {
      loaded = true;
      waiting.splice(0).forEach((resolve) => resolve());
    },
  };
}

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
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

const group = () => screen.getByRole('group', { name: 'Layout' });
const status = () => screen.getByTestId('layout-status').textContent ?? '';
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });
const width = (id: string) => (screen.getAllByTestId('stage')[0]?.querySelector<HTMLElement>(`article[data-element-id="${id}"]`))?.style.width;
/** The key frames of the rail (the list of checks holds list items too). */
const railItems = () => screen.getAllByRole('listitem').filter((item) => item.tagName === 'BUTTON');
const pickFrame = (index: number) => fireEvent.click(railItems()[index] as HTMLElement);

/** The width of the name in the stored layout, on the second key frame. */
function storedWidth(): string | undefined {
  const view = render(createElement(StoryViewer, { project: PROJECT, frames: FRAMES }));
  pickFrame(1);
  const stored = width(NAME);
  view.unmount();
  return stored;
}

describe('the layout switch in the viewer', () => {
  it('is not there without an answer', () => {
    stubFonts(true);
    render(createElement(StoryViewer, { project: PROJECT, frames: FRAMES }));
    expect(screen.queryByRole('group', { name: 'Layout' })).toBeNull();
  });

  it('draws the measured layout by default, and the stored one on the same frame when chosen', () => {
    stubFonts(true);
    const stored = storedWidth();
    expect(stored).toBeDefined();
    render(createElement(StoryViewer, { project: PROJECT, frames: FRAMES, layoutAnswer: answer }));
    expect(button('Measured here').getAttribute('aria-pressed')).toBe('true');
    expect(group().dataset.shown).toBe('measured');
    expect(status()).toMatch(/^Measured here in Inter:/);
    pickFrame(1);
    const measured = width(NAME);
    expect(measured).not.toBe(stored);

    fireEvent.click(button('Stored'));
    expect(group().dataset.shown).toBe('stored');
    expect(width(NAME)).toBe(stored);
    expect(railItems()[1]?.getAttribute('aria-current')).toBe('true');

    fireEvent.click(button('Measured here'));
    expect(group().dataset.shown).toBe('measured');
    expect(width(NAME)).toBe(measured);
  });

  it('draws the stored layout until the faces are loaded', async () => {
    const fonts = stubFonts(false);
    render(createElement(StoryViewer, { project: PROJECT, frames: FRAMES, layoutAnswer: answer }));
    expect(group().dataset.shown).toBe('stored');
    expect(status()).toBe('Measuring in Inter…');
    await act(async () => fonts.release());
    expect(group().dataset.shown).toBe('measured');
  });

  it('keeps the stored layout when the answer does not assemble', () => {
    stubFonts(true);
    const stored = storedWidth();
    render(createElement(StoryViewer, { project: PROJECT, frames: FRAMES, layoutAnswer: {} }));
    expect(status()).toMatch(/^Not laid out here \(/);
    expect(button('Measured here').disabled).toBe(true);
    pickFrame(1);
    expect(width(NAME)).toBe(stored);
  });

  it('lays the story out again in the font of the picker', async () => {
    stubFonts(true);
    render(createElement(StoryViewer, { project: PROJECT, frames: FRAMES, layoutAnswer: answer }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Project font' }), { target: { value: 'lora' } });
    expect(await screen.findByText(/^Measured here in Lora:/)).toBeTruthy();
  });
});

describe('stats in the shown layout', () => {
  /** The type size of the first stat number on the main stage, on the first key frame that shows one. */
  function statSize(): string | undefined {
    for (let index = 0; index < railItems().length; index += 1) {
      pickFrame(index);
      const number = screen.getAllByTestId('stage')[0]?.querySelector<HTMLElement>('[data-text-kind="stat-number"]');
      if (number) return number.style.fontSize;
    }
    return undefined;
  }

  it('fits the numbers with the measurer of the measured layout, and with the estimate when stored', async () => {
    stubFonts(true);
    const quarterly = frameAreaStory('fa-quarterly-results');
    const quarterlyAnswer: unknown = JSON.parse(await readFile(path.join(process.cwd(), 'frame-areas', 'fa-quarterly-results.answer.json'), 'utf8'));
    render(createElement(StoryViewer, { project: quarterly, frames: FRAMES, layoutAnswer: quarterlyAnswer }));
    expect(group().dataset.shown).toBe('measured');
    const measured = statSize();
    expect(measured).toBeDefined();
    fireEvent.click(button('Stored'));
    expect(group().dataset.shown).toBe('stored');
    const stored = statSize();
    expect(stored).toBeDefined();
    expect(measured).not.toBe(stored);
  });

  it("fits them with the measured layout's measurer, not only in its boxes", async () => {
    stubFonts(true);
    const quarterly = frameAreaStory('fa-quarterly-results');
    const quarterlyAnswer: unknown = JSON.parse(await readFile(path.join(process.cwd(), 'frame-areas', 'fa-quarterly-results.answer.json'), 'utf8'));
    // The same measured project (jsdom has no layout: the hook's canvas measurer has no tabular table either), drawn by a viewer without an answer: its stage fits stats with the estimate.
    const source = layoutSourceOf(quarterly, quarterlyAnswer);
    const layout = source && assembleMeasured(source, quarterly, createCanvasMeasurer(), 'inter');
    if (layout?.status !== 'ready') throw new Error('the answer did not assemble');
    const view = render(createElement(StoryViewer, { project: layout.project, frames: FRAMES }));
    const onTheEstimate = statSize();
    view.unmount();
    render(createElement(StoryViewer, { project: quarterly, frames: FRAMES, layoutAnswer: quarterlyAnswer }));
    expect(group().dataset.shown).toBe('measured');
    const measured = statSize();
    expect(onTheEstimate).toBeDefined();
    expect(measured).toBeDefined();
    expect(measured).not.toBe(onTheEstimate);
  });
});

describe('the text fit in the inspector', () => {
  it('checks the drawn texts of the paused frame in the shown layout', async () => {
    stubFonts(true);
    render(createElement(StoryViewer, { project: PROJECT, frames: FRAMES, layoutAnswer: answer }));
    const fit = screen.getByTestId('text-fit');
    expect(fit.textContent).toContain('Text fit:');
    fireEvent.click(button('Check text fit'));
    // jsdom has no layout: no text is drawn with a size.
    expect(await screen.findByText(/^Measured here: 0 texts/)).toBeTruthy();
  });

  it('cannot check while the story plays', () => {
    stubFonts(true);
    render(createElement(StoryViewer, { project: PROJECT, frames: FRAMES, layoutAnswer: answer }));
    fireEvent.click(button('Play'));
    expect(button('Check text fit').disabled).toBe(true);
  });

  it('cannot check between key frames, and can again on one', () => {
    stubFonts(true);
    render(createElement(StoryViewer, { project: PROJECT, frames: FRAMES, layoutAnswer: answer }));
    expect(button('Check text fit').disabled).toBe(false);
    fireEvent.change(screen.getByRole('slider', { name: 'Time' }), { target: { value: '1.234' } });
    expect(button('Check text fit').disabled).toBe(true);
    pickFrame(1);
    expect(button('Check text fit').disabled).toBe(false);
  });

  it('lists only the stored layout when the measured one could not be made', () => {
    stubFonts(true);
    render(createElement(StoryViewer, { project: PROJECT, frames: FRAMES, layoutAnswer: {} }));
    const lines = screen.getAllByTestId('text-fit-summary').map((line) => line.textContent);
    expect(lines).toEqual(['Stored: not checked yet']);
  });
});
