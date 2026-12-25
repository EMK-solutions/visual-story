import { buildingBlocks, fixedInputOf, frameParts, KEY_FRAMES_BLOCKS_FIXTURE, type Project } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import type { StoryboardApproval, StoryboardDoc, StoryboardNote, StoryboardVersion } from '@/lib/storyboard-doc';
import { updateRequestOf, withApproval, withNote, type NotePlace, type NoteReach } from '@/lib/storyboard-notes';
import { runSettings } from '@/lib/server/storyboard-run';
import { planUpdate } from '@/lib/server/storyboard-update';
import { frameRanges, reachLine } from '../reach-words';
import { sheetOfVersion, storyboardView } from '../storyboard-view';
import { updateSummary } from '../update-summary';
import { STEPS_ANSWER, STEPS_PROJECT, STEPS_SHEET } from './steps-parts';
import { PARCEL_ANSWER, PARCEL_PROJECT, PARCEL_SCENES, PARCEL_V1, UPDATE_ANSWER, UPDATE_PROJECT, parcelDoc, updateVersion } from './parcel-versions';

const NOW = new Date('2026-12-22T10:00:00.000Z');
const project = PARCEL_PROJECT as Project;
const sheet = sheetOfVersion(project, PARCEL_ANSWER);
const BOARD = { version: PARCEL_V1, kind: 'storyboard' as const, project, answer: PARCEL_ANSWER, sheet, view: storyboardView(project, sheet) };
const partsOf = (frameId: string) => frameParts({ project, sheet }, frameId);

const FRAME: NotePlace = { scope: 'frame', target: 'p3' };
const SCENE: NotePlace = { scope: 'scene', target: 'delivery' };
const STORY: NotePlace = { scope: 'story' };
const BLOCK: NotePlace = { scope: 'block', target: 'element:parcel' };
const VISUAL: NotePlace = { scope: 'key-visual', target: 'parcel' };

const noted = (...places: NotePlace[]): StoryboardNote[] => places.reduce<StoryboardNote[]>((notes, place, index) => withNote(notes, 'v1', place, `Note ${index + 1}`, NOW), []);
const approvalsOn = (ids: readonly string[]): StoryboardApproval[] => ids.reduce<StoryboardApproval[]>((list, id) => withApproval(list, 'v1', id, true, NOW), []);

interface Start {
  notes?: StoryboardNote[];
  approved?: readonly string[];
  /** The script of the document now; only the server is given it. */
  scenes?: StoryboardDoc['scenes'];
}

const summaryOf = ({ notes = [], approved = [] }: Start) => updateSummary(BOARD, [PARCEL_V1], { notes, approvals: approvalsOn(approved) }, partsOf);

const REACHED: readonly [string, NotePlace, string[]][] = [
  ['frame', FRAME, ['p3']],
  ['scene', SCENE, ['p3', 'p4']],
  ['story', STORY, ['p1', 'p2', 'p3', 'p4']],
  ['block', BLOCK, ['p2', 'p3', 'p4']],
  ['key visual', VISUAL, ['p2', 'p3', 'p4']],
];

describe('the lines about the frames', () => {
  it.each(REACHED)('are those of fixedInputOf for a %s note with none, one and all reached frames approved', (_, place, reached) => {
    for (const approved of [[], reached.slice(0, 1), reached]) {
      const notes = noted(place);
      const { request } = updateRequestOf(notes, approvalsOn(approved), 'v1', sheet);
      const fixed = fixedInputOf(sheet, request);
      const { mayChange, approved: approvedLine, stays } = summaryOf({ notes, approved });
      const free = sheet.rows.map((row) => row.snapshotId).filter((id) => !fixed.frames.includes(id));
      const kept = fixed.frames.filter((id) => !fixed.approved.includes(id));
      const expected = (line: string | null, ids: readonly string[]) => (ids.length === 0 ? line === null : line?.endsWith(`${frameRanges(BOARD.view, ids)}.`));
      expect([expected(mayChange, free), expected(approvedLine, fixed.approved), expected(stays, kept)]).toEqual([true, true, true]);
    }
  });

  it('are worded for one frame and for several', () => {
    expect(summaryOf({ notes: noted(FRAME), approved: ['p1'] })).toMatchObject({
      mayChange: 'May change: frame 2.1.',
      approved: 'Approved, stays as it is: frame 1.1.',
      stays: 'Stay as they are: frames 1.2 and 2.2.',
    });
    expect(summaryOf({ notes: noted(SCENE), approved: ['p1', 'p2'] })).toMatchObject({
      mayChange: 'May change: frames 2.1 and 2.2.',
      approved: 'Approved, stay as they are: frames 1.1 and 1.2.',
      stays: null,
    });
    expect(summaryOf({ notes: noted(BLOCK) }).stays).toBe('Stays as it is: frame 1.1.');
  });

  it('are not there without notes', () => {
    expect(summaryOf({ approved: ['p1'] })).toMatchObject({ notes: [], mayChange: null, approved: null, stays: null });
  });
});

