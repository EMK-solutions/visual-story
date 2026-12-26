import { describe, expect, it } from 'vitest';
import * as storyCore from '../index';
import { KEY_FRAMES_FIXTURES, KEY_FRAMES_UPDATE_FIXTURE } from '../fixtures/key-frames';
import { assembleKeyFrames } from '../key-frames/assemble';
import { compareKeyFrames, type KeyFramesSide } from '../key-frames/compare';
import { mergeUpdateAnswer } from '../key-frames/merge';
import { readKeyFramesAnswer } from '../key-frames/read';

type Json = Record<string, unknown>;

const { answer: BASE, segments } = KEY_FRAMES_FIXTURES.parcel;
const REMOVE_SHAPE = '"remove" is { "snapshots": [], "elements": [], "keyVisuals": [] }: lists of the ids to take out.';

const listIn = (answer: Json | null, field: string): Json[] => (answer?.[field] ?? []) as Json[];
const idsIn = (answer: Json | null, field: string): unknown[] => listIn(answer, field).map((entry) => entry.id);
const entryIn = (answer: Json | null, field: string, id: string): Json => {
  const entry = listIn(answer, field).find((one) => one.id === id);
  if (entry === undefined) throw new Error(`No "${id}" in ${field}.`);
  return entry;
};
const without = (answer: Json, field: string): Json => Object.fromEntries(Object.entries(answer).filter(([key]) => key !== field));
const icon = (id: string, name = 'truck'): Json => ({ id, tone: 'primary', content: { kind: 'icon', icon: `lucide:${name}`, shape: 'circle' } });
const beat = (id: string, snapshotId: string, speechSegmentId: string): Json => ({ id, snapshotId, speechSegmentId });
const faultsOf = (answer: unknown): string[] => assembleKeyFrames(answer, segments, 'merge').faults;

function sideOf(answer: unknown): KeyFramesSide {
  const { project, sheet } = assembleKeyFrames(answer, segments, 'merge');
  if (project === null || sheet === null) throw new Error('The answer did not assemble.');
  return { project, sheet };
}

const copyOf = (value: Json): Json => JSON.parse(JSON.stringify(value)) as Json;

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

/** p3 removed, p3b in its place between p2 and p4. */
const newFrame: Json = { ...entryIn(BASE, 'snapshots', 'p3'), id: 'p3b' };
const newDelivery: Json = { ...entryIn(BASE, 'scenes', 'delivery'), beats: [beat('b3', 'p3b', 's3'), beat('b4', 'p4', 's4')] };

