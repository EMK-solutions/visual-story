// @vitest-environment jsdom
import { cleanup, configure, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoryboardDoc } from '@/lib/storyboard-doc';
import { StoryboardStudio } from '../StoryboardStudio';
import { DOC_ID, fakeApi, jsonResponse, type FakeCall } from './fake-api';
import { applyTo, noteField, openFrame, openUpdate, openVersions, pickVersion } from './review-page';
import {
  PARCEL_ANSWER,
  PARCEL_APPROVALS,
  PARCEL_NOTES,
  PARCEL_PROJECT,
  PARCEL_SCENES,
  PARCEL_V1,
  UPDATE_ANSWER,
  UPDATE_PROJECT,
  UPDATE_REASON,
  parcelDoc,
  updateVersion,
} from './parcel-versions';

// The autosave waits 800 ms before it saves.
configure({ asyncUtilTimeout: 5_000 });

const GET = `GET /api/storyboards/${DOC_ID}`;
const PUT = `PUT /api/storyboards/${DOC_ID}`;
const AGENT = 'POST /api/storyboard-agent';
const RESTORE = `POST /api/storyboards/${DOC_ID}/restore`;
const LATER = '2026-12-02T12:00:00.000Z';
const V2 = updateVersion();
const P2_FAULT = 'Key frame "p2" (1.2) is fixed (approved) but changed: "parcel" looks different. Return it exactly as it was.';

const withNotes = (over: Partial<StoryboardDoc> = {}): StoryboardDoc => parcelDoc({ notes: PARCEL_NOTES, approvals: PARCEL_APPROVALS, ...over });
/** The doc after the update: v2 current, with the server's approvals of v2 on p1 and p2. */
const keptDoc = (): StoryboardDoc =>
  withNotes({
    versions: [PARCEL_V1, V2],
    currentVersionId: 'v2',
    updatedAt: LATER,
    approvals: [...PARCEL_APPROVALS, { versionId: 'v2', frameId: 'p1', at: LATER }, { versionId: 'v2', frameId: 'p2', at: LATER }],
  });

const attempt = (faults: string[]) => ({ seconds: 10, answerChars: 100, faults });
const agentAnswer = (saved: StoryboardDoc | null) => ({
  ok: saved !== null,
  done: saved !== null,
  mode: 'update',
  basedOn: 'v1',
  fixed: { frames: ['p1', 'p2'], approved: ['p1', 'p2'], keyVisuals: ['warehouse'] },
  notApplied: saved === null ? [] : [{ noteId: PARCEL_NOTES[1]?.id, partly: false, reason: UPDATE_REASON }],
  attempts: saved === null ? [attempt([P2_FAULT]), attempt([P2_FAULT]), attempt([P2_FAULT])] : [attempt([])],
  project: saved === null ? null : UPDATE_PROJECT,
  projectAttempt: saved === null ? null : 1,
  model: 'gpt-6.2-sol',
  costUsd: null,
  seconds: 30,
  saved: saved === null ? null : { doc: saved, version: V2 },
});

/** A fake app: the doc as stored (PUT echoes into it), both versions, and the given agent and restore routes. */
function app(doc: StoryboardDoc, routes: Record<string, (init: RequestInit | undefined) => Response | Promise<Response>> = {}) {
  let stored = doc;
  return fakeApi({
    [GET]: () => jsonResponse({ doc: stored }),
    [`${GET}/estimate`]: () => jsonResponse({ problem: null, segments: 0, estimates: null }),
    [`${GET}/versions/v1`]: () => jsonResponse({ version: PARCEL_V1, answer: PARCEL_ANSWER, project: PARCEL_PROJECT }),
    [`${GET}/versions/v2`]: () => jsonResponse({ version: V2, answer: UPDATE_ANSWER, project: UPDATE_PROJECT }),
    [PUT]: (init) => {
      stored = { ...stored, ...(JSON.parse(String(init?.body)) as object) };
      return jsonResponse({ doc: stored });
    },
    ...routes,
  });
}

const show = () => render(createElement(StoryboardStudio, { initialId: DOC_ID, initialStep: 4 }));
const updateButton = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Update storyboard' });
const updateBar = () => screen.getByRole('region', { name: 'Update' });
const tileNames = () =>
  within(screen.getByRole('navigation', { name: 'Frames' }))
    .getAllByRole('button', { name: /^Frame / })
    .map((button) => button.getAttribute('aria-label') ?? '');
