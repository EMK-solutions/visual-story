// @vitest-environment jsdom
import { cleanup, configure, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoryboardDoc } from '@/lib/storyboard-doc';
import { StoryboardStudio } from '../StoryboardStudio';
import { DOC_ID, jsonResponse, type FakeCall } from './fake-api';
import { HALL_SCENES, PARCEL_V1, SCENES_ANSWER, SCENES_PROJECT, scenesVersion } from './parcel-versions';
import { applyTo, noteField, openFrame, openVersions, pickVersion } from './review-page';
import { GET, LATER, PUT, RESTORE, app, keptDoc, withNotes } from './update-host';

// The autosave waits 800 ms before it saves.
configure({ asyncUtilTimeout: 5_000 });

const show = () => render(createElement(StoryboardStudio, { initialId: DOC_ID, initialStep: 4 }));
const sentTo = (calls: FakeCall[], key: string) => calls.filter((call) => `${call.method} ${call.path}` === key);
const reviewMeta = () => Array.from(screen.getByRole('navigation', { name: 'Steps' }).querySelectorAll('button'))[3]?.textContent ?? '';

beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Restore this version', () => {
  const twoVersions = () => keptDoc();

  it('makes a viewed version current with one POST, and no later PUT carries the current version', async () => {
    const restored = { ...twoVersions(), currentVersionId: 'v1', updatedAt: '2026-12-03T10:00:00.000Z' };
    const api = app(twoVersions(), { [RESTORE]: () => jsonResponse({ doc: restored }) });
    show();
    await screen.findByText('Version 2 of 2');
    const user = userEvent.setup();
    await openVersions(user);
    expect(screen.queryByRole('button', { name: 'Restore this version' })).toBeNull();
    await pickVersion(user, 'v1');
    await user.click(await screen.findByRole('button', { name: 'Restore this version' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Restore this version' })).toBeNull());
    expect(reviewMeta()).toContain('Version 1 of 2 · Storyboard');
    expect(sentTo(api.calls, RESTORE).map((call) => call.body)).toEqual([{ versionId: 'v1' }]);
    expect(screen.queryByRole('button', { name: 'Restore this version' })).toBeNull();
    const options = Array.from(screen.getByLabelText<HTMLSelectElement>('Version').options).map((option) => option.textContent ?? '');
    expect(options.find((text) => text.startsWith('v1'))).toContain('(current)');
    expect(options.find((text) => text.startsWith('v2'))).toContain('v2 · Update of v1 ·');
    await screen.findByRole('group', { name: 'Applies to' });
    await applyTo(user, 'Whole story');
    await user.type(noteField(), 'Calmer');
    await waitFor(() => expect(sentTo(api.calls, PUT)).toHaveLength(1));
    expect('currentVersionId' in (sentTo(api.calls, PUT)[0]?.body as object)).toBe(false);
  }, 15_000);

  it('makes a scene the restored version does not have a place in Review and a tick in Create; the script and the notes stay', async () => {
    const version = scenesVersion();
    const doc = withNotes({
      scenes: HALL_SCENES,
      versions: [PARCEL_V1, version],
      currentVersionId: 'v2',
      notes: [{ id: 'n-hall', scope: 'frame', target: 'h1', versionId: 'v2', text: 'A larger hall.', at: LATER }],
    });
    const restored: StoryboardDoc = { ...doc, currentVersionId: 'v1', updatedAt: '2026-12-03T10:00:00.000Z' };
    const api = app(doc, {
      [RESTORE]: () => jsonResponse({ doc: restored }),
      [`${GET}/versions/v2`]: () => jsonResponse({ version, answer: SCENES_ANSWER, project: SCENES_PROJECT }),
    });
    show();
    const user = userEvent.setup();
    await openFrame(user, '2.1');
    expect(screen.queryByRole('button', { name: /no key frames yet$/ })).toBeNull();
    await pickVersion(user, 'v1');
    await user.click(await screen.findByRole('button', { name: 'Restore this version' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Restore this version' })).toBeNull());
    expect(await screen.findByRole('button', { name: 'Scene At the sorting hall, no key frames yet' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /^3 Create/ }));
    expect(await screen.findByRole('button', { name: 'Create key frames for 1 scene' })).toBeTruthy();
    expect(screen.getAllByRole<HTMLInputElement>('checkbox', { name: /^Include scene / }).map((one) => one.checked)).toEqual([false, true, false]);
    await user.click(screen.getByRole('button', { name: /^4 Review/ }));
    await pickVersion(user, 'v2');
    await openFrame(user, '2.1');
    expect(noteField().value).toBe('A larger hall.');
    expect(sentTo(api.calls, PUT)).toEqual([]);
  }, 15_000);

  it('shows why a restore failed and keeps the current version', async () => {
    app(twoVersions(), { [RESTORE]: () => jsonResponse({ error: 'The version could not be restored.' }, 500) });
    show();
    await screen.findByText('Version 2 of 2');
    const user = userEvent.setup();
    await pickVersion(user, 'v1');
    await user.click(await screen.findByRole('button', { name: 'Restore this version' }));
    expect((await screen.findByRole('alert')).textContent).toBe('The version could not be restored.');
    const options = Array.from(screen.getByLabelText<HTMLSelectElement>('Version').options).map((option) => option.textContent ?? '');
    expect(options.find((text) => text.startsWith('v2'))).toContain('(current)');
    expect(screen.getByRole('button', { name: 'Restore this version' })).toBeTruthy();
  });
});
