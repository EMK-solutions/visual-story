// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { StoryboardNote } from '@/lib/storyboard-doc';
import { addNote, withApproval, withNote, type NoteReach } from '@/lib/storyboard-notes';
import type { SelectionTarget } from '../selection';
import { partTarget, STEPS_SCENE_ID, useNoteHost } from './note-host';
import { NOTED_NOW as NOW, type NoteStateStart } from './note-state';
import { elementRef } from './steps-parts';

const BRIEF = elementRef('brief');
const FRAME = { scope: 'frame', target: 'k2' } as const;
const SCENE = { scope: 'scene', target: STEPS_SCENE_ID } as const;
const RUNNING = { kind: 'asking', mode: 'key-frames', startedAt: 0, answers: [] } as const;
const onBrief = (id: string, text: string, reach: NoteReach = FRAME) => ({ id, versionId: 'v1', reach, on: { frameId: 'k2', part: BRIEF }, text });

afterEach(cleanup);

function start(from: NoteStateStart = {}) {
  const hook = renderHook((props: NoteStateStart) => useNoteHost(props), { initialProps: from });
  const now = () => hook.result.current;
  return {
    now,
    note: () => now().note,
    notes: () => now().actions.notes,
    select: (target: SelectionTarget | null) => act(() => now().selection.select(target)),
    write: (text: string) => act(() => now().note.write(text)),
    reach: (scope: NoteReach['scope']) => act(() => now().note.setReach(scope)),
    addAnother: () => act(() => now().note.addAnother()),
    remove: () => act(() => now().note.remove()),
    open: (note: StoryboardNote | undefined) => act(() => note && now().note.open(note)),
    rerender: hook.rerender,
  };
}

describe('a new note', () => {
  it('says where it was written: on the frame, on a part, and nothing for a scene', () => {
    const { notes, select, write } = start();
    write('One');
    select(partTarget(BRIEF));
    write('Two');
    select({ kind: 'scene' });
    write('Three');
    expect(notes()).toEqual([
      expect.objectContaining({ ...FRAME, on: { frameId: 'k2' }, text: 'One' }),
      expect.objectContaining({ ...FRAME, on: { frameId: 'k2', part: BRIEF }, text: 'Two' }),
      expect.objectContaining({ ...SCENE, text: 'Three' }),
    ]);
    expect(notes()[2]?.on).toBeUndefined();
    expect(new Set(notes().map(({ id }) => id)).size).toBe(3);
  });

  it('can be another one on the same part; the last opens when the part is selected again', () => {
    const { note, notes, select, write, addAnother } = start();
    select(partTarget(BRIEF));
    write('One');
    addAnother();
    expect(note()).toMatchObject({ text: '', isNew: true, asksField: true });
    write('Two');
    expect(notes().map(({ on, text }) => [on?.part, text])).toEqual([[BRIEF, 'One'], [BRIEF, 'Two']]);
    select(null);
    expect(note().isNew).toBe(true);
    select(partTarget(BRIEF));
    expect(note().text).toBe('Two');
  });

  it('keeps its id, origin and reach while the text is cleared and typed again', () => {
    const { note, notes, select, write, reach } = start();
    select(partTarget(BRIEF));
    write('One');
    reach('scene');
    const before = notes()[0];
    write('');
    expect(notes()).toEqual([]);
    expect(note()).toMatchObject({ text: '', isNew: true });
    write('One');
    expect(notes()).toEqual([before]);
  });

  it('is not kept while it is blank', () => {
    const { notes, write } = start();
    write('  ');
    expect(notes()).toEqual([]);
  });
});

