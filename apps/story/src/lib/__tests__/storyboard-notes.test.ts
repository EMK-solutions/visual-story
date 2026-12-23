import { describe, expect, it } from 'vitest';
import { assembleKeyFrames, fixedInputOf, KEY_FRAMES_FIXTURES, type EarlierNote, type FixedInput, type KeyFramesSheet, type UpdateNote } from '@visual-flow/story-core';
import { MAX_APPROVALS, newStoryboard, storyboardSaveSchema, type StoryboardApproval, type StoryboardNote, type StoryboardVersion, type VersionUpdate } from '@/lib/storyboard-doc';
import {
  addNote,
  approvalsOf,
  carriedApprovals,
  changeNote,
  earlierNotes,
  isApproved,
  MAX_EARLIER_NOTES,
  newNoteId,
  noteAt,
  noteId,
  noteLimit,
  noteOutcome,
  storyNotesOf,
  notesOf,
  notesReaching,
  originFor,
  removeNote,
  updateRequestOf,
  withApproval,
  withApprovalsOf,
  withLaterMarks,
  withNote,
  writeNote,
  type NewNote,
} from '@/lib/storyboard-notes';

const NOW = new Date('2026-12-19T10:00:00.000Z');
const LATER = new Date('2026-12-19T11:00:00.000Z');
const NOTE_ID = /^[a-z0-9-]{1,64}$/;
const P2 = { scope: 'frame', target: 'p2' } as const;

const PARCEL_SEGMENTS = [
  'Every order starts in our warehouse.',
  'Within an hour, a parcel leaves the shelf.',
  "It travels to the customer's door.",
  'Ninety-eight of a hundred arrive the next day.',
];
const parcelVersion: StoryboardVersion = {
  id: 'v1',
  createdAt: NOW.toISOString(),
  mode: 'storyboard',
  input: { schema: 1, made: 'model', format: 'key-frames', script: { segments: PARCEL_SEGMENTS } },
  answerFile: 'v1.answer.json',
  projectFile: 'v1.project.json',
  promptFile: null,
  costUsd: null,
  seconds: 1,
};

const approval = (versionId: string, frameId: string, at = NOW): StoryboardApproval => ({ versionId, frameId, at: at.toISOString() });

describe('noteId', () => {
  it('is the same for the same place and version, and differs for another version, scope or target', () => {
    expect(noteId('v1', P2)).toBe(noteId('v1', { scope: 'frame', target: 'p2' }));
    expect(noteId('v2', P2)).not.toBe(noteId('v1', P2));
    expect(noteId('v1', { scope: 'scene', target: 'p2' })).not.toBe(noteId('v1', P2));
    expect(noteId('v1', { scope: 'frame', target: 'p3' })).not.toBe(noteId('v1', P2));
    expect(noteId('v1', { scope: 'story' })).toBe('n-v1-story');
  });

  it('fits the note id rule for a long target with capitals and _', () => {
    const target = `Key_Visual_${'X'.repeat(109)}`;
    expect(target).toHaveLength(120);
    expect(noteId('v9999', { scope: 'key-visual', target })).toMatch(NOTE_ID);
  });
});

describe('notes on a building block', () => {
  it('has an id that fits the rule, and is added and removed like any note', () => {
    const place = { scope: 'block', target: 'element:parcel' } as const;
    expect(noteId('v1', place)).toMatch(/^n-v1-block-/);
    expect(noteId('v1', place)).toMatch(NOTE_ID);
    const added = withNote([], 'v1', place, 'Larger', NOW);
    expect(added).toMatchObject([{ scope: 'block', target: 'element:parcel', versionId: 'v1', text: 'Larger' }]);
    expect(withNote(added, 'v1', place, '  ', NOW)).toEqual([]);
  });
});