describe('the warnings', () => {
  const places: [NotePlace, NoteReach][] = [
    [FRAME, { scope: 'frame', target: 'p3' }],
    [SCENE, { scope: 'scene', target: 'delivery' }],
    [STORY, { scope: 'story' }],
  ];

  it.each(places)('of a %j note is there exactly when no frame it reaches may change', (place, reach) => {
    for (const approved of [[], ['p3'], ['p3', 'p4'], ['p1', 'p2', 'p3', 'p4']]) {
      const isIdle = reachLine(BOARD.view, reach, (id) => approved.includes(id)).isIdle;
      expect(summaryOf({ notes: noted(place), approved }).notes[0]?.warning).toBe(isIdle ? 'Every frame it reaches is approved.' : null);
    }
  });

  it('name the approved frames a building block or key visual is in', () => {
    for (const place of [BLOCK, VISUAL]) {
      expect(summaryOf({ notes: noted(place), approved: ['p2'] }).notes[0]?.warning).toBe('It is in approved frame 1.2, so its look cannot change.');
      expect(summaryOf({ notes: noted(place), approved: ['p2', 'p4'] }).notes[0]?.warning).toBe('It is in approved frames 1.2 and 2.2, so its look cannot change.');
      expect(summaryOf({ notes: noted(place), approved: ['p1'] }).notes[0]?.warning).toBeNull();
    }
  });

  it('say nothing of approvals on a note for something that is gone', () => {
    expect(summaryOf({ notes: noted({ scope: 'frame', target: 'p9' }), approved: ['p1'] }).notes[0]?.warning).toBeNull();
  });
});

const many = (count: number): StoryboardNote[] =>
  Array.from({ length: count }, (_, index) => ({ id: `n-${index}`, scope: 'frame', target: 'p3', on: { frameId: 'p3' }, versionId: 'v1', text: 'Larger', at: NOW.toISOString() }));
const onPart = (frameId: string, id: string): StoryboardNote => ({ id: 'n-part', scope: 'frame', target: frameId, on: { frameId, part: { kind: 'element', id } }, versionId: 'v1', text: 'Green', at: NOW.toISOString() });
const CHANGED = PARCEL_SCENES.map((scene, index) => (index === 1 ? { ...scene, speech: `${scene.speech} More.` } : scene));
const LOST = 'A note is for something that is not in this version. Delete it in the Notes tab.';

const REASONS: readonly [string, Start, string | null][] = [
  ['nothing in the way', { notes: noted(FRAME) }, null],
  ['words changed since the version', { notes: noted(FRAME), scenes: CHANGED }, null],
  ['no notes', {}, 'Write a note on a frame, a scene, a building block or the story first.'],
  ['too many notes', { notes: many(201), approved: ['p3'] }, 'Version v1 has 201 notes; one update takes at most 200. Delete some first.'],
  ['a gone target, before an approved frame with a note', { notes: noted(FRAME, { scope: 'scene', target: 'gone' }), approved: ['p3'] }, LOST],
  ['a gone frame it was written on', { notes: [{ ...noted(STORY)[0]!, on: { frameId: 'p9' } }] }, LOST],
  ['an approved frame with a note, before a part', { notes: [...noted(FRAME), onPart('p1', 'gone')], approved: ['p3'] }, 'Frame 2.1 is approved and has a note of its own. Take back the approval or delete the note.'],
  ['two approved frames with notes', { notes: noted(FRAME, { scope: 'frame', target: 'p2' }), approved: ['p2', 'p3'] }, 'Frames 1.2 and 2.1 are approved and have notes of their own. Take back the approvals or delete the notes.'],
  ['a part that is not found', { notes: [onPart('p2', 'gone')] }, 'A note was written on a part that is not in frame 1.2. Open it in the Notes tab and delete it.'],
  ['an approval of a frame that is not there', { notes: noted(FRAME), approved: ['p9'] }, 'Key frame "p9" is approved but is not in this storyboard.'],
  ['every frame stays', { notes: noted(SCENE), approved: ['p3', 'p4'] }, 'No frame may change: every frame the notes reach is approved. Take back an approval first.'],
];

