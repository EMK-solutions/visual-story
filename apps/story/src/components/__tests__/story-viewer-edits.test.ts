// @vitest-environment jsdom
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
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

  it('does not apply a stale edit', () => {
    save('Readers', LONG);
    mount();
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