describe('withNote, noteAt and notesOf', () => {
  it('adds a note with the place id, version, scope, target and time', () => {
    const notes = withNote([], 'v1', P2, 'Bigger parcel', NOW);
    expect(notes).toEqual([{ id: noteId('v1', P2), scope: 'frame', target: 'p2', versionId: 'v1', text: 'Bigger parcel', at: NOW.toISOString() }]);
    expect(notes[0]?.id).toMatch(NOTE_ID);
  });

  it('gives a story note no target', () => {
    const [note] = withNote([], 'v1', { scope: 'story' }, 'Shorter', NOW);
    expect(note && 'target' in note).toBe(false);
    expect(note?.scope).toBe('story');
  });

  it('replaces text and time when written again, keeping id and position', () => {
    const first = withNote(withNote([], 'v1', P2, 'One', NOW), 'v1', { scope: 'story' }, 'Story', NOW);
    const again = withNote(first, 'v1', P2, ' Two ', LATER);
    expect(again.map((note) => note.id)).toEqual(first.map((note) => note.id));
    expect(again[0]).toMatchObject({ text: ' Two ', at: LATER.toISOString() });
    expect(noteAt(again, 'v1', P2)?.text).toBe(' Two ');
  });

  it('removes the note when the text is blank, and leaves another version at the same place', () => {
    const notes = withNote(withNote([], 'v1', P2, 'One', NOW), 'v2', P2, 'Other', NOW);
    const removed = withNote(notes, 'v1', P2, '  ', LATER);
    expect(removed).toHaveLength(1);
    expect(removed[0]).toMatchObject({ versionId: 'v2', text: 'Other' });
    expect(noteAt(removed, 'v1', P2)).toBeUndefined();
  });

  it('gives the same array for blank text where there is no note', () => {
    const notes = withNote([], 'v1', P2, 'One', NOW);
    expect(withNote(notes, 'v1', { scope: 'story' }, '  ', LATER)).toBe(notes);
    expect(withNote(notes, 'v2', P2, '', LATER)).toBe(notes);
  });

  it('never changes its input', () => {
    const notes = withNote([], 'v1', P2, 'One', NOW);
    const copy = structuredClone(notes);
    withNote(notes, 'v1', P2, 'Two', LATER);
    withNote(notes, 'v1', P2, '', LATER);
    withNote(notes, 'v1', { scope: 'story' }, 'Three', LATER);
    expect(notes).toEqual(copy);
  });

  it('keeps stored order in notesOf', () => {
    const notes: StoryboardNote[] = [
      { id: 'n-b', scope: 'story', versionId: 'v1', text: 'B', at: NOW.toISOString() },
      { id: 'n-x', scope: 'story', versionId: 'v2', text: 'X', at: NOW.toISOString() },
      { id: 'n-a', scope: 'frame', target: 'p1', versionId: 'v1', text: 'A', at: NOW.toISOString() },
    ];
    expect(notesOf(notes, 'v1').map((note) => note.id)).toEqual(['n-b', 'n-a']);
  });
});

