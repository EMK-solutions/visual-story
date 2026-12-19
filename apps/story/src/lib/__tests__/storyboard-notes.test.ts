import { describe, expect, it } from 'vitest';
import type { StoryboardApproval, StoryboardNote, StoryboardScene, StoryboardVersion } from '@/lib/storyboard-doc';
import {
  approvalsOf,
  carriedApprovals,
  isApproved,
  noteAt,
  noteId,
  notesOf,
  withApproval,
  withApprovalsOf,
  withNote,
  wordsChanged,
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
const PARCEL_SCENES: StoryboardScene[] = [
  { id: 'scene-aaaa1111', title: 'In the warehouse', shows: '', speech: `${PARCEL_SEGMENTS[0]}\n${PARCEL_SEGMENTS[1]}` },
  { id: 'scene-bbbb2222', title: 'On the road', shows: '', speech: `${PARCEL_SEGMENTS[2]}\n${PARCEL_SEGMENTS[3]}` },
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
});

describe('wordsChanged', () => {
  it('is false for the parcel scenes against their version, true after one word of scene 2 changes', () => {
    expect(wordsChanged(PARCEL_SCENES, parcelVersion)).toBe(false);
    const changed = PARCEL_SCENES.map((scene, index) => (index === 1 ? { ...scene, speech: scene.speech.replace('door', 'house') } : scene));
    expect(wordsChanged(changed, parcelVersion)).toBe(true);
  });
});
