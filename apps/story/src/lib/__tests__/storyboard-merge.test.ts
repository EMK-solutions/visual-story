import type { TextStep } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { newStoryboard, storyboardSaveSchema, type StoryboardApproval, type StoryboardDoc, type StoryboardEdit, type StoryboardNote, type StoryboardScene, type StoryboardVersion } from '../storyboard-doc';
import { afterLost, afterSave, afterServer, changedParts, isSamePart, mergeEdits, partsOf, saveBase, type SaveBase, type Unsure } from '../storyboard-merge';

const AT = '2026-12-29T10:00:00.000Z';
const LATER = '2026-12-29T11:00:00.000Z';
const scene = (id: string, speech = id): StoryboardScene => ({ id: `scene-${id}`, title: '', shows: '', speech });
const scenes = (...ids: string[]) => ids.map((id) => scene(id));
const note = (id: string, text = id, versionId = 'v1'): StoryboardNote => ({ id, scope: 'story', versionId, text, at: AT });
const approval = (frameId: string, at = AT, versionId = 'v1'): StoryboardApproval => ({ versionId, frameId, at });
const step = (id: string): TextStep => ({ id, at: AT, elementId: 'title', frameId: 'p1', change: { kind: 'weight', to: 'bold' } });
const version = (id: string): StoryboardVersion => ({
  id, createdAt: AT, mode: 'storyboard', input: { schema: 1, made: 'model', format: 'key-frames', script: { segments: ['One.'] } },
  answerFile: `${id}.answer.json`, projectFile: null, promptFile: null, costUsd: null, seconds: 1,
});
const doc = (over: Partial<StoryboardDoc> = {}): StoryboardDoc => ({ ...newStoryboard('story-aaaaaa', 'Story', new Date(AT)), versions: [version('v1')], currentVersionId: 'v1', scenes: scenes('a', 'b', 'c'), ...over });
const editOf = ({ name, settings, scenes: all, notes, approvals, textEdits }: StoryboardDoc): StoryboardEdit => ({ name, settings, scenes: all, notes, approvals, ...(textEdits ? { textEdits } : {}) });

const START = doc();
/** Both sides start from `start`. */
const merge = (mine: Partial<StoryboardDoc>, theirs: Partial<StoryboardDoc>, { start = START, prefer = 'mine' as 'mine' | 'theirs' } = {}) => {
  const edit = editOf({ ...start, ...mine });
  return mergeEdits(saveBase(partsOf(start), edit), edit, { ...start, ...theirs }, prefer);
};
const order = ({ edit }: { edit: StoryboardEdit }) => edit.scenes.map(({ id }) => id.slice('scene-'.length)).join('');
const speeches = ({ edit }: { edit: StoryboardEdit }) => edit.scenes.map(({ speech }) => speech);
const settings = (over: Partial<StoryboardDoc['settings']>) => ({ settings: { ...START.settings, ...over } });

describe('isSamePart', () => {
  it('does not count the order of keys, and takes a missing field for undefined', () => {
    expect(isSamePart('scene:a', { x: 1, y: { p: [1], q: 2 } }, { y: { q: 2, p: [1] }, x: 1, z: undefined })).toBe(true);
    expect(isSamePart('scene:a', { x: 1 }, { x: 1, y: null })).toBe(false);
    expect(isSamePart('scenes', ['a', 'b'], ['b', 'a'])).toBe(false);
    expect(isSamePart('scenes', ['a'], { 0: 'a' })).toBe(false);
    expect(isSamePart('note:a', null, undefined)).toBe(true);
  });

  it('does not count blanks at the ends of the name, only of the name', () => {
    expect(isSamePart('name', 'Story ', 'Story')).toBe(true);
    expect(isSamePart('name', 'My story', 'Mystory')).toBe(false);
    expect(isSamePart('settings.font', 'a ', 'a')).toBe(false);
  });
});

