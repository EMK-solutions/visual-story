// @vitest-environment jsdom
import { act, cleanup, configure, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoryboardDoc } from '@/lib/storyboard-doc';
import { RUN_LOST } from '../read-run';
import { StoryboardStudio } from '../StoryboardStudio';
import { DOC_ID, jsonResponse, openRun, type FakeCall } from './fake-api';
import { applyTo, noteField, openFrame, openUpdate, openVersions, startUpdate, tickAll } from './review-page';
import { PARCEL_ANSWER, PARCEL_NOTES, PARCEL_PROJECT, PARCEL_SCENES, PARCEL_V1, UPDATE_PROJECT, UPDATE_REASON, parcelDoc } from './parcel-versions';
import { AGENT, GET, LATER, PUT, V2, app, keptDoc, withNotes } from './update-host';

// The autosave waits 800 ms before it saves.
configure({ asyncUtilTimeout: 5_000 });

const P2_FAULT = 'Key frame "p2" (1.2) is fixed (approved) but changed: "parcel" looks different. It must look exactly as it was.';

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

const show = () => render(createElement(StoryboardStudio, { initialId: DOC_ID, initialStep: 4 }));
const startButton = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Start update' });
const menuButton = () => screen.queryByRole<HTMLButtonElement>('button', { name: /^Update storyboard · / });
const updateBar = () => screen.getByRole('region', { name: 'Update' });
const tileNames = () =>
  within(screen.getByRole('navigation', { name: 'Frames' }))
    .getAllByRole('button', { name: /^Frame / })
    .map((button) => button.getAttribute('aria-label') ?? '');
