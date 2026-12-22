// @vitest-environment jsdom
import type { Project } from '@visual-flow/story-core';
import { KEY_FRAMES_FIXTURES, assembleKeyFrames, withThemePreset } from '@visual-flow/story-core';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoryboardVersion } from '@/lib/storyboard-doc';
import { ReviewStep, type ReviewStepProps } from '../ReviewStep';
import { DOC_ID, fakeApi, jsonResponse, storedDoc } from './fake-api';
import { openVersions, pickVersion } from './review-page';

const { parcel } = KEY_FRAMES_FIXTURES;
const PROJECT = JSON.parse(JSON.stringify(assembleKeyFrames(parcel.answer, parcel.segments, 'parcel').project)) as unknown;
const ANSWER = JSON.stringify(parcel.answer);
const v1 = storedDoc().versions[0] as StoryboardVersion;
const v1Made: StoryboardVersion = { ...v1, seconds: 41, costUsd: 0.04, input: { ...v1.input, model: { provider: 'openai', id: 'gpt-6.2-sol', label: 'GPT-6.2 Sol' }, run: { at: v1.createdAt, attempts: 2, faults: 0, costUsd: 0.04, seconds: 41 } } };
const v2: StoryboardVersion = { ...v1, id: 'v2', answerFile: 'v2.answer.json', mode: 'animated', createdAt: '2026-12-01T12:00:00.000Z' };
const VERSION_URL = (id: string) => `GET /api/storyboards/${DOC_ID}/versions/${id}`;

beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function show(over: Partial<ReviewStepProps> = {}) {
  const onView = vi.fn();
  render(createElement(ReviewStep, { storyboardId: DOC_ID, versions: [v1Made, v2], currentVersionId: 'v1', versionId: 'v1', onView, outcome: null, onHideOutcome: () => {}, head: null, ...over }));
  return onView;
}
const storyboardRoute = { [VERSION_URL('v1')]: () => jsonResponse({ version: v1Made, answer: ANSWER, project: PROJECT }) };

describe('step 4 for a storyboard', () => {
  it('loads the version, then shows its bar, key visuals and sheet', async () => {
    fakeApi(storyboardRoute);
    show();
    expect(screen.getByText('Loading the version…')).toBeTruthy();
    expect(await screen.findByText('Version 1 of 2')).toBeTruthy();
    await openVersions(userEvent.setup());
    const options = within(screen.getByLabelText('Version')).getAllByRole('option').map((option) => option.textContent ?? '');
    expect(options[0]).toMatch(/^v2 · Animated draft · /);
    expect(options[1]).toMatch(/^v1 · Storyboard · .* \(current\)$/);
    expect(document.body.textContent).toContain('GPT-6.2 Sol · 2 answers · 41 s · $0.04 · no faults left');
  });

  it('shows the building blocks with their frames and a close-up', async () => {
    fakeApi(storyboardRoute);
    show();
    const panel = await screen.findByRole('region', { name: 'Building blocks' });
    expect(within(panel).getByText('The warehouse')).toBeTruthy();
    expect(within(panel).getByText('One order on its way to the customer.')).toBeTruthy();
    const parcelTile = within(panel).getByText('The parcel').closest('li') as HTMLElement;
    expect(within(parcelTile).getAllByRole('button').map((button) => button.textContent)).toEqual(['1.2', '2.1', '2.2']);
    expect(within(within(panel).getByRole('img', { name: 'Close-up of The parcel' })).getByTestId('stage')).toBeTruthy();
  });

  it('shows each scene with its frames as rows of picture, words and hint', async () => {
    fakeApi(storyboardRoute);
    show();
    const scene1 = await screen.findByRole('region', { name: 'Scene 1 · In the warehouse' });
    expect(screen.getByRole('region', { name: 'Scene 2 · On the road' })).toBeTruthy();
    expect(screen.getAllByRole('listitem').filter((item) => item.hasAttribute('data-snapshot-id'))).toHaveLength(4);
    const rows = scene1.querySelectorAll<HTMLElement>('[data-snapshot-id]');
    expect(rows[0]?.textContent).toContain('Start of the story');
    expect(rows[1]?.textContent).toContain('build · The warehouse makes room and the parcel appears beside it.');
    expect(rows[1]?.textContent).toContain('keeps: title, The warehouse');
    const still = within(scene1).getByRole('img', { name: 'Frame 1.2 A parcel leaves the shelf' });
    expect(within(still).getByTestId('stage')).toBeTruthy();
  });

  it('switches to the grid and back without the hints', async () => {
    fakeApi(storyboardRoute);
    show();
    const user = userEvent.setup();
    await screen.findByRole('region', { name: 'Scene 1 · In the warehouse' });
    const sheet = screen.getByRole('button', { name: 'Sheet' });
    const grid = screen.getByRole('button', { name: 'Grid' });
    expect(sheet.getAttribute('aria-pressed')).toBe('true');
    await user.click(grid);
    expect(grid.getAttribute('aria-pressed')).toBe('true');
    expect(sheet.getAttribute('aria-pressed')).toBe('false');
    expect(within(screen.getByRole('list', { name: 'Key frames' })).getAllByRole('listitem')).toHaveLength(4);
    expect(document.body.textContent).not.toContain('The warehouse makes room');
    await user.click(sheet);
    expect(await screen.findByRole('region', { name: 'Scene 1 · In the warehouse' })).toBeTruthy();
  });

  it('views another version without sending anything', async () => {
    const api = fakeApi(storyboardRoute);
    const onView = show();
    const user = userEvent.setup();
    await screen.findByText('Version 1 of 2');
    await pickVersion(user, 'v2');
    expect(onView).toHaveBeenCalledWith('v2');
    expect(api.calls.every((call) => call.method === 'GET')).toBe(true);
  });

  it('keeps the version picker in the document while another version loads', async () => {
    fakeApi({ ...storyboardRoute, [VERSION_URL('v2')]: () => new Promise<Response>(() => undefined) });
    function Host() {
      const [id, setId] = useState('v1');
      return createElement(ReviewStep, { storyboardId: DOC_ID, versions: [v1Made, v2], currentVersionId: 'v1', versionId: id, onView: setId, outcome: null, onHideOutcome: () => {}, head: null });
    }
    render(createElement(Host));
    const user = userEvent.setup();
    await screen.findByText('Version 1 of 2');
    await openVersions(user);
    const select = screen.getByLabelText('Version');
    await user.selectOptions(select, 'v2');
    expect(await screen.findByText('Loading the version…')).toBeTruthy();
    expect(screen.getByLabelText('Version')).toBe(select);
    expect(document.body.contains(select)).toBe(true);
  });

  it('says "not current" beside an older version only', async () => {
    fakeApi({ ...storyboardRoute, [VERSION_URL('v2')]: () => jsonResponse({ version: v2, answer: ANSWER, project: PROJECT }) });
    show();
    expect((await screen.findByRole('button', { name: /^Version 1 of 2/ })).textContent).not.toContain('not current');
    cleanup();
    show({ versionId: 'v2' });
    expect((await screen.findByRole('button', { name: /^Version 2 of 2/ })).textContent).toContain('· not current');
  });

  it('says what went wrong and tries again', async () => {
    let calls = 0;
    const api = fakeApi({ [VERSION_URL('v1')]: () => (++calls === 1 ? jsonResponse({ error: 'The version could not be read.' }, 500) : jsonResponse({ version: v1Made, answer: ANSWER, project: PROJECT })) });
    show();
    const user = userEvent.setup();
    expect((await screen.findByRole('alert')).textContent).toBe('The version could not be read.');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Version 1 of 2')).toBeTruthy();
    expect(api.calls).toHaveLength(2);
  });

  it('says so when the version has no pictures', async () => {
    fakeApi({ [VERSION_URL('v1')]: () => jsonResponse({ version: v1Made, answer: ANSWER, project: null }) });
    show();
    expect(await screen.findByText('This version has no pictures.')).toBeTruthy();
  });
});