describe('saveBase', () => {
  it('has the values before, of the changed parts only', () => {
    const edit = editOf({ ...START, scenes: [scene('a', 'New'), scene('b'), scene('d')], approvals: [approval('p1')] });
    expect(saveBase(partsOf(START), edit)).toEqual({
      scenes: ['scene-a', 'scene-b', 'scene-c'],
      'scene:scene-a': scene('a'),
      'scene:scene-c': scene('c'),
      'scene:scene-d': null,
      'approval:v1/p1': null,
    });
    expect(changedParts(partsOf(START), partsOf(START))).toEqual([]);
  });

  it('says nothing about text edits when the edit has no such field', () => {
    const start = doc({ textEdits: [{ versionId: 'v1', steps: [step('t1')] }] });
    const { textEdits: _none, ...edit } = editOf(start);
    expect(saveBase(partsOf(start), edit)).toEqual({});
    expect(mergeEdits({ 'texts:v1': [step('t1')] }, edit, start, 'mine')).toEqual({ edit: editOf(start), conflicts: [] });
  });

  it('is as good after its way as JSON', () => {
    const edit = editOf({ ...START, ...settings({ model: { provider: 'openai', model: 'x' } }), scenes: [scene('a', 'New'), scene('b'), scene('c')] });
    const sent = storyboardSaveSchema.parse(JSON.parse(JSON.stringify({ ...edit, base: saveBase(partsOf(START), edit) })));
    expect(sent.base).toEqual({ 'settings.model': null, 'scene:scene-a': scene('a') });
    expect(mergeEdits(sent.base ?? {}, sent, START, 'mine')).toEqual({ edit, conflicts: [] });
  });
});

describe('the rule for one part', () => {
  const cases: [string, string, Partial<StoryboardDoc>, Partial<StoryboardDoc>][] = [
    ['a scene', 'scene:scene-b', { scenes: [scene('a'), scene('b', 'Mine'), scene('c')] }, { scenes: [scene('a'), scene('b', 'Theirs'), scene('c')] }],
    ['a setting', 'settings.font', settings({ font: 'lora' }), settings({ font: 'manrope' })],
    ['the name', 'name', { name: 'Mine' }, { name: 'Theirs' }],
    ['a note', 'note:n-1', { notes: [note('n-1', 'Mine')] }, { notes: [note('n-1', 'Theirs')] }],
    ['the text steps', 'texts:v1', { textEdits: [{ versionId: 'v1', steps: [step('t2')] }] }, { textEdits: [{ versionId: 'v1', steps: [step('t3')] }] }],
  ];

  it.each(cases)('%s: whoever changed it alone wins, both the same is fine, both is a conflict', (_name, key, mine, theirs) => {
    const start = doc({ notes: [note('n-1')], textEdits: [{ versionId: 'v1', steps: [step('t1')] }] });
    const as = (over: Partial<StoryboardDoc>) => editOf({ ...start, ...over });
    expect(merge({}, theirs, { start })).toEqual({ edit: as(theirs), conflicts: [] });
    expect(merge(mine, {}, { start })).toEqual({ edit: as(mine), conflicts: [] });
    expect(merge(mine, mine, { start })).toEqual({ edit: as(mine), conflicts: [] });
    expect(merge(mine, theirs, { start })).toEqual({ edit: as(mine), conflicts: [key] });
    expect(merge(mine, theirs, { start, prefer: 'theirs' })).toEqual({ edit: as(theirs), conflicts: [key] });
  });

  it('takes other parts of the same kind from both', () => {
    const merged = merge({ ...settings({ font: 'lora' }), scenes: [scene('a', 'Mine'), scene('b'), scene('c')] }, { ...settings({ themeId: 'model' }), scenes: [scene('a'), scene('b', 'Theirs'), scene('c')] });
    expect(merged.conflicts).toEqual([]);
    expect(merged.edit.settings).toEqual({ ...START.settings, font: 'lora', themeId: 'model' });
    expect(speeches(merged)).toEqual(['Mine', 'Theirs', 'c']);
  });

  it('gives back the same lists and settings when nothing is new, and changes no input', () => {
    const edit = editOf(START);
    const before = structuredClone({ edit, START });
    const same = mergeEdits({}, edit, structuredClone(START), 'mine').edit;
    expect([same.scenes, same.settings, same.notes, same.approvals].map((part, at) => part === [edit.scenes, edit.settings, edit.notes, edit.approvals][at])).toEqual([true, true, true, true]);
    merge({ scenes: scenes('c', 'a', 'b', 'd') }, { scenes: scenes('a', 'x', 'b') });
    expect({ edit, START }).toEqual(before);
  });
});

