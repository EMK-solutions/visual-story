// @vitest-environment jsdom
import { cleanup, configure, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newStoryboard } from '@/lib/storyboard-doc';
import { StoryboardStudio } from '../StoryboardStudio';
import { DOC_ID, fakeApi, jsonResponse, savedIn, storedDoc } from './fake-api';
import { openFrame, openVersions, pickVersion } from './review-page';
import { PARCEL_ANSWER, PARCEL_PROJECT, PARCEL_V1, parcelDoc } from './parcel-versions';

/** Whether the page has a take, as if one had been recorded. */
const recorded = vi.hoisted(() => ({ hasTake: false }));
vi.mock('../use-recordings', async (original) => {
  const real = await original<typeof import('../use-recordings')>();
  return {
    ...real,
    useRecordings: (options: Parameters<typeof real.useRecordings>[0]) => {
      const recordings = real.useRecordings(options);
      return recorded.hasTake ? { ...recordings, hasUnsaved: true } : recordings;
    },
  };
});

// The autosave waits 800 ms before it saves.
configure({ asyncUtilTimeout: 5_000 });

const summary = (id: string, name: string, scenes: number) => ({ id, name, updatedAt: '2026-12-01T10:00:00.000Z', scenes, versions: 1, editions: ['Original'] });
const show = (initialId: string | null = null, initialStep: 1 | 2 | 3 | 4 = 1) => render(createElement(StoryboardStudio, { initialId, initialStep }));
const GET = `GET /api/storyboards/${DOC_ID}`;
const PUT = `PUT /api/storyboards/${DOC_ID}`;

