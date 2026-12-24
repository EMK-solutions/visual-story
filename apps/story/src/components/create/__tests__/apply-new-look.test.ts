// @vitest-environment jsdom
import { withFont, withThemePreset, type Project } from '@visual-flow/story-core';
import { cleanup, configure, render, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoryboardApproval, StoryboardDoc, StoryboardEdit, StoryboardNote, StoryboardVersion } from '@/lib/storyboard-doc';
import { StoryboardStudio } from '../StoryboardStudio';
import type { StudioStep } from '../studio-steps';
import { DOC_ID, jsonResponse, type FakeCall, type FakeRoute } from './fake-api';
import { PARCEL_ANSWER, PARCEL_APPROVALS, PARCEL_NOTES, PARCEL_PROJECT, PARCEL_V1 } from './parcel-versions';
import { openUpdate, openVersions, startUpdate, tickAll } from './review-page';
import { AGENT, GET, LATER, PUT, app, withNotes } from './update-host';

/** *Apply new look* in Create and in Review's version menu. */

// The autosave waits 800 ms before it saves.
configure({ asyncUtilTimeout: 5_000 });

const LOOK = `POST /api/storyboards/${DOC_ID}/look`;
const OFFER = 'Apply new look';
const inTheme = (theme: 'midnight' | 'daylight') => ({
  input: { ...PARCEL_V1.input, guide: { core: 'c', version: 'g', params: [{ name: 'theme', preset: theme }], notes: [] } },
  project: withThemePreset(withFont(PARCEL_PROJECT as Project, 'inter'), theme),
});
const MIDNIGHT = inTheme('midnight');
const DAYLIGHT = inTheme('daylight');
const V1: StoryboardVersion = { ...PARCEL_V1, input: MIDNIGHT.input };
/** v1 in Daylight, with this many faults (v1 has none unless said). */
const lookVersion = (faults = 0): StoryboardVersion => ({
  ...V1,
  id: 'v2',
  createdAt: LATER,
  mode: 'look',
  basedOn: 'v1',
  input: { ...DAYLIGHT.input, run: { at: LATER, attempts: 0, faults, costUsd: 0, seconds: 0 } },
  answerFile: 'v2.answer.json',
  projectFile: 'v2.project.json',
  costUsd: 0,
  seconds: 0,
});
const COPIED: StoryboardNote = { id: 'n-copied', scope: 'key-visual', target: 'parcel', versionId: 'v2', text: 'Make the parcel green.', at: LATER };
const APPROVED: StoryboardApproval[] = PARCEL_APPROVALS.map((approval) => ({ ...approval, versionId: 'v2' }));

const docIn = (themeId: 'midnight' | 'daylight', v1 = V1): StoryboardDoc => {
  const doc = withNotes({ versions: [v1] });
  return { ...doc, settings: { ...doc.settings, themeId } };
};
/** What the route answers: the storyboard with the new version and the copies. */
const applied = (doc: StoryboardDoc, version = lookVersion()) =>
  jsonResponse({ doc: { ...doc, versions: [...doc.versions, version], currentVersionId: 'v2', updatedAt: LATER, notes: [...PARCEL_NOTES, COPIED], approvals: [...PARCEL_APPROVALS, ...APPROVED] }, version }, 201);

function show(step: StudioStep, doc = docIn('daylight'), over: Record<string, FakeRoute> = {}) {
  const api = app(doc, {
    [`${GET}/versions/v1`]: () => jsonResponse({ version: doc.versions[0], answer: PARCEL_ANSWER, project: MIDNIGHT.project }),
    [`${GET}/versions/v2`]: () => jsonResponse({ version: lookVersion(), answer: PARCEL_ANSWER, project: DAYLIGHT.project }),
    [LOOK]: () => applied(doc),
    ...over,
  });
  render(createElement(StoryboardStudio, { initialId: DOC_ID, initialStep: step }));
  return { api, user: userEvent.setup() };
}

