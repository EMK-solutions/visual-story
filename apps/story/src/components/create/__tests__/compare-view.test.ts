// @vitest-environment jsdom
import { KEY_FRAMES_FIXTURES, VERTICAL_FRAME, assembleKeyFrames } from '@visual-flow/story-core';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoryboardVersion } from '@/lib/storyboard-doc';
import { ReviewStep } from '../ReviewStep';
import type { ReviewActions } from '../review-actions';
import { DOC_ID, fakeApi, jsonResponse, type FakeCall } from './fake-api';
import { openFrame, openTab, openUpdate, openVersions, pickVersion } from './review-page';
import { PARCEL_ANSWER, PARCEL_APPROVALS, PARCEL_NOTES, PARCEL_PROJECT, PARCEL_V1, SCENES_ANSWER, SCENES_PROJECT, UPDATE_ANSWER, UPDATE_PROJECT, scenesVersion, updateVersion } from './parcel-versions';

const V2 = updateVersion();
const V3: StoryboardVersion = { ...PARCEL_V1, id: 'v3', mode: 'animated', createdAt: '2026-12-03T11:00:00.000Z', answerFile: 'v3.answer.json', projectFile: 'v3.project.json' };
const V4: StoryboardVersion = { ...PARCEL_V1, id: 'v4', createdAt: '2026-12-04T11:00:00.000Z', answerFile: 'v4.answer.json', projectFile: 'v4.project.json' };
/** v5: a scene added between the two of v1, in other colours. */
const V5 = scenesVersion({ id: 'v5', answerFile: 'v5.answer.json', projectFile: 'v5.project.json' });
const V5_THEMED: StoryboardVersion = { ...V5, input: { ...V5.input, guide: { core: 'c', version: 'g', params: [{ name: 'theme', preset: 'daylight' }], notes: [] } } };
const VERSION_URL = (id: string) => `GET /api/storyboards/${DOC_ID}/versions/${id}`;
const routes = {
  [VERSION_URL('v1')]: () => jsonResponse({ version: PARCEL_V1, answer: PARCEL_ANSWER, project: PARCEL_PROJECT }),
  [VERSION_URL('v2')]: () => jsonResponse({ version: V2, answer: UPDATE_ANSWER, project: UPDATE_PROJECT }),
  [VERSION_URL('v4')]: () => jsonResponse({ version: V4, answer: PARCEL_ANSWER, project: PARCEL_PROJECT }),
  [VERSION_URL('v5')]: () => jsonResponse({ version: V5_THEMED, answer: SCENES_ANSWER, project: SCENES_PROJECT }),
};

const actions: ReviewActions = {
  notes: PARCEL_NOTES,
  approvals: PARCEL_APPROVALS,
  setNote: vi.fn(),
  writeNote: vi.fn(),
  removeNote: vi.fn(),
  setApproved: vi.fn(),
  run: { state: { kind: 'idle' }, kept: 0, start: vi.fn(), startScenes: vi.fn(), update: vi.fn(), clear: vi.fn() },
  restore: vi.fn(),
  deleteAll: vi.fn(),
};

function Harness({ versions, initial }: { versions: StoryboardVersion[]; initial: string }) {
  const [versionId, setVersionId] = useState(initial);
  return createElement(ReviewStep, { storyboardId: DOC_ID, versions, currentVersionId: 'v2', versionId, onView: setVersionId, outcome: null, onHideOutcome: () => {}, actions, head: null });
}

let calls: FakeCall[] = [];
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  calls = fakeApi(routes).calls;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function show(versions: StoryboardVersion[] = [PARCEL_V1, V2, V3], initial = 'v2') {
  render(createElement(Harness, { versions, initial }));
  await screen.findByRole('navigation', { name: 'Frames' }, { timeout: 5000 });
  return userEvent.setup();
}
const compareButton = () => screen.getByRole('button', { name: 'Compare' });
const comparedRows = async () => within(await screen.findByRole('list', { name: 'Compared key frames' }, { timeout: 5000 })).getAllByRole('listitem').filter((item) => item.hasAttribute('data-change'));