describe('the reach of a note', () => {
  it('goes from the frame to the scene, the story and back, with its origin', () => {
    const { now, notes, select, write, reach } = start();
    select(partTarget(BRIEF));
    write('Orange');
    const id = notes()[0]?.id;
    for (const [scope, place] of [['scene', SCENE], ['story', { scope: 'story' }], ['frame', FRAME]] as const) {
      reach(scope);
      expect(notes()).toEqual([expect.objectContaining({ id, ...place, on: { frameId: 'k2', part: BRIEF }, text: 'Orange' })]);
      expect(now().selection.selection.target).toEqual(partTarget(BRIEF));
    }
    reach('story');
    expect(notes()[0]?.target).toBeUndefined();
  });

  it('is kept for a note without text, without selecting the frame', () => {
    const { now, notes, write, reach } = start();
    reach('scene');
    expect(now().selection.selection.isChosen).toBe(false);
    write('Calm');
    expect(notes()).toEqual([expect.objectContaining({ ...SCENE, on: { frameId: 'k2' } })]);
  });

  it('moves the selection of an old note, which gets an origin on the frame', () => {
    const old = withNote([], 'v1', SCENE, 'Old', NOW);
    const { now, note, notes, reach, open } = start({ notes: old });
    open(old[0]);
    expect(now().selection.selection.target).toEqual({ kind: 'scene' });
    reach('story');
    expect(now().selection.selection.target).toEqual({ kind: 'story' });
    expect(note()).toMatchObject({ text: 'Old', isNew: false });
    reach('frame');
    expect(now().selection.selection.target).toEqual({ kind: 'frame' });
    expect(notes()).toEqual([expect.objectContaining({ id: old[0]?.id, ...FRAME, on: { frameId: 'k2' }, text: 'Old' })]);
  });
});

describe('open', () => {
  it.each([
    ['frame', FRAME],
    ['scene', SCENE],
    ['story', { scope: 'story' }],
  ] as const)('opens, changes and deletes an old note on the %s', (kind, place) => {
    const old = withNote([], 'v1', place, 'Old', NOW);
    const { now, note, notes, write, open, remove } = start({ notes: old });
    open(old[0]);
    expect(now().selection.selection).toMatchObject({ target: { kind }, isChosen: true });
    expect(note()).toMatchObject({ text: 'Old', asksField: true });
    write('Older');
    expect(notes()).toEqual([{ ...old[0], text: 'Older' }]);
    remove();
    expect(notes()).toEqual([]);
    expect(note()).toMatchObject({ isNew: true, text: '', draft: { reach: place } });
  });

  it('opens an earlier note of a part, also when another was the last', () => {
    const notes = addNote(addNote([], onBrief('n-1', 'One'), NOW), onBrief('n-2', 'Two'), NOW);
    const { note, select, open } = start({ notes });
    select(partTarget(BRIEF));
    expect(note().text).toBe('Two');
    open(notes[0]);
    expect(note().text).toBe('One');
  });

  it('shows the frame a note was written on', () => {
    const notes = addNote([], { id: 'n-3', versionId: 'v1', reach: SCENE, on: { frameId: 'k3', part: elementRef('call') }, text: 'Three' }, NOW);
    const { now, note, open } = start({ notes });
    open(notes[0]);
    expect(now().selection.selection).toMatchObject({ frameId: 'k3', target: partTarget(elementRef('call')) });
    expect(note().text).toBe('Three');
  });

  it('selects the frame for a part it does not have, and does nothing for a frame that is not there', () => {
    const lost = addNote([], { id: 'n-4', versionId: 'v1', reach: FRAME, on: { frameId: 'k2', part: elementRef('gone') }, text: 'Lost' }, NOW);
    const notes = addNote(lost, { id: 'n-5', versionId: 'v1', reach: { scope: 'story' }, on: { frameId: 'k9' }, text: 'Nowhere' }, NOW);
    const { now, note, open } = start({ notes });
    open(notes[0]);
    expect(now().selection.selection.target).toEqual({ kind: 'frame' });
    expect(note()).toMatchObject({ text: 'Lost', draft: { on: { part: elementRef('gone') } } });
    open(notes[1]);
    expect(note().text).toBe('Lost');
  });
});