describe('mergeUpdateAnswer: entries by id', () => {
  it('is exported from the package index', () => {
    expect(storyCore.mergeUpdateAnswer).toBe(mergeUpdateAnswer);
  });

  it('replaces an element and a snapshot in place and keeps the rest', () => {
    const parcel = icon('parcel', 'box');
    const p2 = { ...entryIn(BASE, 'snapshots', 'p2'), title: 'Off the shelf' };
    const { answer, faults } = mergeUpdateAnswer(BASE, { elements: [parcel], snapshots: [p2] });
    expect(faults).toEqual([]);
    expect(answer).toEqual({
      ...BASE,
      elements: listIn(BASE, 'elements').map((element) => (element.id === 'parcel' ? parcel : element)),
      snapshots: listIn(BASE, 'snapshots').map((snapshot) => (snapshot.id === 'p2' ? p2 : snapshot)),
    });
  });

  it('puts new elements at the end in the order sent, and takes a removed one out', () => {
    const { answer, faults } = mergeUpdateAnswer(BASE, { elements: [icon('truck'), icon('bike', 'bike')], remove: { elements: ['house', 'house'] } });
    expect(faults).toEqual([]);
    expect(idsIn(answer, 'elements')).toEqual(['title', 'warehouse', 'parcel', 'on-time', 'truck', 'bike']);
    expect(answer).not.toHaveProperty('remove');
  });

  it('puts a new key frame where its beat stands', () => {
    const { answer, faults } = mergeUpdateAnswer(BASE, { snapshots: [newFrame], scenes: [newDelivery], remove: { snapshots: ['p3'] } });
    expect(faults).toEqual([]);
    expect(idsIn(answer, 'snapshots')).toEqual(['p1', 'p2', 'p3b', 'p4']);
    expect(idsIn(answer, 'scenes')).toEqual(['warehouse', 'delivery']);
    expect(faultsOf(answer)).toEqual([]);
  });

  it('puts snapshots sent in the wrong order in the order of the beats', () => {
    const { answer } = mergeUpdateAnswer({ ...BASE, snapshots: [] }, { snapshots: [...listIn(BASE, 'snapshots')].reverse() });
    expect(answer).toEqual(BASE);
  });

  it('keeps a key frame no beat shows at the end, for the fault of the reader', () => {
    const { answer, faults } = mergeUpdateAnswer({ ...BASE, snapshots: [{ ...newFrame, id: 'p9' }, ...listIn(BASE, 'snapshots')] }, { snapshots: [{ ...newFrame, id: 'p8' }] });
    expect(faults).toEqual([]);
    expect(idsIn(answer, 'snapshots')).toEqual(['p1', 'p2', 'p3', 'p4', 'p9', 'p8']);
    expect(readKeyFramesAnswer(answer).faults).toContain('Key frame "p9" is shown by no beat: every key frame is shown by one beat.');
  });

  it('leaves a removed key frame that a beat still shows to the reader', () => {
    const { answer, faults } = mergeUpdateAnswer(BASE, { remove: { snapshots: ['p3'] } });
    expect(faults).toEqual([]);
    expect(readKeyFramesAnswer(answer).faults).toContain('Beat "b3" shows "p3", which is no snapshot.');
  });
});

describe('mergeUpdateAnswer: the other fields', () => {
  it.each(['templates', 'icons', 'palette'])('merges %s by name', (field) => {
    const base = { ...BASE, [field]: { one: { a: 1, b: 2 }, two: 'kept' } };
    const { answer, faults } = mergeUpdateAnswer(base, { [field]: { one: { a: 3 }, three: 'new' } });
    expect(faults).toEqual([]);
    expect(answer).toEqual({ ...BASE, [field]: { one: { a: 3 }, two: 'kept', three: 'new' } });
    expect(mergeUpdateAnswer(BASE, { [field]: { three: 'new' } }).answer).toEqual({ ...BASE, [field]: { three: 'new' } });
  });

  it('replaces the title, and counts null as left out', () => {
    expect(mergeUpdateAnswer(BASE, { title: 'To your door' }).answer).toEqual({ ...BASE, title: 'To your door' });
    expect(mergeUpdateAnswer(BASE, { title: null, elements: null, icons: null, remove: null })).toEqual({ answer: BASE, faults: [] });
  });

  it('passes on transitions and unknown fields, for the checks of a whole answer', () => {
    const { answer, faults } = mergeUpdateAnswer(BASE, { transitions: [{ id: 't1' }], constructor: 'x' });
    expect(faults).toEqual([]);
    expect(answer).toEqual({ ...BASE, transitions: [{ id: 't1' }], constructor: 'x' });
    expect(readKeyFramesAnswer(answer).faults).toEqual(['Leave out "transitions": in a storyboard code makes the moves from the hints.']);
  });

  it('gives the base for no changes', () => {
    expect(mergeUpdateAnswer(BASE, {})).toEqual({ answer: BASE, faults: [] });
  });

  it.each([['a string'], [null], [[{ elements: [] }]]])('gives no answer for %j', (changes) => {
    expect(mergeUpdateAnswer(BASE, changes)).toEqual({ answer: null, faults: ['The answer is not one JSON object.'] });
  });
});