describe('several notes per place', () => {
  const ON = { frameId: 'p2', part: { kind: 'element', id: 'parcel' } } as const;
  const newNote = (id: string, over: Partial<NewNote> = {}): NewNote => ({ id, versionId: 'v1', reach: P2, on: ON, text: 'Bigger', ...over });
  const two = (): StoryboardNote[] => addNote(addNote([], newNote('n-a'), NOW), newNote('n-b', { text: 'Greener' }), NOW);
  const { name, settings, scenes, approvals } = newStoryboard('parcel-1a2b3c', 'Parcel', NOW);
  /** The notes, once they are known to pass the schema of a save. */
  const valid = (notes: StoryboardNote[]): StoryboardNote[] => {
    expect(storyboardSaveSchema.safeParse({ name, settings, scenes, approvals, notes }).success).toBe(true);
    return notes;
  };

  it('makes ids that fit the note id rule and differ', () => {
    expect(newNoteId()).toMatch(NOTE_ID);
    expect(newNoteId()).not.toBe(newNoteId());
    expect(newNoteId(() => 'abc')).toBe('n-abc');
  });

  it('keeps two notes on one part, in order', () => {
    expect(valid(two())).toEqual([
      { id: 'n-a', scope: 'frame', target: 'p2', on: ON, versionId: 'v1', text: 'Bigger', at: NOW.toISOString() },
      { id: 'n-b', scope: 'frame', target: 'p2', on: ON, versionId: 'v1', text: 'Greener', at: NOW.toISOString() },
    ]);
  });

  it('adds a story note without a target, and no on key when there is none', () => {
    const [note] = valid(addNote([], newNote('n-a', { reach: { scope: 'story' }, on: undefined }), NOW));
    expect(Object.keys(note ?? {})).not.toContain('target');
    expect(Object.keys(note ?? {})).not.toContain('on');
  });

  it('adds nothing for blank text', () => {
    const notes = two();
    expect(addNote(notes, newNote('n-c', { text: ' \n ' }), NOW)).toBe(notes);
  });

  it('changes the text, keeping id, place in the list and on', () => {
    const notes = two();
    const changed = valid(changeNote(notes, 'n-a', { text: ' Smaller ' }, LATER));
    expect(changed).toEqual([{ ...notes[0], text: ' Smaller ', at: LATER.toISOString() }, notes[1]]);
  });

  it('keeps on from the frame to its scene, the story and back', () => {
    const scene = valid(changeNote(two(), 'n-a', { reach: { scope: 'scene', target: 'delivery' } }, LATER));
    expect(scene[0]).toMatchObject({ scope: 'scene', target: 'delivery', on: ON, at: LATER.toISOString() });
    const story = valid(changeNote(scene, 'n-a', { reach: { scope: 'story' } }, LATER));
    expect(story[0]).toMatchObject({ scope: 'story', on: ON });
    expect(Object.keys(story[0] ?? {})).not.toContain('target');
    const frame = valid(changeNote(story, 'n-a', { reach: P2, text: 'Back' }, LATER));
    expect(frame[0]).toMatchObject({ id: 'n-a', scope: 'frame', target: 'p2', on: ON, text: 'Back' });
  });

  it('sets on to another key frame, also for a note without on', () => {
    const p3 = { scope: 'frame', target: 'p3' } as const;
    expect(valid(changeNote(two(), 'n-a', { reach: p3 }, LATER))[0]).toMatchObject({ target: 'p3', on: { frameId: 'p3' } });
    expect(changeNote(two(), 'n-a', { reach: p3 }, LATER)[0]?.on).toEqual({ frameId: 'p3' });
    const story = withNote([], 'v1', { scope: 'story' }, 'Calmer', NOW);
    expect(valid(changeNote(story, noteId('v1', { scope: 'story' }), { reach: p3 }, LATER))[0]?.on).toEqual({ frameId: 'p3' });
  });

  it('removes a note, by blank text or by id', () => {
    const notes = two();
    expect(changeNote(notes, 'n-a', { text: '  ' }, LATER)).toEqual([notes[1]]);
    expect(removeNote(notes, 'n-b')).toEqual([notes[0]]);
  });

  it('gives the same array for an unknown id and when nothing changes', () => {
    const notes = two();
    expect(changeNote(notes, 'n-x', { text: 'Other' }, LATER)).toBe(notes);
    expect(changeNote(notes, 'n-a', { text: 'Bigger', reach: P2 }, LATER)).toBe(notes);
    expect(changeNote(notes, 'n-a', {}, LATER)).toBe(notes);
    expect(removeNote(notes, 'n-x')).toBe(notes);
  });

  it('gives the notes that reach a key frame', () => {
    let notes = two();
    const add = (id: string, over: Partial<NewNote>) => {
      notes = addNote(notes, newNote(id, over), NOW);
    };
    add('n-story', { reach: { scope: 'story' } });
    add('n-scene', { reach: { scope: 'scene', target: 'warehouse' } });
    add('n-other-scene', { reach: { scope: 'scene', target: 'delivery' } });
    add('n-other-frame', { reach: { scope: 'frame', target: 'p3' }, on: { frameId: 'p3' } });
    add('n-other-version', { versionId: 'v2' });
    notes = withNote(notes, 'v1', { scope: 'block', target: 'element:parcel' }, 'Larger', NOW);
    const reaching = notesReaching(valid(notes), 'v1', { frameId: 'p2', sceneId: 'warehouse' });
    expect(reaching.frame.map((note) => note.id)).toEqual(['n-a', 'n-b']);
    expect(reaching.scene.map((note) => note.id)).toEqual(['n-scene']);
    expect(reaching.story.map((note) => note.id)).toEqual(['n-story']);
  });

  it('says when a version or the storyboard can take no more notes', () => {
    const many = (count: number, versionId: string): StoryboardNote[] =>
      Array.from({ length: count }, (_, index) => ({ id: `n-${versionId}-${index}`, scope: 'story', versionId, text: 'T', at: NOW.toISOString() }));
    expect(noteLimit(many(199, 'v3'), 'v3')).toBeNull();
    expect(noteLimit(many(200, 'v3'), 'v3')).toBe('Version v3 has 200 notes, the most one update can take. Update the storyboard or delete a note first.');
    expect(noteLimit(many(200, 'v3'), 'v4')).toBeNull();
    const full = Array.from({ length: 10 }, (_, index) => many(200, `v${index + 1}`)).flat();
    expect(noteLimit(full.slice(1), 'v11')).toBeNull();
    expect(noteLimit(full, 'v11')).toBe('This storyboard has 2000 notes in all its versions, the most it can keep. Delete some first.');
  });

  it('never changes its input', () => {
    const notes = two();
    const copy = structuredClone(notes);
    addNote(notes, newNote('n-c'), LATER);
    changeNote(notes, 'n-a', { text: 'New', reach: { scope: 'story' } }, LATER);
    changeNote(notes, 'n-a', { reach: { scope: 'frame', target: 'p3' } }, LATER);
    removeNote(notes, 'n-a');
    expect(notes).toEqual(copy);
  });

  it('leaves a note with on as it is when withNote writes on the same frame', () => {
    const notes = two();
    expect(noteAt(notes, 'v1', P2)).toBeUndefined();
    const added = valid(withNote(notes, 'v1', P2, 'Whole frame', LATER));
    expect(added.slice(0, 2)).toEqual(notes);
    expect(added[2]).toMatchObject({ id: noteId('v1', P2), text: 'Whole frame' });
    expect(withNote(added, 'v1', P2, '', LATER)).toEqual(notes);
  });
});

describe('originFor', () => {
  const on = { frameId: 'p2', part: { kind: 'element', id: 'parcel' } } as const;
  it('keeps the origin, except on another key frame than its own', () => {
    expect(originFor(on, P2)).toBe(on);
    expect(originFor(on, { scope: 'scene', target: 's1' })).toBe(on);
    expect(originFor(on, { scope: 'story' })).toBe(on);
    expect(originFor(on, { scope: 'frame', target: 'p3' })).toEqual({ frameId: 'p3' });
    expect(originFor(undefined, P2)).toEqual({ frameId: 'p2' });
    expect(originFor(undefined, { scope: 'scene', target: 's1' })).toBeUndefined();
    expect(originFor(undefined, { scope: 'story' })).toBeUndefined();
  });
});

