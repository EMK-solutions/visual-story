// @vitest-environment jsdom
import { cleanup, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoryboardDoc, StoryboardSave, StoryboardScene } from '@/lib/storyboard-doc';
import { mergeEdits } from '@/lib/storyboard-merge';
import { StoryboardStudio } from '../StoryboardStudio';
import type { StudioStep } from '../studio-steps';
import { DOC_ID, jsonResponse, savedIn, type FakeRoute } from './fake-api';
import { PARCEL_V1, UPDATE_ANSWER, UPDATE_PROJECT } from './parcel-versions';
import { applyTo, noteField, openFrame, pickVersion, startUpdate } from './review-page';
import { AGENT, GET, PUT, RESTORE, V2, app, keptDoc, withNotes } from './update-host';

// The autosave waits 800 ms before it saves.
configure({ asyncUtilTimeout: 5_000 });

/** The app with a store that somebody else writes to as well (`outside`). */
function show(step: StudioStep, start: StoryboardDoc, routes: (next: (change: Partial<StoryboardDoc>) => StoryboardDoc) => Record<string, FakeRoute> = () => ({})) {
  let stored = start;
  let time = Date.parse('2026-12-05T10:00:00.000Z');
  let isOff = false;
  const outside = (change: Partial<StoryboardDoc>): StoryboardDoc => (stored = { ...stored, ...change, updatedAt: new Date((time += 1000)).toISOString() });
  const api = app(start, {
    [GET]: (_init, url) => {
      if (isOff) return Promise.reject(new TypeError('offline'));
      return jsonResponse(new URL(url, 'http://localhost').searchParams.get('since') === stored.updatedAt ? { unchanged: true } : { doc: stored });
    },
    [PUT]: (init) => {
      const body = JSON.parse(String(init?.body)) as StoryboardSave;
      const { conflicts } = mergeEdits(body.base ?? {}, body, stored, 'mine', body.unsure);
      return conflicts.length > 0 ? jsonResponse({ error: 'Changed.', parts: conflicts }, 409) : jsonResponse({ doc: outside(savedIn(stored, init)) });
    },
    ...routes(outside),
  });
  render(createElement(StoryboardStudio, { initialId: DOC_ID, initialStep: step }));
  return { user: userEvent.setup(), outside, api, stored: () => stored, off: (now: boolean) => void (isOff = now) };
}

const looks = () => fireEvent(window, new Event('focus'));
const scene = (id: string, speech: string): StoryboardScene => ({ id: `scene-${id}`, title: `Title ${id}`, shows: '', speech });
const START = [scene('a', 'One.'), scene('b', 'Two.'), scene('c', 'Three.')];
const goTo = (user: UserEvent, name: RegExp) => user.click(within(screen.getByRole('navigation', { name: 'Steps' })).getByRole('button', { name }));
const openScene = async (user: UserEvent, n: number) => user.click(within(await screen.findByRole('navigation', { name: 'Scenes' })).getByRole('button', { name: new RegExp(`Title ${'abc'[n - 1]}`) }));
const speech = (n: number) => within(screen.getByRole('region', { name: `Scene ${n}` })).getByRole<HTMLTextAreaElement>('textbox', { name: 'What is said' });
const NEW = 'A new version was made outside this page.';
const OTHER = 'Another version was made the current one outside this page.';

beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('a scene that was changed on both sides', () => {
  /** Scenes 2 and 3 changed here, scene 2 outside too; the bar is there. */
  async function conflict() {
    const page = show(2, withNotes({ scenes: START }));
    const { user, outside } = page;
    await openScene(user, 3);
    await user.type(speech(3), ' Mine.');
    await openScene(user, 2);
    await user.type(speech(2), ' Mine.');
    outside({ scenes: [scene('a', 'One.'), scene('b', 'Outside.'), scene('c', 'Three.')] });
    expect((await screen.findByRole('alert')).textContent).toContain('Scene 2 was also changed outside this page. Your changes are not saved yet. To keep your text, copy it before you reload.');
    return page;
  }

  it('says so; Reload shows the other text, keeps the other scene and saves it', async () => {
    const { user, stored } = await conflict();
    expect(speech(2).value).toBe('Two. Mine.');
    expect(screen.getByText('Not saved')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Reload' }));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    expect(speech(2).value).toBe('Outside.');
    // The focus goes on from the place of the bar.
    expect(document.activeElement).not.toBe(document.body);
    await screen.findByText('Saved');
    expect(stored().scenes.map((one) => one.speech)).toEqual(['One.', 'Outside.', 'Three. Mine.']);
    await openScene(user, 3);
    expect(speech(3).value).toBe('Three. Mine.');
  }, 15_000);

  it('stays with the reason when Reload has no connection', async () => {
    const { user, off } = await conflict();
    off(true);
    await user.click(screen.getByRole('button', { name: 'Reload' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('before you reload. No connection to the app.'));
    expect(speech(2).value).toBe('Two. Mine.');
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Reload' }).disabled).toBe(false);
  }, 15_000);
});

describe('another version from outside', () => {
  const two = { versions: keptDoc().versions, currentVersionId: 'v2' };
  const versionText = (text: string) => screen.findByText(text);

  it('Review stays with a note that is being typed; Show it opens the new version', async () => {
    const { user, outside } = show(4, withNotes({ notes: [], approvals: [] }));
    await openFrame(user, '1.1');
    await applyTo(user, 'Whole story');
    await user.type(noteField(), 'Calmer');
    await screen.findByText('Saved');
    outside(two);
    looks();
    expect((await versionText(NEW)).closest('[role=status]')).toBeTruthy();
    expect(await versionText('Version 1 of 2')).toBeTruthy();
    expect(noteField().value).toBe('Calmer');
    await user.click(screen.getByRole('button', { name: 'Show it' }));
    expect(await versionText('Version 2 of 2')).toBeTruthy();
    expect(screen.queryByText(NEW)).toBeNull();
  }, 15_000);

  it('the bar goes when the person views that version, and does not come back', async () => {
    const { user, outside } = show(4, withNotes());
    await versionText('Version 1 of 1');
    outside(two);
    looks();
    await versionText(NEW);
    await pickVersion(user, 'v2');
    await versionText('Version 2 of 2');
    expect(screen.queryByText(NEW)).toBeNull();
    await pickVersion(user, 'v1');
    await versionText('Version 1 of 2');
    expect(screen.queryByText(NEW)).toBeNull();
  }, 15_000);

  it('a restore outside is said in other words', async () => {
    const { user, outside } = show(4, keptDoc());
    await versionText('Version 2 of 2');
    outside({ currentVersionId: 'v1' });
    looks();
    await versionText(OTHER);
    await versionText('Version 2 of 2');
    await user.click(screen.getByRole('button', { name: 'Show it' }));
    await versionText('Version 1 of 2');
  }, 15_000);

  it('Script says nothing, and Review then shows the new one', async () => {
    const { user, outside } = show(2, withNotes());
    await screen.findByRole('navigation', { name: 'Scenes' });
    outside(two);
    looks();
    await waitFor(() => expect(within(screen.getByRole('navigation', { name: 'Steps' })).getByRole('button', { name: /^4 Review/ }).textContent).toContain('Version 2 of 2'));
    expect(screen.queryByText(NEW)).toBeNull();
    await goTo(user, /^4 Review/);
    await versionText('Version 2 of 2');
    expect(screen.queryByText(NEW)).toBeNull();
  }, 15_000);

  it('none after a run and a restore of this page, and one after a run when there is another later', async () => {
    const { user, outside } = show(4, withNotes(), (next) => ({
      [AGENT]: () => jsonResponse({ ok: true, done: true, mode: 'update', basedOn: 'v1', attempts: [], project: null, projectAttempt: null, model: 'm', costUsd: null, seconds: 1, saved: { doc: next(two), version: V2 } }),
      [RESTORE]: () => jsonResponse({ doc: next({ currentVersionId: 'v1' }) }),
      [`${GET}/versions/v3`]: () => jsonResponse({ version: { ...V2, id: 'v3', answerFile: 'v3.answer.json', projectFile: 'v3.project.json' }, answer: UPDATE_ANSWER, project: UPDATE_PROJECT }),
    }));
    await startUpdate(user);
    await versionText('Version 2 of 2');
    expect(screen.queryByRole('button', { name: 'Show it' })).toBeNull();
    await pickVersion(user, 'v1');
    await user.click(await screen.findByRole('button', { name: 'Restore this version' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Restore this version' })).toBeNull());
    expect(screen.queryByRole('button', { name: 'Show it' })).toBeNull();
    outside({ versions: [PARCEL_V1, V2, { ...V2, id: 'v3', answerFile: 'v3.answer.json', projectFile: 'v3.project.json' }], currentVersionId: 'v3' });
    looks();
    await versionText(NEW);
    await versionText('Version 1 of 3');
  }, 15_000);
});
