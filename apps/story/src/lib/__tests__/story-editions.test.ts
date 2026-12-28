import { describe, expect, it } from 'vitest';
import { MAX_NOTES, MAX_VERSIONS, newStoryboard, type StoryboardDoc, type StoryboardNote, type StoryboardVersion } from '../storyboard-doc';
import type { StoryLook } from '../story-look';
import { editionDoc, editionSummaries, readStored, storedFromDoc, withEditionEdit, withOwnLook, type StoredStoryboard } from '../story-editions';

const NOW = new Date('2026-12-23T10:00:00.000Z');
const AT = NOW.toISOString();
const SPEAKER = { kind: 'speaker' } as const;
const LEFT = { kind: 'beside', side: 'left' } as const;

const version = (id: string, over: Partial<StoryboardVersion> = {}): StoryboardVersion => ({
  id,
  createdAt: AT,
  mode: 'storyboard',
  input: { schema: 1, made: 'model', format: 'key-frames', script: { segments: ['One.'] } },
  answerFile: `${id}.answer.json`,
  projectFile: null,
  promptFile: null,
  costUsd: 0.1,
  seconds: 3,
  ...over,
});
const note = (id: string, versionId?: string): StoryboardNote => ({ id, scope: 'story', ...(versionId === undefined ? {} : { versionId }), text: 'Calmer', at: AT });
const approval = (versionId: string, frameId = 'p1') => ({ versionId, frameId, at: AT });

/** A document from before variants, with everything one can hold. */
function oldDoc(over: Partial<StoryboardDoc> = {}): StoryboardDoc {
  const doc = newStoryboard('parcel-1a2b3c', 'Parcel', NOW);
  return {
    ...doc,
    settings: { ...doc.settings, goal: { ...doc.settings.goal, audience: 'Managers' } },
    scenes: [
      { id: 'scene-a', title: 'One', shows: 'A parcel.', speech: 'One.', staging: SPEAKER },
      { id: 'scene-b', title: 'Two', shows: '', speech: 'Two.' },
    ],
    versions: [version('v1'), version('v2', { mode: 'look', basedOn: 'v1' })],
    currentVersionId: 'v1',
    notes: [note('n-1', 'v1'), note('n-none'), note('n-2', 'v2')],
    approvals: [approval('v1')],
    ...over,
  };
}

/** The old document as e1, and a vertical e2 with its own look and a version of its own between those of e1. */
function twoEditions(): StoredStoryboard {
  const stored = storedFromDoc(oldDoc());
  const [first] = stored.editions;
  if (first === undefined) throw new Error('no variant');
  const vertical = { ...first, id: 'e2', name: 'Vertical', settings: { ...first.settings, format: { shape: '9:16' as const, staging: LEFT } }, look: stored.look, stagings: { 'scene-b': SPEAKER }, currentVersionId: 'v3' };
  return {
    ...stored,
    editions: [first, vertical],
    versions: [...stored.versions, { ...version('v3'), editionId: 'e2' }, { ...version('v4', { mode: 'look', basedOn: 'v1' }), editionId: 'e1' }],
    notes: [...stored.notes, note('n-3', 'v3')],
    approvals: [...stored.approvals, approval('v3')],
  };
}
const editOf = ({ name, settings, scenes, notes, approvals }: StoryboardDoc) => ({ name, settings, scenes, notes, approvals });

describe('the variant that another one adapts', () => {
  const adapting = (adaptedFrom: string) => {
    const stored = twoEditions();
    return readStored({ ...stored, editions: stored.editions.map((edition) => (edition.id === 'e2' ? { ...edition, adaptedFrom } : edition)) });
  };

  it('is another one of the storyboard', () => {
    expect(editionSummaries(adapting('e1').stored)[1]?.adaptedFrom).toBe('e1');
    expect(() => adapting('e2')).toThrow();
    expect(() => adapting('e9')).toThrow();
  });

  it('gives the name of its key frames, counted in its own versions', () => {
    // The id v3 is the first version of the second variant.
    expect(editionSummaries(twoEditions()).map(({ keyFramesId, keyFramesName }) => [keyFramesId, keyFramesName])).toEqual([['v1', 'v1'], ['v3', 'v1']]);
  });
});

