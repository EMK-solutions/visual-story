// @vitest-environment jsdom
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Profiler, createElement } from 'react';
import type { Project } from '@visual-flow/story-core';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { StoryViewer } from '../StoryViewer';
import { frameAreaStory } from '../frame-area-demos';

/** What rendered, in order: a stage of the rail or the main one (with the project it drew), the inspector's details, or a commit. */
type Entry = { kind: 'rail' | 'main'; project: Project } | { kind: 'details' } | { kind: 'commit' };
const log = vi.hoisted(() => ({ entries: [] as Array<unknown> }));

vi.mock('../Stage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../Stage')>();
  const { createElement: create } = await import('react');
  function CountedStage(props: Parameters<typeof actual.Stage>[0]) {
    log.entries.push({ kind: props.onSelect === undefined ? 'rail' : 'main', project: props.project });
    return create(actual.Stage, props);
  }
  return { ...actual, Stage: CountedStage };
});

// The inspector's details (everything but the font picker, the texts and the text fit) call `frameLayout` once per render.
vi.mock('@/lib/frame-layout', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/frame-layout')>();
  return {
    ...actual,
    frameLayout: (...args: Parameters<typeof actual.frameLayout>) => {
      log.entries.push({ kind: 'details' });
      return actual.frameLayout(...args);
    },
  };
});

const PROJECT = frameAreaStory('fa-launch-review');
const FRAMES = { origins: new Map() };
const EDIT_KEY = 'frame-areas/fa-launch-review';
const NAME_FIELD = 'elements/#audience/with/name';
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
  vi.useRealTimers();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, 'fonts');
  localStorage.clear();
  log.entries = [];
});

const entries = () => log.entries as Entry[];
const onCommit = () => log.entries.push({ kind: 'commit' });

/** Mounts with a profiler that logs each commit, waits for the measured layout and picks the second key frame. */
async function ready() {
  render(createElement(Profiler, { id: 'viewer', onRender: onCommit }, createElement(StoryViewer, { project: PROJECT, frames: FRAMES, layoutAnswer: answer, editKey: EDIT_KEY })));
  await screen.findByText(/^Measured here in Inter:/);
  const rail = screen.getAllByRole('listitem').filter((item) => item.tagName === 'BUTTON');
  fireEvent.click(rail[1] as HTMLElement);
  return rail.length;
}

/** Types a longer name into the inspector and applies it (the debounce on fake timers); the log starts at the edit. */
function edit() {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const field = document.querySelector<HTMLTextAreaElement>(`[data-field="${NAME_FIELD}"]`) as HTMLTextAreaElement;
  fireEvent.change(field, { target: { value: 'Audience and partners' } });
  log.entries = [];
  act(() => vi.advanceTimersByTime(200));
  vi.useRealTimers();
}

describe('what an edit redraws (TM P7.fix)', () => {
  it('draws the rail stills after the edit, not in its commit', async () => {
    const stills = await ready();
    edit();
    const all = entries();
    const firstMain = all.findIndex((entry) => entry.kind === 'main');
    expect(firstMain).toBeGreaterThanOrEqual(0);
    const commitAfter = all.findIndex((entry, index) => index > firstMain && entry.kind === 'commit');
    const commitBefore = all.slice(0, firstMain).map((entry) => entry.kind).lastIndexOf('commit');
    const editCommit = all.slice(commitBefore + 1, commitAfter);
    expect(editCommit.filter((entry) => entry.kind === 'rail')).toEqual([]);
    const edited = (all[firstMain] as { project: Project }).project;
    const railAfter = all.filter((entry): entry is { kind: 'rail'; project: Project } => entry.kind === 'rail');
    expect(railAfter).toHaveLength(stills);
    expect(railAfter.every((entry) => entry.project === edited)).toBe(true);
  });

  it('draws the inspector details once per edit, not again for the text fit check', async () => {
    await ready();
    edit();
    // jsdom has no layout: the check finds no drawn text.
    expect(await screen.findByText(/^Measured here: 0 texts/)).toBeTruthy();
    expect(entries().filter((entry) => entry.kind === 'details')).toHaveLength(1);
  });
});
