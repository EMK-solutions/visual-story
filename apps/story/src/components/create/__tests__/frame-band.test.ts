// @vitest-environment jsdom
import type { Project } from '@visual-flow/story-core';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FrameBand, type FrameBandProps } from '../FrameBand';
import type { BoardStates } from '../frame-states';
import { plainEntries, type BandEntry } from '../review-scenes';
import type { ReviewLayout } from '../review-view';
import { sheetOfVersion, storyboardView } from '../storyboard-view';
import { PARCEL_ANSWER, PARCEL_PROJECT } from './parcel-versions';

const PROJECT = PARCEL_PROJECT as Project;
const VIEW = storyboardView(PROJECT, sheetOfVersion(PROJECT, PARCEL_ANSWER));
const [first, second, third] = VIEW.scenes.flatMap((scene) => scene.frames).map((frame) => `Frame ${frame.label} ${frame.title}`);
const STATES: BoardStates = {
  frames: new Map([
    ['p1', { isApproved: true, notes: 0 }],
    ['p2', { isApproved: false, notes: 2 }],
    ['p3', { isApproved: false, notes: 0 }],
    ['p4', { isApproved: false, notes: 0 }],
  ]),
  sceneNotes: new Map([[VIEW.scenes[0]?.sceneId ?? '', 1]]),
};

const onOpen = vi.fn();
const onLayout = vi.fn();
const onPlace = vi.fn();
const ENTRIES = plainEntries(VIEW);
const onScene = vi.fn();
const band = (frameId: string, layout: ReviewLayout = 'one', over: Partial<FrameBandProps> = {}) =>
  createElement(FrameBand, { project: PROJECT, view: VIEW, entries: ENTRIES, states: STATES, frameId, placeId: null, selectedSceneId: null, layout, onLayout, onOpen, onPlace, onScene, ...over });

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

const button = (name: string | undefined) => screen.getByRole('button', { name: name ?? '' });
const tiles = () => screen.queryAllByRole('button', { name: /^Frame / });
const fold = (number: number) => screen.getByRole('button', { name: new RegExp(`^(Fold|Unfold) scene ${number}$`) });

