// @vitest-environment jsdom
import { cleanup, createEvent, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { StoryboardNote } from '@/lib/storyboard-doc';
import { addNote, withApproval } from '@/lib/storyboard-notes';
import { NoteEditor } from '../NoteEditor';
import { partTarget, STEPS_VIEW, useNoteHost } from './note-host';
import { NOTED_NOW as NOW, type NoteStateStart } from './note-state';
import { applyTo, noteField } from './review-page';
import { elementRef } from './steps-parts';

const onLeave = vi.fn();
const onWindowKey = vi.fn();
const held: { notes: readonly StoryboardNote[] } = { notes: [] };
const LABEL = elementRef('brief--label');
const K2_APPROVED = withApproval([], 'v1', 'k2', true, NOW);
const sceneNote = addNote([], { id: 'n-1', versionId: 'v1', reach: { scope: 'scene', target: STEPS_VIEW.scenes[0]?.sceneId ?? '' }, on: { frameId: 'k2', part: LABEL }, text: 'Orange' }, NOW);

function Host({ start }: { start: NoteStateStart }) {
  const { actions, review, selection, note } = useNoteHost(start);
  held.notes = actions.notes;
  const scene = STEPS_VIEW.scenes[0];
  const frame = scene?.frames.find(({ snapshotId }) => snapshotId === selection.selection.frameId);
  if (!scene || !frame) return null;
  return createElement(
    'div',
    null,
    createElement('button', { type: 'button', onClick: () => selection.select(partTarget(LABEL)) }, 'Select the label'),
    createElement('button', { type: 'button', onClick: note.askField }, 'Ask for the field'),
    createElement(NoteEditor, { view: STEPS_VIEW, scene, frame, selection, note, review, onLeave }),
  );
}

function show(start: NoteStateStart = {}) {
  render(createElement(Host, { start }));
  window.addEventListener('keydown', onWindowKey);
  return userEvent.setup();
}

afterEach(() => {
  window.removeEventListener('keydown', onWindowKey);
  cleanup();
  vi.clearAllMocks();
});

const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });
const steps = () => within(screen.getByRole('navigation', { name: 'Selected' })).getAllByRole('button');
const current = () => steps().filter((step) => step.getAttribute('aria-current') === 'true').map((step) => step.textContent);