describe('a document from before variants', () => {
  it('reads as one variant that gives the same document back', () => {
    const { stored, oldSchema } = readStored(JSON.parse(JSON.stringify(oldDoc())));
    expect(oldSchema).toBe(1);
    expect(stored.editions.map(({ id, name }) => [id, name])).toEqual([['e1', 'Original']]);
    expect(editionDoc(stored, 'e1')).toEqual(oldDoc());
  });

  it('is the same after it was written in the new form and read again', () => {
    const written = JSON.parse(JSON.stringify(storedFromDoc(oldDoc())));
    const { stored, oldSchema } = readStored(written);
    expect(oldSchema).toBeNull();
    expect(editionDoc(stored, 'e1')).toEqual(oldDoc());
  });

  it('throws when it is damaged', () => {
    expect(() => readStored({ ...oldDoc(), currentVersionId: 'v9' })).toThrow();
    expect(() => readStored(null)).toThrow();
  });
});

describe('editionDoc', () => {
  it('gives each variant the shared script and its own settings, layouts, versions and marks', () => {
    const vertical = editionDoc(twoEditions(), 'e2');
    expect(vertical.settings.goal.audience).toBe('Managers');
    expect(vertical.settings.format.shape).toBe('9:16');
    expect(vertical.scenes.map(({ speech, staging }) => [speech, staging])).toEqual([['One.', undefined], ['Two.', SPEAKER]]);
    expect(vertical.versions.map(({ id }) => id)).toEqual(['v3']);
    expect(vertical.versions[0]).not.toHaveProperty('editionId');
    expect([vertical.notes.map(({ id }) => id), vertical.approvals]).toEqual([['n-3'], [approval('v3')]]);
    expect(editionDoc(twoEditions(), 'e1').notes.map(({ id }) => id)).toEqual(['n-1', 'n-none', 'n-2']);
  });

  it('throws for a variant that is not there', () => {
    expect(() => editionDoc(twoEditions(), 'e9')).toThrow();
  });
});

describe('a document with a copy of the look in each variant', () => {
  const { schema: _schema, look: LOOK, editions: _editions, ...REST } = storedFromDoc(oldDoc());
  const [first] = storedFromDoc(oldDoc()).editions;
  const theme = (themeId: StoryLook['themeId'], over: object = {}) => ({ ...first, currentVersionId: null, settings: { ...first?.settings, ...LOOK, themeId }, ...over });
  const readCopies = (...editions: object[]) => {
    const { stored, oldSchema } = readStored(JSON.parse(JSON.stringify({ ...REST, schema: 2, editions: editions.map((edition, index) => ({ ...edition, id: `e${index + 1}` })) })));
    return { oldSchema, shared: stored.look.themeId, own: stored.editions.map(({ look }) => look?.themeId), seen: stored.editions.map(({ id }) => editionDoc(stored, id).settings.themeId) };
  };

  it('shares the look most active variants have, and no variant changes', () => {
    expect(readCopies(theme('model'), theme('midnight'), theme('midnight'))).toEqual({ oldSchema: 2, shared: 'midnight', own: ['model', undefined, undefined], seen: ['model', 'midnight', 'midnight'] });
    expect(readCopies(theme('model', { archivedAt: AT }), theme('model', { archivedAt: AT }), theme('midnight'))).toMatchObject({ shared: 'midnight', seen: ['model', 'model', 'midnight'] });
  });

  it('shares that of the first on a tie', () => {
    expect(readCopies(theme('model'), theme('midnight'))).toMatchObject({ shared: 'model', own: [undefined, 'midnight'] });
  });
});