describe('a blocked note', () => {
  it('writes, moves and deletes nothing while a run is under way', () => {
    const notes = addNote([], onBrief('n-1', 'One'), NOW);
    const { now, note, notes: held, select, write, reach, remove, addAnother } = start({ notes, runState: RUNNING });
    select(partTarget(BRIEF));
    expect(note().blocked).toBe('running');
    write('Two');
    reach('scene');
    remove();
    addAnother();
    act(() => {
      now().review.writeNote({ ...onBrief('n-1', 'Two') });
      now().review.writeNote({ ...onBrief('n-9', 'New') });
      now().review.removeNote('n-1');
    });
    expect(held()).toEqual(notes);
    expect(note().text).toBe('One');
  });

  it('refuses a new note past the limit, not a change of one that is there', () => {
    const notes = Array.from({ length: 200 }).reduce<StoryboardNote[]>((list, _, index) => addNote(list, onBrief(`n-${index}`, 'One'), NOW), []);
    const { now, note, notes: held, select, write } = start({ notes });
    expect(note().blocked).toBe('limit');
    write('New');
    act(() => now().review.writeNote(onBrief('n-new', 'New')));
    expect(held()).toEqual(notes);
    select(partTarget(BRIEF));
    expect(note().blocked).toBeNull();
    write('Two');
    expect(held().at(-1)?.text).toBe('Two');
    expect(held()).toHaveLength(200);
  });

  it('starts none on an approved frame until the approval is taken back or the note reaches further', () => {
    const approvals = withApproval([], 'v1', 'k2', true, NOW);
    const { now, note, notes, select, write, reach } = start({ approvals });
    select(partTarget(BRIEF));
    expect(note().blocked).toBe('approved');
    write('One');
    act(() => now().review.writeNote(onBrief('n-1', 'One')));
    expect(notes()).toEqual([]);
    reach('scene');
    expect(note().blocked).toBeNull();
    write('One');
    reach('frame');
    act(() => now().review.writeNote({ ...onBrief(notes()[0]?.id ?? '', 'One') }));
    expect(notes()).toEqual([expect.objectContaining(SCENE)]);
    act(() => now().review.setApproved('k2', false));
    reach('frame');
    expect(notes()).toEqual([expect.objectContaining(FRAME)]);
  });

  it('lets old data with an approval and a note be changed and deleted', () => {
    const notes = addNote([], onBrief('n-1', 'One'), NOW);
    const { note, notes: held, select, write, remove } = start({ notes, approvals: withApproval([], 'v1', 'k2', true, NOW) });
    select(partTarget(BRIEF));
    expect(note().blocked).toBeNull();
    write('Two');
    expect(held()[0]?.text).toBe('Two');
    remove();
    expect(held()).toEqual([]);
    expect(note().blocked).toBe('approved');
  });
});

describe('old data with an approval and a note', () => {
  const both = { notes: addNote([], onBrief('n-1', 'One'), NOW), approvals: withApproval([], 'v1', 'k2', true, NOW) };

  it('keeps the field when the text is cleared, for the same note', () => {
    const { note, notes, select, write } = start(both);
    select(partTarget(BRIEF));
    write('');
    expect(notes()).toEqual([]);
    expect(note()).toMatchObject({ isNew: true, blocked: null });
    write('Two');
    expect(notes()).toEqual([{ ...both.notes[0], text: 'Two' }]);
  });

  it('has the approval for the next note there, and after the approval was taken back and given again', () => {
    const { now, note, select, write } = start(both);
    select(partTarget(BRIEF));
    write('');
    act(() => now().review.setApproved('k2', false));
    expect(note().blocked).toBeNull();
    act(() => now().review.setApproved('k2', true));
    expect(note().blocked).toBe('approved');
    select(null);
    select(partTarget(BRIEF));
    expect(note().blocked).toBe('approved');
  });
});

it('stays the same object while nothing of it changes', () => {
  const { note, rerender, select, write } = start();
  const before = note();
  rerender({});
  expect(note()).toBe(before);
  select(partTarget(BRIEF));
  write('One');
  expect(note().write).toBe(before.write);
  expect(note().open).toBe(before.open);
});
