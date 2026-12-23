// @vitest-environment jsdom
import type { Project } from '@visual-flow/story-core';
import { KEY_FRAMES_FIXTURES, assembleKeyFrames, withThemePreset } from '@visual-flow/story-core';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoryboardVersion } from '@/lib/storyboard-doc';
import { ReviewStep, type ReviewStepProps } from '../ReviewStep';
import { draftView } from '../storyboard-view';
import { DOC_ID, fakeApi, jsonResponse, storedDoc } from './fake-api';
import { SCENES_ANSWER, SCENES_PROJECT, scenesVersion } from './parcel-versions';
import { openFrame, openTab, openVersions, pickVersion } from './review-page';

const { parcel } = KEY_FRAMES_FIXTURES;
const PROJECT = JSON.parse(JSON.stringify(assembleKeyFrames(parcel.answer, parcel.segments, 'parcel').project)) as unknown;
const ANSWER = JSON.stringify(parcel.answer);
const v1 = storedDoc().versions[0] as StoryboardVersion;
const v1Made: StoryboardVersion = { ...v1, seconds: 41, costUsd: 0.04, input: { ...v1.input, model: { provider: 'openai', id: 'gpt-6.2-sol', label: 'GPT-6.2 Sol' }, run: { at: v1.createdAt, attempts: 2, faults: 0, costUsd: 0.04, seconds: 41 } } };
const v2: StoryboardVersion = { ...v1, id: 'v2', answerFile: 'v2.answer.json', mode: 'animated', createdAt: '2026-12-01T12:00:00.000Z' };
const v3: StoryboardVersion = { ...v1Made, id: 'v3', answerFile: 'v3.answer.json', projectFile: 'v3.project.json' };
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
  it('loads the version, then shows its data in the version menu', async () => {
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

  it('shows the building blocks of a frame, and all of them, with their frames and a close-up', async () => {
    fakeApi(storyboardRoute);
    show();
    const user = userEvent.setup();
    await openFrame(user, '1.2');
    await openTab(user, 'Blocks');
    const panel = screen.getByRole('region', { name: 'Building blocks' });
    await user.click(screen.getByRole('button', { name: 'Show all' }));
    expect(within(panel).getByText('The warehouse')).toBeTruthy();
    expect(within(panel).getByText('One order on its way to the customer.')).toBeTruthy();
    const parcelTile = within(panel).getByText('The parcel').closest('li') as HTMLElement;
    expect(within(parcelTile).getAllByRole('button').map((button) => button.textContent)).toEqual(['1.2', '2.1', '2.2']);
    expect(within(within(panel).getByRole('img', { name: 'Close-up of The parcel' })).getByTestId('stage')).toBeTruthy();
  });

  it('shows the words of a frame under Script and its hint under Motion', async () => {
    fakeApi(storyboardRoute);
    show();
    const user = userEvent.setup();
    await openFrame(user, '1.2');
    expect(within(screen.getByRole('img', { name: 'Frame 1.2 A parcel leaves the shelf' })).getByTestId('stage')).toBeTruthy();
    await openTab(user, 'Script');
    const tabPanel = screen.getByRole('tabpanel');
    expect(tabPanel.textContent).toContain('On this frame');
    expect(tabPanel.textContent).toContain(parcel.segments[1]?.text);
    await openTab(user, 'Motion');
    expect(tabPanel.textContent).toContain('build');
    expect(tabPanel.textContent).toContain('The warehouse makes room and the parcel appears beside it.');
    expect(tabPanel.textContent).toContain('Stays: title, The warehouse');
    await openFrame(user, '1.1');
    expect(tabPanel.textContent).toContain('Start of the story');
  });

  it('shows the band with each scene and its frames, and switches to All and back', async () => {
    fakeApi(storyboardRoute);
    show();
    const user = userEvent.setup();
    const band = await screen.findByRole('navigation', { name: 'Frames' }, { timeout: 5_000 });
    expect(within(band).getByRole('region', { name: 'Scene 1 · In the warehouse' })).toBeTruthy();
    expect(within(band).getByRole('region', { name: 'Scene 2 · On the road' })).toBeTruthy();
    expect(within(band).getAllByRole('button', { name: /^Frame / })).toHaveLength(4);
    await openTab(user, 'Script');
    const one = within(band).getByRole('button', { name: 'One frame' });
    const all = within(band).getByRole('button', { name: 'All' });
    expect(one.getAttribute('aria-pressed')).toBe('true');
    await user.click(all);
    expect(all.getAttribute('aria-pressed')).toBe('true');
    expect(one.getAttribute('aria-pressed')).toBe('false');
    expect(within(screen.getByRole('region', { name: 'All key frames' })).getAllByRole('listitem')).toHaveLength(4);
    expect(document.body.textContent).not.toContain('On this frame');
    await user.click(one);
    expect(screen.queryByRole('region', { name: 'All key frames' })).toBeNull();
    expect(screen.getByRole('region', { name: 'Frame' })).toBeTruthy();
    expect(document.body.textContent).toContain('On this frame');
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

  it('starts another version at its first frame', async () => {
    fakeApi({ ...storyboardRoute, [VERSION_URL('v3')]: () => jsonResponse({ version: v3, answer: ANSWER, project: PROJECT }) });
    function Host() {
      const [id, setId] = useState('v1');
      return createElement(ReviewStep, { storyboardId: DOC_ID, versions: [v1Made, v3], currentVersionId: 'v1', versionId: id, onView: setId, outcome: null, onHideOutcome: () => {}, head: null });
    }
    render(createElement(Host));
    const user = userEvent.setup();
    await openFrame(user, '2.1');
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('2.1 To the door');
    await pickVersion(user, 'v3');
    await waitFor(() => expect(screen.getByRole('heading', { level: 2 }).textContent).toMatch(/^1\.1 /));
  });

  /** v1, a run of scenes on it, and a new look of v1. */
  function showBased() {
    const scenes = scenesVersion();
    const look: StoryboardVersion = { ...v3, mode: 'look', basedOn: 'v1' };
    fakeApi({
      ...storyboardRoute,
      [VERSION_URL('v2')]: () => jsonResponse({ version: scenes, answer: SCENES_ANSWER, project: SCENES_PROJECT }),
      [VERSION_URL('v3')]: () => jsonResponse({ version: look, answer: ANSWER, project: PROJECT }),
    });
    function Host() {
      const [id, setId] = useState('v1');
      return createElement(ReviewStep, { storyboardId: DOC_ID, versions: [v1Made, scenes, look], currentVersionId: 'v1', versionId: id, onView: setId, outcome: null, onHideOutcome: () => {}, head: null });
    }
    render(createElement(Host));
    return { user: userEvent.setup(), heading: () => screen.getByRole('heading', { level: 2 }).textContent };
  }

  it('opens a run of scenes on its first new key frame, and later where the author left it', async () => {
    const { user, heading } = showBased();
    await openFrame(user, '1.2');
    await pickVersion(user, 'v2');
    await waitFor(() => expect(heading()).toMatch(/^2\.1 /));
    await openFrame(user, '3.1');
    await pickVersion(user, 'v1');
    await waitFor(() => expect(heading()).toMatch(/^1\.2 /));
    await pickVersion(user, 'v2');
    await waitFor(() => expect(heading()).toMatch(/^3\.1 /));
  });

  it('opens a new look where its storyboard was left', async () => {
    const { user, heading } = showBased();
    await openFrame(user, '2.1');
    await openTab(user, 'Motion');
    await pickVersion(user, 'v3');
    await screen.findByRole('button', { name: /^Version 3 of 3/ });
    await waitFor(() => expect(heading()).toMatch(/^2\.1 /));
    expect(screen.getByRole('tab', { selected: true }).textContent).toBe('Motion');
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

describe('the player of step 4', () => {
  it('draws the kept project in its theme and plays, asking for nothing but the version', async () => {
    const themed = JSON.parse(JSON.stringify(withThemePreset(assembleKeyFrames(parcel.answer, parcel.segments, 'parcel').project as Project, 'daylight'))) as unknown;
    const api = fakeApi({ [VERSION_URL('v1')]: () => jsonResponse({ version: v1Made, answer: ANSWER, project: themed }) });
    show();
    const user = userEvent.setup();
    const frame = await screen.findByRole('region', { name: 'Frame' }, { timeout: 5_000 });
    const stage = within(within(frame).getByRole('img')).getByTestId('stage');
    expect(stage.style.background.toLowerCase()).toMatch(/#f8fafc|rgb\(248, 250, 252\)/);
    await user.click(within(frame).getByRole('button', { name: 'Play' }));
    await waitFor(() => expect(within(frame).getByRole('button', { name: 'Pause' })).toBeTruthy());
    expect(api.calls.every((call) => call.method === 'GET' && call.path.includes('/versions/'))).toBe(true);
  });
});

describe('step 4 for an animated draft', () => {
  it('opens the player at once, without panel, Compare or Update', async () => {
    fakeApi({ [VERSION_URL('v2')]: () => jsonResponse({ version: v2, answer: ANSWER, project: PROJECT }) });
    show({ versionId: 'v2' });
    const draft = await screen.findByRole('region', { name: 'Animated draft' });
    expect(within(draft).getByRole('button', { name: 'Play' })).toBeTruthy();
    expect(within(draft).getByText('Every picture and every move from one model call.')).toBeTruthy();
    await waitFor(() => expect(screen.getByText('Version 2 of 2')).toBeTruthy());
    expect(screen.getByRole('button', { name: /Version 2 of 2.*Animated draft/ })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Details' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Compare' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Update storyboard/ })).toBeNull();
  });

  it('has the band of its key frames, view only: a click jumps there', async () => {
    fakeApi({ [VERSION_URL('v2')]: () => jsonResponse({ version: v2, answer: ANSWER, project: PROJECT }) });
    show({ versionId: 'v2' });
    const user = userEvent.setup();
    const band = await screen.findByRole('navigation', { name: 'Frames' });
    const tiles = within(band).getAllByRole('button', { name: /^Frame / });
    expect(tiles).toHaveLength(4);
    expect(tiles[0]?.getAttribute('aria-current')).toBe('true');
    await user.click(tiles[2] as HTMLElement);
    expect(tiles[2]?.getAttribute('aria-current')).toBe('true');
    expect(tiles[0]?.getAttribute('aria-current')).not.toBe('true');
    expect(within(screen.getByRole('region', { name: 'Animated draft' })).getByRole('button', { name: 'Play' })).toBeTruthy();
    expect(within(band).queryByRole('button', { name: 'All' })).toBeNull();
    expect(within(band).queryByRole('button', { name: /^Menu of scene/ })).toBeNull();
  });

  it('leaves out interim pictures, and shows a picture that comes back once', () => {
    const project = PROJECT as Project;
    const { story } = project;
    const [first = '', second = ''] = story.sceneIds;
    const [opening, interim] = story.scenes[first]?.beats ?? [];
    const later = story.scenes[second];
    if (!opening || !interim || !later) throw new Error('The fixture has two scenes, the first with two beats');
    const changed: Project = {
      ...project,
      story: {
        ...story,
        snapshots: story.snapshots.map((one) => (one.id === interim.snapshotId ? { ...one, kind: 'interim' } : one)),
        transitions: [...story.transitions, { ...(story.transitions[0] as (typeof story.transitions)[number]), fromSnapshotId: later.beats.at(-1)?.snapshotId ?? '', toSnapshotId: opening.snapshotId }],
        scenes: { ...story.scenes, [second]: { ...later, beats: [...later.beats, { ...opening, id: 'back' }] } },
      },
    };
    const ids = draftView(changed).scenes.map((scene) => scene.frames.map(({ snapshotId }) => snapshotId));
    expect(ids).toEqual([[opening.snapshotId], later.beats.map(({ snapshotId }) => snapshotId)]);
  });
});
