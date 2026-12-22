// @vitest-environment jsdom
import { cleanup, configure, render, screen, waitFor } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoryboardDoc, StoryboardNote, StoryboardSave, StoryboardVersion } from '@/lib/storyboard-doc';
import { StoryboardStudio } from '../StoryboardStudio';
import { DOC_ID, jsonResponse, savedIn, type FakeCall, type FakeRoute } from './fake-api';
import { PARCEL_ANSWER, PARCEL_APPROVALS, PARCEL_NOTES, PARCEL_PROJECT, PARCEL_SCENES, PARCEL_V1 } from './parcel-versions';
import { openFrame, tickAll } from './review-page';
import { AGENT, GET, LATER, PUT, app, withNotes } from './update-host';

/** The notes and approvals the server copied to a new version stay when the page saves (SS P6.0, P6 review). */

// The autosave waits 800 ms before it saves.
configure({ asyncUtilTimeout: 5_000 });

/** v2: the second scene made again on v1, the first kept with its approvals and a copied note. */
const V2: StoryboardVersion = {
  ...PARCEL_V1,
  id: 'v2',
  createdAt: LATER,
  mode: 'scenes',
  basedOn: 'v1',
  scenes: [
    { sceneId: PARCEL_SCENES[0]?.id ?? null, title: 'In the warehouse', shows: '', first: 1, last: 2, answerSceneId: 'warehouse' },
    { sceneId: PARCEL_SCENES[1]?.id ?? null, title: 'On the road', shows: '', first: 3, last: 4, answerSceneId: 'delivery' },
  ],
  kept: { scenes: ['warehouse'], frames: ['p1', 'p2'] },
  answerFile: 'v2.answer.json',
  projectFile: 'v2.project.json',
};
const COPIED: StoryboardNote = { id: 'n-copied', scope: 'key-visual', target: 'parcel', versionId: 'v2', text: 'Make the parcel green.', at: LATER };
const APPROVED = ['p1', 'p2'].map((frameId) => ({ versionId: 'v2', frameId, at: LATER }));
const NOTES = [...PARCEL_NOTES, COPIED];
const APPROVALS = [...PARCEL_APPROVALS, ...APPROVED];
/** The storyboard as the server has it once the run is over. */
const keptDoc = (): StoryboardDoc => withNotes({ versions: [PARCEL_V1, V2], currentVersionId: 'v2', updatedAt: LATER, notes: NOTES, approvals: APPROVALS });

const answer = (doc: StoryboardDoc) =>
  jsonResponse({
    ok: true,
    done: true,
    mode: 'key-frames',
    basedOn: 'v1',
    attempts: [{ seconds: 10, answerChars: 100, faults: [] }],
    project: PARCEL_PROJECT,
    projectAttempt: 1,
    model: 'gpt-6.2-sol',
    costUsd: null,
    seconds: 10,
    saved: { doc, version: V2 },
  });
const readV2 = { [`${GET}/versions/v2`]: () => jsonResponse({ version: V2, answer: PARCEL_ANSWER, project: PARCEL_PROJECT }) };
const puts = (calls: FakeCall[]) => calls.filter((call) => `${call.method} ${call.path}` === PUT).map((call) => call.body as StoryboardSave);

/** Create with v1 only, and a server that writes what is saved into the storyboard with v2. */
function show(routes: Record<string, FakeRoute> = {}) {
  let stored = keptDoc();
  const save: FakeRoute = (init) => jsonResponse({ doc: (stored = { ...savedIn(stored, init), updatedAt: '2026-12-02T12:00:01.000Z' }) });
  const api = app(withNotes(), { ...readV2, [PUT]: save, ...routes });
  render(createElement(StoryboardStudio, { initialId: DOC_ID, initialStep: 3 }));
  return { api, user: userEvent.setup(), save, stored: () => stored };
}

async function start(user: UserEvent): Promise<void> {
  await tickAll(user);
  const button = await screen.findByRole<HTMLButtonElement>('button', { name: /^Create key frames for/ });
  await waitFor(() => expect(button.disabled).toBe(false));
  await user.click(button);
}
const rename = (user: UserEvent, text: string) => user.type(screen.getByRole('textbox', { name: 'Storyboard name' }), text);

beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('the marks of a kept run of scenes', () => {
  it('are in the next save, each once', async () => {
    const { api, user } = show({ [AGENT]: () => answer(keptDoc()) });
    await start(user);
    await screen.findByText('Version 2 of 2');
    await rename(user, 'X');
    await waitFor(() => expect(puts(api.calls)).toHaveLength(1));
    expect(puts(api.calls)[0]).toMatchObject({ notes: NOTES, approvals: APPROVALS, knownVersionId: 'v2' });
  }, 15_000);

  it('outlive a save that left before the answer of the run and arrives after it', async () => {
    let release: (response: Response) => void = () => undefined;
    let answerSave: () => void = () => undefined;
    let saves = 0;
    const page = show({
      [AGENT]: () => new Promise<Response>((resolve) => (release = resolve)),
      [PUT]: (init, url) => {
        const saved = page.save(init, url) as Response;
        saves += 1;
        return saves === 1 ? new Promise<Response>((resolve) => (answerSave = () => resolve(saved))) : saved;
      },
    });
    const { api, user, stored } = page;
    await start(user);
    await waitFor(() => expect(api.calls.some((call) => call.method === 'POST')).toBe(true));
    await rename(user, 'X');
    await waitFor(() => expect(puts(api.calls)).toHaveLength(1));
    expect(puts(api.calls)[0]).toMatchObject({ notes: PARCEL_NOTES, knownVersionId: 'v1' });
    release(answer(keptDoc()));
    await screen.findByText('Version 2 of 2');
    answerSave();
    await rename(user, 'Y');
    await waitFor(() => expect(puts(api.calls)).toHaveLength(2));
    expect(puts(api.calls)[1]).toMatchObject({ name: 'ParcelXY', notes: NOTES, approvals: APPROVALS });
    expect(stored()).toMatchObject({ notes: NOTES, approvals: APPROVALS });
  }, 15_000);
});

describe('a page opened again during a run', () => {
  it('gets the marks with the answer of its first save, and keeps them with the second', async () => {
    const { api, user, stored } = show();
    await rename(await ready(user), 'X');
    await waitFor(() => expect(puts(api.calls)).toHaveLength(1));
    expect(puts(api.calls)[0]).toMatchObject({ notes: PARCEL_NOTES, approvals: PARCEL_APPROVALS, knownVersionId: 'v1' });
    await user.click(screen.getByRole('button', { name: /^4 Review/ }));
    await screen.findByText('Version 2 of 2');
    await rename(user, 'Y');
    await waitFor(() => expect(puts(api.calls)).toHaveLength(2));
    expect(puts(api.calls)[1]).toMatchObject({ notes: NOTES, approvals: APPROVALS, knownVersionId: 'v2' });
    expect(stored()).toMatchObject({ notes: NOTES, approvals: APPROVALS });
  }, 15_000);

  it('does not bring back an approval that the author takes back on the new version', async () => {
    const { api, user, stored } = show();
    await rename(await ready(user), 'X');
    await waitFor(() => expect(puts(api.calls)).toHaveLength(1));
    await user.click(screen.getByRole('button', { name: /^4 Review/ }));
    await openFrame(user, '1.1');
    await user.click(screen.getByRole('button', { name: 'Take back approval' }));
    await waitFor(() => expect(puts(api.calls)).toHaveLength(2));
    const left = APPROVALS.filter(({ versionId, frameId }) => versionId !== 'v2' || frameId !== 'p1');
    expect(stored().approvals).toEqual(left);
    await rename(user, 'Y');
    await waitFor(() => expect(puts(api.calls)).toHaveLength(3));
    expect(stored().approvals).toEqual(left);
  }, 15_000);
});

/** Once the page is there. */
async function ready(user: UserEvent): Promise<UserEvent> {
  await screen.findByRole('list', { name: 'Scenes' });
  return user;
}
