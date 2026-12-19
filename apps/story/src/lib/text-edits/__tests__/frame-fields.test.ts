import { describe, expect, it } from 'vitest';
import type { AnswerTextField } from '@visual-flow/story-core';
import { answerSnapshotIds, faultsOf, fieldGroups, frameFields, isOwnerShown } from '../frame-fields';

const element = (key: string, owner: string): AnswerTextField => ({ key, value: 'w', scope: 'element', elementIds: [owner], label: key });
const picture = (key: string, snapshotId: string): AnswerTextField => ({ key, value: 'w', scope: 'picture', elementIds: ['title'], snapshotId, label: key });
const template = (key: string, users: string[]): AnswerTextField => ({ key, value: 'w', scope: 'template', elementIds: users, template: 'note', label: key });

describe('isOwnerShown', () => {
  it('is true for the element and for its parts', () => {
    expect(isOwnerShown('audience', ['audience--name'])).toBe(true);
    expect(isOwnerShown('audience', ['audience'])).toBe(true);
    expect(isOwnerShown('audience', ['audience-note'])).toBe(false);
  });
});

describe('frameFields', () => {
  it('keeps the fields whose owner is shown, or all of them', () => {
    const fields = [element('a', 'east'), element('b', 'west')];
    expect(frameFields(fields, ['east'], 'p1')).toEqual([fields[0]]);
    expect(frameFields(fields, ['east'], 'p1', true)).toEqual(fields);
  });

  it('keeps a template field when one of its users is shown', () => {
    const field = template('t', ['a', 'b']);
    expect(frameFields([field], ['b--words'], 'p1')).toEqual([field]);
  });

  it('keeps a picture field in its picture and its steps', () => {
    const field = picture('p', 'p3');
    const shown = ['title--text-2'];
    expect(frameFields([field], shown, 'p3')).toEqual([field]);
    expect(frameFields([field], shown, 'p3--step-1')).toEqual([field]);
    expect(frameFields([field], shown, 'p4')).toEqual([]);
  });
});

describe('frameFields: a picture field in the pictures after it', () => {
  const order = ['p1', 'p2', 'p3', 'p4', 'p5'];
  const shown = ['title--text-2'];

  it('is listed from its picture until the next texts of the same text', () => {
    const p2 = picture('two', 'p2');
    const p4 = picture('four', 'p4');
    const fields = [p2, p4];
    expect(frameFields(fields, shown, 'p1', false, order)).toEqual([]);
    expect(frameFields(fields, shown, 'p2', false, order)).toEqual([p2]);
    expect(frameFields(fields, shown, 'p3', false, order)).toEqual([p2]);
    expect(frameFields(fields, shown, 'p3--step-1', false, order)).toEqual([p2]);
    expect(frameFields(fields, shown, 'p4', false, order)).toEqual([p4]);
    expect(frameFields(fields, shown, 'p5', false, order)).toEqual([p4]);
  });

  it('does not stop at the texts of another text', () => {
    const p2 = picture('two', 'p2');
    const other: AnswerTextField = { ...picture('other', 'p3'), elementIds: ['subtitle'] };
    expect(frameFields([p2, other], shown, 'p4', false, order)).toEqual([p2]);
  });

  it('stays in its own picture without the order', () => {
    expect(frameFields([picture('two', 'p2')], shown, 'p3')).toEqual([]);
  });
});

describe('answerSnapshotIds', () => {
  it('lists the pictures of an answer in written order', () => {
    expect(answerSnapshotIds({ snapshots: [{ id: 'p1' }, { title: 'no id' }, { id: 'p2' }] })).toEqual(['p1', 'p2']);
    expect(answerSnapshotIds(null)).toEqual([]);
    expect(answerSnapshotIds({ snapshots: 'p1' })).toEqual([]);
  });
});

describe('fieldGroups', () => {
  it('groups by element and by template, in the order of the first field', () => {
    const groups = fieldGroups([element('1', 'title'), template('2', ['a', 'b']), picture('3', 'p2'), element('4', 'east')]);
    expect(groups.map((group) => [group.title, group.owner, group.fields.length])).toEqual([
      ['title', 'title', 2],
      ['template note (used by a, b)', null, 1],
      ['east', 'east', 1],
    ]);
  });
});

describe('faultsOf', () => {
  it('lists the faults that name the element or a part of it', () => {
    const faults = ['x "east--name" y', 'x "east" y', 'x "easter" y'];
    expect(faultsOf('east', faults)).toEqual([faults[0], faults[1]]);
  });
});