describe('mergeUpdateAnswer: faults', () => {
  it.each(['elements', 'snapshots', 'keyVisuals', 'scenes'])('names %s that is no list and keeps the base', (field) => {
    expect(mergeUpdateAnswer(BASE, { [field]: { p2: {} } })).toEqual({ answer: BASE, faults: [`"${field}" is a list of entries, each complete with its "id".`] });
  });

  it('names an entry without an id by its position as sent, and merges the others', () => {
    const { answer, faults } = mergeUpdateAnswer(BASE, { elements: [icon('truck'), 'house', { tone: 'accent' }, icon('')] });
    expect(faults).toEqual(['Entry 2 of "elements" has no "id".', 'Entry 3 of "elements" has no "id".', 'Entry 4 of "elements" has no "id".']);
    expect(answer).toEqual({ ...BASE, elements: [...listIn(BASE, 'elements'), icon('truck')] });
  });

  it.each([
    ['elements', 'parcel', 'Element'],
    ['snapshots', 'p2', 'Key frame'],
    ['keyVisuals', 'parcel', 'Key visual'],
    ['scenes', 'delivery', 'Scene'],
  ])('names an id of %s sent twice once, and takes the last', (field, id, name) => {
    const sent = ['one', 'two', 'three'].map((title) => ({ ...entryIn(BASE, field, id), title }));
    const { answer, faults } = mergeUpdateAnswer(BASE, { [field]: sent });
    expect(faults).toEqual([`${name} "${id}" is sent twice: send one complete entry.`]);
    expect(idsIn(answer, field)).toEqual(idsIn(BASE, field));
    expect(entryIn(answer, field, id)).toEqual(sent[2]);
  });

  it.each(['templates', 'icons', 'palette'])('names %s that is no object and keeps the base', (field) => {
    const base = { ...BASE, [field]: { one: 'kept' } };
    expect(mergeUpdateAnswer(base, { [field]: ['one'] })).toEqual({ answer: base, faults: [`"${field}" is an object with one complete entry per name.`] });
  });

  it.each([[['house']], [{ scenes: ['delivery'] }], [{ elements: 'house' }], [{ elements: ['house', 3] }], [{ snapshots: {}, keyVisuals: 'x', icons: ['y'] }]])('names the shape of remove once: %j', (remove) => {
    expect(mergeUpdateAnswer(BASE, { remove })).toEqual({ answer: BASE, faults: [REMOVE_SHAPE] });
  });

  it('still takes out the lists of remove that read', () => {
    const { answer, faults } = mergeUpdateAnswer(BASE, { remove: { elements: ['house'], snapshots: 'p3' } });
    expect(faults).toEqual([REMOVE_SHAPE]);
    expect(idsIn(answer, 'elements')).toEqual(['title', 'warehouse', 'parcel', 'on-time']);
    expect(idsIn(answer, 'snapshots')).toEqual(['p1', 'p2', 'p3', 'p4']);
  });

  it.each([[{ scenes: [] }], [{ elements: null }], [{ icons: null, keyVisuals: [] }], [{}]])('finds no fault in an empty remove: %j', (remove) => {
    expect(mergeUpdateAnswer(BASE, { remove })).toEqual({ answer: BASE, faults: [] });
  });

  it.each([
    ['elements', 'element'],
    ['snapshots', 'key frame'],
    ['keyVisuals', 'key visual'],
  ])('names an id to remove that %s does not have', (field, name) => {
    expect(mergeUpdateAnswer(BASE, { remove: { [field]: ['x'] } })).toEqual({ answer: BASE, faults: [`"remove" names the ${name} "x", which is not in the storyboard you are updating.`] });
  });

  it('says how a part of a panel goes, only for an element inside one of the base', () => {
    const panel = (id: string, children: Json[]): Json => ({ id, content: { kind: 'panel', type: 'card', children } });
    const base = { ...BASE, elements: [...listIn(BASE, 'elements'), panel('card', [icon('card-icon'), panel('inner', [icon('deep-icon')])])] };
    const unknown = (name: string, id: string): string => `"remove" names the ${name} "${id}", which is not in the storyboard you are updating.`;
    const hint = ' Take it out of "remove": a part of a panel goes when you send the panel without it.';
    const { answer, faults } = mergeUpdateAnswer(base, { remove: { elements: ['card-icon', 'deep-icon', 'x'], keyVisuals: ['card-icon'] } });
    expect(answer).toEqual(base);
    expect(faults).toHaveLength(4);
    expect(faults).toEqual(expect.arrayContaining([`${unknown('element', 'card-icon')}${hint}`, `${unknown('element', 'deep-icon')}${hint}`, unknown('element', 'x'), unknown('key visual', 'card-icon')]));
  });

  it.each([
    ['elements', 'parcel', 'Element'],
    ['snapshots', 'p2', 'Key frame'],
    ['keyVisuals', 'parcel', 'Key visual'],
  ])('keeps an entry of %s that is sent and removed', (field, id, name) => {
    const sent = { ...entryIn(BASE, field, id), title: 'sent' };
    const { answer, faults } = mergeUpdateAnswer(BASE, { [field]: [sent], remove: { [field]: [id] } });
    expect(faults).toEqual([`${name} "${id}" is sent and also in "remove": do one of the two.`]);
    expect(entryIn(answer, field, id)).toEqual(sent);
    expect(idsIn(answer, field)).toEqual(idsIn(BASE, field));
  });

  it('gives every fault of one answer', () => {
    const { faults } = mergeUpdateAnswer(BASE, { snapshots: 'p2', icons: [], remove: { elements: ['x'] } });
    expect(faults).toEqual([
      '"snapshots" is a list of entries, each complete with its "id".',
      '"remove" names the element "x", which is not in the storyboard you are updating.',
      '"icons" is an object with one complete entry per name.',
    ]);
  });
});

