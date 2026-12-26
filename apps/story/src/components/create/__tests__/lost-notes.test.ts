// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoryboardNote } from '@/lib/storyboard-doc';
import { addNote } from '@/lib/storyboard-notes';
import { ReviewStep } from '../ReviewStep';
import { DOC_ID, fakeApi, jsonResponse } from './fake-api';
import { NOTED_NOW, useNoteState } from './note-state';
import { PARCEL_ANSWER, PARCEL_PROJECT, PARCEL_V1 } from './parcel-versions';
import { noteField } from './review-page';

/** Notes for what is not in the version: listed on every frame, only to delete. */

const held: { notes: StoryboardNote[] } = { notes: [] };

function Harness({ initialNotes }: { initialNotes: StoryboardNote[] }) {
  const actions = useNoteState({ notes: initialNotes });
  held.notes = [...actions.notes];
  return createElement(ReviewStep, { storyboardId: DOC_ID, versions: [PARCEL_V1], currentVersionId: 'v1', versionId: 'v1', onView: () => {}, outcome: null, onHideOutcome: () => {}, actions, head: null });
}

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  fakeApi({ [`GET /api/storyboards/${DOC_ID}/versions/v1`]: () => jsonResponse({ version: PARCEL_V1, answer: PARCEL_ANSWER, project: PARCEL_PROJECT }) });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function show(initialNotes: StoryboardNote[]) {
  render(createElement(Harness, { initialNotes }));
  await screen.findByRole('navigation', { name: 'Frames' }, { timeout: 5_000 });
  return userEvent.setup();
}

const PARCEL = { frameId: 'p3', part: { kind: 'element', id: 'parcel' } } as const;
const written = addNote([], { id: 'one', versionId: 'v1', reach: { scope: 'story' }, on: PARCEL, text: 'Text of one' }, NOTED_NOW);
const listedNotes = () => screen.queryAllByRole('button', { name: /Text of / });

describe('notes that are not in this version', () => {
  it('deletes a note whose frame is gone from the list, with the focus in the field', async () => {
    const user = await show(addNote(written, { id: 'lost', versionId: 'v1', reach: { scope: 'story' }, on: { frameId: 'p9' }, text: 'Text of lost' }, NOTED_NOW));
    expect(screen.getByText('frame not found')).toBeTruthy();
    expect(listedNotes()).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Delete note 2' }));
    expect(held.notes.map(({ id }) => id)).toEqual(['one']);
    expect(document.activeElement).toBe(noteField());
    expect(screen.queryByRole('button', { name: /^Delete note \d/ })).toBeNull();
  });

  it('lists the note of a scene that is gone on a frame, and Delete removes it', async () => {
    const user = await show(addNote(written, { id: 'lost', versionId: 'v1', reach: { scope: 'scene', target: 'gone' }, text: 'Text of lost' }, NOTED_NOW));
    expect(screen.getByRole('region', { name: 'Not in this version' }).textContent).toContain('scene not found');
    await user.click(screen.getByRole('button', { name: /^Delete note \d/ }));
    expect(held.notes.map(({ id }) => id)).toEqual(['one']);
    expect(screen.queryByRole('region', { name: 'Not in this version' })).toBeNull();
  });
});