describe('scenes', () => {
  it('added on both sides are both there', () => {
    const merged = merge({ scenes: scenes('a', 'b', 'c', 'm') }, { scenes: scenes('t', 'a', 'b', 'c', 'u') });
    expect([order(merged), merged.conflicts]).toEqual(['tabcmu', []]);
  });

  it('several new ones keep their order, also at the start', () => {
    expect(order(merge({ scenes: scenes('x', 'y', 'a', 'b', 'c') }, { scenes: scenes('t', 'a', 'b', 'c') }))).toBe('xytabc');
  });

  it('deleted on one side go, deleted on both too', () => {
    expect(merge({ scenes: scenes('a', 'c') }, { scenes: scenes('a', 'b') })).toEqual({ edit: editOf(doc({ scenes: scenes('a') })), conflicts: [] });
    expect(merge({ scenes: scenes('a', 'c') }, { scenes: scenes('a', 'c') })).toEqual({ edit: editOf(doc({ scenes: scenes('a', 'c') })), conflicts: [] });
  });

  it('deleted on one side and changed on the other are a conflict', () => {
    const changed = { scenes: [scene('a'), scene('b', 'New'), scene('c')] };
    const gone = { scenes: scenes('a', 'c') };
    const kept = merge(changed, gone);
    expect([kept.conflicts, speeches(kept)]).toEqual([['scene:scene-b'], ['a', 'New', 'c']]);
    expect(order(merge(changed, gone, { prefer: 'theirs' }))).toBe('ac');
    const taken = merge(gone, changed);
    expect([taken.conflicts, order(taken)]).toEqual([['scene:scene-b'], 'ac']);
    expect(speeches(merge(gone, changed, { prefer: 'theirs' }))).toEqual(['a', 'New', 'c']);
  });

  it('moved on one side, added on the other', () => {
    expect(merge({ scenes: scenes('c', 'a', 'b') }, { scenes: scenes('a', 'n', 'b', 'c') })).toMatchObject({ conflicts: [], edit: { scenes: scenes('c', 'a', 'n', 'b') } });
    expect(merge({ scenes: scenes('a', 'n', 'b', 'c') }, { scenes: scenes('c', 'a', 'b') })).toMatchObject({ conflicts: [], edit: { scenes: scenes('c', 'a', 'n', 'b') } });
  });

  it('moved on one side, changed on the other', () => {
    const merged = merge({ scenes: scenes('c', 'b', 'a') }, { scenes: [scene('a'), scene('b', 'New'), scene('c')] });
    expect([speeches(merged), merged.conflicts]).toEqual([['c', 'New', 'a'], []]);
  });

  it('moved on both sides: fine the same way, a conflict in different ways', () => {
    expect(merge({ scenes: scenes('b', 'a', 'c') }, { scenes: scenes('b', 'a', 'c') }).conflicts).toEqual([]);
    const both = [{ scenes: scenes('b', 'a', 'c') }, { scenes: scenes('a', 'c', 'b') }] as const;
    expect(merge(...both)).toMatchObject({ conflicts: ['scenes'], edit: both[0] });
    expect(merge(...both, { prefer: 'theirs' })).toMatchObject({ conflicts: ['scenes'], edit: both[1] });
  });

  it('moved by the server only, they stand as there', () => {
    expect(merge({}, { scenes: scenes('c', 'b', 'a') })).toMatchObject({ conflicts: [], edit: { scenes: scenes('c', 'b', 'a') } });
  });
});