const sentTo = (calls: FakeCall[], key: string) => calls.filter((call) => `${call.method} ${call.path}` === key);
const reviewMeta = () => Array.from(screen.getByRole('navigation', { name: 'Steps' }).querySelectorAll('button'))[3]?.textContent ?? '';

async function showPage() {
  show();
  await screen.findByRole('navigation', { name: 'Frames' });
  return userEvent.setup();
}

beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Update storyboard', () => {
  it('says what it sends and what stays as it is', async () => {
    app(withNotes());
    const user = await showPage();
    await openUpdate(user);
    expect(updateBar().textContent).toContain('Sends 2 notes on v1. Stays as it is: frames 1.1, 1.2 · key visuals The warehouse');
    expect(updateButton().disabled).toBe(false);
    expect(within(updateBar()).getByRole<HTMLButtonElement>('button', { name: 'Animate' }).disabled).toBe(true);
  });

  it('saves a note typed just before, then asks for the update; notes are locked while the model answers', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    let release: (response: Response) => void = () => undefined;
    const api = app(withNotes(), { [AGENT]: () => new Promise<Response>((resolve) => (release = resolve)) });
    const user = await showPage();
    await applyTo(user, 'Whole story');
    await user.type(noteField(), 'Calmer');
    await openUpdate(user);
    await user.click(updateButton());
    expect(screen.queryByRole('region', { name: 'Update' })).toBeNull();
    await screen.findByText(/The model writes the whole updated storyboard at once · 0:00/);
    const sent = api.calls.filter((call) => call.method !== 'GET').map((call) => `${call.method} ${call.path}`);
    expect(sent).toEqual([PUT, AGENT]);
    expect((sentTo(api.calls, PUT)[0]?.body as StoryboardDoc).notes.map((note) => note.text)).toContain('Calmer');
    expect(sentTo(api.calls, AGENT)[0]?.body).toEqual({ mode: 'update', storyboardId: DOC_ID, basedOn: 'v1' });
    expect(noteField().disabled).toBe(true);
    await openFrame(user, '2.1');
    expect(screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Note on frame 2.1' }).disabled).toBe(true);
    await user.click(within(screen.getByRole('region', { name: 'Frame' })).getByRole('button', { name: 'Play' }));
    expect(await screen.findByRole('button', { name: 'Pause' })).toBeTruthy();
    await openUpdate(user);
    expect(updateButton().disabled).toBe(true);
    release(jsonResponse(agentAnswer(null)));
    await screen.findByRole('alert');
  });

  it('saves a note on a part with the part, before it asks', async () => {
    const api = app(withNotes(), { [AGENT]: () => jsonResponse(agentAnswer(null)) });
    const user = await showPage();
    await openFrame(user, '2.1');
    const parts = within(screen.getByRole('group', { name: 'Parts of frame 2.1' }));
    const parcel = parts.getByRole('button', { name: /^The parcel/ });
    parcel.focus();
    await user.keyboard('{Enter}');
    await user.type(noteField(), 'Green');
    await applyTo(user, 'This scene');
    await openUpdate(user);
    await user.click(updateButton());
    await screen.findByRole('alert');
    const sent = api.calls.filter((call) => call.method !== 'GET').map((call) => `${call.method} ${call.path}`);
    expect(sent).toEqual([PUT, AGENT]);
    expect((sentTo(api.calls, PUT)[0]?.body as StoryboardDoc).notes.at(-1)).toMatchObject({
      scope: 'scene',
      target: 'delivery',
      on: { frameId: 'p3', part: { kind: 'element', id: 'parcel' } },
      text: 'Green',
    });
  });

  it('shows the kept update with its notes, carries the approvals and saves them', async () => {
    const api = app(withNotes(), { [AGENT]: () => jsonResponse(agentAnswer(keptDoc())) });
    const user = await showPage();
    await openUpdate(user);
    await user.click(updateButton());
    expect(await screen.findByText('Version 2 of 2', undefined, { timeout: 5_000 })).toBeTruthy();
    await openVersions(user);
    const panel = await screen.findByRole('region', { name: 'Notes of this update' }, { timeout: 5_000 });
    expect(within(panel).getByRole('heading', { name: 'Update of v1' })).toBeTruthy();
    expect(panel.textContent).toContain('2 notes sent · 1 not applied');
    const items = within(panel).getAllByRole('listitem').map((item) => item.textContent);
    expect(items[0]).toContain('Frame 2.1 To the door: “Show a truck instead of the house.”');
    expect(items[0]).toContain('Applied');
    expect(items[1]).toContain('Key visual The parcel: “Make the parcel green.”');
    expect(items[1]).toContain(`Not applied: ${UPDATE_REASON}`);
    expect(panel.textContent).toContain('Stayed as they were: frames 1.1, 1.2 · key visuals The warehouse');
    expect(screen.getByRole('status', { name: 'Progress' }).textContent).toContain('1 note not applied: see the notes of this update in the version menu.');
    expect(screen.getByRole('heading', { level: 2 }).textContent).toMatch(/^1\.1 /);
    await waitFor(() => expect(tileNames().map((name) => name.endsWith(', approved'))).toEqual([true, true, false, false]));
    await waitFor(() => expect(sentTo(api.calls, PUT)).toHaveLength(1));
    const approvals = (sentTo(api.calls, PUT)[0]?.body as StoryboardDoc).approvals;
    expect(approvals.filter((approval) => approval.versionId === 'v2').map((approval) => approval.frameId)).toEqual(['p1', 'p2']);
  }, 15_000);

  it('keeps v1 and its notes when no answer kept the fixed frames', async () => {
    app(withNotes(), { [AGENT]: () => jsonResponse(agentAnswer(null)) });
    const user = await showPage();
    await openUpdate(user);
    await user.click(updateButton());
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('No answer passed the checks in 3 answers:');
    expect(alert.textContent).toContain(P2_FAULT);
    expect(screen.getByText('Version 1 of 1')).toBeTruthy();
    await openFrame(user, '2.1');
    expect(screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Note on frame 2.1' }).value).toBe('Show a truck instead of the house.');
  });

  it('shows each note with the reason of the model when an answer changed nothing and said why for every note', async () => {
    const [frameNote, visualNote] = PARCEL_NOTES;
    const stopped = {
      ...agentAnswer(null),
      ok: true,
      done: true,
      attempts: [attempt([])],
      notApplied: [
        { noteId: frameNote?.id, partly: false, reason: 'A truck does not fit the road.' },
        { noteId: visualNote?.id, partly: false, reason: UPDATE_REASON },
      ],
    };
    app(withNotes(), { [AGENT]: () => jsonResponse(stopped) });
    const user = await showPage();
    await openUpdate(user);
    await user.click(updateButton());
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('No version was made: the model changed nothing and said why for each note.');
    const list = screen.getByRole('list', { name: 'Notes not applied' });
    expect(within(list).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      '“Show a truck instead of the house.”: Not applied: A truck does not fit the road.',
      `“Make the parcel green.”: Not applied: ${UPDATE_REASON}`,
    ]);
    expect(screen.getByText('Version 1 of 1')).toBeTruthy();
  });

  it('asks nothing when the notes could not be saved', async () => {
    const api = app(withNotes(), { [PUT]: () => jsonResponse({ error: 'The storyboard could not be saved.' }, 500) });
    const user = await showPage();
    await applyTo(user, 'Whole story');
    await user.type(noteField(), 'Calmer');
    await openUpdate(user);
    await user.click(updateButton());
    const alerts = await screen.findAllByRole('alert');
    expect(alerts.some((alert) => alert.textContent?.includes('Your last changes are not saved, so nothing was made.'))).toBe(true);
    expect(sentTo(api.calls, AGENT)).toHaveLength(0);
  });

  it('counts the notes it would send on the menu button', async () => {
    const counts: [StoryboardDoc['notes'], string][] = [
      [PARCEL_NOTES, '2 notes'],
      [PARCEL_NOTES.slice(0, 1), '1 note'],
      [[], '0 notes'],
    ];
    for (const [notes, words] of counts) {
      app(parcelDoc({ notes }));
      await showPage();
      expect(screen.getByRole('button', { name: `Update storyboard · ${words}` })).toBeTruthy();
      cleanup();
    }
  });

  it('cannot run without notes', async () => {
    app(parcelDoc());
    const user = await showPage();
    await openUpdate(user);
    expect(updateButton().disabled).toBe(true);
    expect(updateBar().textContent).toContain('Write a note on a frame, a scene, a building block or the story first.');
  });

  it('cannot run when the words changed since the version', async () => {
    const scenes = PARCEL_SCENES.map((scene, index) => (index === 1 ? { ...scene, speech: `${scene.speech} More.` } : scene));
    app(withNotes({ scenes }));
    const user = await showPage();
    await openUpdate(user);
    expect(updateButton().disabled).toBe(true);
    expect(updateBar().textContent).toContain('The words changed since this version, and an update keeps them. Make a new storyboard in step 3.');
  });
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
    await screen.findByRole('textbox', { name: /^Note on / });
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
