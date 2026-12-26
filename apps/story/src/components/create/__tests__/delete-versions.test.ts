// @vitest-environment jsdom
import { cleanup, configure, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deleteVersionsWords } from '../DeleteVersions';
import { StoryboardStudio } from '../StoryboardStudio';
import { DOC_ID, jsonResponse, type FakeCall, type FakeRoute } from './fake-api';
import { openVersions } from './review-page';
import { app, keptDoc } from './update-host';

configure({ asyncUtilTimeout: 5_000 });

const DELETE = `DELETE /api/storyboards/${DOC_ID}/versions`;
const deletes = (calls: FakeCall[]) => calls.filter((call) => `${call.method} ${call.path}` === DELETE);
const emptied = () => ({ ...keptDoc(), versions: [], currentVersionId: null, notes: [], approvals: [], updatedAt: '2026-12-03T10:00:00.000Z' });

/** Review with v1 and v2, the version menu open. */
async function openMenu(answer: FakeRoute, isSure: boolean) {
  const confirm = vi.fn(() => isSure);
  vi.stubGlobal('confirm', confirm);
  const api = app(keptDoc(), { [DELETE]: answer });
  render(createElement(StoryboardStudio, { initialId: DOC_ID, initialStep: 4 }));
  await screen.findByText('Version 2 of 2');
  const user = userEvent.setup();
  await openVersions(user);
  return { api, confirm, press: async () => user.click(await screen.findByRole('button', { name: 'Delete all versions…' })) };
}

beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Delete all versions', () => {
  it('asks first, then leads to Create without any version', async () => {
    const { api, confirm, press } = await openMenu(() => jsonResponse({ doc: emptied() }), true);
    await press();
    await waitFor(() => expect(screen.queryByText('Version 2 of 2')).toBeNull());
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('all 2 versions'));
    expect(deletes(api.calls).map(({ url }) => url)).toEqual([`/api/storyboards/${DOC_ID}/versions?edition=e1&newest=v2`]);
    expect(screen.getByRole('button', { name: /^3 Create/ }).getAttribute('aria-current')).toBe('step');
    expect(await screen.findAllByRole('checkbox', { name: /^Include scene / })).not.toHaveLength(0);
  });

  it('does nothing without a yes', async () => {
    const { api, press } = await openMenu(() => jsonResponse({ doc: emptied() }), false);
    await press();
    expect(deletes(api.calls)).toEqual([]);
    expect(screen.getByText('Version 2 of 2')).toBeTruthy();
  });

  it('says why it failed and keeps the versions', async () => {
    const { press } = await openMenu(() => jsonResponse({ error: 'The versions could not be deleted.' }, 500), true);
    await press();
    expect((await screen.findByRole('alert')).textContent).toBe('The versions could not be deleted.');
    expect(screen.getByText('Version 2 of 2')).toBeTruthy();
  });

  it('says that it is for good, what stays, and which variant is meant when there are several', () => {
    expect(deleteVersionsWords(1, null)).toContain('Delete the only version, with all key frames');
    expect(deleteVersionsWords(1, null)).not.toContain('variant');
    const several = deleteVersionsWords(3, 'Vertical');
    for (const part of ['all 3 versions of the variant "Vertical"', 'cannot be undone', 'script and the voice stay', 'other variants stay']) expect(several).toContain(part);
  });
});
