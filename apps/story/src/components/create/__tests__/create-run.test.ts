// @vitest-environment jsdom
import type { StoryboardVersion } from '@/lib/storyboard-doc';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StoryboardStudio } from '../StoryboardStudio';
import { ANIMATED, answer, baseRoutes, button, clearPage, CREATE, create, current, defer, ESTIMATE, estimateRoute, failedResponse, GET, keptDoc, POST, posts, PUT, readyDoc, savedResponse, show, stepButtons, stubPage, VERSION, waitForCreate } from './create-host';
import { DOC_ID, fakeApi, jsonResponse, openRun } from './fake-api';
import { PARCEL_ANSWER, PARCEL_NOTES, PARCEL_PROJECT, parcelDoc, asDraft } from './parcel-versions';
import { startUpdate } from './review-page';

beforeEach(stubPage);
afterEach(clearPage);

describe('step 3: the run', () => {
  it('counts the wait beside its estimate, with no create button on the page', async () => {
    const held = defer();
    fakeApi(baseRoutes({ [POST]: () => held.promise }));
    const user = userEvent.setup();
    show();
    await create(user);
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    const progress = await screen.findByRole('group', { name: 'Progress' });
    await waitFor(() => expect(progress.textContent).toMatch(/^Writing the storyboard0:0\d \(about 0:30\)$/));
    act(() => void vi.advanceTimersByTime(23_000));
    await waitFor(() => expect(progress.textContent).toMatch(/^Writing the storyboard0:2\d \(about 0:30\)$/));
    expect(progress.textContent).not.toContain('Scene');
    expect(screen.queryByRole('button', { name: /^Create |^Other options/ })).toBeNull();
    vi.useRealTimers();
    held.resolve(jsonResponse(savedResponse()));
    await waitFor(() => expect(current()).toBe(4));
  });

  it('shows each finished answer of a run in lines, then opens step 4', async () => {
    const run = openRun();
    fakeApi(baseRoutes({ [POST]: () => run.response }));
    const user = userEvent.setup();
    show();
    await create(user);
    const progress = await screen.findByRole('group', { name: 'Progress' });
    act(() => {
      run.send({ type: 'start' });
      run.send({ type: 'answer', number: 1, most: 3, faults: 2 });
    });
    const steps = await within(progress).findByRole('list', { name: 'Finished steps' });
    expect(steps.textContent).toContain('Storyboard written');
    expect(within(progress).getByRole('status').textContent).toBe('Fixing 2 problems · pass 1 of 2');
    act(() => run.send({ type: 'answer', number: 2, most: 3, faults: 0 }));
    await waitFor(() => expect(steps.textContent).toContain('Problems fixed'));
    expect(within(progress).getByRole('status').textContent).toBe('Finishing');
    act(() => run.send({ type: 'result', result: savedResponse() }));
    await waitFor(() => expect(current()).toBe(4));
    expect(screen.getByText('Kept as version v1 · 22 s · $0.04')).toBeTruthy();
  });

  it('opens step 4 with the answers, the scenes and the kept version, and asks for estimates again', async () => {
    const replace = vi.spyOn(window.history, 'replaceState');
    const api = fakeApi(baseRoutes({ [POST]: () => jsonResponse(savedResponse()) }));
    const user = userEvent.setup();
    show();
    await create(user);
    await waitFor(() => expect(current()).toBe(4));
    expect(replace).toHaveBeenLastCalledWith(null, '', `/create?id=${DOC_ID}&step=4`);
    const progress = screen.getByRole('status', { name: 'Progress' });
    expect(within(progress).getByText('Answer 1: 2 faults, asked again (12 s)')).toBeTruthy();
    expect(within(progress).getByText('Answer 2: passes the checks (10 s)')).toBeTruthy();
    expect(within(progress).getByText('✓ Scene 1 · In the warehouse · 2 key frames')).toBeTruthy();
    expect(within(progress).getByText('Kept as version v1 · 22 s · $0.04')).toBeTruthy();
    expect(stepButtons()[3]?.textContent).toContain('Version 1 of 1 · Storyboard');
    await waitFor(() => expect(api.calls.filter((call) => call.path.endsWith('/estimate')).length).toBeGreaterThan(1));
  });

  it('asks for every scene after a change of shape, on the version whose shape is another', async () => {
    const doc = parcelDoc();
    const tall = { ...doc, settings: { ...doc.settings, format: { shape: '9:16', staging: { kind: 'content' } } } };
    const api = fakeApi(baseRoutes({ [GET]: () => jsonResponse({ doc: tall }), [POST]: () => jsonResponse(failedResponse()) }));
    const user = userEvent.setup();
    show();
    await create(user);
    await screen.findByRole('alert');
    expect(posts(api)[0]?.body).toEqual({ mode: 'key-frames', storyboardId: DOC_ID, editionId: 'e1', sceneIds: doc.scenes.map(({ id }) => id), basedOn: 'v1', stream: true });
  });

  it('opens step 4 after the animated draft is kept, posting the animated mode', async () => {
    const api = fakeApi(
      baseRoutes({
        [POST]: () => jsonResponse(savedResponse('animated')),
        [VERSION]: () => jsonResponse({ version: asDraft(keptDoc().versions[0] as StoryboardVersion), answer: PARCEL_ANSWER, project: PARCEL_PROJECT }),
      }),
    );
    const user = userEvent.setup();
    show();
    await create(user, ANIMATED);
    await waitFor(() => expect(current()).toBe(4));
    await waitFor(() => expect(screen.getByRole('button', { name: 'With speech timing' }).getAttribute('title')).toMatch(/^The moves/));
    expect(await screen.findByRole('button', { name: 'Play' })).toBeTruthy();
    expect(posts(api)[0]?.body).toEqual({ mode: 'animated', storyboardId: DOC_ID, editionId: 'e1', stream: true });
  });

  it('stays on step 3 with an alert when nothing passed the checks, and the buttons work again', async () => {
    fakeApi(baseRoutes({ [POST]: () => jsonResponse(failedResponse()) }));
    const user = userEvent.setup();
    show();
    await create(user);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('No answer passed the checks in 3 answers:\nf3\nf4\nf5');
    expect(screen.getByText('Answer 3: 4 faults (12 s)')).toBeTruthy();
    expect(current()).toBe(3);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: CREATE }).disabled).toBe(false);
  });

  it("shows the route's sentence for a full storyboard and for a model error", async () => {
    let status = 409;
    fakeApi(baseRoutes({ [POST]: () => (status === 409 ? jsonResponse({ error: 'This storyboard has the most versions it can keep.' }, 409) : jsonResponse({ error: 'The model did not answer.', kind: 'unavailable' }, 502)) }));
    const user = userEvent.setup();
    show();
    await create(user);
    expect((await screen.findByRole('alert')).textContent).toBe('This storyboard has the most versions it can keep.');
    status = 502;
    await create(user);
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('The model did not answer.'));
  });

  it('keeps the author on step 2 when the answer arrives there, and shows the outcome back on step 3', async () => {
    const held = defer();
    fakeApi(baseRoutes({ [POST]: () => held.promise }));
    const user = userEvent.setup();
    show();
    await create(user);
    await user.click(await screen.findByRole('button', { name: /^2 Script/ }));
    expect(current()).toBe(2);
    held.resolve(jsonResponse(savedResponse()));
    await waitFor(() => expect(stepButtons()[3]?.disabled).toBe(false));
    expect(current()).toBe(2);
    expect(stepButtons()[3]?.textContent).toContain('Version 1 of 1 · Storyboard');
    await user.click(stepButtons()[2] as HTMLElement);
    expect(await screen.findByText('Kept as version v1 · 22 s · $0.04')).toBeTruthy();
  });
});