describe('writeNote', () => {
  const note: NewNote = { id: 'n-1', versionId: 'v1', reach: P2, on: { frameId: 'p2', part: { kind: 'element', id: 'parcel' } }, text: 'Green' };
  const base = newStoryboard('sb-write-0001', 'Notes', NOW);
  const isValid = (notes: StoryboardNote[]) =>
    storyboardSaveSchema.safeParse({ name: base.name, settings: base.settings, scenes: base.scenes, approvals: [], notes }).success;

  it('adds a note, then changes its text and its reach', () => {
    const added = writeNote([], note, NOW);
    expect(added).toEqual([{ id: 'n-1', ...P2, versionId: 'v1', on: note.on, text: 'Green', at: NOW.toISOString() }]);
    const changed = writeNote(added, { ...note, text: 'Blue', reach: { scope: 'story' } }, LATER);
    expect(changed).toEqual([{ id: 'n-1', scope: 'story', versionId: 'v1', on: note.on, text: 'Blue', at: LATER.toISOString() }]);
    expect(isValid(added)).toBe(true);
    expect(isValid(changed)).toBe(true);
  });

  it('removes on blank text, and adds again under the same id with its origin', () => {
    const cleared = writeNote(writeNote([], note, NOW), { ...note, text: ' ' }, NOW);
    expect(cleared).toEqual([]);
    expect(writeNote(cleared, note, NOW)[0]).toMatchObject({ id: 'n-1', on: note.on });
  });

  it('gives an old note no origin for a change of its text', () => {
    const old = withNote([], 'v1', P2, 'Old', NOW);
    const changed = writeNote(old, { ...note, id: old[0]?.id ?? '', text: 'New' }, LATER);
    expect(changed).toEqual([{ ...old[0], text: 'New', at: LATER.toISOString() }]);
    expect(isValid(changed)).toBe(true);
  });

  it('gives the same array when nothing changes', () => {
    const notes = writeNote([], note, NOW);
    expect(writeNote(notes, note, LATER)).toBe(notes);
    expect(writeNote(notes, { ...note, id: 'n-2', text: '' }, LATER)).toBe(notes);
  });
});

describe('approvals', () => {
  it('adds once, removes, and leaves other versions', () => {
    const one = withApproval([approval('v2', 'p1')], 'v1', 'p1', true, NOW);
    expect(one).toEqual([approval('v2', 'p1'), approval('v1', 'p1')]);
    expect(withApproval(one, 'v1', 'p1', true, LATER)).toBe(one);
    expect(isApproved(one, 'v1', 'p1')).toBe(true);
    const removed = withApproval(one, 'v1', 'p1', false, LATER);
    expect(removed).toEqual([approval('v2', 'p1')]);
    expect(withApproval(removed, 'v1', 'p1', false, LATER)).toBe(removed);
    expect(approvalsOf(one, 'v2')).toEqual([approval('v2', 'p1')]);
  });

  it('carries only the base approvals on fixed frames, with the new version and time', () => {
    const approvals = [approval('v1', 'p1'), approval('v1', 'p3'), approval('v2', 'p2')];
    expect(carriedApprovals(approvals, 'v1', 'v3', ['p1', 'p2'], LATER)).toEqual([approval('v3', 'p1', LATER)]);
  });

  it('adds the server approvals of the new version that the local list lacks', () => {
    const local = [approval('v1', 'p1')];
    const server = [approval('v1', 'p1'), approval('v1', 'p2'), approval('v2', 'p1', LATER), approval('v2', 'p2', LATER)];
    expect(withApprovalsOf(local, server, 'v2')).toEqual([...local, approval('v2', 'p1', LATER), approval('v2', 'p2', LATER)]);
    expect(withApprovalsOf(local, server, 'v3')).toBe(local);
    const merged = withApprovalsOf(local, server, 'v2');
    expect(withApprovalsOf(merged, server, 'v2')).toBe(merged);
  });

  it('adds only the marks of versions later than the known one, by number, and no more than fit', () => {
    const versions = ['v2', 'v9', 'v10'].map((id) => ({ id }) as StoryboardVersion);
    const page = { notes: [], approvals: [approval('v2', 'p1')] };
    const stored = { versions, notes: [], approvals: [approval('v2', 'p2'), approval('v9', 'p1'), approval('v10', 'p1')] };
    expect(withLaterMarks(page, stored, 'v9').approvals).toEqual([approval('v2', 'p1'), approval('v10', 'p1')]);
    expect(withLaterMarks(page, stored, null).approvals).toHaveLength(4);
    expect(withLaterMarks(page, stored, 'v10')).toEqual(page);
    expect(withLaterMarks(page, stored, 'v10').approvals).toBe(page.approvals);
    const full = { notes: [], approvals: Array.from({ length: MAX_APPROVALS }, (_, index) => approval('v2', `f${index}`)) };
    expect(withLaterMarks(full, stored, 'v9').approvals).toEqual(full.approvals);
  });
});

