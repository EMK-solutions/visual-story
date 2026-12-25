import { describe, expect, it } from 'vitest';
import { newStoryboard, type StoryboardSettings, type StoryboardVersion } from '@/lib/storyboard-doc';
import type { SceneState, SceneStatus } from '@/lib/version-scenes';
import type { CreateSceneRow } from '../create-scenes';
import { canTick, isTickedAtFirst, runOutlook, tickedScenes, withTicks } from '../scene-ticks';
import { isStyleOrPaceNew } from '@/lib/version-look';
import { DOC_ID } from './fake-api';
import { PARCEL_V1 } from './parcel-versions';
import { rowOf } from './scene-rows';

const NONE = 'unknown';
const ids = (rows: readonly CreateSceneRow[]) => rows.map(({ sceneId }) => sceneId);

describe('the ticks at first', () => {
  it.each<[SceneState | typeof NONE, boolean, boolean]>([
    ['no-words', false, false],
    ['no-key-frames', true, true],
    ['script-changed', true, true],
    ['needs-review', false, true],
    ['approved', false, true],
    [NONE, false, true],
  ])('%s: ticked %s, can be ticked %s', (state, isTicked, isFree) => {
    const row = rowOf(1, state === NONE ? null : state);
    expect([isTickedAtFirst(row), canTick(row)]).toEqual([isTicked, isFree]);
  });

  it.each(['shape', 'layout'] as const)('ticks a scene with key frames and another %s', (kind) => {
    expect(isTickedAtFirst(rowOf(1, 'script-changed', { frames: ['p1'], approved: 1, changes: [kind] }))).toBe(true);
  });

  it('ticks every scene with words without a storyboard', () => {
    expect(ids(tickedScenes([rowOf(1, 'no-key-frames'), rowOf(2, 'no-words'), rowOf(3, 'no-key-frames')], null, null))).toEqual(['scene-1', 'scene-3']);
  });
});

describe('the choice of the author', () => {
  const ROWS = [rowOf(1, 'approved'), rowOf(2, 'script-changed'), rowOf(3, 'no-key-frames')];

  it('ticks and unticks, in the order of the script', () => {
    const choice = withTicks(withTicks(null, 'v1', { 'scene-3': false }), 'v1', { 'scene-1': true });
    expect(ids(tickedScenes(ROWS, 'v1', choice))).toEqual(['scene-1', 'scene-2']);
  });

  it('does not count on another storyboard, and starts anew there', () => {
    const choice = withTicks(null, 'v1', { 'scene-1': true, 'scene-2': false });
    expect(ids(tickedScenes(ROWS, 'v2', choice))).toEqual(['scene-2', 'scene-3']);
    expect(withTicks(choice, 'v2', { 'scene-3': false })).toEqual({ baseId: 'v2', ticks: { 'scene-3': false } });
  });

  it('ticks a scene that was added after it', () => {
    const choice = withTicks(null, 'v1', { 'scene-1': false, 'scene-2': false, 'scene-3': false });
    expect(ids(tickedScenes([...ROWS, rowOf(4, 'no-key-frames')], 'v1', choice))).toEqual(['scene-4']);
  });

  it('ticks every scene with words when one changed since an animated draft, none when nothing did', () => {
    const rows = [rowOf(1, 'approved'), rowOf(2, 'script-changed'), rowOf(3, 'no-words')];
    expect(ids(tickedScenes(rows, 'v1', null, true))).toEqual(['scene-1', 'scene-2']);
    expect(ids(tickedScenes(rows, 'v1', withTicks(null, 'v1', { 'scene-1': false }), true))).toEqual(['scene-2']);
    expect(tickedScenes([rowOf(1, 'approved'), rowOf(2, 'needs-review')], 'v1', null, true)).toEqual([]);
  });

  it('leaves out a ticked scene that lost its words', () => {
    expect(tickedScenes([rowOf(1, 'no-words')], 'v1', withTicks(null, 'v1', { 'scene-1': true }))).toEqual([]);
  });
});

