// @vitest-environment jsdom
import { cleanup, configure, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoryboardDoc } from '@/lib/storyboard-doc';
import { StoryboardStudio } from '../StoryboardStudio';
import { DOC_ID, jsonResponse, type FakeCall } from './fake-api';
import { applyTo, noteField, openVersions, pickVersion } from './review-page';
import { PUT, RESTORE, app, keptDoc } from './update-host';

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
    await waitFor(() => expect(reviewMeta()).toContain('Version 1 of 2 · Storyboard'));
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

  it('shows why a restore failed and keeps the current version', async () => {
    app(twoVersions(), { [RESTORE]: () => jsonResponse({ error: 'The version could not be restored.' }, 500) });
    show();
    await screen.findByText('Version 2 of 2');
    const user = userEvent.setup();
    await pickVersion(user, 'v1');
    await user.click(await screen.findByRole('button', { name: 'Restore this version' }));
    expect((await screen.findByRole('alert')).textContent).toBe('The version could not be restored.');
    expect(reviewMeta()).toContain('Version 2 of 2 · Update');
    expect(screen.getByRole('button', { name: 'Restore this version' })).toBeTruthy();
  });
});