describe('FrameBand', () => {
  it('says under a title what the script did to the scene, and shows a place for one without key frames', async () => {
    const [one, two] = ENTRIES as [Extract<BandEntry, { kind: 'scene' }>, Extract<BandEntry, { kind: 'scene' }>];
    const entries: BandEntry[] = [{ ...one, mark: 'script-changed' }, { kind: 'place', place: { sceneId: 'scene-x', title: 'Risks', first: 'Two risks remain.' } }, { ...two, mark: 'removed' }];
    const { rerender } = render(band('p2', 'one', { entries }));
    expect(within(screen.getByRole('region', { name: 'Scene 1 · In the warehouse' })).getByText('Script changed')).toBeDefined();
    expect(within(screen.getByRole('region', { name: 'Scene 2 · On the road' })).getByText('Removed from the script')).toBeDefined();
    const place = button('Scene Risks, no key frames yet');
    expect(place.hasAttribute('aria-current')).toBe(false);
    await userEvent.setup().click(place);
    expect(onPlace).toHaveBeenCalledWith('scene-x');
    rerender(band('p2', 'one', { entries, placeId: 'scene-x' }));
    expect(screen.getAllByRole('button', { current: true })).toEqual([place]);
  });

  it('unfolds the scene of the frame shown when a place closes, and gives that frame the focus', async () => {
    const entries: BandEntry[] = [...ENTRIES, { kind: 'place', place: { sceneId: 'scene-x', title: 'Risks', first: 'Two risks remain.' } }];
    const { rerender } = render(band('p2', 'one', { entries, placeId: 'scene-x' }));
    await userEvent.setup().click(fold(1));
    expect(tiles()).toHaveLength(2);
    (document.activeElement as HTMLElement).blur();
    rerender(band('p2', 'one', { entries }));
    expect(tiles()).toHaveLength(4);
    expect(document.activeElement).toBe(button(`${second}, 2 notes`));
  });

  it('lists the scenes with their tiles, named with their states, one of them current', () => {
    render(band('p2'));
    expect(within(screen.getByRole('region', { name: 'Scene 1 · In the warehouse' })).getAllByRole('listitem')).toHaveLength(2);
    expect(within(screen.getByRole('region', { name: 'Scene 2 · On the road' })).getAllByRole('listitem')).toHaveLength(2);
    expect(button(`${first}, approved`)).toBeDefined();
    expect(button(`${second}, 2 notes`).getAttribute('aria-current')).toBe('true');
    expect(tiles().filter((tile) => tile.hasAttribute('aria-current'))).toHaveLength(1);
    expect(button(third).hasAttribute('aria-current')).toBe(false);
  });

  it('names a change first, and counts the changes of a folded scene', async () => {
    const user = userEvent.setup();
    const states = { ...STATES, frames: new Map([...STATES.frames, ['p1', { isApproved: true, notes: 0, change: 'changed' as const }], ['p2', { isApproved: false, notes: 2, change: 'new' as const }]]) };
    render(band('p3', 'one', { states }));
    expect(button(`${first}, changed, approved`)).toBeDefined();
    expect(button(`${second}, new, 2 notes`)).toBeDefined();
    await user.click(fold(1));
    expect(screen.getByRole('region', { name: 'Scene 1 · In the warehouse' }).textContent).toContain('2 frames · 1 changed · 1 new · 1 approved · 3 notes');
  });

  it('folds a scene into its counts and unfolds it again', async () => {
    const user = userEvent.setup();
    render(band('p3'));
    expect(fold(1).getAttribute('aria-expanded')).toBe('true');
    await user.click(fold(1));
    expect(fold(1).getAttribute('aria-expanded')).toBe('false');
    expect(fold(1).getAttribute('aria-label')).toBe('Unfold scene 1');
    expect(screen.getByText('2 frames · 1 approved · 3 notes')).toBeDefined();
    expect(tiles()).toHaveLength(2);
    await user.click(fold(2));
    expect(screen.getByText('2 frames')).toBeDefined();
    await user.click(fold(1));
    expect(tiles()).toHaveLength(2);
  });

  it('marks the card of the scene of the frame shown, and counts an open scene too', () => {
    const { rerender } = render(band('p1'));
    const marked = () => screen.getAllByRole('region').map((card) => card.hasAttribute('data-current'));
    expect(marked()).toEqual([true, false]);
    expect(screen.getByText('2 frames · 1 approved · 3 notes')).toBeDefined();
    rerender(band('p3'));
    expect(marked()).toEqual([false, true]);
  });

  it('unfolds the scene of a new frame by itself and leaves the others folded', async () => {
    const user = userEvent.setup();
    const { rerender } = render(band('p3'));
    await user.click(fold(1));
    await user.click(fold(2));
    expect(tiles()).toHaveLength(0);
    rerender(band('p1'));
    expect(fold(1).getAttribute('aria-expanded')).toBe('true');
    expect(fold(2).getAttribute('aria-expanded')).toBe('false');
  });

  it('keeps the current scene folded until the frame changes', async () => {
    const user = userEvent.setup();
    const { rerender } = render(band('p1'));
    await user.click(fold(1));
    rerender(band('p1'));
    expect(fold(1).getAttribute('aria-expanded')).toBe('false');
    rerender(band('p2'));
    expect(fold(1).getAttribute('aria-expanded')).toBe('true');
  });

  it('unfolds the scene of the frame shown when All closes, not when it opens', async () => {
    const user = userEvent.setup();
    const { rerender } = render(band('p1'));
    await user.click(fold(1));
    await user.click(fold(2));
    rerender(band('p1', 'all'));
    expect(fold(1).getAttribute('aria-expanded')).toBe('false');
    rerender(band('p1', 'one'));
    expect(fold(1).getAttribute('aria-expanded')).toBe('true');
    expect(fold(2).getAttribute('aria-expanded')).toBe('false');
  });

  it('scrolls the list sideways as far as the current tile needs, when it runs sideways', () => {
    const place = (name: string, of: (element: HTMLElement) => number) =>
      vi.spyOn(HTMLElement.prototype, name as 'offsetLeft', 'get').mockImplementation(function (this: HTMLElement) {
        return of(this);
      });
    const order = [first, second, third];
    place('offsetWidth', () => 100);
    place('offsetLeft', (element) => 100 * order.findIndex((name) => name !== undefined && element.getAttribute('aria-label')?.startsWith(name)));
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(150);
    const { rerender } = render(band('p1'));
    const list = screen.getByRole('region', { name: 'Scene 1 · In the warehouse' }).parentElement as HTMLElement;
    rerender(band('p3'));
    expect(list.scrollLeft).toBe(152);
    rerender(band('p2'));
    expect(list.scrollLeft).toBe(98);
  });

  it('selects a scene by its title, which the fold button does not', async () => {
    const user = userEvent.setup();
    const { rerender } = render(band('p1'));
    const title = button('1 In the warehouse, 1 note');
    expect(title.getAttribute('aria-pressed')).toBe('false');
    await user.click(title);
    expect(onScene).toHaveBeenCalledWith(VIEW.scenes[0]?.sceneId);
    expect(fold(1).getAttribute('aria-expanded')).toBe('true');
    await user.click(fold(1));
    expect(fold(1).getAttribute('aria-expanded')).toBe('false');
    expect(onScene).toHaveBeenCalledTimes(1);
    rerender(band('p1', 'one', { selectedSceneId: VIEW.scenes[0]?.sceneId }));
    expect(title.getAttribute('aria-pressed')).toBe('true');
    expect(button('2 On the road').getAttribute('aria-pressed')).toBe('false');
  });

  it('has a title that is only text without a way to select', () => {
    render(band('p1', 'one', { onScene: undefined }));
    expect(screen.getByText('1 In the warehouse').closest('button')).toBeNull();
  });

  it('opens a clicked frame and asks for all frames', async () => {
    const user = userEvent.setup();
    render(band('p1'));
    await user.click(button(third));
    expect(onOpen).toHaveBeenCalledWith('p3');
    const views = within(screen.getByRole('group', { name: 'View' }));
    expect(views.getByRole('button', { name: 'One frame' }).getAttribute('aria-pressed')).toBe('true');
    await user.click(views.getByRole('button', { name: 'All' }));
    expect(onLayout).toHaveBeenCalledWith('all');
  });
});