describe('rough play', () => {
  it('plays the kept project in its theme, only from the version GET, and goes again when pressed again', async () => {
    const themed = JSON.parse(JSON.stringify(withThemePreset(assembleKeyFrames(parcel.answer, parcel.segments, 'parcel').project as Project, 'daylight'))) as unknown;
    const api = fakeApi({ [VERSION_URL('v1')]: () => jsonResponse({ version: v1Made, answer: ANSWER, project: themed }) });
    show();
    const user = userEvent.setup();
    await screen.findByRole('region', { name: 'Scene 1 · In the warehouse' }, { timeout: 5000 });
    const toggle = screen.getByRole('button', { name: 'Rough play' });
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    expect(screen.queryByRole('region', { name: 'Rough play' })).toBeNull();
    await user.click(toggle);
    const play = screen.getByRole('region', { name: 'Rough play' });
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(within(play).getByText('Moves made by code from the hints, at no model cost.')).toBeTruthy();
    const stage = within(play).getByTestId('stage');
    expect(stage.style.background.toLowerCase()).toMatch(/#f8fafc|rgb\(248, 250, 252\)/);
    await user.click(within(play).getByRole('button', { name: 'Play' }));
    await waitFor(() => expect(within(play).getByRole('button', { name: 'Pause' })).toBeTruthy());
    expect(api.calls.every((call) => call.method === 'GET' && call.path.includes('/versions/'))).toBe(true);
    await user.click(toggle);
    expect(screen.queryByRole('region', { name: 'Rough play' })).toBeNull();
  });
});

describe('step 4 for an animated draft', () => {
  it('opens the player at once, without building blocks or the view toggle', async () => {
    fakeApi({ [VERSION_URL('v2')]: () => jsonResponse({ version: v2, answer: ANSWER, project: PROJECT }) });
    show({ versionId: 'v2' });
    const draft = await screen.findByRole('region', { name: 'Animated draft' });
    expect(within(draft).getByRole('button', { name: 'Play' })).toBeTruthy();
    expect(within(draft).getByText('Every picture and every move from one model call.')).toBeTruthy();
    await waitFor(() => expect(screen.getByText('Version 2 of 2')).toBeTruthy());
    expect(screen.queryByRole('region', { name: 'Building blocks' })).toBeNull();
    expect(screen.queryByRole('group', { name: 'View' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Rough play' })).toBeNull();
  });
});