describe('the reason', () => {
  it.each(REASONS)('for %s', (_, start, reason) => {
    expect(summaryOf(start).reason).toBe(reason);
  });

  it('makes no claim about how much is sent, nor about time or price', () => {
    for (const [, start] of REASONS) {
      const { notes, earlier, mayChange, approved, stays, reason } = summaryOf(start);
      const words = [earlier, mayChange, approved, stays, reason, ...notes.map(({ warning }) => warning)].join(' ');
      expect(words).not.toMatch(/sent to the model|whole|second|minute|\$|cost/i);
    }
  });
});

/** v2, the update of v1, as the board shows it. */
const v2Board = (version: StoryboardVersion) => {
  const updated = UPDATE_PROJECT as Project;
  const updatedSheet = sheetOfVersion(updated, UPDATE_ANSWER);
  return { version, kind: 'storyboard' as const, project: updated, answer: UPDATE_ANSWER, sheet: updatedSheet, view: storyboardView(updated, updatedSheet) };
};
const notedOnV2 = (place: NotePlace) => withNote([], 'v2', place, 'Calmer', NOW);
const allApplied = updateVersion({ update: { ...updateVersion().update!, notApplied: [] } });
/** An update that carried out 21 different notes on key frame p3. */
const manyApplied = updateVersion({
  update: { ...updateVersion().update!, notes: many(21).map((note, index) => ({ ...note, text: `Larger ${index}` })), notApplied: [] },
});

const summaryOnV2 = (version: StoryboardVersion, notes: StoryboardNote[]) => {
  const board = v2Board(version);
  const actions = { notes, approvals: [] };
  return updateSummary(board, [PARCEL_V1, version], actions, (frameId) => frameParts(board, frameId));
};

describe('the earlier notes', () => {
  const ALONG = 'along, so that what you asked for before is kept.';

  it('are not there on a version that is no update', () => {
    expect(summaryOf({ notes: noted(STORY) }).earlier).toBeNull();
  });

  it('are not there when none reaches a frame that may change', () => {
    expect(summaryOnV2(updateVersion(), notedOnV2({ scope: 'frame', target: 'p4' })).earlier).toBeNull();
    expect(summaryOnV2(updateVersion(), []).earlier).toBeNull();
  });

  it('are counted for one and for two', () => {
    expect(summaryOnV2(updateVersion(), notedOnV2(STORY)).earlier).toBe(`1 earlier note goes ${ALONG}`);
    expect(summaryOnV2(allApplied, notedOnV2(STORY)).earlier).toBe(`2 earlier notes go ${ALONG}`);
  });
});

describe('the notes', () => {
  it('are in the order of the request, without blank ones and those of other versions', () => {
    const notes = [
      ...noted(VISUAL, FRAME, STORY, SCENE),
      { id: 'blank', scope: 'story', versionId: 'v1', text: '  ', at: NOW.toISOString() } as const,
      { id: 'other', scope: 'story', versionId: 'v2', text: 'Other', at: NOW.toISOString() } as const,
    ];
    const summary = summaryOf({ notes });
    expect(summary.notes.map(({ id }) => id)).toEqual(updateRequestOf(notes, [], 'v1', sheet).noteIds);
    expect(summary.notes.map(({ text }) => text)).toEqual(['Note 3', 'Note 4', 'Note 2', 'Note 1']);
  });
});