describe('Compare', () => {
  it('shows the shown version beside the one it was made from, frame by frame', async () => {
    const user = await show();
    expect(compareButton().hasAttribute('disabled')).toBe(false);
    await user.click(compareButton());
    expect(compareButton().getAttribute('aria-pressed')).toBe('true');
    const section = screen.getByRole('region', { name: 'Compare' });
    expect((within(section).getByLabelText('Compare with') as HTMLSelectElement).value).toBe('v1');
    const rows = await comparedRows();
    expect(rows.map((row) => row.getAttribute('data-change'))).toEqual(['same', 'same', 'changed', 'same']);
    expect(within(section).getByText('v1 · Storyboard')).toBeTruthy();
    expect(within(section).getByText('v2 · Update of v1 (shown)')).toBeTruthy();
    expect(within(section).getByText('1 of 4 key frames changed')).toBeTruthy();
    const changed = rows[2] as HTMLElement;
    expect(within(changed).getByRole('img', { name: 'Before: Frame 2.1 To the door' })).toBeTruthy();
    expect(within(changed).getByRole('img', { name: 'After: Frame 2.1 To the door' })).toBeTruthy();
    expect(within(changed).getByText('Changed')).toBeTruthy();
    expect(within(changed).getByText('"truck" is new here')).toBeTruthy();
    for (const row of rows) expect(within(row).getAllByRole('img')).toHaveLength(2);
  });

  it('hides the band, frame, panel and Update while comparing, and brings them back on the same frame and tab', async () => {
    const user = await show();
    await openFrame(user, '2.1');
    await openTab(user, 'Script');
    await user.click(compareButton());
    await comparedRows();
    expect(screen.queryByRole('button', { name: /^Update storyboard/ })).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Frames' })).toBeNull();
    for (const name of ['Frame', 'Details']) expect(screen.queryByRole('region', { name })).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
    await user.click(compareButton());
    expect(await screen.findByRole('navigation', { name: 'Frames' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Compare' })).toBeNull();
    for (const name of ['Frame', 'Details']) expect(screen.getByRole('region', { name })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('2.1 To the door');
    expect(screen.getByRole('tab', { name: 'Script' }).getAttribute('aria-selected')).toBe('true');
    await openUpdate(user);
    expect(screen.getByRole('button', { name: 'Start update' })).toBeTruthy();
    await openVersions(user);
    expect(screen.getByText('2 notes sent: 1 applied, 1 not applied')).toBeTruthy();
  });

  it('reloads when another version is chosen', async () => {
    const user = await show([PARCEL_V1, V2, V3, V4]);
    await user.click(compareButton());
    await comparedRows();
    const select = screen.getByLabelText('Compare with') as HTMLSelectElement;
    expect([...select.options].map((option) => option.value)).toEqual(['v4', 'v1']);
    await user.selectOptions(select, 'v4');
    expect(await screen.findByText('v4 · Storyboard')).toBeTruthy();
    expect(calls.some((call) => call.path.endsWith('/versions/v4'))).toBe(true);
    expect(await comparedRows()).toHaveLength(4);
  });

  it('has a heading for each scene, says which one is new, and names the look when it differs', async () => {
    const user = await show([PARCEL_V1, V5_THEMED], 'v5');
    await user.click(compareButton());
    const rows = await comparedRows();
    const section = within(screen.getByRole('region', { name: 'Compare' }));
    expect(section.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual(['Scene 1 · In the warehouse', 'Scene 2 · At the sorting hall · New scene', 'Scene 3 · On the road']);
    expect(section.getByText("Colours and font: Model's colours, Inter → Daylight, Inter")).toBeTruthy();
    expect(section.getByText('1 of 4 key frames changed · 2 new · 1 new scene')).toBeTruthy();
    expect(within(rows[4] as HTMLElement).getByText('Was 2.1')).toBeTruthy();
    expect(within(rows[2] as HTMLElement).getByText('Not in v1')).toBeTruthy();
  });

  it('says nothing of the look when it is the same', async () => {
    const user = await show();
    await user.click(compareButton());
    await comparedRows();
    expect(screen.queryByText(/^Colours and font/)).toBeNull();
  });

  it('names the shapes when they differ, and shows both pictures of a frame', async () => {
    const tall = JSON.parse(JSON.stringify(assembleKeyFrames(KEY_FRAMES_FIXTURES.parcel.answer, KEY_FRAMES_FIXTURES.parcel.segments, 'parcel', { frame: VERTICAL_FRAME }).project)) as unknown;
    calls = fakeApi({ ...routes, [VERSION_URL('v4')]: () => jsonResponse({ version: V4, answer: PARCEL_ANSWER, project: tall }) }).calls;
    const user = await show([PARCEL_V1, V4], 'v4');
    await user.click(compareButton());
    const rows = await comparedRows();
    expect(screen.getByText('Shape: 16:9 → 9:16')).toBeTruthy();
    expect(rows).toHaveLength(4);
    for (const row of rows) {
      expect(within(row).getByText('Its layout changed')).toBeTruthy();
      expect([...row.querySelectorAll<HTMLElement>('[style*="--stage-ratio"]')].map((still) => still.style.getPropertyValue('--stage-ratio'))).toEqual(['16 / 9', '9 / 16']);
    }
  });

  it('says nothing of the shape when it is the same', async () => {
    const user = await show();
    await user.click(compareButton());
    await comparedRows();
    expect(screen.queryByText(/^Shape:/)).toBeNull();
  });

  it('is disabled when there is no other storyboard version', async () => {
    await show([PARCEL_V1, V3], 'v1');
    expect(compareButton().hasAttribute('disabled')).toBe(true);
  });

  it('turns off when another version is shown', async () => {
    const user = await show();
    await user.click(compareButton());
    await comparedRows();
    await pickVersion(user, 'v1');
    expect(await screen.findByRole('navigation', { name: 'Frames' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Compare' })).toBeNull();
    expect(compareButton().getAttribute('aria-pressed')).toBe('false');
  });

  it('keeps the frame and the tab of each version', async () => {
    const user = await show();
    await openFrame(user, '2.1');
    await openTab(user, 'Script');
    await pickVersion(user, 'v1');
    await waitFor(() => expect(screen.getByRole('heading', { level: 2 }).textContent).toMatch(/^1\.1 /));
    expect(screen.getByRole('tab', { name: 'Notes' }).getAttribute('aria-selected')).toBe('true');
    await pickVersion(user, 'v2');
    await waitFor(() => expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('2.1 To the door'));
    expect(screen.getByRole('tab', { name: 'Script' }).getAttribute('aria-selected')).toBe('true');
  });

  it('only reads: every request is a GET', async () => {
    const user = await show([PARCEL_V1, V2, V3, V4]);
    await user.click(compareButton());
    await comparedRows();
    await user.selectOptions(screen.getByLabelText('Compare with'), 'v4');
    await comparedRows();
    await user.click(compareButton());
    expect(calls.length).toBeGreaterThan(0);
    expect(calls.every((call) => call.method === 'GET')).toBe(true);
  });
});