describe('marks', () => {
  it('of both sides are there, the page’s new ones last', () => {
    const start = doc({ notes: [note('n-0')] });
    const merged = merge({ notes: [note('n-0'), note('n-m')], approvals: [approval('p1')] }, { notes: [note('n-0'), note('n-t')], approvals: [approval('p2')] }, { start });
    expect(merged.edit.notes.map(({ id }) => id)).toEqual(['n-0', 'n-t', 'n-m']);
    expect(merged.edit.approvals).toEqual([approval('p2'), approval('p1')]);
    expect(merged.conflicts).toEqual([]);
  });

  it('a frame that both approve is approved once, with the time of the server', () => {
    expect(merge({ approvals: [approval('p1', LATER)] }, { approvals: [approval('p1')] })).toMatchObject({ conflicts: [], edit: { approvals: [approval('p1')] } });
  });

  it('an approval that one side takes back is gone', () => {
    const start = doc({ approvals: [approval('p1'), approval('p2')] });
    expect(merge({ approvals: [approval('p2')] }, {}, { start }).edit.approvals).toEqual([approval('p2')]);
    expect(merge({}, { approvals: [approval('p2')] }, { start }).edit.approvals).toEqual([approval('p2')]);
  });

  it('a note deleted on one side and changed on the other is a conflict', () => {
    const start = doc({ notes: [note('n-1')] });
    expect(merge({ notes: [note('n-1', 'New')] }, { notes: [] }, { start })).toMatchObject({ conflicts: ['note:n-1'], edit: { notes: [note('n-1', 'New')] } });
    expect(merge({ notes: [] }, { notes: [note('n-1', 'New')] }, { start })).toMatchObject({ conflicts: ['note:n-1'], edit: { notes: [] } });
  });

  it('on a version that is gone are dropped without a conflict', () => {
    const start = doc({ notes: [note('n-1')], approvals: [approval('p1')], textEdits: [{ versionId: 'v1', steps: [step('t1')] }] });
    const mine = { notes: [note('n-1', 'New'), note('n-2')], approvals: [approval('p1'), approval('p2')], textEdits: [{ versionId: 'v1', steps: [step('t1'), step('t2')] }] };
    const { textEdits: _none, ...rest } = start;
    const edit = editOf({ ...start, ...mine });
    const merged = mergeEdits(saveBase(partsOf(start), edit), edit, { ...rest, versions: [], currentVersionId: null, notes: [], approvals: [] }, 'mine');
    expect(merged).toMatchObject({ conflicts: [], edit: { notes: [], approvals: [], textEdits: [] } });
  });

  it('text edits: no field on either side stays none, and an empty list is said', () => {
    expect(merge({}, {}).edit).not.toHaveProperty('textEdits');
    const start = doc({ textEdits: [{ versionId: 'v1', steps: [step('t1')] }] });
    expect(merge({ textEdits: [] }, {}, { start })).toMatchObject({ conflicts: [], edit: { textEdits: [] } });
    expect(merge({ textEdits: [] }, { textEdits: [{ versionId: 'v1', steps: [step('t2')] }] }, { start }).conflicts).toEqual(['texts:v1']);
  });
});

describe('a name with a blank at its end', () => {
  it('stays as typed on the page, also when it is no change', () => {
    expect(merge({ name: 'Story ' }, {})).toMatchObject({ conflicts: [], edit: { name: 'Story ' } });
    expect(merge({ name: 'Story ' }, {}, { prefer: 'theirs' }).edit.name).toBe('Story');
    expect(merge({ name: 'Story ' }, { name: 'Other' })).toMatchObject({ conflicts: [], edit: { name: 'Other' } });
  });

  it('is saved trimmed', () => {
    const edit = editOf({ ...START, name: 'Story B ' });
    const sent = storyboardSaveSchema.parse({ ...edit, base: saveBase(partsOf(START), edit) });
    expect(mergeEdits(sent.base ?? {}, sent, START, 'mine').edit.name).toBe('Story B');
  });
});