describe('withEditionEdit', () => {
  it('writes the look where the variant has it, and not at all when the page took it for the other kind', () => {
    const shared = withOwnLook(twoEditions(), 'e2', false);
    const doc = editionDoc(shared, 'e2');
    const edit = { ...editOf(doc), settings: { ...doc.settings, font: 'lora' as const } };
    const fonts = (stored: StoredStoryboard) => ['e1', 'e2'].map((id) => editionDoc(stored, id).settings.font);
    const before = doc.settings.font;
    expect(fonts(withEditionEdit(shared, 'e2', edit))).toEqual(['lora', 'lora']);
    expect(fonts(withEditionEdit(shared, 'e2', { ...edit, hasOwnLook: false }))).toEqual(['lora', 'lora']);
    expect(fonts(withEditionEdit(shared, 'e2', { ...edit, hasOwnLook: true }))).toEqual([before, before]);
    expect(fonts(withEditionEdit(twoEditions(), 'e2', edit))).toEqual([before, 'lora']);
    expect(fonts(withEditionEdit(twoEditions(), 'e2', { ...edit, hasOwnLook: false }))).toEqual([before, before]);
  });

  it('changes nothing when a document is saved as it was read, in any variant', () => {
    for (const id of ['e1', 'e2']) {
      const saved = withEditionEdit(twoEditions(), id, editOf(editionDoc(twoEditions(), id)));
      for (const other of ['e1', 'e2']) expect(editionDoc(saved, other)).toEqual(editionDoc(twoEditions(), other));
    }
  });

  it('gives new words, name and goal to all variants, and settings, layouts and marks to one', () => {
    const doc = editionDoc(twoEditions(), 'e2');
    const before = editionDoc(twoEditions(), 'e1');
    const settings = { ...doc.settings, goal: { ...doc.settings.goal, takeaway: 'Ship it' }, style: { presetId: 'editorial' as const } };
    const scenes = doc.scenes.map((scene) => ({ ...scene, speech: `${scene.speech} More.`, staging: LEFT }));
    const saved = withEditionEdit(twoEditions(), 'e2', { name: 'New', settings, scenes, notes: [], approvals: [] });
    const after = editionDoc(saved, 'e1');
    expect(after).toEqual({
      ...before,
      name: 'New',
      settings: { ...before.settings, goal: settings.goal },
      scenes: before.scenes.map((scene) => ({ ...scene, speech: `${scene.speech} More.` })),
    });
    expect(editionDoc(saved, 'e2')).toMatchObject({ settings, scenes, notes: [], approvals: [] });
  });

  it('gives a scene that went away and came back its layout in the other variants', () => {
    const doc = editionDoc(twoEditions(), 'e1');
    const without = withEditionEdit(twoEditions(), 'e1', { ...editOf(doc), scenes: doc.scenes.slice(0, 1) });
    expect(editionDoc(without, 'e2').scenes.map(({ id }) => id)).toEqual(['scene-a']);
    const back = withEditionEdit(without, 'e1', editOf(doc));
    expect(editionDoc(back, 'e2')).toEqual(editionDoc(twoEditions(), 'e2'));
  });

  it('never changes what belongs to another variant, whatever edits come', () => {
    // Small numbers in a fixed order, so a failure comes again.
    let seed = 7;
    const pick = (count: number): number => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return Math.floor((seed / 2147483648) * count);
    };
    const ownOf = (stored: StoredStoryboard, id: string) => {
      const { settings, versions, currentVersionId, notes, approvals, scenes } = editionDoc(stored, id);
      return { settings: { ...settings, goal: null }, versions, currentVersionId, notes, approvals, layouts: scenes.map(({ id: scene, staging }) => [scene, staging]) };
    };
    let stored = twoEditions();
    for (let round = 0; round < 200; round += 1) {
      const id = pick(2) === 0 ? 'e1' : 'e2';
      const other = id === 'e1' ? 'e2' : 'e1';
      const doc = editionDoc(stored, id);
      const scenes = [...doc.scenes].map((scene) => ({ ...scene, speech: `Words ${pick(9)}.`, staging: [undefined, SPEAKER, LEFT][pick(3)] }));
      const settings = { ...doc.settings, goal: { ...doc.settings.goal, takeaway: `T${pick(9)}` }, format: { shape: pick(2) === 0 ? ('16:9' as const) : ('9:16' as const), staging: LEFT }, font: pick(2) === 0 ? ('inter' as const) : ('lora' as const) };
      const marked = ['v1', 'v2', 'v3', 'v4'][pick(4)] ?? 'v1';
      const before = ownOf(stored, other);
      stored = withEditionEdit(stored, id, { name: 'N', settings, scenes, notes: [note(`n-r${round}`, marked)], approvals: [approval(marked)], ...(pick(2) === 0 ? { knownVersionId: 'v1' } : {}) });
      expect(ownOf(stored, other)).toEqual(before);
      expect(editionDoc(stored, other).scenes.map(({ speech }) => speech)).toEqual(scenes.map(({ speech }) => speech));
    }
    expect(() => readStored(JSON.parse(JSON.stringify(stored)))).not.toThrow();
  });

  it('never writes marks on versions of another variant', () => {
    const doc = editionDoc(twoEditions(), 'e1');
    const saved = withEditionEdit(twoEditions(), 'e1', { ...editOf(doc), notes: [note('n-wrong', 'v3')], approvals: [approval('v3', 'p9')] });
    expect(editionDoc(saved, 'e2')).toEqual(editionDoc(twoEditions(), 'e2'));
    expect(editionDoc(saved, 'e1').notes).toEqual([]);
  });

  it('keeps marks of later versions of the same variant that the page did not know', () => {
    const doc = editionDoc(twoEditions(), 'e1');
    const saved = withEditionEdit(twoEditions(), 'e1', { ...editOf(doc), notes: [], approvals: [], knownVersionId: 'v1' });
    expect(editionDoc(saved, 'e1').notes.map(({ id }) => id)).toEqual(['n-2']);
    expect(editionDoc(saved, 'e2').notes.map(({ id }) => id)).toEqual(['n-3']);
  });
});

