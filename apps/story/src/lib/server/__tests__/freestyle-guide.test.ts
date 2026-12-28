import { describe, expect, it } from 'vitest';
import type { StoryLayout } from '@/lib/story-format';
import { loadKeyFramesGuide } from '../key-frames-guide';
import { DEFAULT_GUIDE_SETTINGS, type GuideSettings } from '../mixed-guide';
import { checkStoryboardAnswer } from '../storyboard-run';
import { loadV3Guide } from '../v3-guide';

const freestyle: GuideSettings = { ...DEFAULT_GUIDE_SETTINGS, style: 'freestyle' };
const LOADERS = { 'key-frames': loadKeyFramesGuide, animated: loadV3Guide } as const;
const MODES = ['key-frames', 'animated'] as const;
const SPEAKER: StoryLayout = { shape: '16:9', scenes: [{ first: 1, last: 3, staging: { kind: 'beside', side: 'left' } }] };
const SEGMENTS = ['Every order starts on a shelf in our warehouse.', 'Within an hour, the parcel is on the road.', 'And ninety-eight of a hundred are at the door the next day.'];

describe.each(MODES)('the Freestyle guide of %s', (mode) => {
  const load = LOADERS[mode];

  it('puts free pictures and the camera first and leaves areas as a tool', async () => {
    const guide = await load(freestyle);
    expect(guide).toContain('Think of one world and a camera, not of slides.');
    expect(guide).toContain('Areas are a tool, not the way to start.');
    expect(guide).toContain('No cartoon-like drawings');
    expect(guide).not.toContain('Put the title in a `header`');
    expect(guide).not.toMatch(/\{\{(?!title|icon|tone|name|number|points)/);
  });

  it('keeps what the engine can do, such as the area templates and drawings', async () => {
    const guide = await load(freestyle);
    for (const words of ['**Area templates.**', '### Drawings', '## Pictures without areas', '## Checks']) expect(guide).toContain(words);
  });

  it('gives a story beside a speaker the advice for free pictures only', async () => {
    const guide = await load(freestyle, SPEAKER);
    expect(guide).toContain('### Free pictures of this size');
    expect(guide).not.toContain('### Beside a speaker');
    expect(await load(DEFAULT_GUIDE_SETTINGS, SPEAKER)).toContain('### Beside a speaker');
  });

  it('leaves the guide of every other style alone', async () => {
    expect(await load(DEFAULT_GUIDE_SETTINGS)).not.toContain('not of slides');
  });

  it('has a worked example that passes the checks, with a camera and no areas', async () => {
    const example = /## A worked example[\s\S]*?```json\n([\s\S]*?)```/.exec(await load(freestyle))?.[1] ?? '';
    expect(example).toContain('"camera"');
    expect(example).not.toContain('"areas"');
    const { value, faults } = checkStoryboardAnswer({ mode, segments: SEGMENTS, scenes: [], guide: freestyle, font: 'inter', theme: null }, example);
    expect(faults).toEqual([]);
    expect(value).not.toBeNull();
  });
});