const calls = (all: readonly FakeCall[], route: string) => all.filter((call) => `${call.method} ${call.path}` === route);
const offer = () => screen.queryByRole<HTMLButtonElement>('button', { name: OFFER });
const pressOffer = async (user: UserEvent) => user.click(await screen.findByRole('button', { name: OFFER }));
const step = () => within(screen.getByRole('navigation', { name: 'Steps' })).getAllByRole('button').find((one) => one.getAttribute('aria-current') === 'step')?.textContent;
const goTo = (user: UserEvent, name: RegExp) => user.click(within(screen.getByRole('navigation', { name: 'Steps' })).getByRole('button', { name }));

beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('the offer', () => {
  it('stands in Create and in the version menu, with both looks', async () => {
    const { user } = show(3);
    await screen.findByRole('button', { name: OFFER });
    expect(screen.getByText('The key frames are in Midnight, Inter.')).toBeTruthy();
    expect(screen.getByText('Makes a new version in Daylight, Inter. No model is asked, so it costs nothing. Notes and approvals are copied.')).toBeTruthy();
    await goTo(user, /^4 Review/);
    await screen.findByRole('navigation', { name: 'Frames' });
    expect(offer()).toBeNull();
    await openVersions(user);
    expect(offer()).not.toBeNull();
  });

  it('is not there when the look is the same', async () => {
    const { user } = show(3, docIn('midnight'));
    await screen.findByRole('button', { name: 'Create key frames' });
    await tickAll(user);
    expect(offer()).toBeNull();
    await goTo(user, /^4 Review/);
    await screen.findByRole('navigation', { name: 'Frames' });
    await openVersions(user);
    expect(offer()).toBeNull();
  });

  it('is off during a run, and says why', async () => {
    const { user } = show(4, docIn('daylight'), { [AGENT]: () => new Promise<Response>(() => undefined) });
    await screen.findByRole('navigation', { name: 'Frames' });
    await startUpdate(user);
    await openVersions(user);
    expect(offer()?.disabled).toBe(true);
    expect(screen.getByText('Wait until the run is over.')).toBeTruthy();
  });
});