describe('afterServer', () => {
  const mine = editOf({ ...START, name: 'Mine', scenes: [scene('a', 'Mine'), scene('b'), scene('c')] });
  const held = { edit: mine, base: partsOf(START) };
  const theirs = doc({ scenes: [scene('a', 'Theirs'), scene('b', 'Theirs'), scene('c')] });

  it('keeps the old base of a part in conflict, so the next save is refused', () => {
    const next = afterServer(held, theirs);
    expect(speeches(next)).toEqual(['Mine', 'Theirs', 'c']);
    expect(saveBase(next.base, next.edit)).toEqual({ name: 'Story', 'scene:scene-a': scene('a') });
    expect(mergeEdits(saveBase(next.base, next.edit), next.edit, theirs, 'mine').conflicts).toEqual(['scene:scene-a']);
    const again = afterServer(next, theirs);
    expect(saveBase(again.base, again.edit)).toEqual(saveBase(next.base, next.edit));
  });

  it('keeps that there was no value before, too', () => {
    const next = afterServer({ edit: { ...editOf(START), notes: [note('n-1', 'Mine')] }, base: partsOf(START) }, doc({ notes: [note('n-1', 'Theirs')] }));
    expect(saveBase(next.base, next.edit)).toEqual({ 'note:n-1': null });
  });

  it('with theirs leaves nothing changed in the conflict, and the other changes', () => {
    const next = afterServer(held, theirs, 'theirs');
    expect(speeches(next)).toEqual(['Theirs', 'Theirs', 'c']);
    expect(saveBase(next.base, next.edit)).toEqual({ name: 'Story' });
  });

  it('by key: only the named part is given up, and it is not unsure any more', () => {
    const edit = editOf({ ...START, scenes: [scene('a', 'Mine'), scene('b', 'Mine'), scene('c')] });
    const unsure = { 'scene:scene-a': [scene('a', 'Lost')], 'scene:scene-b': [scene('b', 'Lost')] };
    const next = afterServer({ edit, base: partsOf(START), unsure }, theirs, (key) => (key === 'scene:scene-a' ? 'theirs' : 'mine'));
    expect(speeches(next)).toEqual(['Theirs', 'Mine', 'c']);
    expect(next.unsure).toEqual({ 'scene:scene-b': [scene('b', 'Lost')] });
    expect(saveBase(next.base, next.edit, next.unsure)).toEqual({ 'scene:scene-b': scene('b') });
  });

  it('takes a page without changes over whole', () => {
    const next = afterServer({ edit: editOf(START), base: partsOf(START) }, theirs);
    expect(next.edit).toEqual(editOf(theirs));
    expect(saveBase(next.base, next.edit)).toEqual({});
  });
});

describe('afterSave', () => {
  it('moves the parts that were sent, and leaves a change made during the save', () => {
    const start = doc({ notes: [note('n-1')] });
    const sent = editOf({ ...start, name: 'A', notes: [] });
    const base = afterSave(partsOf(start), sent, saveBase(partsOf(start), sent));
    expect(saveBase(base, sent)).toEqual({});
    expect(saveBase(base, { ...sent, name: 'AB', scenes: scenes('a', 'b') })).toEqual({ name: 'A', scenes: ['scene-a', 'scene-b', 'scene-c'], 'scene:scene-c': scene('c') });
  });
});

describe('a base from outside', () => {
  it('with unknown keys, __proto__ or a wrong order changes nothing', () => {
    const base = JSON.parse('{"__proto__":{"name":"Story"},"constructor":1,"scene:scene-9":null,"nothing":[1],"scenes":"abc"}') as SaveBase;
    const edit = editOf({ ...START, name: 'Mine' });
    expect(mergeEdits(base, edit, START, 'mine')).toEqual({ edit: editOf(START), conflicts: [] });
    const { base: read } = storyboardSaveSchema.parse({ ...edit, base });
    expect(mergeEdits(read ?? {}, edit, START, 'mine')).toEqual({ edit: editOf(START), conflicts: [] });
    expect(({} as Record<string, unknown>).name).toBeUndefined();
  });
});

