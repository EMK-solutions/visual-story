import { describe, expect, it } from 'vitest';
import {
  AGENT_MODES,
  DEFAULT_STORYBOARD_SETTINGS,
  guideRequestOf,
  newStoryboard,
  newVersionSchema,
  storyboardDocSchema,
  storyboardSaveSchema,
  type StoryboardDoc,
  type StoryboardVersion,
} from '@/lib/storyboard-doc';

const NOW = new Date('2026-12-19T10:00:00.000Z');
const input = { schema: 1 as const, made: 'model' as const, format: 'v3' as const, script: { segments: ['One.'] } };

const version = (id: string, patch: Partial<StoryboardVersion> = {}): StoryboardVersion => ({
  id,
  createdAt: NOW.toISOString(),
  mode: 'storyboard',
  input,
  answerFile: `${id}.answer.json`,
  projectFile: `${id}.project.json`,
  promptFile: null,
  costUsd: null,
  seconds: 3,
  ...patch,
});

const base = (): StoryboardDoc => newStoryboard('q3-review-1a2b3c', 'Q3 review', NOW);
const scene = (id: string) => ({ id, title: 'T', shows: '', speech: 'Words.' });
const refuses = (doc: unknown): boolean => !storyboardDocSchema.safeParse(doc).success;

describe('storyboardDocSchema', () => {
  it('takes a new storyboard with the defaults', () => {
    const doc = base();
    expect(storyboardDocSchema.safeParse(doc).success).toBe(true);
    expect(doc.createdAt).toBe(NOW.toISOString());
    expect(doc.updatedAt).toBe(NOW.toISOString());
    expect(doc.settings).toEqual(DEFAULT_STORYBOARD_SETTINGS);
    expect(doc.scenes).toEqual([]);
  });

  it('does not share the default settings between storyboards', () => {
    const doc = base();
    expect(doc.settings.goal).not.toBe(DEFAULT_STORYBOARD_SETTINGS.goal);
    expect(doc.settings.style).not.toBe(DEFAULT_STORYBOARD_SETTINGS.style);
  });

  it('takes two versions (an update based on the first) and notes of every scope', () => {
    const doc: StoryboardDoc = {
      ...base(),
      scenes: [scene('scene-aaaa1111')],
      versions: [version('v1'), version('v2', { mode: 'update', basedOn: 'v1', promptFile: 'v2.prompt.json' })],
      currentVersionId: 'v2',
      notes: [
        { id: 'n-1', scope: 'story', text: 'Overall.', at: NOW.toISOString() },
        { id: 'n-2', scope: 'scene', target: 'scene-aaaa1111', versionId: 'v1', text: 'Shorter.', at: NOW.toISOString() },
        { id: 'n-3', scope: 'frame', target: 'snap-1', text: 'Bigger.', at: NOW.toISOString() },
      ],
    };
    expect(storyboardDocSchema.safeParse(doc).success).toBe(true);
    expect(storyboardDocSchema.safeParse({ ...doc, notes: [...doc.notes, { id: 'n-4', scope: 'key-visual', target: 'kv-1', text: 'Same look.', at: NOW.toISOString() }] }).success).toBe(true);
  });

  it('reads a note on a building block, refuses an unknown scope and a target over the limit', () => {
    const doc = base();
    const note = (extra: object) => ({ id: 'n-5', text: 'Larger.', at: NOW.toISOString(), ...extra });
    expect(refuses({ ...doc, notes: [note({ scope: 'block', target: 'template:step' })] })).toBe(false);
    expect(refuses({ ...doc, notes: [note({ scope: 'widget', target: 'x' })] })).toBe(true);
    expect(refuses({ ...doc, notes: [note({ scope: 'block', target: 'x'.repeat(201) })] })).toBe(true);
  });

  it('reads a document and a save from before layouts as 16:9 without a speaker', () => {
    const doc = base();
    const { format: _format, ...settings } = doc.settings;
    const plain = { shape: '16:9', staging: { kind: 'content' } };
    expect(storyboardDocSchema.parse({ ...doc, settings }).settings.format).toEqual(plain);
    const { name, scenes, notes, approvals } = doc;
    expect(storyboardSaveSchema.parse({ name, settings, scenes, notes, approvals }).settings.format).toEqual(plain);
  });

  it('keeps the layout of a scene as it was chosen, also one for the other shape', () => {
    const doc = base();
    const stacked = { ...scene('scene-aaaa1111'), staging: { kind: 'stacked', speaker: 'top', share: 60 } };
    expect(storyboardDocSchema.parse({ ...doc, scenes: [stacked] }).scenes).toEqual([stacked]);
    expect(refuses({ ...doc, scenes: [{ ...stacked, staging: { ...stacked.staging, side: 'left' } }] })).toBe(true);
    expect(refuses({ ...doc, settings: { ...doc.settings, format: { shape: '16:9', staging: { kind: 'speaker' } } } })).toBe(true);
  });

  it('refuses unknown keys at every level', () => {
    const doc = base();
    expect(refuses({ ...doc, extra: 1 })).toBe(true);
    expect(refuses({ ...doc, settings: { ...doc.settings, extra: 1 } })).toBe(true);
    expect(refuses({ ...doc, settings: { ...doc.settings, goal: { ...doc.settings.goal, extra: '' } } })).toBe(true);
    expect(refuses({ ...doc, scenes: [{ ...scene('scene-aaaa1111'), extra: 1 }] })).toBe(true);
    expect(refuses({ ...doc, versions: [{ ...version('v1'), extra: 1 }] })).toBe(true);
  });

  it('refuses a wrong schema number, ids, theme, text, font and scene lists', () => {
    const doc = base();
    expect(refuses({ ...doc, schema: 2 })).toBe(true);
    expect(refuses({ ...doc, id: '../x-1a2b3c' })).toBe(true);
    expect(refuses({ ...doc, id: 'nul' })).toBe(true);
    expect(refuses({ ...doc, scenes: [scene('scene-aaaa1111'), scene('scene-aaaa1111')] })).toBe(true);
    expect(refuses({ ...doc, scenes: [scene('s1')] })).toBe(true);
    expect(refuses({ ...doc, settings: { ...doc.settings, themeId: 'Midnight' } })).toBe(true);
    expect(refuses({ ...doc, settings: { ...doc.settings, style: { presetId: 'business', text: '' } } })).toBe(true);
    expect(refuses({ ...doc, settings: { ...doc.settings, font: 'comic-sans' } })).toBe(true);
    expect(refuses({ ...doc, scenes: Array.from({ length: 41 }, (_, index) => scene(`scene-${index + 1000}`)) })).toBe(true);
    expect(storyboardDocSchema.safeParse({ ...doc, settings: { ...doc.settings, themeId: 'model' } }).success).toBe(true);
  });

  it('refuses versions that do not fit their record', () => {
    const doc = base();
    expect(refuses({ ...doc, versions: [version('v1', { mode: 'update' })] })).toBe(true);
    expect(refuses({ ...doc, versions: [version('v1', { basedOn: 'v1' })] })).toBe(true);
    expect(refuses({ ...doc, versions: [version('v1'), version('v2', { mode: 'update', basedOn: 'v3' })] })).toBe(true);
    expect(refuses({ ...doc, versions: [version('v1', { answerFile: 'v2.answer.json' })] })).toBe(true);
    expect(refuses({ ...doc, versions: [version('v1', { projectFile: '../x.json' })] })).toBe(true);
    expect(refuses({ ...doc, currentVersionId: 'v9' })).toBe(true);
  });
});

