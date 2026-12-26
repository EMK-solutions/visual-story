// @vitest-environment jsdom
import type { Project } from '@visual-flow/story-core';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AllFrames } from '../AllFrames';
import type { BoardStates } from '../frame-states';
import { plainEntries, type BandEntry } from '../review-scenes';
import { sheetOfVersion, storyboardView } from '../storyboard-view';
import { PARCEL_ANSWER, PARCEL_PROJECT } from './parcel-versions';

const PROJECT = PARCEL_PROJECT as Project;
const VIEW = storyboardView(PROJECT, sheetOfVersion(PROJECT, PARCEL_ANSWER));
const [first, second, , fourth] = VIEW.scenes.flatMap((scene) => scene.frames).map((frame) => `Frame ${frame.label} ${frame.title}`);
const STATES: BoardStates = {
  frames: new Map([
    ['p1', { isApproved: true, notes: 0 }],
    ['p2', { isApproved: false, notes: 1 }],
  ]),
  sceneNotes: new Map(),
};
const onOpen = vi.fn();

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('AllFrames', () => {
  it('shows the four frames under their scenes, with their states, and opens a clicked one', async () => {
    const user = userEvent.setup();
    render(createElement(AllFrames, { project: PROJECT, entries: plainEntries(VIEW), states: STATES, frameId: 'p2', onOpen, onPlace: vi.fn() }));
    expect(screen.getByRole('region', { name: 'All key frames' })).toBeDefined();
    expect(screen.getAllByRole('heading').map((heading) => heading.textContent)).toEqual(['Scene 1 · In the warehouse', 'Scene 2 · On the road']);
    expect(screen.getAllByRole('button')).toHaveLength(4);
    expect(screen.getByRole('button', { name: `${first}, approved` })).toBeDefined();
    expect(screen.getByRole('button', { name: `${second}, 1 note` }).getAttribute('aria-current')).toBe('true');
    await user.click(screen.getByRole('button', { name: fourth ?? '' }));
    expect(onOpen).toHaveBeenCalledWith('p4');
  });

  it('shows a place for a scene without key frames, and what changed in the others', async () => {
    const onPlace = vi.fn();
    const [one, ...rest] = plainEntries(VIEW);
    const entries: BandEntry[] = [...(one?.kind === 'scene' ? [{ ...one, mark: 'script-changed' as const }] : []), { kind: 'place', place: { sceneId: 'scene-x', title: 'Untitled scene', first: '' } }, ...rest];
    render(createElement(AllFrames, { project: PROJECT, entries, states: STATES, frameId: 'p2', onOpen, onPlace }));
    expect(screen.getAllByRole('heading').map((heading) => heading.textContent)).toEqual(['Scene 1 · In the warehouse', 'Untitled scene', 'Scene 2 · On the road']);
    expect(screen.getByText('Script changed')).toBeDefined();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Untitled scene, no words yet' }));
    expect(onPlace).toHaveBeenCalledWith('scene-x');
  });
});