describe('a save whose answer was lost', () => {
  const edited = (over: Partial<StoryboardDoc>) => editOf({ ...START, ...over });
  /** The page sent `sent` one after the other without an answer, and then has `mine`; the server has `theirs`. */
  const after = (sent: Partial<StoryboardDoc>[], mine: Partial<StoryboardDoc>, theirs: Partial<StoryboardDoc>, start = START) => {
    const base = partsOf(start);
    const as = (over: Partial<StoryboardDoc>) => editOf({ ...start, ...over });
    const unsure = sent.reduce<Unsure>((all, over) => afterLost(all, as(over), saveBase(base, as(over), all)), {});
    return mergeEdits(saveBase(base, as(mine), unsure), as(mine), { ...start, ...theirs }, 'mine', unsure);
  };
  const say = (speech: string) => ({ scenes: [scene('a', speech), scene('b'), scene('c')] });

  it('more typed since: the page wins over its own words, arrived or not', () => {
    for (const theirs of [say('One'), {}]) expect(after([say('One')], say('One two'), theirs)).toEqual({ edit: edited(say('One two')), conflicts: [] });
  });

  it('two lost: whichever arrived', () => {
    for (const theirs of [say('One'), say('Two'), {}]) expect(after([say('One'), say('Two')], say('Three'), theirs)).toEqual({ edit: edited(say('Three')), conflicts: [] });
  });

  it('typed back: the part is still sent, and the old text wins', () => {
    const unsure = afterLost({}, edited(say('One')), { 'scene:scene-a': scene('a') });
    expect(saveBase(partsOf(START), editOf(START), unsure)).toEqual({ 'scene:scene-a': scene('a') });
    expect(after([say('One')], {}, say('One'))).toEqual({ edit: editOf(START), conflicts: [] });
  });

  it('a change of somebody else in the part is still a conflict, and other parts are not', () => {
    expect(after([say('One')], say('One two'), say('One, harness')).conflicts).toEqual(['scene:scene-a']);
    expect(after([say('One')], say('One two'), { scenes: [scene('a', 'One'), scene('b', 'Harness'), scene('c')] })).toMatchObject({ conflicts: [], edit: { scenes: [{ speech: 'One two' }, { speech: 'Harness' }, {}] } });
  });

  it('a scene, note and approval it added are not doubled, and not brought back when the page removed them', () => {
    const added = { scenes: scenes('a', 'n', 'b', 'c'), notes: [note('n-1')], approvals: [approval('p1')] };
    expect(after([added], added, added)).toEqual({ edit: edited(added), conflicts: [] });
    expect(after([added], {}, added)).toEqual({ edit: editOf(START), conflicts: [] });
    expect(after([added], {}, {})).toEqual({ edit: editOf(START), conflicts: [] });
  });

  it('a scene, note and approval it took off, and the page has again, stay', () => {
    const start = doc({ notes: [note('n-1')], approvals: [approval('p1')] });
    const gone = { scenes: scenes('a', 'c'), notes: [], approvals: [] };
    expect(after([gone], {}, gone, start)).toEqual({ edit: editOf(start), conflicts: [] });
  });

  it('scenes it moved: moved on, moved back, and beside a scene of somebody else', () => {
    const moved = { scenes: scenes('c', 'a', 'b') };
    expect(after([moved], { scenes: scenes('b', 'c', 'a') }, moved)).toEqual({ edit: edited({ scenes: scenes('b', 'c', 'a') }), conflicts: [] });
    expect(after([moved], {}, moved)).toEqual({ edit: editOf(START), conflicts: [] });
    expect(after([moved], {}, { scenes: scenes('c', 'a', 'b', 'h') })).toMatchObject({ conflicts: [], edit: { scenes: scenes('a', 'b', 'h', 'c') } });
    expect(after([moved], { scenes: scenes('b', 'c', 'a') }, { scenes: scenes('b', 'a', 'c') }).conflicts).toEqual(['scenes']);
  });

  it('a scene it added and the page then moved stands where the page has it', () => {
    expect(order(after([{ scenes: scenes('a', 'b', 'c', 'n') }], { scenes: scenes('n', 'a', 'b', 'c') }, { scenes: scenes('a', 'b', 'c', 'n') }))).toBe('nabc');
  });

  it('keeps the first value and the newest four, equal ones once', () => {
    const base: SaveBase = { name: 'Story' };
    const names = ['1', '2', '3', '4', '5', '3', '6', '7'];
    expect(names.reduce<Unsure>((all, name) => afterLost(all, edited({ name }), base), {})).toEqual({ name: ['1', '4', '5', '6', '7'] });
  });

  it('counts for parts of the base only, and never from the prototype', () => {
    const theirs = { ...START, ...say('One') };
    expect(mergeEdits({}, editOf(START), theirs, 'mine', { 'scene:scene-a': [scene('a', 'One')] }).edit).toEqual(editOf(theirs));
    expect(mergeEdits({ name: 'x' }, edited({ name: 'Mine' }), START, 'mine', JSON.parse('{"__proto__":{"name":["Story"]}}') as Unsure).conflicts).toEqual(['name']);
  });

  it('a document taken over by the page: its own lost words are no conflict', () => {
    const unsure = afterLost({}, edited(say('One')), { 'scene:scene-a': scene('a') });
    const next = afterServer({ edit: edited(say('One two')), base: partsOf(START), unsure }, { ...START, ...say('One') });
    expect(speeches(next)).toEqual(['One two', 'b', 'c']);
    expect(saveBase(next.base, next.edit, next.unsure)).toEqual({ 'scene:scene-a': scene('a', 'One') });
  });
});