describe('storyboardSaveSchema and newVersionSchema', () => {
  it('take what PUT may change and nothing else', () => {
    const { name, settings, scenes, notes, approvals } = base();
    const edit = { name, settings, scenes, notes, approvals };
    expect(storyboardSaveSchema.safeParse(edit).success).toBe(true);
    for (const knownVersionId of ['v3', null]) expect(storyboardSaveSchema.safeParse({ ...edit, knownVersionId }).success).toBe(true);
    for (const knownVersionId of ['3', 3, '../v3']) expect(storyboardSaveSchema.safeParse({ ...edit, knownVersionId }).success).toBe(false);
    expect(storyboardSaveSchema.safeParse({ ...edit, currentVersionId: null }).success).toBe(false);
    expect(storyboardSaveSchema.safeParse({ ...edit, versions: [] }).success).toBe(false);
    expect(storyboardSaveSchema.safeParse({ ...edit, id: 'q3-review-1a2b3c' }).success).toBe(false);
  });

  it('refuses a one-character answer and an update without basedOn', () => {
    const body = { mode: 'storyboard', input, answer: '{}', project: null, costUsd: null, seconds: 1 };
    expect(newVersionSchema.safeParse(body).success).toBe(true);
    expect(newVersionSchema.safeParse({ ...body, answer: '{' }).success).toBe(false);
    expect(newVersionSchema.safeParse({ ...body, mode: 'update' }).success).toBe(false);
    expect(newVersionSchema.safeParse({ ...body, mode: 'update', basedOn: 'v1' }).success).toBe(true);
  });
});

