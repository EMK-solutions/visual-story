// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createElement, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Project } from '@visual-flow/story-core';
import type { StoryboardNote } from '@/lib/storyboard-doc';
import { withNote } from '@/lib/storyboard-notes';
import type { LoadedBoard } from '../loaded-board';
import { ReviewBoard } from '../ReviewBoard';
import type { ReviewActions } from '../review-actions';
import { reviewStops } from '../review-time';
import { sheetOfVersion, storyboardView } from '../storyboard-view';
import { PARCEL_ANSWER, PARCEL_PROJECT, PARCEL_SCENES, updateVersion } from './parcel-versions';

/** `wholeText` of every stage drawn, in order. */
const drawn = vi.hoisted(() => ({ whole: [] as boolean[] }));

vi.mock('../../Stage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../Stage')>();
  const { createElement: create } = await import('react');
  function CountedStage(props: Parameters<typeof actual.Stage>[0]) {
    drawn.whole.push(props.wholeText === true);
    return create(actual.Stage, props);
  }
  return { ...actual, Stage: CountedStage };
});

const PROJECT = PARCEL_PROJECT as Project;
const SHEET = sheetOfVersion(PROJECT, PARCEL_ANSWER);
/** An update version, so that there are notes of a last update to leave out. */
const BOARD: LoadedBoard = { version: updateVersion(), project: PROJECT, answer: PARCEL_ANSWER, sheet: SHEET, view: storyboardView(PROJECT, SHEET) };
const STOPS = reviewStops(PROJECT);
const [p1, p2, p3] = STOPS;
const NOTES = withNote([], 'v2', { scope: 'frame', target: 'p2' }, 'Bigger parcel', new Date('2026-12-19T10:00:00.000Z'));

