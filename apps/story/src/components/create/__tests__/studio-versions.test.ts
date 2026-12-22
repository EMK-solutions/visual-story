// @vitest-environment jsdom
import { withFont, withThemePreset, type Project } from '@visual-flow/story-core';
import { cleanup, configure, render, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoryboardDoc, StoryboardVersion } from '@/lib/storyboard-doc';
import { StoryboardStudio } from '../StoryboardStudio';
import type { StudioStep } from '../studio-steps';
import { DOC_ID, jsonResponse, type FakeRoute } from './fake-api';
import { PARCEL_ANSWER, PARCEL_PROJECT, PARCEL_V1 } from './parcel-versions';
import { openVersions, pickVersion, startUpdate } from './review-page';
import { AGENT, GET, LATER, RESTORE, app, keptDoc, withNotes } from './update-host';

/** What the version shown does to the ticks of Create and to the result of *Apply new look* (SS P6 review). */

// The autosave waits 800 ms before it saves.
configure({ asyncUtilTimeout: 5_000 });

const LOOK = `POST /api/storyboards/${DOC_ID}/look`;
const inTheme = (theme: 'midnight' | 'daylight') => ({
  input: { ...PARCEL_V1.input, guide: { core: 'c', version: 'g', params: [{ name: 'theme', preset: theme }], notes: [] } },
  project: withThemePreset(withFont(PARCEL_PROJECT as Project, 'inter'), theme),
});
const V1: StoryboardVersion = { ...PARCEL_V1, input: inTheme('midnight').input };
const V2: StoryboardVersion = { ...V1, id: 'v2', createdAt: LATER, mode: 'look', basedOn: 'v1', input: inTheme('daylight').input, answerFile: 'v2.answer.json', projectFile: 'v2.project.json' };

function show(step: StudioStep, doc: StoryboardDoc, routes: Record<string, FakeRoute> = {}) {
  app(doc, routes);
  render(createElement(StoryboardStudio, { initialId: DOC_ID, initialStep: step }));
  return userEvent.setup();
}

/** v1 in Midnight, the Brief in Daylight; *Apply new look* gives v2. */
function showLook(step: StudioStep, routes: Record<string, FakeRoute> = {}) {
  const doc = withNotes({ versions: [V1] });
  const daylight = { ...doc, settings: { ...doc.settings, themeId: 'daylight' as const } };
  return show(step, daylight, {
    [`${GET}/versions/v1`]: () => jsonResponse({ version: V1, answer: PARCEL_ANSWER, project: inTheme('midnight').project }),
    [`${GET}/versions/v2`]: () => jsonResponse({ version: V2, answer: PARCEL_ANSWER, project: inTheme('daylight').project }),
    [LOOK]: () => jsonResponse({ doc: { ...daylight, versions: [V1, V2], currentVersionId: 'v2', updatedAt: LATER }, version: V2 }, 201),
    ...routes,
  });
}

const goTo = (user: UserEvent, name: RegExp) => user.click(within(screen.getByRole('navigation', { name: 'Steps' })).getByRole('button', { name }));
const box = (n: number) => screen.findByRole<HTMLInputElement>('checkbox', { name: `Include scene ${n}` });
const ticks = () => screen.getAllByRole<HTMLInputElement>('checkbox', { name: /^Include scene / }).map((one) => one.checked);
const applyLook = async (user: UserEvent) => user.click(await screen.findByRole('button', { name: 'Apply new look' }));
const DONE = 'New look applied.';

async function tick(user: UserEvent, n: number): Promise<void> {
  await waitFor(async () => expect((await box(n)).disabled).toBe(false));
  await user.click(await box(n));
}
/** Create, once its storyboard is loaded. */
async function toCreate(user: UserEvent): Promise<void> {
  await goTo(user, /^3 Create/);
  await waitFor(async () => expect((await box(1)).disabled).toBe(false));
}

beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('the ticks of Create', () => {
  it('go along to the version in the new look', async () => {
    const user = showLook(3);
    await tick(user, 2);
    await applyLook(user);
    await screen.findByText(DONE);
    await waitFor(() => expect(ticks()).toEqual([false, true]));
    expect(await screen.findByRole('button', { name: 'Create key frames for 1 scene' })).toBeTruthy();
  });

  it('do not come back with an older version viewed again', async () => {
    const user = show(3, keptDoc());
    await tick(user, 1);
    await goTo(user, /^4 Review/);
    await pickVersion(user, 'v1');
    await toCreate(user);
    expect(ticks()).toEqual([false, false]);
    await goTo(user, /^4 Review/);
    await pickVersion(user, 'v2');
    await toCreate(user);
    expect(ticks()).toEqual([false, false]);
  }, 15_000);

  it('do not come back with a restored version after a run', async () => {
    const doc = withNotes();
    const kept = keptDoc();
    const user = show(3, doc, {
      [AGENT]: () => jsonResponse({ ok: true, done: true, mode: 'update', basedOn: 'v1', attempts: [], project: null, projectAttempt: null, model: 'm', costUsd: null, seconds: 1, saved: { doc: kept, version: kept.versions[1] } }),
      [RESTORE]: () => jsonResponse({ doc: { ...kept, currentVersionId: 'v1', updatedAt: '2026-12-03T10:00:00.000Z' } }),
    });
    await tick(user, 1);
    await goTo(user, /^4 Review/);
    await startUpdate(user);
    await screen.findByText('Version 2 of 2');
    await pickVersion(user, 'v1');
    await user.click(await screen.findByRole('button', { name: 'Restore this version' }));
    await toCreate(user);
    expect(ticks()).toEqual([false, false]);
  }, 15_000);
});

describe('"New look applied."', () => {
  it('is gone after a visit to another step', async () => {
    const user = showLook(3);
    await applyLook(user);
    await screen.findByText(DONE);
    await goTo(user, /^2 Script/);
    await toCreate(user);
    expect(screen.queryByText(DONE)).toBeNull();
  });

  it('is gone after a look at another version', async () => {
    const user = showLook(4);
    await openVersions(user);
    await applyLook(user);
    await screen.findByText(DONE);
    await pickVersion(user, 'v1');
    await screen.findByRole('button', { name: 'Apply new look' });
    await pickVersion(user, 'v2');
    await screen.findByText('Version 2 of 2');
    expect(screen.queryByText(DONE)).toBeNull();
  });

  it('is gone when a run starts', async () => {
    const user = showLook(3, { [AGENT]: () => new Promise<Response>(() => undefined) });
    await tick(user, 1);
    await applyLook(user);
    await screen.findByText(DONE);
    const create = await screen.findByRole<HTMLButtonElement>('button', { name: 'Create key frames for 1 scene' });
    await waitFor(() => expect(create.disabled).toBe(false));
    await user.click(create);
    await screen.findByRole('heading', { name: 'Creating key frames for 1 scene' });
    expect(screen.queryByText(DONE)).toBeNull();
  });
});