const sentTo = (calls: FakeCall[], key: string) => calls.filter((call) => `${call.method} ${call.path}` === key);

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
  it('lists the notes it would send and the frames that may change or stay', async () => {
    app(withNotes());
    const user = await showPage();
    await openUpdate(user);
    expect(within(updateBar()).getByRole('heading', { name: 'Notes on v1' })).toBeTruthy();
    const notes = within(screen.getByRole('list', { name: 'Notes sent' })).getAllByRole('listitem').map((item) => item.textContent);
    expect(notes).toEqual([
      'Frame 2.1Show a truck instead of the house.',
      'Key visual The parcelMake the parcel green.It is in approved frame 1.2, so its look cannot change.',
    ]);
    expect(updateBar().textContent).toContain('May change: frames 2.1 and 2.2.');
    expect(updateBar().textContent).toContain('Approved, stay as they are: frames 1.1 and 1.2.');
    expect(updateBar().textContent).toContain('Starting it is a paid model run.');
    expect(startButton().disabled).toBe(false);
  });

  it('says how many earlier notes go along on a version made by an update, and counts only the new ones', async () => {
    const notes = [{ id: 'n-story', scope: 'story', versionId: 'v2', text: 'Calmer', at: LATER } as const];
    app({ ...keptDoc(), notes });
    const user = await showPage();
    expect(await screen.findByRole('button', { name: 'Update storyboard · 1 note' })).toBeTruthy();
    await openUpdate(user);
    expect(updateBar().textContent).toContain('1 earlier note goes along, so that what you asked for before is kept.');
    expect(menuButton()?.textContent).toContain('1 note');
  });

  it('says nothing of earlier notes on a version that is no update', async () => {
    app(withNotes());
    const user = await showPage();
    await openUpdate(user);
    expect(updateBar().textContent).not.toContain('earlier note');
  });

  it('sends nothing when the menu is opened, also by a double click on its button', async () => {
    const api = app(withNotes());
    const user = await showPage();
    await user.dblClick(menuButton()!);
    await openUpdate(user);
    expect(api.calls.filter((call) => call.method !== 'GET')).toEqual([]);
  });

  it('saves a note typed just before, then asks for the update; the top bar shows it and notes are locked', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    let release: (response: Response) => void = () => undefined;
    const api = app(withNotes(), { [AGENT]: () => new Promise<Response>((resolve) => (release = resolve)) });
    const user = await showPage();
    await applyTo(user, 'Whole story');
    await user.type(noteField(), 'Calmer');
    await startUpdate(user);
    expect(screen.queryByRole('region', { name: 'Update' })).toBeNull();
    await screen.findByText('Writing the changes');
    expect(screen.getByText('0:00')).toBeTruthy();
    expect(menuButton()).toBeNull();
    expect(screen.queryByRole('status', { name: 'Progress' })).toBeNull();
    const sent = api.calls.filter((call) => call.method !== 'GET').map((call) => `${call.method} ${call.path}`);
    expect(sent).toEqual([PUT, AGENT]);
    expect((sentTo(api.calls, PUT)[0]?.body as StoryboardDoc).notes.map((note) => note.text)).toContain('Calmer');
    expect(sentTo(api.calls, AGENT)[0]?.body).toEqual({ mode: 'update', storyboardId: DOC_ID, editionId: 'e1', basedOn: 'v1', stream: true });
    expect(noteField().disabled).toBe(true);
    await openFrame(user, '2.1');
    expect(screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Note on frame 2.1' }).disabled).toBe(true);
    await user.click(within(screen.getByRole('region', { name: 'Frame' })).getByRole('button', { name: 'Play' }));
    expect(await screen.findByRole('button', { name: 'Pause' })).toBeTruthy();
    release(jsonResponse(agentAnswer(null)));
    await screen.findByRole('alert');
    expect(screen.queryByRole('tab', { name: 'Update' })).toBeNull();
    expect(menuButton()).toBeTruthy();
    expect(screen.queryByText('Writing the changes')).toBeNull();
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
    await startUpdate(user);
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

  it('opens the Update tab of the kept update, carries the approvals, which are in the next save', async () => {
    const api = app(withNotes(), { [AGENT]: () => jsonResponse(agentAnswer(keptDoc())) });
    const user = await showPage();
    await startUpdate(user);
    expect(await screen.findByText('Version 2 of 2', undefined, { timeout: 5_000 })).toBeTruthy();
    const notes = await screen.findByRole('list', { name: 'Notes of this update' }, { timeout: 5_000 });
    expect(screen.getByRole('tab', { selected: true }).textContent).toBe('Update');
    expect(within(notes).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      `Key visual The parcelMake the parcel green.Not applied: ${UPDATE_REASON}`,
      'Frame 2.1Show a truck instead of the house.Applied',
    ]);
    expect(screen.queryByRole('status', { name: 'Progress' })).toBeNull();
    expect(screen.getByRole('heading', { level: 2 }).textContent).toMatch(/^1\.1 /);
    await waitFor(() => expect(tileNames().map((name) => name.endsWith(', approved'))).toEqual([true, true, false, false]));
    await user.type(screen.getByRole('textbox', { name: 'Storyboard name' }), 'X');
    await waitFor(() => expect(sentTo(api.calls, PUT)).toHaveLength(1));
    const approvals = (sentTo(api.calls, PUT)[0]?.body as StoryboardDoc).approvals;
    expect(approvals.filter((approval) => approval.versionId === 'v2').map((approval) => approval.frameId)).toEqual(['p1', 'p2']);
  }, 15_000);

  it('keeps the tab of a kept update open until Got it, over a change of step, and brings it back from the menu (AC-SR-004-2)', async () => {
    app(withNotes(), { [AGENT]: () => jsonResponse(agentAnswer(keptDoc())) });
    const user = await showPage();
    await startUpdate(user);
    await screen.findByRole('tab', { name: 'Update' }, { timeout: 5_000 });
    await user.click(screen.getByRole('button', { name: /^2 Script/ }));
    await user.click(screen.getByRole('button', { name: /Storyboard$|Review/ }));
    expect((await screen.findByRole('tab', { name: 'Update' }, { timeout: 5_000 })).getAttribute('aria-selected')).toBe('true');
    await user.click(await screen.findByRole('button', { name: 'Got it' }));
    expect(screen.queryByRole('tab', { name: 'Update' })).toBeNull();
    await openVersions(user);
    await user.click(screen.getByRole('button', { name: 'Show this update' }));
    expect(screen.getByRole('tab', { name: 'Update' }).getAttribute('aria-selected')).toBe('true');
  }, 15_000);

  it('shows the faults left in a kept update in the row under the bar', async () => {
    app(withNotes(), { [AGENT]: () => jsonResponse({ ...agentAnswer(keptDoc()), attempts: [attempt(['Something is left.'])] }) });
    const user = await showPage();
    await startUpdate(user);
    await screen.findByRole('tab', { name: 'Update' }, { timeout: 5_000 });
    expect(screen.getByRole('status', { name: 'Progress' }).textContent).toContain('Something is left.');
  });

  it('shows each finished answer of a run in lines in the bar and the box, with the notes locked, then keeps the version', async () => {
    const run = openRun();
    app(withNotes(), { [AGENT]: () => run.response });
    const user = await showPage();
    await openFrame(user, '2.1');
    await startUpdate(user);
    await screen.findByText('Writing the changes');
    act(() => {
      run.send({ type: 'start' });
      run.send({ type: 'answer', number: 1, most: 3, faults: 3 });
    });
    expect((await screen.findByText('Fixing 3 problems · pass 1 of 2')).getAttribute('role')).toBe('status');
    const steps = screen.getByRole('list', { name: 'Finished steps' });
    expect(steps.textContent).toContain('Changes written');
    act(() => run.send({ type: 'answer', number: 2, most: 3, faults: 0 }));
    expect(await screen.findByText('Finishing')).toBeTruthy();
    expect(within(steps).getAllByRole('listitem')).toHaveLength(2);
    expect(steps.textContent).toContain('Problems fixed');
    expect(noteField().disabled).toBe(true);
    act(() => run.send({ type: 'result', result: agentAnswer(keptDoc()) }));
    expect(await screen.findByText('Version 2 of 2', undefined, { timeout: 5_000 })).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Finished steps' })).toBeNull();
  }, 15_000);

  it('says so when the connection breaks during the run, and stays on v1', async () => {
    const run = openRun();
    app(withNotes(), { [AGENT]: () => run.response });
    const user = await showPage();
    await startUpdate(user);
    await screen.findByText('Writing the changes');
    act(() => run.send({ type: 'answer', number: 1, most: 3, faults: 1 }));
    await screen.findByText('Fixing 1 problem · pass 1 of 2');
    act(() => run.lose());
    expect((await screen.findByRole('alert')).textContent).toBe(RUN_LOST);
    expect(screen.getByText('Version 1 of 1')).toBeTruthy();
    expect(menuButton()).toBeTruthy();
  });

  it('shows the run in the top bar during Compare too', async () => {
    app(withNotes({ versions: [PARCEL_V1, V2] }), { [AGENT]: () => new Promise<Response>(() => undefined) });
    const user = await showPage();
    await startUpdate(user);
    await screen.findByText('Writing the changes');
    await user.click(screen.getByRole('button', { name: 'Compare' }));
    expect(await screen.findByRole('region', { name: 'Compare' }, { timeout: 5_000 })).toBeTruthy();
    expect(screen.getByText('Writing the changes')).toBeTruthy();
  });

  it('does not open the Update tab by itself for a new storyboard that is no update', async () => {
    const version = { ...PARCEL_V1, id: 'v2', createdAt: LATER, answerFile: 'v2.answer.json', projectFile: 'v2.project.json' };
    const saved = withNotes({ versions: [PARCEL_V1, version], currentVersionId: 'v2', updatedAt: LATER });
    const created = { ...agentAnswer(saved), mode: 'key-frames', basedOn: undefined, notApplied: [], project: PARCEL_PROJECT, saved: { doc: saved, version } };
    app(withNotes(), {
      [AGENT]: () => jsonResponse(created),
      [`${GET}/versions/v2`]: () => jsonResponse({ version, answer: PARCEL_ANSWER, project: PARCEL_PROJECT }),
    });
    render(createElement(StoryboardStudio, { initialId: DOC_ID, initialStep: 3 }));
    const user = userEvent.setup();
    await tickAll(user);
    const button = await screen.findByRole<HTMLButtonElement>('button', { name: /^Create key frames for/ });
    await waitFor(() => expect(button.disabled).toBe(false));
    await user.click(button);
    expect(await screen.findByText('Version 2 of 2', undefined, { timeout: 5_000 })).toBeTruthy();
    await screen.findByRole('tab', { name: 'Notes' }, { timeout: 5_000 });
    expect(screen.queryByRole('tab', { name: 'Update' })).toBeNull();
  }, 15_000);

  it('keeps v1 and its notes when no answer kept the fixed frames', async () => {
    app(withNotes(), { [AGENT]: () => jsonResponse(agentAnswer(null)) });
    const user = await showPage();
    await startUpdate(user);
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
    await startUpdate(user);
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
    await startUpdate(user);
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
    expect(startButton().disabled).toBe(true);
    expect(updateBar().textContent).toContain('Write a note on a frame, a scene, a building block or the story first.');
  });

  it('can run when the script changed since the version: an update keeps the words of the version', async () => {
    const scenes = PARCEL_SCENES.map((scene, index) => (index === 1 ? { ...scene, speech: `${scene.speech} More.` } : scene));
    app(withNotes({ scenes }));
    const user = await showPage();
    await openUpdate(user);
    expect(startButton().disabled).toBe(false);
    expect(updateBar().textContent).not.toContain('The words changed');
  });
});