describe('a building block that draws an icon used elsewhere', () => {
  const { answer, segments } = KEY_FRAMES_BLOCKS_FIXTURE;
  /** The steps storyboard with a second use of the star icon, in frame 1.1 only; the star itself is in 1.3. */
  const shared = structuredClone(STEPS_PROJECT);
  shared.story.elements.push({ id: 'star-2', content: { kind: 'icon', icon: 'custom:star', shape: 'circle' } });
  const first = shared.story.snapshots.find((snapshot) => snapshot.id === 'k1');
  if (first) first.states['star-2'] = { x: 0, y: 0, width: 100, height: 100, opacity: 1 };
  const stepsSheet = { ...STEPS_SHEET, blocks: buildingBlocks(answer, shared) };
  const version = { ...PARCEL_V1, input: { ...PARCEL_V1.input, script: { segments: segments.map((segment) => segment.text) } } };
  const board = { version, kind: 'storyboard' as const, project: shared, answer: STEPS_ANSWER, sheet: stepsSheet, view: storyboardView(shared, stepsSheet) };

  it('names the approved frames that see the icon through another element', () => {
    const actions = { notes: noted({ scope: 'block', target: 'element:star' }), approvals: approvalsOn(['k1']) };
    const [note] = updateSummary(board, [version], actions, (frameId) => frameParts({ project: shared, sheet: stepsSheet }, frameId)).notes;
    expect(note?.warning).toBe('It is in approved frame 1.1, so its look cannot change.');
  });
});

describe('as the server', () => {
  const plan = ({ notes = [], approved = [], scenes = PARCEL_SCENES }: Start) => {
    const base = parcelDoc();
    const doc = { ...base, scenes, notes, approvals: approvalsOn(approved) };
    const made = runSettings(doc);
    if (!made.ok) throw new Error(made.error);
    return planUpdate(doc, made.settings, 'v1', { version: PARCEL_V1, answer: PARCEL_ANSWER });
  };

  it.each(REASONS.filter(([, , reason]) => reason === null))('plans with %s', (_, start) => {
    expect(plan(start).ok).toBe(true);
  });

  it.each(REASONS.filter(([, , reason]) => reason !== null))('refuses for %s', (_, start) => {
    expect(plan(start).ok).toBe(false);
  });

  it.each([
    ...REACHED.flatMap(([name, place, reached]) => [[name, { notes: noted(place) }] as const, [`${name}, one approved`, { notes: noted(place), approved: reached.filter((id) => id !== 'p3').slice(0, 1) }] as const]),
    ['all kinds', { notes: noted(FRAME, SCENE, STORY, BLOCK, VISUAL), approved: ['p1'] }] as const,
  ])('plans what the summary says for a %s note', (_, start) => {
    const summary = summaryOf(start);
    const planned = plan(start);
    expect(summary.reason).toBeNull();
    if (!planned.ok) throw new Error(planned.error);
    const { fixed, notes } = planned.plan;
    const kept = fixed.frames.filter((id) => !fixed.approved.includes(id));
    const ranges = (ids: readonly string[]) => (ids.length === 0 ? undefined : `${frameRanges(BOARD.view, ids)}.`);
    expect(summary.approved?.split(/frames? /)[1]).toBe(ranges(fixed.approved));
    expect(summary.stays?.split(/frames? /)[1]).toBe(ranges(kept));
    expect(summary.notes.map(({ id }) => id)).toEqual(notes.map(({ id }) => id));
  });

  it.each([
    ['one earlier note', updateVersion(), 1],
    ['two', allApplied, 2],
    ['more than are sent', manyApplied, 20],
  ])('counts the earlier notes it sends, for %s', (_, version, count) => {
    const notes = notedOnV2(STORY);
    const doc = { ...parcelDoc(), versions: [PARCEL_V1, version], currentVersionId: 'v2', notes };
    const made = runSettings(doc);
    if (!made.ok) throw new Error(made.error);
    const planned = planUpdate(doc, made.settings, 'v2', { version, answer: UPDATE_ANSWER });
    if (!planned.ok) throw new Error(planned.error);
    expect(planned.plan.request.earlier).toHaveLength(count);
    expect(summaryOnV2(version, notes).earlier).toMatch(new RegExp(`^${count} earlier `));
  });
});