describe('step 3: the place of a run', () => {
  it('gives its title the focus and keeps the look', async () => {
    fakeApi(baseRoutes({ [POST]: () => defer().promise }));
    const user = userEvent.setup();
    show();
    await create(user);
    const title = await screen.findByRole('heading', { name: 'Creating key frames for 2 scenes' });
    await waitFor(() => expect(document.activeElement).toBe(title));
    expect(screen.getByText('You can keep writing. This run uses the words as they were when it started.')).toBeTruthy();
    expect(screen.getByText('Business presentation, Balanced, Midnight, Inter')).toBeTruthy();
  });

  it('names an animated draft', async () => {
    fakeApi(baseRoutes({ [POST]: () => defer().promise }));
    const user = userEvent.setup();
    show();
    await create(user, ANIMATED);
    expect(await screen.findByRole('heading', { name: 'Creating the animated draft' })).toBeTruthy();
  });

  it('names an update started in Review, and takes no focus on the way in', async () => {
    const doc = parcelDoc({ notes: PARCEL_NOTES });
    fakeApi(baseRoutes({ [GET]: () => jsonResponse({ doc }), [PUT]: () => jsonResponse({ doc }), [POST]: () => defer().promise }));
    const user = userEvent.setup();
    render(createElement(StoryboardStudio, { initialId: DOC_ID, initialStep: 4 }));
    await screen.findByRole('tab', { name: 'Notes' });
    await startUpdate(user);
    await screen.findByText('Writing the changes');
    await user.click(stepButtons()[2] as HTMLElement);
    const title = await screen.findByRole('heading', { name: 'Updating from your notes' });
    expect(document.activeElement).not.toBe(title);
  });

  it('puts a failure under the button and gives it the focus; Hide leaves the focus on the panel', async () => {
    fakeApi(baseRoutes({ [POST]: () => jsonResponse(failedResponse()) }));
    const user = userEvent.setup();
    show();
    await create(user);
    const alert = await screen.findByRole('alert');
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('status', { name: 'Progress' })));
    expect(screen.getByText('The key frames were not created.')).toBeTruthy();
    expect(button('Other options').getAttribute('aria-expanded')).toBe('false');
    expect(button(CREATE).compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await user.click(button('Hide'));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Key frames' }));
  });

  it('starts nothing on Enter after a failed animated draft, and keeps Other options open', async () => {
    const api = fakeApi(baseRoutes({ [POST]: () => jsonResponse({ ...failedResponse(), mode: 'animated' }) }));
    const user = userEvent.setup();
    show();
    await create(user, ANIMATED);
    await screen.findByRole('alert');
    expect(screen.getByText('The animated draft was not created.')).toBeTruthy();
    expect(button(ANIMATED).disabled).toBe(false);
    expect(document.activeElement).toBe(screen.getByRole('status', { name: 'Progress' }));
    await user.keyboard('{Enter}');
    await user.keyboard(' ');
    expect(posts(api)).toHaveLength(1);
  });

  it('keeps the estimate of its start after a change of step', async () => {
    let isStarted = false;
    const api = fakeApi(baseRoutes({ [ESTIMATE]: (init, url) => (isStarted ? jsonResponse({ error: 'No guide.' }, 500) : estimateRoute()(init, url)), [POST]: () => defer().promise }));
    const user = userEvent.setup();
    show();
    await create(user);
    isStarted = true;
    const estimates = () => api.calls.filter((call) => call.path.endsWith('/estimate')).length;
    const before = estimates();
    await user.click(stepButtons()[1] as HTMLElement);
    await user.click(stepButtons()[2] as HTMLElement);
    await waitFor(() => expect(estimates()).toBeGreaterThan(before));
    expect((await screen.findByRole('group', { name: 'Progress' })).textContent).toContain('(about 0:30)');
  });

  it('leaves the focus where the author went during the run', async () => {
    const held = defer();
    fakeApi(baseRoutes({ [POST]: () => held.promise }));
    const user = userEvent.setup();
    show();
    await create(user);
    const name = screen.getByRole('textbox', { name: 'Storyboard name' });
    await user.click(name);
    held.resolve(jsonResponse(failedResponse()));
    await screen.findByRole('alert');
    await waitFor(() => expect(document.activeElement).toBe(name));
  });
});

describe('step 3: the flush', () => {
  it('sends no run while the last change is still being saved', async () => {
    const held = defer();
    const api = fakeApi(baseRoutes({ [PUT]: () => held.promise, [POST]: () => jsonResponse(failedResponse()) }));
    const user = userEvent.setup();
    show();
    await waitForCreate();
    await user.type(screen.getByRole('textbox', { name: 'Storyboard name' }), 'X');
    await create(user);
    await waitFor(() => expect(api.calls.some((call) => call.method === 'PUT')).toBe(true));
    await act(async () => {
      await new Promise((done) => setTimeout(done, 50));
    });
    expect(posts(api)).toHaveLength(0);
    held.resolve(jsonResponse({ doc: { ...readyDoc(), name: 'Q3 reviewX' } }));
    await waitFor(() => expect(posts(api)).toHaveLength(1));
  });
});
