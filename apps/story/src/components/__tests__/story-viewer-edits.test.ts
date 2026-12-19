// @vitest-environment jsdom
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { StoryViewer } from '../StoryViewer';
import { frameAreaStory } from '../frame-area-demos';

const PROJECT = frameAreaStory('fa-launch-review');
const FRAMES = { origins: new Map() };
const EDIT_KEY = 'frame-areas/fa-launch-review';
const STORAGE_KEY = `visual-story:text-edits:v1:${EDIT_KEY}`;
const NAME_FIELD = 'elements/#audience/with/name';
const LONG = 'Audience and partners';

let answer: unknown;

beforeAll(async () => {
  answer = JSON.parse(await readFile(path.join(process.cwd(), 'frame-areas', 'fa-launch-review.answer.json'), 'utf8'));
});

const px = (font: string) => Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 0);

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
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
  localStorage.clear();
});

const save = (from: string, to: string) => localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, edits: { [NAME_FIELD]: { from, to } } }));
const mount = (props: { editKey?: string } = { editKey: EDIT_KEY }) => render(createElement(StoryViewer, { project: PROJECT, frames: FRAMES, layoutAnswer: answer, ...props }));
const firstStage = () => screen.getAllByTestId('stage')[0] as HTMLElement;
const words = (id: string) => firstStage().querySelector(`article[data-element-id="${id}"]`)?.textContent;
const railItems = () => screen.getAllByRole('listitem').filter((item) => item.tagName === 'BUTTON');
const pickSecond = () => fireEvent.click(railItems()[1] as HTMLElement);
const button = (name: string) => screen.getByRole('button', { name });

describe('the viewer draws local text edits (TM P7.3)', () => {
  it('draws a saved edit in the measured layout, and not in the stored one', async () => {
    save('Audience', LONG);
    mount();
    expect(await screen.findByText(/^1 local text edit: /)).toBeTruthy();
    expect(screen.getByTestId('layout-edits').textContent).toBe("1 local text edit: only in Measured here; the story's files are unchanged");
    pickSecond();
    expect(words('audience--name')).toBe(LONG);
    fireEvent.click(button('Stored'));
    expect(words('audience--name')).toBe('Audience');
    expect(screen.getByTestId('layout-edits')).toBeTruthy();
    fireEvent.click(button('Measured here'));
    expect(words('audience--name')).toBe(LONG);
  });

  it('does not apply a stale edit', async () => {
    save('Readers', LONG);
    mount();
    await screen.findByText(/^Measured here in Inter:/);
    expect(screen.getByTestId('layout-status').textContent).toMatch(/^Measured here/);
    pickSecond();
    expect(words('audience--name')).toBe('Audience');
    expect(screen.queryByTestId('layout-edits')).toBeNull();
  });

  it('draws what a viewer without the key draws when nothing is saved', () => {
    const view = mount();
    pickSecond();
    const withKey = firstStage().innerHTML;
    view.unmount();
    mount({});
    pickSecond();
    expect(screen.queryByTestId('layout-edits')).toBeNull();
    expect(firstStage().innerHTML).toBe(withKey);
  });

  it('does not apply a saved entry without an edit key', () => {
    save('Audience', LONG);
    mount({});
    pickSecond();
    expect(words('audience--name')).toBe('Audience');
    expect(screen.queryByTestId('layout-edits')).toBeNull();
  });

  it('never sends an edit anywhere', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    save('Audience', LONG);
    mount();
    await screen.findByTestId('layout-edits');
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe('editing in the inspector (TM P7.4)', () => {
  const nameField = () => document.querySelector<HTMLTextAreaElement>(`[data-field="${NAME_FIELD}"]`) as HTMLTextAreaElement;
  const stored = () => JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as { edits: Record<string, { from: string; to: string }> } | null;

  /** Mounts, waits for the measured layout, picks the second key frame, and fakes `setTimeout` only from then on. */
  async function ready(props: { editKey?: string } = { editKey: EDIT_KEY }) {
    const view = mount(props);
    await screen.findByText(/^Measured here in Inter:/);
    pickSecond();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    return view;
  }
  const type = (text: string) => {
    fireEvent.change(nameField(), { target: { value: text } });
    act(() => vi.advanceTimersByTime(200));
  };

  afterEach(() => vi.useRealTimers());

  it('lays the story out with an edit typed in the inspector, and keeps it in the browser', async () => {
    await ready();
    expect(screen.getByTestId('text-edits')).toBeTruthy();
    expect(nameField().value).toBe('Audience');
    type(LONG);
    expect(words('audience--name')).toBe(LONG);
    expect(stored()?.edits[NAME_FIELD]).toEqual({ from: 'Audience', to: LONG });
    expect(screen.getByTestId('layout-edits').textContent).toMatch(/^1 local text edit: /);
    expect(screen.getByTestId('edit-timing').textContent).toMatch(/^Last edit: laid out in /);
  });

  it('sets a field back to the stored words', async () => {
    await ready();
    type(LONG);
    fireEvent.click(screen.getByRole('button', { name: 'Stored words' }));
    expect(words('audience--name')).toBe('Audience');
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('reads the saved edit in a viewer mounted later', async () => {
    const first = await ready();
    type(LONG);
    first.unmount();
    vi.useRealTimers();
    mount();
    await screen.findByText(/^1 local text edit: /);
    pickSecond();
    expect(words('audience--name')).toBe(LONG);
  });

  it('keeps an edit typed just before switching story', async () => {
    const view = await ready();
    fireEvent.change(nameField(), { target: { value: LONG } });
    view.rerender(createElement(StoryViewer, { key: 'another', project: PROJECT, frames: FRAMES, layoutAnswer: answer, editKey: 'frame-areas/another' }));
    expect(stored()?.edits[NAME_FIELD]).toEqual({ from: 'Audience', to: LONG });
    expect(screen.queryByTestId('layout-edits')).toBeNull();
  });

  it('has no Texts part without an edit key', async () => {
    mount({});
    await screen.findByText(/^Measured here in Inter:/);
    expect(screen.queryByTestId('text-edits')).toBeNull();
  });

  it('checks the text fit by itself after an edit', async () => {
    await ready();
    expect(screen.queryByText(/^Measured here: \d+ texts?/)).toBeNull();
    type(LONG);
    vi.useRealTimers();
    // jsdom has no layout: no text is drawn with a size.
    expect(await screen.findByText(/^Measured here: 0 texts/)).toBeTruthy();
  });
});