describe('runOutlook', () => {
  const made = (over: Partial<SceneStatus> = {}) => ({ frames: ['p1', 'p2'], segments: 2, ...over });

  it('counts what is kept, also with changed words and without words', () => {
    const rows = [rowOf(1, 'approved', made({ approved: 2 })), rowOf(2, 'script-changed', made({ changes: ['words'] })), rowOf(3, 'no-words', made({ segments: 0 })), rowOf(4, 'no-words'), rowOf(5, 'no-key-frames', { segments: 3 })];
    expect(runOutlook(rows, rows.slice(4), 1)).toEqual({ sceneIds: ['scene-5'], segments: 3, shape: null, draft: null, notMade: [], kept: 3, keptOld: [2, 3], keptLayout: [], approved: [], noted: [], removed: 1 });
  });

  it('keeps nothing when everything is ticked, and names the approved and the noted ones', () => {
    const rows = [rowOf(1, 'approved', made({ approved: 2, notes: 1 })), rowOf(2, 'needs-review', made({ approved: 1 })), rowOf(3, 'needs-review', made({ notes: 2 }))];
    expect(runOutlook(rows, rows, 0)).toEqual({ sceneIds: ['scene-1', 'scene-2', 'scene-3'], segments: 6, shape: null, draft: null, notMade: [], kept: 0, keptOld: [], keptLayout: [], approved: [1, 2], noted: [1, 3], removed: 0 });
  });

  it('tells kept scenes with an old layout from those with old words; one can be both', () => {
    const changed = (n: number, changes: SceneStatus['changes']) => rowOf(n, 'script-changed', made({ changes }));
    const rows = [changed(1, ['layout']), changed(2, ['shows']), changed(3, ['words', 'layout']), rowOf(4, 'no-key-frames')];
    expect(runOutlook(rows, rows.slice(3), 0)).toMatchObject({ kept: 3, keptOld: [2, 3], keptLayout: [1, 3] });
  });

  it('keeps nothing in another shape, and names the scenes with words that are not ticked', () => {
    const shape = { from: '16:9', to: '9:16' } as const;
    const rows = [1, 2, 3].map((n) => rowOf(n, 'script-changed', made({ changes: ['shape', 'words'] })));
    const all = [...rows, rowOf(4, 'no-words', made()), rowOf(5, 'no-key-frames')];
    expect(runOutlook(all, rows.slice(0, 1), 0, shape)).toMatchObject({ sceneIds: ['scene-1'], shape, notMade: [2, 3, 5], kept: 0, keptOld: [], keptLayout: [] });
  });

  it('keeps nothing of an animated draft, and names the scenes with words that are not ticked', () => {
    const draft = { id: 'v2', keepsInstead: 'v1' };
    const rows = [rowOf(1, 'approved', made({ approved: 2 })), rowOf(2, 'script-changed', made({ changes: ['words'] })), rowOf(3, 'no-words', made())];
    expect(runOutlook(rows, rows.slice(1, 2), 0, null, draft)).toMatchObject({ sceneIds: ['scene-2'], draft, notMade: [1], kept: 0, keptOld: [] });
    expect(runOutlook(rows, rows.slice(0, 2), 0, null, draft).notMade).toEqual([]);
  });

  it('knows nothing of scenes whose state is not known', () => {
    const rows = [rowOf(1, null), rowOf(2, null)];
    expect(runOutlook(rows, rows.slice(0, 1), 0)).toMatchObject({ sceneIds: ['scene-1'], kept: 0, keptOld: [] });
  });
});

describe('isStyleOrPaceNew', () => {
  const SETTINGS: StoryboardSettings = newStoryboard(DOC_ID, 'Q3', new Date('2026-12-01T10:00:00.000Z')).settings;
  const madeWith = ({ style, pace }: StoryboardSettings): StoryboardVersion => {
    const param = (name: string, { presetId, text }: { presetId: string; text?: string }) => ({ name, preset: presetId, ...(text === undefined ? {} : { text }) });
    return { ...PARCEL_V1, input: { ...PARCEL_V1.input, guide: { core: 'core.md', version: 'abc', params: [param('style', style), param('pace', pace)], notes: [] } } };
  };
  const OWN: StoryboardSettings = { ...SETTINGS, style: { ...SETTINGS.style, text: 'Our own words.' } };

  it('is false for the same presets and own text', () => {
    expect(isStyleOrPaceNew(SETTINGS, madeWith(SETTINGS))).toBe(false);
    expect(isStyleOrPaceNew(OWN, madeWith(OWN))).toBe(false);
  });

  it('is true for another preset, another own text, and an own text taken back', () => {
    expect(isStyleOrPaceNew({ ...SETTINGS, style: { presetId: 'explainer' } }, madeWith(SETTINGS))).toBe(true);
    expect(isStyleOrPaceNew({ ...SETTINGS, pace: { presetId: 'calm' } }, madeWith(SETTINGS))).toBe(true);
    expect(isStyleOrPaceNew({ ...OWN, style: { ...OWN.style, text: 'Other words.' } }, madeWith(OWN))).toBe(true);
    expect(isStyleOrPaceNew(SETTINGS, madeWith(OWN))).toBe(true);
  });

  it('is false without a guide record', () => {
    expect(isStyleOrPaceNew({ ...SETTINGS, style: { presetId: 'explainer' } }, PARCEL_V1)).toBe(false);
  });
});
