import { describe, expect, it } from 'vitest';
import { DEFAULT_STORYBOARD_SETTINGS, type StoryboardVersion } from '@/lib/storyboard-doc';
import { STYLE_PRESETS } from '@/lib/guide-presets';
import { keptStyles, sceneMadeIn } from '../kept-style';
import { PARCEL_V1 } from './parcel-versions';
import { rowOf } from './scene-rows';

const [first, second] = STYLE_PRESETS;
if (first === undefined || second === undefined) throw new Error('two styles');
const guide = (style: string) => ({ core: 'c', version: 'g', params: [{ name: 'style', preset: style }], notes: [] });
const made = (id: string, style: string, over: Partial<StoryboardVersion> = {}): StoryboardVersion => ({ ...PARCEL_V1, id, input: { ...PARCEL_V1.input, guide: guide(style) }, ...over });
/** v2 made the warehouse again in the second style and kept the delivery of v1; v3 has only new colours. */
const V1 = made('v1', first.id);
const V2 = made('v2', second.id, { mode: 'scenes', basedOn: 'v1', kept: { scenes: ['delivery'], frames: [], keyVisuals: [] } as unknown as NonNullable<StoryboardVersion['kept']> });
const V3 = made('v3', second.id, { mode: 'look', basedOn: 'v2' });
const ALL = [V1, V2, V3];
const settings = { ...DEFAULT_STORYBOARD_SETTINGS, style: { presetId: second.id } } as typeof DEFAULT_STORYBOARD_SETTINGS;
const row = (number: number, answerSceneId: string) => {
  const one = rowOf(number, 'needs-review');
  return { ...one, status: { ...one.status, made: { answerSceneId } } } as unknown as typeof one;
};

describe('the version a scene was made in', () => {
  it('is found through runs that kept it and through a new look', () => {
    expect(sceneMadeIn(ALL, V3, 'delivery').id).toBe('v1');
    expect(sceneMadeIn(ALL, V3, 'warehouse').id).toBe('v2');
  });

  it('is an update itself, and a version whose base is gone', () => {
    expect(sceneMadeIn(ALL, made('v4', second.id, { mode: 'update', basedOn: 'v1' }), 'delivery').id).toBe('v4');
    expect(sceneMadeIn([V2], V2, 'delivery').id).toBe('v2');
  });
});

describe('keptStyles', () => {
  it('names the scenes that a mixed version kept in the old style, also after a new look', () => {
    expect(keptStyles(settings, ALL, V3, [row(1, 'warehouse'), row(2, 'delivery')])).toEqual([{ number: 2, words: `the style ${first.title}` }]);
  });

  it('says nothing when the style is that of the Brief, or a scene has no key frames', () => {
    expect(keptStyles({ ...settings, style: { presetId: first.id } } as typeof settings, [V1], V1, [row(1, 'warehouse')])).toEqual([]);
    expect(keptStyles(settings, ALL, V1, [rowOf(3, null)])).toEqual([]);
  });
});