describe('the stored form', () => {
  const read = (change: (stored: StoredStoryboard) => StoredStoryboard) => () => readStored(JSON.parse(JSON.stringify(change(twoEditions()))));

  it('reads two variants', () => {
    expect(read((stored) => stored)().stored).toEqual(twoEditions());
  });

  it.each<[string, (stored: StoredStoryboard) => StoredStoryboard]>([
    ['a version of no variant', (stored) => ({ ...stored, versions: stored.versions.map((one) => (one.id === 'v3' ? { ...one, editionId: 'e7' } : one)) })],
    ['a version based on one of another variant', (stored) => ({ ...stored, versions: stored.versions.map((one) => (one.id === 'v4' ? { ...one, editionId: 'e2' } : one)) })],
    ['a current version of another variant', (stored) => ({ ...stored, editions: stored.editions.map((one) => ({ ...one, currentVersionId: 'v1' })) })],
    ['a copy of nothing', (stored) => ({ ...stored, versions: [...stored.versions, { ...version('v5', { mode: 'copy', copiedFrom: 'v8' }), editionId: 'e2' }] })],
    ['only archived variants', (stored) => ({ ...stored, editions: stored.editions.map((one) => ({ ...one, archivedAt: AT })) })],
    ['a layout for something that is no scene id', (stored) => ({ ...stored, editions: stored.editions.map((one) => ({ ...one, stagings: { nope: SPEAKER } })) })],
    ['no variant', (stored) => ({ ...stored, editions: [] })],
  ])('refuses %s', (_name, change) => {
    expect(read(change)).toThrow();
  });

  it('counts versions and notes for each variant', () => {
    const fill = (count: number, first: number, editionId: string) => Array.from({ length: count }, (_, index) => ({ ...version(`v${first + index}`), editionId }));
    const full = (first: number, second: number) =>
      read((stored) => ({ ...stored, versions: [...fill(first, 1, 'e1'), ...fill(second, 1001, 'e2')], notes: Array.from({ length: MAX_NOTES + 5 }, (_, index) => note(`n-${index}`, index < 5 ? 'v1' : 'v1001')), approvals: [], editions: stored.editions.map((one) => ({ ...one, currentVersionId: null })) }));
    expect(full(MAX_VERSIONS, MAX_VERSIONS)).not.toThrow();
    expect(full(MAX_VERSIONS + 1, 1)).toThrow();
  });
});

describe('editionSummaries', () => {
  it('says which key frames a new variant could start with', () => {
    expect(editionSummaries(twoEditions())).toMatchObject([
      { id: 'e1', name: 'Original', isArchived: false, shape: '16:9', versions: 3, keyFramesId: 'v1' },
      { id: 'e2', name: 'Vertical', shape: '9:16', versions: 1, keyFramesId: 'v3' },
    ]);
  });
});