// The samples of the Brief are drawn on a stage that measures itself.
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => {
  recorded.hasTake = false;
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('the Storyboard studio', () => {
  it('lists the storyboards with their counts', async () => {
    fakeApi({ 'GET /api/storyboards': () => jsonResponse({ storyboards: [summary(DOC_ID, 'Q3 review', 2), summary('plan-aaaaaa', 'Plan', 0)] }) });
    show();
    expect(await screen.findByText('Q3 review')).toBeTruthy();
    expect(screen.getByText('Plan')).toBeTruthy();
    expect(document.body.textContent).toContain('2 scenes · 1 version');
  });

  it('says so when there are none', async () => {
    fakeApi({ 'GET /api/storyboards': () => jsonResponse({ storyboards: [] }) });
    show();
    expect(await screen.findByText('No storyboards yet.')).toBeTruthy();
  });

  it('makes a new storyboard, opens it at step 1 and writes the URL', async () => {
    const replace = vi.spyOn(window.history, 'replaceState');
    const created = { ...newStoryboard(DOC_ID, 'Q3 review', new Date('2026-12-01T10:00:00.000Z')) };
    const api = fakeApi({
      'GET /api/storyboards': () => jsonResponse({ storyboards: [] }),
      'POST /api/storyboards': () => jsonResponse({ doc: created }, 201),
      [GET]: () => jsonResponse({ doc: created }),
    });
    const user = userEvent.setup();
    show();
    await user.type(await screen.findByRole('textbox', { name: 'Name' }), 'Q3 review');
    await user.click(screen.getByRole('button', { name: 'New storyboard' }));
    const name = await screen.findByRole<HTMLInputElement>('textbox', { name: 'Storyboard name' });
    expect(name.value).toBe('Q3 review');
    expect(api.calls.find((call) => call.method === 'POST')?.body).toEqual({ name: 'Q3 review' });
    expect(replace).toHaveBeenLastCalledWith(null, '', `/create?id=${DOC_ID}&step=1`);
  });

  it('opens a storyboard from its row', async () => {
    fakeApi({ 'GET /api/storyboards': () => jsonResponse({ storyboards: [summary(DOC_ID, 'Q3 review', 0)] }), [GET]: () => jsonResponse({ doc: storedDoc() }) });
    const user = userEvent.setup();
    show();
    await user.click(await screen.findByRole('button', { name: /Q3 review/ }));
    expect((await screen.findByRole<HTMLInputElement>('textbox', { name: 'Storyboard name' })).value).toBe('Q3 review');
  });

  it('opens steps 1 to 3, disables step 4 without versions, marks step 1 and switches to step 2', async () => {
    const replace = vi.spyOn(window.history, 'replaceState');
    fakeApi({ [GET]: () => jsonResponse({ doc: storedDoc({ versions: [], currentVersionId: null }) }) });
    const user = userEvent.setup();
    show(DOC_ID);
    const steps = await screen.findByRole('navigation', { name: 'Steps' });
    const buttons = Array.from(steps.querySelectorAll('button'));
    expect(buttons.map((button) => button.disabled)).toEqual([false, false, false, true]);
    expect(buttons[0]?.getAttribute('aria-current')).toBe('step');
    await user.click(buttons[1] as HTMLElement);
    expect(buttons[1]?.getAttribute('aria-current')).toBe('step');
    expect(buttons[0]?.hasAttribute('aria-current')).toBe(false);
    expect(replace).toHaveBeenLastCalledWith(null, '', `/create?id=${DOC_ID}&step=2`);
  });

  it('opens step 4 once a version exists', async () => {
    fakeApi({ [GET]: () => jsonResponse({ doc: storedDoc() }), 'GET /api/storyboards/q3-review-1a2b3c/estimate': () => jsonResponse({ problem: null, segments: 0, estimates: null }) });
    show(DOC_ID);
    const steps = await screen.findByRole('navigation', { name: 'Steps' });
    const buttons = Array.from(steps.querySelectorAll('button'));
    expect(buttons[3]?.disabled).toBe(false);
    expect(buttons[3]?.textContent).toContain('Version 1 of 1 · Storyboard');
  });

  it('views another version at step 4 by a GET alone and keeps the current version', async () => {
    const first = storedDoc().versions[0] as NonNullable<ReturnType<typeof storedDoc>['versions'][0]>;
    const second = { ...first, id: 'v2', answerFile: 'v2.answer.json', createdAt: '2026-12-01T12:00:00.000Z' };
    const doc = storedDoc({ versions: [first, second], currentVersionId: 'v2' });
    const api = fakeApi({
      [GET]: () => jsonResponse({ doc }),
      [`${GET}/estimate`]: () => jsonResponse({ problem: null, segments: 0, estimates: null }),
      [`${GET}/versions/v1`]: () => jsonResponse({ version: first, answer: null, project: null }),
      [`${GET}/versions/v2`]: () => jsonResponse({ version: second, answer: null, project: null }),
    });
    const user = userEvent.setup();
    show(DOC_ID, 4);
    await screen.findByText('Version 2 of 2');
    await pickVersion(user, 'v1');
    await screen.findByText('Version 1 of 2');
    expect(api.calls.some((call) => call.path.endsWith('/versions/v1'))).toBe(true);
    expect(api.calls.filter((call) => call.method === 'PUT' || call.method === 'POST')).toHaveLength(0);
    const steps = screen.getByRole('navigation', { name: 'Steps' });
    expect(Array.from(steps.querySelectorAll('button'))[3]?.textContent).toContain('Version 1 of 2');
    await openVersions(user);
    const options = Array.from(screen.getByLabelText<HTMLSelectElement>('Version').options).map((option) => option.textContent ?? '');
    expect(options.find((text) => text.startsWith('v2'))).toContain('(current)');
  });

  it('has one page and the same head at each step, and opens step 4 from the row', async () => {
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
    fakeApi({
      [GET]: () => jsonResponse({ doc: storedDoc() }),
      [`${GET}/estimate`]: () => jsonResponse({ problem: null, segments: 0, estimates: null }),
      [`${GET}/versions/v1`]: () => jsonResponse({ version: storedDoc().versions[0], answer: null, project: null }),
    });
    const user = userEvent.setup();
    const { container } = show(DOC_ID, 1);
    const titles = ['Brief', 'Script', 'Create', 'Review'];
    for (const [index, title] of titles.entries()) {
      await user.click(await screen.findByRole('button', { name: new RegExp(`^${index + 1} ${title}`) }));
      if (index === 3) await screen.findByText('This version has no pictures.');
      else expect(screen.getByRole('region', { name: title })).toBeTruthy();
      expect(container.querySelectorAll('div.review-page')).toHaveLength(1);
      expect(container.querySelectorAll('.review-page header')).toHaveLength(1);
      expect(screen.getByRole('button', { name: 'All storyboards' })).toBeTruthy();
      expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Storyboard name' }).value).toBe('Q3 review');
      expect(screen.getByRole('status').textContent).toBe('Saved');
      const steps = [...screen.getByRole('navigation', { name: 'Steps' }).querySelectorAll('button')];
      expect(steps.map((step) => step.querySelector('span')?.textContent)).toEqual(titles.map((name, at) => `${at + 1} ${name}`));
      expect(steps.findIndex((step) => step.getAttribute('aria-current') === 'step')).toBe(index);
      expect(steps[3]?.textContent).toContain('Version 1 of 1 · Storyboard');
      expect(screen.queryByRole('button', { name: /^Back: / })).toBeNull();
    }
  });

  it('keeps the open scene and the collapsed list of step 2 through a change of step', async () => {
    const scenes = ['One', 'Two'].map((title, index) => ({ id: `scene-${index}`, title, shows: '', speech: 'Words.' }));
    fakeApi({ [GET]: () => jsonResponse({ doc: storedDoc({ scenes }) }), 'GET /api/storyboard-examples': () => jsonResponse({ examples: [] }) });
    const user = userEvent.setup();
    show(DOC_ID, 2);
    await user.click(await screen.findByRole('button', { name: /^2 Two/ }));
    await user.click(screen.getByRole('button', { name: 'Hide the scene list' }));
    await user.click(screen.getByRole('button', { name: /^1 Brief/ }));
    expect(screen.queryByRole('region', { name: 'Scene 2' })).toBeNull();
    await user.click(screen.getByRole('button', { name: /^2 Script/ }));
    expect(screen.getByRole('region', { name: 'Scene 2' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Show the scene list' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Scene 2 Two' }).getAttribute('aria-current')).toBe('true');
  });

  it('shows step 3 when step 4 is asked for and there is no version', async () => {
    const replace = vi.spyOn(window.history, 'replaceState');
    fakeApi({ [GET]: () => jsonResponse({ doc: storedDoc({ versions: [], currentVersionId: null }) }), 'GET /api/storyboards/q3-review-1a2b3c/estimate': () => jsonResponse({ problem: null, segments: 0, estimates: null }) });
    show(DOC_ID, 4);
    expect(await screen.findByRole('region', { name: 'Create' })).toBeTruthy();
    await waitFor(() => expect(replace).toHaveBeenLastCalledWith(null, '', `/create?id=${DOC_ID}&step=3`));
  });

  it('says no such storyboard and goes back to the list', async () => {
    const replace = vi.spyOn(window.history, 'replaceState');
    fakeApi({ 'GET /api/storyboards': () => jsonResponse({ storyboards: [] }) });
    const user = userEvent.setup();
    show(DOC_ID);
    expect(await screen.findByText('No such storyboard.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'All storyboards' }));
    expect(await screen.findByText('No storyboards yet.')).toBeTruthy();
    expect(replace).toHaveBeenLastCalledWith(null, '', '/create');
  });

  it('asks before it leaves a recording that is not saved, and only then', async () => {
    fakeApi({ 'GET /api/storyboards': () => jsonResponse({ storyboards: [] }), [GET]: () => jsonResponse({ doc: storedDoc() }) });
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    const user = userEvent.setup();
    recorded.hasTake = true;
    const first = show(DOC_ID);
    const back = () => screen.findByRole('button', { name: 'All storyboards' });
    await user.click(await back());
    expect(confirm).toHaveBeenLastCalledWith('Some sound is not saved yet and would be lost. Leave anyway?');
    expect(screen.getByRole('textbox', { name: 'Storyboard name' })).toBeTruthy();
    await user.click(await back());
    expect(await screen.findByText('No storyboards yet.')).toBeTruthy();
    first.unmount();
    recorded.hasTake = false;
    show(DOC_ID);
    await user.click(await back());
    expect(await screen.findByText('No storyboards yet.')).toBeTruthy();
    expect(confirm).toHaveBeenCalledTimes(2);
  });

  it('saves a rename: Saving…, then Saved, and PUTs the name', async () => {
    const api = fakeApi({ [GET]: () => jsonResponse({ doc: storedDoc() }), [PUT]: () => jsonResponse({ doc: storedDoc({ name: 'Q3 reviewX' }) }) });
    const user = userEvent.setup();
    show(DOC_ID);
    await user.type(await screen.findByRole('textbox', { name: 'Storyboard name' }), 'X');
    expect(screen.getByRole('status').textContent).toBe('Saving…');
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Saved'));
    expect((api.calls.find((call) => call.method === 'PUT')?.body as { name: string }).name).toBe('Q3 reviewX');
  });

  it('shows Not saved with Retry after a 500 and sends again', async () => {
    let puts = 0;
    const api = fakeApi({
      [GET]: () => jsonResponse({ doc: storedDoc() }),
      [PUT]: () => (++puts === 1 ? jsonResponse({ error: 'The storyboard could not be saved.' }, 500) : jsonResponse({ doc: storedDoc({ name: 'Q3 reviewX' }) })),
    });
    const user = userEvent.setup();
    show(DOC_ID);
    await user.type(await screen.findByRole('textbox', { name: 'Storyboard name' }), 'X');
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Not saved: The storyboard could not be saved.'));
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Saved'));
    expect(api.calls.filter((call) => call.method === 'PUT')).toHaveLength(2);
  });
});

describe('notes and approvals at step 4', () => {
  it('saves an approval and a frame note in one PUT after the autosave wait, without the current version', async () => {
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
    const api = fakeApi({
      [GET]: () => jsonResponse({ doc: parcelDoc() }),
      [`${GET}/estimate`]: () => jsonResponse({ problem: null, segments: 0, estimates: null }),
      [`${GET}/versions/v1`]: () => jsonResponse({ version: PARCEL_V1, answer: PARCEL_ANSWER, project: PARCEL_PROJECT }),
      [PUT]: (init) => jsonResponse({ doc: savedIn(parcelDoc(), init) }),
    });
    const user = userEvent.setup();
    show(DOC_ID, 4);
    await openFrame(user, '1.1');
    await user.click(screen.getByRole('button', { name: 'Approve frame' }));
    await openFrame(user, '1.2');
    await user.type(screen.getByRole('textbox', { name: 'Note on frame 1.2' }), 'Bigger');
    await waitFor(() => expect(api.calls.some((call) => call.method === 'PUT')).toBe(true));
    await waitFor(() => expect(screen.getByText('Saved')).toBeTruthy());
    const puts = api.calls.filter((call) => call.method === 'PUT');
    expect(puts).toHaveLength(1);
    const body = puts[0]?.body as Record<string, unknown>;
    expect(body.approvals).toEqual([{ versionId: 'v1', frameId: 'p1', at: expect.any(String) }]);
    expect(body.notes).toEqual([expect.objectContaining({ scope: 'frame', target: 'p2', versionId: 'v1', text: 'Bigger' })]);
    expect('currentVersionId' in body).toBe(false);
  }, 15_000);

  it('sends nothing for blank text in an empty note box', async () => {
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
    const api = fakeApi({
      [GET]: () => jsonResponse({ doc: parcelDoc() }),
      [`${GET}/estimate`]: () => jsonResponse({ problem: null, segments: 0, estimates: null }),
      [`${GET}/versions/v1`]: () => jsonResponse({ version: PARCEL_V1, answer: PARCEL_ANSWER, project: PARCEL_PROJECT }),
      [PUT]: (init) => jsonResponse({ doc: savedIn(parcelDoc(), init) }),
    });
    const user = userEvent.setup();
    show(DOC_ID, 4);
    await user.type(await screen.findByRole('textbox', { name: 'Note on frame 1.1' }), '   ');
    await new Promise((resolve) => setTimeout(resolve, 1_200));
    expect(api.calls.filter((call) => call.method === 'PUT')).toHaveLength(0);
    expect(screen.queryByText('Saving…')).toBeNull();
  }, 15_000);
});