describe('updateRequestOf', () => {
  const { parcel } = KEY_FRAMES_FIXTURES;
  const sheet = assembleKeyFrames(parcel.answer, parcel.segments, 'parcel').sheet as KeyFramesSheet;
  const write = (notes: StoryboardNote[], versionId: string, place: Parameters<typeof withNote>[2], text: string) => withNote(notes, versionId, place, text, NOW);

  it('gives handles in the order story, scenes, frames, key visuals, with the doc note ids', () => {
    let notes = write([], 'v1', { scope: 'key-visual', target: 'parcel' }, 'Green parcel');
    notes = write(notes, 'v1', { scope: 'frame', target: 'p3' }, 'A truck');
    notes = write(notes, 'v1', { scope: 'story' }, 'Calmer');
    notes = write(notes, 'v1', { scope: 'scene', target: 'delivery' }, 'Faster');
    const { request, noteIds } = updateRequestOf(notes, [], 'v1', sheet);
    expect(request.notes).toEqual([
      { handle: 'N1', scope: 'story', text: 'Calmer' },
      { handle: 'N2', scope: 'scene', target: 'delivery', text: 'Faster' },
      { handle: 'N3', scope: 'frame', target: 'p3', text: 'A truck' },
      { handle: 'N4', scope: 'key-visual', target: 'parcel', text: 'Green parcel' },
    ]);
    expect(noteIds).toEqual([
      noteId('v1', { scope: 'story' }),
      noteId('v1', { scope: 'scene', target: 'delivery' }),
      noteId('v1', { scope: 'frame', target: 'p3' }),
      noteId('v1', { scope: 'key-visual', target: 'parcel' }),
    ]);
  });

  it('carries where a note was written, keeps the stored order on one frame, and has no `on` without one', () => {
    const onHouse = { frameId: 'p3', part: { kind: 'element', id: 'house' } } as const;
    const reach = { scope: 'frame', target: 'p3' } as const;
    let notes = addNote([], { id: 'n-c', versionId: 'v1', reach, on: onHouse, text: 'A truck' }, NOW);
    notes = write(notes, 'v1', reach, 'Wider');
    notes = addNote(notes, { id: 'n-a', versionId: 'v1', reach, on: { frameId: 'p3' }, text: 'Calmer' }, NOW);
    const { request, noteIds } = updateRequestOf(notes, [], 'v1', sheet);
    expect(request.notes).toEqual([
      { handle: 'N1', scope: 'frame', target: 'p3', on: onHouse, text: 'A truck' },
      { handle: 'N2', scope: 'frame', target: 'p3', text: 'Wider' },
      { handle: 'N3', scope: 'frame', target: 'p3', on: { frameId: 'p3' }, text: 'Calmer' },
    ]);
    expect(request.notes.map((note) => 'on' in note)).toEqual([true, false, true]);
    expect(noteIds).toEqual(['n-c', noteId('v1', reach), 'n-a']);
  });

  it('puts building blocks after frames and before key visuals, in sheet order, a target not in the sheet last', () => {
    let notes = write([], 'v1', { scope: 'key-visual', target: 'parcel' }, 'Green');
    notes = write(notes, 'v1', { scope: 'block', target: 'element:gone' }, 'Lost');
    notes = write(notes, 'v1', { scope: 'block', target: 'element:house' }, 'Smaller');
    notes = write(notes, 'v1', { scope: 'block', target: 'element:warehouse' }, 'Bigger');
    notes = write(notes, 'v1', { scope: 'frame', target: 'p2' }, 'Wider');
    const { request } = updateRequestOf(notes, [], 'v1', sheet);
    expect(request.notes.map((note) => `${note.handle} ${note.target}`)).toEqual(['N1 p2', 'N2 element:warehouse', 'N3 element:house', 'N4 element:gone', 'N5 parcel']);
  });

  it("leaves out blank notes and other versions' notes", () => {
    const blank: StoryboardNote = { id: 'n-v1-frame-x', scope: 'frame', target: 'p1', versionId: 'v1', text: '   ', at: NOW.toISOString() };
    const notes = [blank, ...write([], 'v2', { scope: 'story' }, 'Other version'), ...write([], 'v1', { scope: 'frame', target: 'p2' }, 'Bigger')];
    const { request, noteIds } = updateRequestOf(notes, [], 'v1', sheet);
    expect(request.notes.map((note) => note.target)).toEqual(['p2']);
    expect(noteIds).toEqual([noteId('v1', { scope: 'frame', target: 'p2' })]);
  });

  it('gives the approvals of the version in sheet order', () => {
    const approvals = [approval('v1', 'p3'), approval('v2', 'p2'), approval('v1', 'p1')];
    expect(updateRequestOf([], approvals, 'v1', sheet).request.approved).toEqual(['p1', 'p3']);
  });

  it('puts a frame target not in the sheet last among the frame notes', () => {
    let notes = write([], 'v1', { scope: 'frame', target: 'gone' }, 'Lost');
    notes = write(notes, 'v1', { scope: 'frame', target: 'p4' }, 'Later');
    notes = write(notes, 'v1', { scope: 'key-visual', target: 'parcel' }, 'Green');
    notes = write(notes, 'v1', { scope: 'frame', target: 'p1' }, 'First');
    const { request } = updateRequestOf(notes, [], 'v1', sheet);
    expect(request.notes.map((note) => `${note.handle} ${note.target}`)).toEqual(['N1 p1', 'N2 p4', 'N3 gone', 'N4 parcel']);
  });
});