describe('mergeUpdateAnswer: odd key visuals in the base', () => {
  const [warehouse, parcel] = listIn(BASE, 'keyVisuals');

  it('leaves out one without an id', () => {
    expect(mergeUpdateAnswer({ ...BASE, keyVisuals: [warehouse, { name: 'No id' }, parcel] }, {})).toEqual({ answer: BASE, faults: [] });
  });

  it('replaces the first of two with one id and drops the rest, and removes both', () => {
    const base = { ...BASE, keyVisuals: [parcel, warehouse, parcel] };
    const sent = { ...parcel, name: 'The box' };
    expect(mergeUpdateAnswer(base, { keyVisuals: [sent] })).toEqual({ answer: { ...BASE, keyVisuals: [sent, warehouse] }, faults: [] });
    expect(mergeUpdateAnswer(base, { remove: { keyVisuals: ['parcel'] } })).toEqual({ answer: { ...BASE, keyVisuals: [warehouse] }, faults: [] });
  });

  it('takes the list of the changes when the base has none', () => {
    const base = without(BASE, 'keyVisuals');
    expect(mergeUpdateAnswer(base, {}).answer).toEqual(base);
    expect(mergeUpdateAnswer(base, { keyVisuals: [warehouse, parcel] }).answer).toEqual(BASE);
  });
});

describe('mergeUpdateAnswer: the update fixture', () => {
  const whole = without(KEY_FRAMES_UPDATE_FIXTURE.answer, 'notApplied');
  const changes = without(KEY_FRAMES_UPDATE_FIXTURE.changes, 'notApplied');

  it.each([
    ['the changes', changes, false],
    ['a whole answer', whole, true],
  ])('gives the same key frames from %s', (_name, sent, keepsHouse) => {
    const { answer, faults } = mergeUpdateAnswer(BASE, sent);
    expect(faults).toEqual([]);
    expect(faultsOf(answer)).toEqual([]);
    expect(compareKeyFrames(sideOf(whole), sideOf(answer)).frames.map((frame) => frame.change)).toEqual(['same', 'same', 'same', 'same']);
    expect(idsIn(answer, 'elements').includes('house')).toBe(keepsHouse);
  });

  it('never changes its inputs', () => {
    const base = deepFreeze(copyOf({ ...BASE, icons: { a: 1 } }));
    const sent = deepFreeze(copyOf({ snapshots: [newFrame], scenes: [newDelivery], elements: [icon('parcel'), icon('truck')], icons: { b: 2 }, remove: { snapshots: ['p3'] } }));
    const { answer, faults } = mergeUpdateAnswer(base, sent);
    expect(faults).toEqual([]);
    expect(idsIn(answer, 'snapshots')).toEqual(['p1', 'p2', 'p3b', 'p4']);
  });
});