describe('NoteEditor', () => {
  it('shows the path of the selection, whose steps select', async () => {
    const user = show();
    expect(steps().map((step) => step.textContent)).toEqual(['Scene 1', 'Frame 1.2']);
    await user.click(button('Select the label'));
    expect(steps().map((step) => step.textContent)).toEqual(['Scene 1', 'Frame 1.2', 'Rail', 'The brief step', 'Brief']);
    expect(noteField().getAttribute('aria-label')).toBe('Note on Brief, frame 1.2');
    await user.click(button('The brief step'));
    expect(current()).toEqual(['The brief step']);
    await user.click(button('Frame 1.2'));
    expect(current()).toEqual(['Frame 1.2']);
    await user.click(button('Scene 1'));
    expect(steps().map((step) => step.textContent)).toEqual(['Scene 1']);
    expect(noteField().getAttribute('aria-label')).toMatch(/^Note on scene 1 · /);
  });

  it('writes as the author types, and keeps no blank note', async () => {
    const user = show();
    await user.type(noteField(), 'B');
    expect(held.notes.map(({ text }) => text)).toEqual(['B']);
    expect(button('Delete note').disabled).toBe(false);
    await user.type(noteField(), 'ig');
    expect(held.notes.map(({ text }) => text)).toEqual(['Big']);
    await user.clear(noteField());
    await user.type(noteField(), '  ');
    expect(held.notes).toEqual([]);
    // The buttons keep their place, so that the field does not move.
    expect([button('Add another note').disabled, button('Delete note').disabled]).toEqual([true, true]);
  });

  it('chooses the reach and says which frames may change', async () => {
    const user = show({ approvals: withApproval([], 'v1', 'k1', true, NOW) });
    const group = screen.getByRole('group', { name: 'Applies to' });
    const line = () => document.getElementById(group.getAttribute('aria-describedby') ?? '')?.textContent;
    const pressed = () => within(group).getByRole('button', { pressed: true }).textContent;
    expect([pressed(), line()]).toEqual(['This frame', 'Only frame 1.2 may change.']);
    await applyTo(user, 'This scene');
    expect([pressed(), line()]).toEqual(['This scene', 'May change frames 1.2 and 1.3. 1.1 is approved and stays.']);
    await applyTo(user, 'Whole story');
    expect([pressed(), line()]).toEqual(['Whole story', 'May change frames 1.2 and 1.3. 1.1 is approved and stays.']);
  });

  it('has the approval in place of the field on an approved frame, and the cursor in the field once it is taken back', async () => {
    const user = show({ approvals: K2_APPROVED });
    const group = screen.getByRole('group', { name: 'Applies to' });
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByText('✓ Approved. An update cannot change this frame.')).toBeTruthy();
    expect(document.getElementById(group.getAttribute('aria-describedby') ?? '')?.textContent).toBe('For a note on other frames, choose This scene or Whole story.');
    expect(screen.queryByText(/^No frame may change/)).toBeNull();
    await user.click(button('Take back approval'));
    expect(document.activeElement).toBe(noteField());
    expect(screen.queryByText(/^✓ Approved/)).toBeNull();
    expect(screen.getByText('Only frame 1.2 may change.')).toBeTruthy();
  });

  it('leaves the approval on Esc as it leaves the field', () => {
    show({ approvals: K2_APPROVED });
    expect(fireEvent.keyDown(button('Take back approval'), { key: 'Escape' })).toBe(false);
    expect(onLeave).toHaveBeenCalledTimes(1);
  });

  it('is on for an approved frame once the note reaches the scene, which cannot go back to the frame', async () => {
    const user = show({ approvals: K2_APPROVED });
    await applyTo(user, 'This scene');
    expect(noteField().disabled).toBe(false);
    await user.type(noteField(), 'Orange');
    expect(held.notes).toHaveLength(1);
    expect(button('This frame').disabled).toBe(true);
    expect(screen.getByText('Frame 1.2 is approved, so the note cannot be on it alone.')).toBeTruthy();
  });

  it('starts another note and deletes one, with the cursor in the empty field', async () => {
    const user = show({ notes: sceneNote });
    await user.click(button('Select the label'));
    expect(noteField().value).toBe('Orange');
    await user.click(button('Add another note'));
    expect(noteField().value).toBe('');
    expect(document.activeElement).toBe(noteField());
    await user.type(noteField(), 'Bold');
    await user.click(button('Delete note'));
    expect(held.notes).toEqual(sceneNote);
    expect(noteField().value).toBe('');
    expect(document.activeElement).toBe(noteField());
  });

  it('gives the focus to the approval when a delete leaves no field', async () => {
    const both = addNote([], { id: 'n-2', versionId: 'v1', reach: { scope: 'frame', target: 'k2' }, on: { frameId: 'k2' }, text: 'Both' }, NOW);
    const user = show({ notes: both, approvals: K2_APPROVED });
    await user.click(button('Delete note'));
    expect(document.activeElement).toBe(button('Take back approval'));
  });

  it('locks everything but the path while a run is under way', async () => {
    const user = show({ notes: sceneNote, runState: { kind: 'asking', mode: 'key-frames', startedAt: 0, answers: [] } });
    await user.click(button('Select the label'));
    expect(screen.getByText('Notes cannot be changed while the update runs.')).toBeTruthy();
    expect(noteField().disabled).toBe(true);
    for (const name of ['This frame', 'This scene', 'Whole story', 'Add another note', 'Delete note']) expect(button(name).disabled).toBe(true);
    expect(steps().every((step) => !(step as HTMLButtonElement).disabled)).toBe(true);
  });

  it('cuts a long paste and says so', async () => {
    const user = show();
    await user.click(noteField());
    await user.paste('a'.repeat(2100));
    expect(held.notes[0]?.text).toHaveLength(2000);
    expect(screen.getByText(/^The paste was cut at the limit of 2,000 characters/)).toBeTruthy();
  });

  it('drops the line about a cut paste with the next note', async () => {
    const user = show();
    await user.click(noteField());
    await user.paste('a'.repeat(2100));
    await user.click(button('Add another note'));
    expect(screen.queryByText(/^The paste was cut/)).toBeNull();
  });

  it('puts the cursor at the end of the text', async () => {
    const user = show({ notes: sceneNote });
    await user.click(button('Select the label'));
    noteField().setSelectionRange(0, 0);
    await user.click(button('Ask for the field'));
    expect(document.activeElement).toBe(noteField());
    expect([noteField().selectionStart, noteField().selectionEnd]).toEqual([6, 6]);
  });

  it('offers no other note at the limit, and says why', async () => {
    const full = Array.from({ length: 199 }).reduce<StoryboardNote[]>((list, _, index) => addNote(list, { id: `m-${index}`, versionId: 'v1', reach: { scope: 'story' }, text: 'x' }, NOW), sceneNote);
    const user = show({ notes: full });
    await user.click(button('Select the label'));
    expect(noteField().disabled).toBe(false);
    expect([button('Add another note').disabled, button('Delete note').disabled]).toEqual([true, false]);
    expect(screen.getByText(/^Version v1 has 200 notes/)).toBeTruthy();
  });

  it('leaves the field on Esc, but not while an input method composes', () => {
    show();
    const composing = createEvent.keyDown(noteField(), { key: 'Escape', isComposing: true });
    fireEvent(noteField(), composing);
    expect(composing.defaultPrevented).toBe(false);
    expect(onLeave).not.toHaveBeenCalled();
    expect(onWindowKey).not.toHaveBeenCalled();
    expect(fireEvent.keyDown(noteField(), { key: 'Escape' })).toBe(false);
    expect(onLeave).toHaveBeenCalledTimes(1);
  });
});
