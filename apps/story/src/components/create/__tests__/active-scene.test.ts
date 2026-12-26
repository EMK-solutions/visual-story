// @vitest-environment jsdom
import { cleanup, configure, render, screen, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoryboardScene, StoryboardVersion } from '@/lib/storyboard-doc';
import { StoryboardStudio } from '../StoryboardStudio';
import type { StudioStep } from '../studio-steps';
import { DOC_ID, fakeApi, jsonResponse, savedIn } from './fake-api';
import { HALL_SCENE, HALL_SCENES, SCENES_ANSWER, SCENES_PROJECT, parcelDoc, scenesVersion } from './parcel-versions';
import { openFrame, openTab } from './review-page';

/** Script and Review show the same scene. */

configure({ asyncUtilTimeout: 5_000 });

const PATH = `/api/storyboards/${DOC_ID}`;
const EXTRA: StoryboardScene = { id: 'scene-dddd4444', title: 'What it costs', shows: '', speech: 'It costs less.' };

function open(step: StudioStep, scenes = HALL_SCENES, over: Partial<StoryboardVersion> = {}): UserEvent {
  // As a whole storyboard, so it opens at its first frame, not at a new one.
  const { basedOn: _base, kept: _kept, ...made } = scenesVersion();
  const version: StoryboardVersion = { ...made, mode: 'storyboard', ...over };
  const doc = parcelDoc({ scenes, versions: [version], currentVersionId: 'v2' });
  fakeApi({
    [`GET ${PATH}`]: () => jsonResponse({ doc }),
    [`PUT ${PATH}`]: (init) => jsonResponse({ doc: savedIn(doc, init) }),
    [`GET ${PATH}/estimate`]: () => jsonResponse({ problem: null, segments: 0, estimates: null }),
    [`GET ${PATH}/versions/v2`]: () => jsonResponse({ version, answer: SCENES_ANSWER, project: SCENES_PROJECT }),
    'GET /api/storyboard-examples': () => jsonResponse({ examples: [] }),
  });
  render(createElement(StoryboardStudio, { initialId: DOC_ID, initialStep: step }));
  return userEvent.setup();
}

const go = async (user: UserEvent, step: '1 Brief' | '2 Script' | '4 Review') => user.click(await screen.findByRole('button', { name: new RegExp(`^${step}`) }));
const band = () => screen.findByRole('navigation', { name: 'Frames' });
/** The tile or the place marked in the band. */
const shown = async () => (await within(await band()).findByRole('button', { current: true })).getAttribute('aria-label');
const openScene = async (user: UserEvent, name: RegExp) => user.click(await screen.findByRole('button', { name }));

beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

describe('the active scene', () => {
  it('goes from Review to Script and back to the same frame and tab', async () => {
    const user = open(4);
    await openFrame(user, '2.2');
    await openTab(user, 'Motion');
    await go(user, '2 Script');
    expect(await screen.findByRole('region', { name: 'Scene 2' })).toBeTruthy();
    await go(user, '1 Brief');
    await go(user, '4 Review');
    expect(await shown()).toMatch(/^Frame 2\.2 /);
    expect(screen.getByRole('tab', { name: 'Motion' }).getAttribute('aria-selected')).toBe('true');
  });

  it('goes from Script to the first frame of the scene chosen there', async () => {
    const user = open(4);
    await openFrame(user, '2.2');
    await go(user, '2 Script');
    await openScene(user, /^3 On the road/);
    await go(user, '4 Review');
    expect(await shown()).toMatch(/^Frame 3\.1 /);
  });

  it('is the first scene when Script was opened and none was chosen', async () => {
    const user = open(2);
    expect(await screen.findByRole('region', { name: 'Scene 1' })).toBeTruthy();
    await go(user, '4 Review');
    expect(await shown()).toMatch(/^Frame 1\.1 /);
  });

  it('opens the place of a scene without key frames', async () => {
    const user = open(2, [...HALL_SCENES, EXTRA]);
    await openScene(user, /^4 What it costs/);
    await go(user, '4 Review');
    expect(await screen.findByRole('region', { name: 'Scene without key frames' })).toBeTruthy();
    await go(user, '2 Script');
    expect(await screen.findByRole('region', { name: 'Scene 4' })).toBeTruthy();
  });

  it('stays the last one of Script when Review shows a scene that the script no longer has', async () => {
    const user = open(2, HALL_SCENES.filter(({ id }) => id !== HALL_SCENE.id));
    await openScene(user, /^2 On the road/);
    await go(user, '4 Review');
    const removed = within(await band()).getByRole('region', { name: /At the sorting hall/ });
    await user.click(within(removed).getAllByRole('button', { name: /^Frame / })[0] as HTMLElement);
    await go(user, '2 Script');
    expect(await screen.findByRole('region', { name: 'Scene 2' })).toBeTruthy();
  });

  it('is kept by an animated draft too', async () => {
    const user = open(2, HALL_SCENES, { mode: 'animated', input: { ...scenesVersion().input, format: 'v3' } });
    await openScene(user, /^2 At the sorting hall/);
    await go(user, '4 Review');
    expect(await screen.findByRole('tab', { name: 'Notes' })).toBeTruthy();
    expect(await shown()).toMatch(/^Frame 2\.1 /);
    const tiles = within(await band()).getAllByRole('button', { name: /^Frame / });
    await user.click(tiles.at(-1) as HTMLElement);
    await go(user, '2 Script');
    expect(await screen.findByRole('region', { name: 'Scene 3' })).toBeTruthy();
  });
});
