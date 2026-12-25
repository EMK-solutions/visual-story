import { act, fireEvent, screen, within } from '@testing-library/react';
import { createElement, useMemo, useState } from 'react';
import { expect, vi } from 'vitest';
import type { Project } from '@visual-flow/story-core';
import type { StoryboardApproval, StoryboardNote } from '@/lib/storyboard-doc';
import { withNote, writeNote } from '@/lib/storyboard-notes';
import type { LoadedBoard } from '../loaded-board';
import { ReviewBoard } from '../ReviewBoard';
import type { ReviewActions } from '../review-actions';
import { reviewStops } from '../review-time';
import { sheetOfVersion, storyboardView } from '../storyboard-view';
import { resetReviewChoices } from '../use-review-choices';
import { TopBarMenu } from '../TopBarMenu';
import { PARCEL_ANSWER, PARCEL_PROJECT, updateVersion } from './parcel-versions';
import { STEPS_ANSWER, STEPS_PROJECT, STEPS_SHEET } from './steps-parts';

/** The board of step 4 with a menu beside it, and what its tests ask of the page. */

const PROJECT = PARCEL_PROJECT as Project;
const SHEET = sheetOfVersion(PROJECT, PARCEL_ANSWER);
/** An update version, so that there are notes of a last update to leave out. */
export const BOARD: LoadedBoard = { version: updateVersion(), kind: 'storyboard', project: PROJECT, answer: PARCEL_ANSWER, sheet: SHEET, view: storyboardView(PROJECT, SHEET) };
/** Its second frame, `k2`, has an area with cards that hold texts. */
export const STEPS_BOARD: LoadedBoard = { version: updateVersion(), kind: 'storyboard', project: STEPS_PROJECT, answer: STEPS_ANSWER, sheet: STEPS_SHEET, view: storyboardView(STEPS_PROJECT, STEPS_SHEET) };
export const STOPS = reviewStops(PROJECT);
const NOTES = withNote([], 'v2', { scope: 'frame', target: 'p2' }, 'Bigger parcel', new Date('2026-12-19T10:00:00.000Z'));

export function Harness({ board = BOARD, isViewOnly = false, initialNotes = NOTES, approvals = [] }: { board?: LoadedBoard; isViewOnly?: boolean; initialNotes?: StoryboardNote[]; approvals?: StoryboardApproval[] }) {
  const [notes, setNotes] = useState<StoryboardNote[]>(initialNotes);
  const [fixed] = useState<Omit<ReviewActions, 'notes'>>(() => ({
    approvals,
    setNote: vi.fn(),
    writeNote: (note) => setNotes((list) => writeNote(list, note, new Date('2026-12-19T10:00:00.000Z'))),
    removeNote: vi.fn(),
    setApproved: vi.fn(),
    run: { state: { kind: 'idle' }, kept: 0, start: vi.fn(), startScenes: vi.fn(), update: vi.fn(), clear: vi.fn() },
    restore: vi.fn(),
    deleteAll: vi.fn(),
  }));
  const actions = useMemo(() => ({ ...fixed, notes }), [fixed, notes]);
  return createElement(
    'div',
    null,
    createElement(TopBarMenu, { label: 'Versions', children: () => 'All versions' }),
    createElement('input', { 'aria-label': 'Storyboard name' }),
    createElement(ReviewBoard, { board, actions: isViewOnly ? undefined : actions }),
  );
}

export const pass = (seconds: number) => act(() => void vi.advanceTimersByTime(seconds * 1000));
export const click = (name: string | RegExp, within_ = screen) => fireEvent.click(within_.getByRole('button', { name }));
export const key = (target: Element | Window, name: string) => fireEvent.keyDown(target, { key: name });
export const title = () => screen.getByRole('heading', { level: 2 }).textContent ?? '';
export const band = () => screen.getByRole('navigation', { name: 'Frames' });
export const tile = (label: string) => within(band()).getByRole('button', { name: new RegExp(`^Frame ${label.replace('.', '\\.')} `) });
export const current = () => within(band()).getAllByRole('button').find((one) => one.getAttribute('aria-current') === 'true')?.getAttribute('aria-label') ?? '';
export const frameNote = () => screen.queryByRole<HTMLTextAreaElement>('textbox', { name: /^Note on frame / });
export const clock = () => screen.getByTestId('time').textContent;

/** Title, band and panel all show the frame with this label. */
export function expectFrame(label: string): void {
  expect(title().startsWith(`${label} `)).toBe(true);
  expect(current().startsWith(`Frame ${label} `)).toBe(true);
  expect(frameNote()?.labels?.[0]?.textContent ?? frameNote()?.getAttribute('aria-label')).toContain(label);
}

/** For `beforeEach`: the clock of the player, the controls as after a reload, and no real sizes. */
export function stubPage(): void {
  resetReviewChoices();
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
}
