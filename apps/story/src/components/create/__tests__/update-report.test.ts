import type { FrameDifference, Project } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import type { StoryboardNote, VersionUpdate } from '@/lib/storyboard-doc';
import { sheetOfVersion, storyboardView } from '../storyboard-view';
import type { CompareRow } from '../storyboard-compare';
import { sinceUpdate, updateReport } from '../update-report';
import { UPDATE_ANSWER, UPDATE_PROJECT, updateVersion } from './parcel-versions';

const PROJECT = UPDATE_PROJECT as Project;
const VIEW = storyboardView(PROJECT, sheetOfVersion(PROJECT, UPDATE_ANSWER));
const NO_PARTS = () => [];

const note = (id: string, over: Partial<StoryboardNote> = {}): StoryboardNote => ({
  id,
  scope: 'frame',
  target: 'p3',
  versionId: 'v1',
  text: `Text ${id}`,
  at: '2026-12-22T10:00:00.000Z',
  ...over,
});

function reportOf(over: Partial<VersionUpdate>) {
  const update: VersionUpdate = { notes: [], fixed: { frames: [], approved: [], keyVisuals: [] }, notApplied: [], ...over };
  return updateReport(updateVersion({ update }), VIEW, NO_PARTS);
}

describe('sinceUpdate', () => {
  const row = (kind: FrameDifference['kind']): CompareRow => ({ frameId: 'p1', label: '1.1', title: 'One', change: 'changed', left: null, right: null, lines: [], kinds: [kind] });
  const changeOf = (kind: FrameDifference['kind'], fixed: string[]) => sinceUpdate({ rows: [row(kind)], groups: [], summary: '', lookLine: null, shapeLine: null, keyVisualLines: [] }, fixed).rows[0]?.change;

  it('counts a new layout of a fixed frame, which is written, and not a box, which an earlier engine laid out', () => {
    expect(changeOf('staging', ['p1'])).toBe('changed');
    expect(changeOf('state', ['p1'])).toBe('same');
    expect(changeOf('state', [])).toBe('changed');
  });
});

describe('updateReport', () => {
  it('lists what needs attention first, and within one outcome in the order sent', () => {
    const report = reportOf({
      notes: ['a', 'b', 'c', 'd', 'e'].map((id) => note(id)),
      notApplied: [
        { noteId: 'b', partly: true, reason: 'Half of it.' },
        { noteId: 'd', partly: false, reason: 'No room.' },
      ],
      toCheck: ['c'],
    });
    expect(report?.notes.map(({ id, outcome, words }) => [id, outcome, words])).toEqual([
      ['d', 'not-applied', 'Not applied: No room.'],
      ['b', 'partly', 'Partly applied: Half of it.'],
      ['c', 'check', 'Check: this part looks the same'],
      ['a', 'applied', 'Applied'],
      ['e', 'applied', 'Applied'],
    ]);
    expect(report?.counts).toBe('5 notes sent: 2 applied, 1 partly applied, 1 not applied, 1 to check');
  });

  it('counts one note, and leaves out the parts that are zero', () => {
    expect(reportOf({ notes: [note('a')] })?.counts).toBe('1 note sent: 1 applied');
    expect(reportOf({ notes: [note('a'), note('b')], notApplied: [{ noteId: 'a', partly: false, reason: 'No.' }, { noteId: 'b', partly: false, reason: 'No.' }] })?.counts).toBe(
      '2 notes sent: 2 not applied',
    );
    expect(reportOf({})?.counts).toBe('0 notes sent');
  });

  it('reads an old record without toCheck and notes without `on`, named by their scope', () => {
    const notes = [note('a'), note('b', { scope: 'scene', target: VIEW.scenes[0]?.sceneId }), note('c', { scope: 'story', target: undefined })];
    const report = reportOf({ notes });
    expect(report?.notes.map(({ where, outcome, frameId }) => [where, outcome, frameId])).toEqual([
      ['Frame 2.1', 'applied', 'p3'],
      ['Scene 1 · In the warehouse', 'applied', 'p1'],
      ['Whole story', 'applied', null],
    ]);
  });

  it('takes a note in both lists as not applied', () => {
    const report = reportOf({ notes: [note('a')], notApplied: [{ noteId: 'a', partly: false, reason: 'No.' }], toCheck: ['a'] });
    expect(report?.notes[0]?.outcome).toBe('not-applied');
  });

  it('has no frame to open for a frame, scene or block that is gone', () => {
    const notes = [note('a', { target: 'k9' }), note('b', { scope: 'scene', target: 'gone' }), note('c', { scope: 'block', target: 'element:gone' })];
    expect(reportOf({ notes })?.notes.map(({ where, frameId }) => [where, frameId])).toEqual([
      ['Frame "k9" (not in this version)', null],
      ['Scene "gone" (not in this version)', null],
      ['Building block gone (not in this version)', null],
    ]);
  });

  it('names the frames that stayed as they were', () => {
    const fixed = (frames: string[]) => reportOf({ fixed: { frames, approved: [], keyVisuals: ['warehouse'] } })?.stayed;
    expect(fixed(['p1'])).toBe('Stayed as it was: frame 1.1.');
    expect(fixed(['p1', 'p2'])).toBe('Stayed as they were: frames 1.1 and 1.2.');
    expect(fixed([])).toBeNull();
  });

  it('is null without a record', () => {
    expect(updateReport(updateVersion({ update: undefined }), VIEW, NO_PARTS)).toBeNull();
  });
});