function Harness() {
  const [notes] = useState<StoryboardNote[]>(NOTES);
  const [actions] = useState<ReviewActions>(() => ({
    notes,
    approvals: [],
    scenes: PARCEL_SCENES,
    setNote: vi.fn(),
    setApproved: vi.fn(),
    run: { state: { kind: 'idle' }, kept: 0, start: vi.fn(), update: vi.fn(), clear: vi.fn() },
    restore: vi.fn(),
  }));
  return createElement(ReviewBoard, { board: BOARD, actions });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  render(createElement(Harness));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const pass = (seconds: number) => act(() => void vi.advanceTimersByTime(seconds * 1000));
const click = (name: string | RegExp, within_ = screen) => fireEvent.click(within_.getByRole('button', { name }));
const key = (target: Element | Window, name: string) => fireEvent.keyDown(target, { key: name });
const title = () => screen.getByRole('heading', { level: 2 }).textContent ?? '';
const band = () => screen.getByRole('navigation', { name: 'Frames' });
const tile = (label: string) => within(band()).getByRole('button', { name: new RegExp(`^Frame ${label.replace('.', '\\.')} `) });
const current = () => within(band()).getAllByRole('button').find((one) => one.getAttribute('aria-current') === 'true')?.getAttribute('aria-label') ?? '';
const frameNote = () => screen.queryByRole<HTMLTextAreaElement>('textbox', { name: /^Note on frame / });
const clock = () => screen.getByText(/^\d:\d\d \/ \d:\d\d$/).textContent;

/** Title, band and panel all show the frame with this label. */
function expectFrame(label: string): void {
  expect(title().startsWith(`${label} `)).toBe(true);
  expect(current().startsWith(`Frame ${label} `)).toBe(true);
  expect(frameNote()?.labels?.[0]?.textContent ?? frameNote()?.getAttribute('aria-label')).toContain(label);
}

describe('ReviewBoard', () => {
  it('opens with the player on the first frame, without building blocks or the notes of the last update', () => {
    expectFrame('1.1');
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Building blocks' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Notes of this update' })).toBeNull();
  });

  it('shows the same frame everywhere from the band, a dot, the arrow buttons and the arrow keys', () => {
    fireEvent.click(tile('2.1'));
    expectFrame('2.1');
    click(/^Go to frame 1\.2 /);
    expectFrame('1.2');
    click('Next frame');
    expectFrame('2.1');
    click('Previous frame');
    expectFrame('1.2');
    key(window, 'ArrowRight');
    expectFrame('2.1');
    key(window, 'ArrowLeft');
    expectFrame('1.2');
  });

  it('lets the band follow while it plays and unfold a folded scene, with no text field', () => {
    click('Fold scene 2');
    click('Play');
    expect(screen.queryByRole('textbox')).toBeNull();
    pass((p3?.startSeconds ?? 0) - (p1?.stillSeconds ?? 0) + 0.2);
    expect(title().startsWith('2.1 ')).toBe(true);
    expect(current().startsWith('Frame 2.1 ')).toBe(true);
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('ends a pause in a move on the next frame, with its notes', () => {
    click('Play');
    pass(((p1?.endSeconds ?? 0) + (p2?.startSeconds ?? 0)) / 2);
    click('Pause');
    expect(title().startsWith('1.2 ')).toBe(true);
    pass(5);
    expectFrame('1.2');
    expect(frameNote()?.value).toBe('Bigger parcel');
  });

  it('types a space in a note without playing, and keeps the frame on an arrow in the tabs', () => {
    const box = screen.getByRole('textbox', { name: 'Note on the story' });
    expect(key(box, ' ')).toBe(true);
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy();
    key(screen.getByRole('tab', { name: 'Notes' }), 'ArrowLeft');
    expect(screen.getByRole('tab', { name: 'Blocks' }).getAttribute('aria-selected')).toBe('true');
    expect(title().startsWith('1.1 ')).toBe(true);
  });

  it('rests under All, where the keys do nothing and a click opens the frame', () => {
    click('Play');
    click('All');
    const grid = screen.getByRole('region', { name: 'All key frames' });
    expect(within(grid).getAllByRole('button')).toHaveLength(4);
    expect(screen.queryByRole('region', { name: 'Frame' })).toBeNull();
    pass(5);
    key(window, ' ');
    key(window, 'ArrowRight');
    pass(5);
    expect(current().startsWith('Frame 1.1 ')).toBe(true);
    fireEvent.click(within(grid).getByRole('button', { name: /^Frame 2\.1 / }));
    expectFrame('2.1');
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy();
  });

  it('focuses the tile of a frame opened from All by keyboard', () => {
    click('All');
    const pressed = within(screen.getByRole('region', { name: 'All key frames' })).getByRole('button', { name: /^Frame 2\.1 / });
    pressed.focus();
    fireEvent.click(pressed);
    expect(document.activeElement).toBe(tile('2.1'));
    // Between the two layouts the focus stays on the button pressed.
    click('All');
    const one = screen.getByRole('button', { name: 'One frame' });
    one.focus();
    fireEvent.click(one);
    expect(document.activeElement).toBe(one);
  });

  it('plays on Space on a tile, a dot and the arrow buttons', () => {
    for (const button of [tile('1.2'), screen.getByRole('button', { name: /^Go to frame 1\.2 / }), screen.getByRole('button', { name: 'Next frame' }), screen.getByRole('button', { name: 'Previous frame' })]) {
      expect(key(button, ' ')).toBe(false);
      expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy();
      key(button, ' ');
      expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy();
    }
  });

  it('opens Enlarge and closes it with Esc, keeping the time and the frame', () => {
    fireEvent.click(tile('2.1'));
    const time = clock();
    click(/Enlarge/);
    expect(screen.getByRole('dialog', { name: 'Frame, enlarged' })).toBeTruthy();
    key(window, 'Escape');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(clock()).toBe(time);
    expectFrame('2.1');
  });

  it('plays the move into the frame shown', () => {
    fireEvent.click(tile('2.1'));
    fireEvent.click(screen.getByRole('tab', { name: 'Motion' }));
    const time = clock();
    click('Play this move');
    expect(clock()).not.toBe(time);
    pass(5);
    expect(title().startsWith('2.1 ')).toBe(true);
    expect(clock()).toBe(time);
  });

  it("does not draw the band's stills again while the story plays", () => {
    click('Play');
    pass(0.1);
    drawn.whole.length = 0;
    // In steps, so that every one is drawn.
    for (let at = 0; at < (p2?.startSeconds ?? 0) + 0.2; at += 0.2) pass(0.2);
    expect(title().startsWith('1.2 ')).toBe(true);
    expect(drawn.whole.length).toBeGreaterThan(5);
    expect(drawn.whole.filter(Boolean)).toEqual([]);
  });
});