/** Freezes all the way down, so that a change of an input throws. */
function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) Object.values(value).forEach(deepFreeze);
  return Object.freeze(value);
}

const updateOf = (notes: StoryboardNote[], over: Partial<VersionUpdate> = {}): VersionUpdate => ({
  notes,
  fixed: { frames: [], approved: [], keyVisuals: [] },
  notApplied: [],
  ...over,
});

const made = (id: string, basedOn?: string, update?: VersionUpdate): StoryboardVersion => ({
  ...parcelVersion,
  id,
  ...(basedOn === undefined ? {} : { mode: 'update', basedOn }),
  ...(update === undefined ? {} : { update }),
});

const sentNote = (text: string, over: Partial<StoryboardNote> = {}): StoryboardNote => ({
  id: `n-${text.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
  scope: 'frame',
  target: 'p3',
  versionId: 'v1',
  text,
  at: NOW.toISOString(),
  ...over,
});

describe('noteOutcome', () => {
  it('tells the four outcomes apart, and not applied wins over to check', () => {
    const update = updateOf([], {
      notApplied: [
        { noteId: 'none', partly: false, reason: 'No.' },
        { noteId: 'half', partly: true, reason: 'Half.' },
      ],
      toCheck: ['look', 'none'],
    });
    expect(['none', 'half', 'look', 'done'].map((id) => noteOutcome(update, id))).toEqual(['not-applied', 'partly', 'check', 'applied']);
  });
});

describe('earlierNotes', () => {
  const { parcel } = KEY_FRAMES_FIXTURES;
  const sheet = assembleKeyFrames(parcel.answer, parcel.segments, 'parcel').sheet as KeyFramesSheet;
  const FREE: FixedInput = { frames: [], approved: [], keyVisuals: [] };
  const fixing = (...frames: string[]): FixedInput => ({ ...FREE, frames });

  function earlier(
    versions: StoryboardVersion[],
    versionId: string,
    { fixed = FREE, notes = [], on = sheet }: { fixed?: FixedInput; notes?: UpdateNote[]; on?: KeyFramesSheet } = {},
  ): EarlierNote[] {
    return earlierNotes(deepFreeze(structuredClone(versions)), versionId, deepFreeze(structuredClone(on)), deepFreeze({ request: { notes, approved: [] }, fixed }));
  }
  /** v1, and an update of it with these notes. */
  const one = (notes: StoryboardNote[], over: Partial<VersionUpdate> = {}) => [made('v1'), made('v2', 'v1', updateOf(notes, over))];
  const texts = (notes: EarlierNote[]) => notes.map((note) => note.text);

  it('takes the notes of the whole chain, the oldest version first, with the fields of an earlier note only', () => {
    const versions = [made('v1'), made('v2', 'v1', updateOf([sentNote('First', { at: LATER.toISOString() })])), made('v3', 'v2', updateOf([sentNote('Second')]))];
    expect(earlier(versions, 'v3')).toEqual([
      { scope: 'frame', target: 'p3', text: 'First', partly: false },
      { scope: 'frame', target: 'p3', text: 'Second', partly: false },
    ]);
    expect(texts(earlier(versions, 'v2'))).toEqual(['First']);
  });

  describe('through runs of scenes and new looks', () => {
    const run = (id: string, basedOn: string, scenes: string[], frames: string[]): StoryboardVersion => ({ ...made(id), mode: 'scenes', basedOn, kept: { scenes, frames } });
    const place = (text: string, scope: StoryboardNote['scope'], target?: string): StoryboardNote => {
      const { target: _target, ...rest } = sentNote(text, { scope });
      return target === undefined ? rest : { ...rest, target };
    };
    const NOTES = [
      place('Kept frame', 'frame', 'p3'),
      place('Frame made again', 'frame', 'p1'),
      place('Kept scene', 'scene', 'delivery'),
      place('Scene made again', 'scene', 'warehouse'),
      place('Whole story', 'story'),
      place('Visual', 'key-visual', 'parcel'),
      { ...place('From a frame made again', 'story'), on: { frameId: 'p1' } },
    ];
    const chain = (...later: StoryboardVersion[]) => [made('v1'), made('v2', 'v1', updateOf(NOTES)), run('v3', 'v2', ['delivery'], ['p3', 'p4']), ...later];

    it('keeps the notes on what stayed, on the story and on key visuals', () => {
      const found = earlier(chain(made('v4', 'v3', updateOf([sentNote('Newest', { target: 'p1' })]))), 'v4');
      expect(texts(found)).toEqual(['Kept frame', 'Kept scene', 'Whole story', 'Visual', 'From a frame made again', 'Newest']);
      expect(found.some((note) => 'on' in note)).toBe(false);
    });

    it('goes through every run of scenes on the way, and through a look', () => {
      expect(texts(earlier(chain(run('v4', 'v3', ['warehouse'], ['p1'])), 'v4'))).toEqual(['Whole story', 'Visual', 'From a frame made again']);
      const look: StoryboardVersion = { ...made('v4'), mode: 'look', basedOn: 'v3' };
      expect(texts(earlier(chain(look), 'v4'))).toEqual(texts(earlier(chain(), 'v3')));
    });

    it('gives the notes on the story for new scenes, each once, the last ones', () => {
      expect(storyNotesOf(deepFreeze(chain()), 'v3')).toEqual(['Whole story', 'From a frame made again']);
      const again = made('v4', 'v3', updateOf([place('Whole story', 'story'), place('Ignored', 'story')], { notApplied: [{ noteId: 'n-ignored', partly: false, reason: 'No.' }] }));
      expect(storyNotesOf(chain(again), 'v4')).toEqual(['From a frame made again', 'Whole story']);
      const many = Array.from({ length: 25 }, (_, index) => place(`Note ${index}`, 'story'));
      expect(storyNotesOf([made('v1'), made('v2', 'v1', updateOf(many))], 'v2')).toEqual(many.slice(-20).map(({ text }) => text));
      expect(storyNotesOf(chain(), 'v1')).toEqual([]);
    });
  });

  it('leaves out an abandoned branch', () => {
    const versions = [
      made('v1'),
      made('v2', 'v1', updateOf([sentNote('Abandoned')])),
      made('v3', 'v1', updateOf([sentNote('Kept')])),
      made('v4', 'v3', updateOf([sentNote('Newest')])),
    ];
    expect(texts(earlier(versions, 'v4'))).toEqual(['Kept', 'Newest']);
  });

  it('gives nothing for a version that is no update, and for an unknown one', () => {
    const versions = one([sentNote('First')]);
    expect(earlier(versions, 'v1')).toEqual([]);
    expect(earlier(versions, 'v9')).toEqual([]);
  });

  it('goes on past a version without a record, and ends at a base that is not in the list', () => {
    const chain = [made('v1'), made('v2', 'v1'), made('v3', 'v2', updateOf([sentNote('Third')]))];
    expect(texts(earlier(chain, 'v3'))).toEqual(['Third']);
    const deeper = [made('v1'), made('v2', 'v1', updateOf([sentNote('Second')])), made('v3', 'v2'), made('v4', 'v3', updateOf([sentNote('Fourth')]))];
    expect(texts(earlier(deeper, 'v4'))).toEqual(['Second', 'Fourth']);
    const broken = [made('v1'), made('v3', 'v2', updateOf([sentNote('Third')])), made('v4', 'v3', updateOf([sentNote('Fourth')]))];
    expect(texts(earlier(broken, 'v4'))).toEqual(['Third', 'Fourth']);
  });

  it('takes applied and partly applied notes only', () => {
    const notes = ['Done', 'Half', 'No', 'Look', 'Both'].map((text) => sentNote(text));
    const versions = one(notes, {
      notApplied: [
        { noteId: 'n-half', partly: true, reason: 'Half.' },
        { noteId: 'n-no', partly: false, reason: 'No.' },
        { noteId: 'n-both', partly: false, reason: 'No.' },
      ],
      toCheck: ['n-look', 'n-both'],
    });
    expect(earlier(versions, 'v2').map(({ text, partly }) => [text, partly])).toEqual([
      ['Done', false],
      ['Half', true],
    ]);
  });

  it('orders the notes of one update by time, not as stored', () => {
    const versions = one([sentNote('Written second', { at: LATER.toISOString() }), sentNote('Written first'), sentNote('Written with the first')]);
    expect(texts(earlier(versions, 'v2'))).toEqual(['Written first', 'Written with the first', 'Written second']);
  });

  it('leaves out a note whose frame, scene, block or key visual is gone', () => {
    const notes = [
      sentNote('Frame', { target: 'p9' }),
      sentNote('Scene', { scope: 'scene', target: 'gone' }),
      sentNote('Block', { scope: 'block', target: 'element:gone' }),
      sentNote('Visual', { scope: 'key-visual', target: 'gone' }),
    ];
    expect(earlier(one(notes), 'v2')).toEqual([]);
  });

  it('leaves out a note on a block or key visual that no key frame shows', () => {
    const unseen: KeyFramesSheet = {
      ...sheet,
      blocks: sheet.blocks.map((block) => ({ ...block, frames: [], reaches: [] })),
      keyVisuals: sheet.keyVisuals.map((visual) => ({ ...visual, frames: [] })),
    };
    const notes = [sentNote('Block', { scope: 'block', target: 'element:parcel' }), sentNote('Visual', { scope: 'key-visual', target: 'parcel' })];
    expect(texts(earlier(one(notes), 'v2'))).toEqual(['Block', 'Visual']);
    expect(earlier(one(notes), 'v2', { on: unseen })).toEqual([]);
  });

  it('keeps a note whose part or example frame is gone, with its `on`', () => {
    const goneOnPart = { frameId: 'p3', part: { kind: 'element', id: 'gone' } } as const;
    const goneExample = { frameId: 'p9' };
    const notes = [sentNote('Remove this', { on: goneOnPart }), sentNote('Larger', { scope: 'scene', target: 'delivery', on: goneExample })];
    expect(earlier(one(notes), 'v2').map((note) => note.on)).toEqual([goneOnPart, goneExample]);
  });

  it.each([
    ['story', { scope: 'story', target: undefined }, ['p1', 'p2', 'p3', 'p4']],
    ['scene', { scope: 'scene', target: 'delivery' }, ['p3', 'p4']],
    ['frame', { scope: 'frame', target: 'p3' }, ['p3']],
    ['block', { scope: 'block', target: 'element:warehouse' }, ['p1', 'p2']],
    ['key visual', { scope: 'key-visual', target: 'parcel' }, ['p2', 'p3', 'p4']],
  ] as const)('takes a %s note along while one frame it reaches may change', (_scope, place, reached) => {
    const versions = one([sentNote('Note', place)]);
    const others = ['p1', 'p2', 'p3', 'p4'].filter((id) => !(reached as readonly string[]).includes(id));
    for (const free of reached) {
      expect(earlier(versions, 'v2', { fixed: fixing(...others, ...reached.filter((id) => id !== free)) })).toHaveLength(1);
    }
    expect(earlier(versions, 'v2', { fixed: fixing(...reached) })).toEqual([]);
  });

  it('counts an approved frame as fixed', () => {
    const request = { notes: [{ handle: 'N1', scope: 'story', text: 'Calmer' } as const], approved: ['p3'] };
    const fixed = fixedInputOf(sheet, request);
    expect(earlier(one([sentNote('A truck')]), 'v2', { fixed, notes: [...request.notes] })).toEqual([]);
  });

  it('leaves out a note that a new note repeats', () => {
    const notes: UpdateNote[] = [{ handle: 'N1', scope: 'frame', target: 'p3', on: { frameId: 'p3' }, text: '  A truck \n' }];
    expect(texts(earlier(one([sentNote('A truck'), sentNote('Wider')]), 'v2', { notes }))).toEqual(['Wider']);
  });

  it('keeps only the later of two same notes', () => {
    const versions = [
      made('v1'),
      made('v2', 'v1', updateOf([sentNote('A truck'), sentNote('Wider')])),
      made('v3', 'v2', updateOf([sentNote('A truck ')])),
    ];
    expect(texts(earlier(versions, 'v3'))).toEqual(['Wider', 'A truck ']);
  });

  it('sees a repeat on a text whose words the engine numbers differently now', () => {
    const on = (id: string) => ({ frameId: 'p3', part: { kind: 'element', id } }) as const;
    const versions = [
      made('v1'),
      made('v2', 'v1', updateOf([sentNote('Shorter', { on: on('title--text-2') }), sentNote('Shorter', { on: on('house') })])),
      made('v3', 'v2', updateOf([sentNote('Shorter', { on: on('title--text-3') })])),
    ];
    expect(earlier(versions, 'v3').map((note) => note.on?.part?.id)).toEqual(['house', 'title--text-3']);
    const notes: UpdateNote[] = [{ handle: 'N1', scope: 'frame', target: 'p3', on: on('title'), text: 'Shorter' }];
    expect(earlier(versions, 'v3', { notes }).map((note) => note.on?.part?.id)).toEqual(['house']);
  });

  it('keeps the same text on another part and on another frame', () => {
    const on = (id: string) => ({ frameId: 'p3', part: { kind: 'element', id } }) as const;
    const notes = [sentNote('Larger', { on: on('house') }), sentNote('Larger', { on: on('parcel') }), sentNote('Larger', { target: 'p4' })];
    expect(earlier(one(notes), 'v2')).toHaveLength(3);
  });

  it('takes the newest 20 of those left after the other rules, oldest first', () => {
    const numbered = Array.from({ length: MAX_EARLIER_NOTES + 1 }, (_, index) => sentNote(`Note ${index}`));
    const expected = numbered.slice(1).map((note) => note.text);
    expect(texts(earlier(one(numbered), 'v2'))).toEqual(expected);
    const dropped = one(numbered, { notApplied: [{ noteId: 'n-note-20', partly: false, reason: 'No.' }] });
    expect(texts(earlier(dropped, 'v2'))).toEqual(numbered.slice(0, MAX_EARLIER_NOTES).map((note) => note.text));
  });
});