describe('approvals, update records and limits', () => {
  const at = NOW.toISOString();
  const approval = (versionId: string, frameId: string) => ({ versionId, frameId, at });
  const note = (id: string) => ({ id, scope: 'frame' as const, target: 'p3', versionId: 'v1', text: 'Bigger.', at });
  const update = (notApplied: { noteId: string; partly: boolean; reason: string }[] = []) => ({
    notes: [note('n-v1-frame-abc')],
    fixed: { frames: ['p1', 'p2'], approved: ['p1'], keyVisuals: ['warehouse'] },
    notApplied,
  });
  const withVersions = (...versions: StoryboardVersion[]): StoryboardDoc => ({ ...base(), versions, currentVersionId: versions.at(-1)?.id ?? null });

  it('reads a document written before approvals with approvals []', () => {
    const old = Object.fromEntries(Object.entries(base()).filter(([key]) => key !== 'approvals'));
    const parsed = storyboardDocSchema.safeParse(old);
    expect(parsed.success).toBe(true);
    expect(parsed.data?.approvals).toEqual([]);
  });

  it('refuses an edit without approvals', () => {
    const { name, settings, scenes, notes } = base();
    expect(storyboardSaveSchema.safeParse({ name, settings, scenes, notes }).success).toBe(false);
  });

  it('refuses two approvals of the same version and frame, and a bad version id', () => {
    expect(storyboardDocSchema.safeParse({ ...base(), approvals: [approval('v1', 'p1'), approval('v2', 'p1')] }).success).toBe(true);
    expect(refuses({ ...base(), approvals: [approval('v1', 'p1'), approval('v1', 'p1')] })).toBe(true);
    expect(refuses({ ...base(), approvals: [approval('x1', 'p1')] })).toBe(true);
  });

  it('keeps an update record only on an update, whose notes not applied are among its notes', () => {
    expect(refuses(withVersions(version('v1', { update: update() })))).toBe(true);
    expect(refuses(withVersions(version('v1'), version('v2', { mode: 'update', basedOn: 'v1', update: update([{ noteId: 'n-other', partly: false, reason: 'No.' }]) })))).toBe(true);
    expect(storyboardDocSchema.safeParse(withVersions(version('v1'), version('v2', { mode: 'update', basedOn: 'v1', update: update([{ noteId: 'n-v1-frame-abc', partly: true, reason: 'Half.' }]) }))).success).toBe(true);
    expect(storyboardDocSchema.safeParse(withVersions(version('v1'), version('v2', { mode: 'update', basedOn: 'v1' }))).success).toBe(true);
    const body = { mode: 'storyboard', input, answer: '{}', project: null, costUsd: null, seconds: 1 };
    expect(newVersionSchema.safeParse({ ...body, update: update() }).success).toBe(false);
    expect(newVersionSchema.safeParse({ ...body, mode: 'update', basedOn: 'v1', update: update() }).success).toBe(true);
  });

  it('reads notes to check that were sent, and refuses an unknown one and one that was not applied', () => {
    const id = 'n-v1-frame-abc';
    const docWith = (record: object): StoryboardDoc => withVersions(version('v1'), version('v2', { mode: 'update', basedOn: 'v1', update: { ...update(), ...record } }));
    for (const record of [{}, { toCheck: [id] }]) expect(storyboardDocSchema.parse(docWith(record))).toEqual(docWith(record));
    expect(refuses(docWith({ toCheck: ['n-other'] }))).toBe(true);
    expect(refuses(docWith({ toCheck: [id], notApplied: [{ noteId: id, partly: true, reason: 'Half.' }] }))).toBe(true);
  });

  it('takes 2000 notes and refuses 2001', () => {
    const notes = (count: number) => Array.from({ length: count }, (_, index) => ({ id: `n-${index}`, scope: 'story' as const, versionId: 'v1', text: 'T', at }));
    expect(storyboardDocSchema.safeParse({ ...base(), notes: notes(2000) }).success).toBe(true);
    expect(refuses({ ...base(), notes: notes(2001) })).toBe(true);
  });

  it('names the run modes of the agent route', () => {
    expect(AGENT_MODES).toEqual(['key-frames', 'animated', 'update']);
  });
});

