import { describe, expect, it } from 'vitest';
import type { AnswerTextField } from '@visual-flow/story-core';
import { faultsOf, fieldGroups, frameFields, isOwnerShown } from '../frame-fields';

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
