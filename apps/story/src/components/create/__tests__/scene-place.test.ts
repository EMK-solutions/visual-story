// @vitest-environment jsdom
import { configure, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { StoryboardStudio } from '../StoryboardStudio';
import { DOC_ID } from './fake-api';
import { HALL_SCENE, PARCEL_SCENES } from './parcel-versions';
import { openFrame } from './review-page';
import { app, withNotes } from './update-host';

/** A scene of the script without key frames in step 4 (AC-SB-003-9). */

configure({ asyncUtilTimeout: 5_000 });

const SILENT: StoryboardScene = { id: 'scene-dddd4444', title: 'The end', shows: '', speech: '' };
const HALL = 'Scene At the sorting hall, no key frames yet';
const band = () => screen.getByRole('navigation', { name: 'Frames' });
const inBand = (name: string | RegExp) => within(band()).getByRole('button', { name });
const place = () => screen.queryByRole('region', { name: 'Scene without key frames' });
const frame = () => screen.queryByRole('region', { name: 'Frame' });
const currentTiles = () => within(band()).getAllByRole('button', { current: true }).map((one) => one.getAttribute('aria-label'));
const step = () => within(screen.getByRole('navigation', { name: 'Steps' })).getAllByRole('button').find((one) => one.getAttribute('aria-current') === 'step')?.textContent;

async function show() {
  const api = app(withNotes({ scenes: [...PARCEL_SCENES.slice(0, 1), HALL_SCENE, ...PARCEL_SCENES.slice(1), SILENT] }));
  render(createElement(StoryboardStudio, { initialId: DOC_ID, initialStep: 4 }));
  await screen.findByRole('navigation', { name: 'Frames' });
  return { api, user: userEvent.setup() };
}

beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('a scene without key frames', () => {
  it('stands in the band and under All in its place, and opens there', async () => {
    const { user } = await show();
    expect(within(band()).getAllByRole('region').map((one) => one.getAttribute('aria-label'))).toEqual(['Scene 1 · In the warehouse', 'At the sorting hall', 'Scene 2 · On the road', 'The end']);
    await user.click(inBand('All'));
    const all = within(screen.getByRole('region', { name: 'All key frames' }));
    await user.click(all.getByRole('button', { name: HALL }));
    expect(screen.queryByRole('region', { name: 'All key frames' })).toBeNull();
    expect(within(place() as HTMLElement).getByRole('heading', { name: 'At the sorting hall' })).toBeTruthy();
    expect(document.activeElement).toBe(inBand(HALL));
  });

  it('takes the place of the frame, shows its first words, and has no field for a note', async () => {
    const { user } = await show();
    await user.click(within(frame() as HTMLElement).getByRole('button', { name: 'Play' }));
    await screen.findByRole('button', { name: 'Pause' });
    await user.click(inBand(HALL));
    expect(frame()).toBeNull();
    expect(place()?.textContent).toContain(HALL_SCENE.speech.split('\n')[0]);
    expect(currentTiles()).toEqual([HALL]);
    expect(document.activeElement).toBe(inBand(HALL));
    expect(screen.getByRole('region', { name: 'Details' }).textContent).toBe('Notes can be written once the scene has key frames.');
    expect(screen.queryByRole('textbox', { name: /^Note on/ })).toBeNull();
    await user.keyboard('{Escape}');
    expect(within(frame() as HTMLElement).getByRole('button', { name: 'Play' })).toBeTruthy();
  });

  it('leads to Create with only this scene ticked, starts nothing, and gives the step the focus', async () => {
    const { api, user } = await show();
    await user.click(inBand(HALL));
    await user.click(screen.getByRole('button', { name: 'Create this scene' }));
    expect(step()).toMatch(/^3 Create/);
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Create' }));
    await screen.findByRole('button', { name: 'Create key frames for 1 scene' });
    expect(screen.getAllByRole<HTMLInputElement>('checkbox', { name: /^Include scene / }).map((one) => one.checked)).toEqual([false, true, false, false]);
    expect(api.calls.filter((call) => call.method !== 'GET')).toEqual([]);
  });

  it('leads to its script', async () => {
    const { user } = await show();
    await user.click(inBand(HALL));
    await user.click(screen.getByRole('button', { name: 'Edit its script' }));
    expect(step()).toMatch(/^2 Script/);
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Script' }));
    expect(screen.getByDisplayValue('At the sorting hall')).toBeTruthy();
  });

  it('has only the way to its script without words', async () => {
    const { user } = await show();
    await user.click(inBand('Scene The end, no words yet'));
    expect(within(place() as HTMLElement).getByText('No words yet')).toBeTruthy();
    expect(within(place() as HTMLElement).getAllByRole('button').map((one) => one.textContent)).toEqual(['Edit its script']);
  });

  it('closes on a frame, on All and on Esc', async () => {
    const { user } = await show();
    await user.click(inBand(HALL));
    await openFrame(user, '1.1');
    expect([place(), frame() !== null]).toEqual([null, true]);
    await user.click(inBand(HALL));
    await user.click(inBand('All'));
    expect([place(), screen.queryByRole('region', { name: 'All key frames' }) !== null]).toEqual([null, true]);
    await user.click(inBand('One frame'));
    expect([place(), frame() !== null]).toEqual([null, true]);
    await user.click(inBand(HALL));
    await user.keyboard('{Escape}');
    expect([place(), frame() !== null]).toEqual([null, true]);
    expect(document.activeElement).toBe(inBand(HALL));
  });

  it('gives the focus to the frame shown when it closes on Esc from one of its buttons', async () => {
    const { user } = await show();
    await openFrame(user, '1.2');
    await user.click(inBand(HALL));
    screen.getByRole('button', { name: 'Create this scene' }).focus();
    await user.keyboard('{Escape}');
    expect(document.activeElement).toBe(inBand(/^Frame 1\.2 /));
  });

  it('leaves the other keys without effect', async () => {
    const { user } = await show();
    await openFrame(user, '1.2');
    await user.click(inBand(HALL));
    (document.activeElement as HTMLElement).blur();
    await user.keyboard('{ArrowRight}{ArrowLeft}{ArrowLeft} nb');
    expect(place()).not.toBeNull();
    expect(screen.queryByRole('textbox', { name: /^Note on/ })).toBeNull();
    await user.keyboard('{Escape}');
    expect(screen.getByRole('heading', { level: 2 }).textContent).toMatch(/^1\.2 /);
    expect(within(frame() as HTMLElement).getByRole('button', { name: 'Play' })).toBeTruthy();
  });
});