describe('where a note was written', () => {
  const at = NOW.toISOString();
  const part = { kind: 'element', id: 'brief--label' };
  const note = (extra: object = {}) => ({ id: 'n-1', scope: 'frame', target: 'p3', versionId: 'v1', text: 'Bigger.', at, ...extra });
  const updated = (one: object) => ({
    ...base(),
    versions: [version('v1'), { ...version('v2'), mode: 'update', basedOn: 'v1', update: { notes: [one], fixed: { frames: [], approved: [], keyVisuals: [] }, notApplied: [] } }],
    currentVersionId: 'v2',
    notes: [one],
  });

  it.each([
    ['without on', note()],
    ['with a key frame', note({ on: { frameId: 'p3' } })],
    ['with an element', note({ on: { frameId: 'p3', part } })],
    ['with an area', note({ on: { frameId: 'p3', part: { kind: 'area', id: 'rail' } } })],
    ['on a scene, written on a key frame', note({ scope: 'scene', target: 'delivery', on: { frameId: 'p3', part } })],
    ['on the story, written on a key frame', { id: 'n-1', scope: 'story', versionId: 'v1', text: 'Calmer.', at, on: { frameId: 'p3', part } }],
  ])('reads a note %s, in the notes and in an update record, and gives it back equal', (_, one) => {
    const doc = updated(one);
    expect(storyboardDocSchema.parse(doc)).toEqual(doc);
  });

  it.each([
    ['an unknown key in on', note({ on: { frameId: 'p3', extra: 1 } })],
    ['an unknown key in the part', note({ on: { frameId: 'p3', part: { ...part, extra: 1 } } })],
    ['an unknown kind of part', note({ on: { frameId: 'p3', part: { kind: 'line', id: 'x' } } })],
    ['an empty frame id', note({ on: { frameId: '' } })],
    ['an empty part id', note({ on: { frameId: 'p3', part: { kind: 'element', id: '' } } })],
    ['on with a building block', note({ scope: 'block', target: 'element:parcel', on: { frameId: 'p3' } })],
    ['on with a key visual', note({ scope: 'key-visual', target: 'parcel', on: { frameId: 'p3' } })],
    ['a frame note written on another frame', note({ on: { frameId: 'p2' } })],
  ])('refuses %s', (_, one) => {
    expect(refuses({ ...base(), notes: [one] })).toBe(true);
    expect(refuses({ ...updated(one), notes: [] })).toBe(true);
  });
});

describe('guideRequestOf', () => {
  it('gives the default request with the theme', () => {
    expect(guideRequestOf(DEFAULT_STORYBOARD_SETTINGS)).toEqual({ style: 'business', pace: 'by-content', theme: 'midnight' });
  });

  it('leaves the theme out when the model chooses', () => {
    expect('theme' in guideRequestOf({ ...DEFAULT_STORYBOARD_SETTINGS, themeId: 'model' })).toBe(false);
  });

  it('carries own texts', () => {
    const request = guideRequestOf({ ...DEFAULT_STORYBOARD_SETTINGS, style: { presetId: 'editorial', text: 'Ours' }, pace: { presetId: 'calm', text: 'Slow' } });
    expect(request).toMatchObject({ style: 'editorial', styleText: 'Ours', pace: 'calm', paceText: 'Slow' });
  });

  it('gives the goal only when a field is not blank, then whole', () => {
    const blank = { audience: '  ', takeaway: '', purpose: ' ' };
    expect('goal' in guideRequestOf({ ...DEFAULT_STORYBOARD_SETTINGS, goal: blank })).toBe(false);
    const one = { audience: 'Board', takeaway: '', purpose: '' };
    expect(guideRequestOf({ ...DEFAULT_STORYBOARD_SETTINGS, goal: one }).goal).toEqual(one);
  });
});