describe('Apply new look', () => {
  it('saves a colour changed a moment ago before it asks', async () => {
    const { api, user } = show(1, docIn('midnight'));
    await user.click(await screen.findByRole('button', { name: 'Change colours' }));
    await user.click(screen.getByRole('radio', { name: /Daylight/ }));
    await goTo(user, /^3 Create/);
    await pressOffer(user);
    await waitFor(() => expect(calls(api.calls, LOOK)).toHaveLength(1));
    const order = api.calls.map((call) => `${call.method} ${call.path}`).filter((route) => route === PUT || route === LOOK);
    expect(order[0]).toBe(PUT);
    const saved = calls(api.calls, PUT)[0]?.body as StoryboardEdit;
    expect(saved.settings.themeId).toBe('daylight');
  }, 15_000);

  it('asks nothing while the last changes are not saved, and says so', async () => {
    const { api, user } = show(3, docIn('daylight'), { [PUT]: () => jsonResponse({ error: 'Disk full.' }, 500) });
    await screen.findByRole('button', { name: OFFER });
    await user.type(screen.getByRole('textbox', { name: 'Storyboard name' }), 'X');
    await pressOffer(user);
    expect((await screen.findByText(/^Your last changes are not saved, so nothing was made\./)).getAttribute('role')).toBe('alert');
    expect(calls(api.calls, LOOK)).toEqual([]);
    expect(offer()?.disabled).toBe(false);
  }, 15_000);

  it('makes the version without a model, shows it on the same step, and keeps its copied notes and approvals', async () => {
    const { api, user } = show(3);
    await pressOffer(user);
    const result = await screen.findByText('New look applied.');
    expect(result.getAttribute('role')).toBe('status');
    expect(document.activeElement).toBe(result);
    expect(step()).toMatch(/^3 Create/);
    expect(calls(api.calls, LOOK).map((call) => call.body)).toEqual([{ versionId: 'v1' }]);
    expect(calls(api.calls, AGENT)).toEqual([]);
    await user.type(screen.getByRole('textbox', { name: 'Storyboard name' }), 'X');
    await waitFor(() => expect(calls(api.calls, PUT)).toHaveLength(1));
    const edit = calls(api.calls, PUT)[0]?.body as StoryboardEdit;
    expect(edit.notes).toEqual([...PARCEL_NOTES, COPIED]);
    expect(edit.approvals).toEqual([...PARCEL_APPROVALS, ...APPROVED]);
    await goTo(user, /^4 Review/);
    expect(await screen.findByText('Version 2 of 2')).toBeTruthy();
  }, 15_000);

  it('sends nothing on a second press, and starts no run meanwhile', async () => {
    let release: () => void = () => undefined;
    const doc = docIn('daylight');
    const { api, user } = show(3, doc, { [LOOK]: () => new Promise<Response>((resolve) => (release = () => resolve(applied(doc)))) });
    await tickAll(user);
    await pressOffer(user);
    const pressed = await screen.findByRole<HTMLButtonElement>('button', { name: 'Applying…' });
    expect(pressed.disabled).toBe(true);
    await user.click(pressed);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: /^Create key frames for/ }).disabled).toBe(true);
    await waitFor(() => expect(calls(api.calls, LOOK)).toHaveLength(1));
    release();
    await screen.findByText('New look applied.');
    expect(calls(api.calls, LOOK)).toHaveLength(1);
  });

  it('lets no update start meanwhile, and says why', async () => {
    let release: () => void = () => undefined;
    const doc = docIn('daylight');
    const { api, user } = show(4, doc, { [LOOK]: () => new Promise<Response>((resolve) => (release = () => resolve(applied(doc)))) });
    await openVersions(user);
    await pressOffer(user);
    await waitFor(() => expect(calls(api.calls, LOOK)).toHaveLength(1));
    await openUpdate(user);
    expect(screen.getByText('A new look is being applied. Wait until it is done.')).toBeTruthy();
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Start update' }).disabled).toBe(true);
    release();
    await screen.findByRole('button', { name: /^Version 2 of 2/ });
    expect(screen.queryByText('A new look is being applied. Wait until it is done.')).toBeNull();
  });

  it("shows the route's sentence, and the button can be pressed again", async () => {
    const { user } = show(3, docIn('daylight'), { [LOOK]: () => jsonResponse({ error: 'This storyboard has the most versions it can keep.' }, 409) });
    await pressOffer(user);
    expect((await screen.findByRole('alert')).textContent).toBe('This storyboard has the most versions it can keep.');
    expect(offer()?.disabled).toBe(false);
    expect(document.activeElement).toBe(offer());
  });

  it('works in the version menu, which stays open with the focus on the result', async () => {
    const { user } = show(4);
    await screen.findByRole('navigation', { name: 'Frames' });
    await openVersions(user);
    await pressOffer(user);
    const result = await screen.findByText('New look applied.');
    await waitFor(() => expect(document.activeElement).toBe(result));
    expect(screen.getByRole('button', { name: /^Version 2 of 2/ }).getAttribute('aria-expanded')).toBe('true');
    expect(step()).toMatch(/^4 Review/);
  });

  it('says how many faults are new, and nothing of those the base had', async () => {
    const run = (faults: number) => ({ at: LATER, attempts: 1, faults, costUsd: 0, seconds: 1 });
    const doc = docIn('daylight', { ...V1, input: { ...V1.input, run: run(1) } });
    const first = show(3, doc, { [LOOK]: () => applied(doc, lookVersion(3)) });
    await pressOffer(first.user);
    expect(await screen.findByText('New look applied. The checks found 2 new faults: look at the key frames.')).toBeTruthy();
    cleanup();
    const second = show(3, doc, { [LOOK]: () => applied(doc, lookVersion(1)) });
    await pressOffer(second.user);
    expect(await screen.findByText('New look applied.')).toBeTruthy();
  });
});
