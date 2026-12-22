// @vitest-environment jsdom
import { cleanup, configure, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoryboardDoc, StoryboardEdit, StoryboardNote, StoryboardVersion } from '@/lib/storyboard-doc';
import { editOf } from '../autosave';
import { StoryboardStudio } from '../StoryboardStudio';
import { carryMarks } from '../workspace-actions';
import { DOC_ID, jsonResponse, type FakeCall } from './fake-api';
import { PARCEL_ANSWER, PARCEL_APPROVALS, PARCEL_NOTES, PARCEL_PROJECT, PARCEL_SCENES, PARCEL_V1 } from './parcel-versions';
import { tickAll } from './review-page';
import { AGENT, GET, LATER, PUT, app, withNotes } from './update-host';

/** The notes and approvals the server copied to a new version stay when the local edit is saved (SS P6.0). */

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
const keptDoc = (): StoryboardDoc =>
  withNotes({ versions: [PARCEL_V1, V2], currentVersionId: 'v2', updatedAt: LATER, notes: [...PARCEL_NOTES, COPIED], approvals: [...PARCEL_APPROVALS, ...APPROVED] });

describe('carryMarks', () => {
  function carried(doc: StoryboardDoc, server: StoryboardDoc) {
    let edit: StoryboardEdit = editOf(doc);
    const change = vi.fn((update: (edit: StoryboardEdit) => StoryboardEdit) => void (edit = update(edit)));
    carryMarks(doc, server, 'v2', change);
    return { edit, change };
  }

  it('adds the copied notes and approvals of the version in one change', () => {
    const { edit, change } = carried(withNotes(), keptDoc());
    expect(change).toHaveBeenCalledTimes(1);
    expect(edit.notes).toEqual([...PARCEL_NOTES, COPIED]);
    expect(edit.approvals).toEqual([...PARCEL_APPROVALS, ...APPROVED]);
  });

  it('adds the approvals of an update, which copies no notes', () => {
    const { edit, change } = carried(withNotes(), { ...keptDoc(), notes: PARCEL_NOTES });
    expect(change).toHaveBeenCalledTimes(1);
    expect(edit.notes).toBe(PARCEL_NOTES);
    expect(edit.approvals).toEqual([...PARCEL_APPROVALS, ...APPROVED]);
  });

  it('changes nothing when nothing is missing', () => {
    expect(carried(keptDoc(), keptDoc()).change).not.toHaveBeenCalled();
    expect(carried(withNotes(), withNotes({ updatedAt: LATER })).change).not.toHaveBeenCalled();
  });

  it('keeps a note typed during the run, also one the given document does not have yet', () => {
    const typed: StoryboardNote = { id: 'n-typed', scope: 'story', versionId: 'v1', text: 'Calmer', at: LATER };
    let edit: StoryboardEdit = { ...editOf(withNotes()), notes: [...PARCEL_NOTES, typed] };
    carryMarks(withNotes(), keptDoc(), 'v2', (update) => void (edit = update(edit)));
    expect(edit.notes).toEqual([...PARCEL_NOTES, typed, COPIED]);
  });
});

describe('a kept run of scenes on the page', () => {
  beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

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
  const puts = (calls: FakeCall[]) => calls.filter((call) => `${call.method} ${call.path}` === PUT).map((call) => call.body as StoryboardEdit);
  const show = () => render(createElement(StoryboardStudio, { initialId: DOC_ID, initialStep: 3 }));

  async function start() {
    const user = userEvent.setup();
    await tickAll(user);
    const button = await screen.findByRole<HTMLButtonElement>('button', { name: /^Create key frames for/ });
    await waitFor(() => expect(button.disabled).toBe(false));
    await user.click(button);
    return user;
  }

  it('sends the copies with the next save', async () => {
    const api = app(withNotes(), { ...readV2, [AGENT]: () => answer(keptDoc()) });
    show();
    await start();
    await screen.findByText('Version 2 of 2');
    await waitFor(() => expect(puts(api.calls)).toHaveLength(1));
    expect(puts(api.calls)[0]?.notes).toEqual([...PARCEL_NOTES, COPIED]);
    expect(puts(api.calls)[0]?.approvals).toEqual([...PARCEL_APPROVALS, ...APPROVED]);
  }, 15_000);

  it('sends them after a save that left before the answer of the run and arrives after it', async () => {
    let release: (response: Response) => void = () => undefined;
    let answerSave: () => void = () => undefined;
    let saves = 0;
    const api = app(withNotes(), {
      ...readV2,
      [AGENT]: () => new Promise<Response>((resolve) => (release = resolve)),
      [PUT]: (init) => {
        saves += 1;
        const saved = jsonResponse({ doc: { ...keptDoc(), ...(JSON.parse(String(init?.body)) as object), updatedAt: '2026-12-02T12:00:01.000Z' } });
        return saves === 1 ? new Promise<Response>((resolve) => (answerSave = () => resolve(saved))) : saved;
      },
    });
    show();
    const user = await start();
    await waitFor(() => expect(api.calls.some((call) => call.method === 'POST')).toBe(true));
    await user.type(screen.getByRole('textbox', { name: 'Storyboard name' }), 'X');
    await waitFor(() => expect(puts(api.calls)).toHaveLength(1));
    release(answer(keptDoc()));
    await screen.findByText('Version 2 of 2');
    answerSave();
    await waitFor(() => expect(puts(api.calls)).toHaveLength(2));
    const [first, second] = puts(api.calls);
    expect(first?.notes).toEqual(PARCEL_NOTES);
    expect(second?.name).toBe('ParcelX');
    expect(second?.notes).toEqual([...PARCEL_NOTES, COPIED]);
    expect(second?.approvals).toEqual([...PARCEL_APPROVALS, ...APPROVED]);
  }, 15_000);
});
