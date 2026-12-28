import { describe, expect, it } from 'vitest';
import { DEFAULT_STORYBOARD_SETTINGS, type StoryboardSettings } from '@/lib/storyboard-doc';
import { withBrief, type BriefChange } from '../brief-change';

const settings: StoryboardSettings = {
  goal: { audience: 'Leads', takeaway: 'Answer fast', purpose: 'Decide' },
  style: { presetId: 'business', text: 'Only circles.' },
  pace: { presetId: 'calm', text: 'Very slow.' },
  themeId: 'ocean',
  font: 'lora',
  model: { provider: 'anthropic', model: 'some-model' },
  format: { shape: '16:9', staging: { kind: 'beside', side: 'left', share: 70 } },
};

describe('withBrief', () => {
  it.each<[BriefChange, Partial<StoryboardSettings>]>([
    [{}, {}],
    [{ goal: { audience: 'Teams' } }, { goal: { ...settings.goal, audience: 'Teams' } }],
    [{ goal: { takeaway: '' } }, { goal: { ...settings.goal, takeaway: '' } }],
    [{ style: { text: 'Only squares.' } }, { style: { presetId: 'business', text: 'Only squares.' } }],
    [{ style: { presetId: 'business' } }, {}],
    [{ style: { presetId: 'editorial' } }, { style: { presetId: 'editorial' } }],
    [{ style: { presetId: 'editorial', text: 'Serif.' } }, { style: { presetId: 'editorial', text: 'Serif.' } }],
    [{ style: { text: null } }, { style: { presetId: 'business' } }],
    [{ pace: { presetId: 'lively' } }, { pace: { presetId: 'lively' } }],
    [{ colours: 'model' }, { themeId: 'model' }],
    [{ font: 'inter' }, { font: 'inter' }],
    [{ format: { shape: '9:16' } }, { format: { shape: '9:16', staging: settings.format.staging } }],
    [{ format: { layout: { kind: 'over', corner: 'bottom-left' } } }, { format: { shape: '16:9', staging: { kind: 'over', corner: 'bottom-left' } } }],
  ])('changes only what %j gives', (change, changed) => {
    const before = structuredClone(settings);
    expect(withBrief(settings, change)).toStrictEqual({ ...before, ...changed });
    expect(settings).toStrictEqual(before);
  });

  it('adds no text to a choice without one', () => {
    expect(withBrief(DEFAULT_STORYBOARD_SETTINGS, {})).toStrictEqual(DEFAULT_STORYBOARD_SETTINGS);
  });
});
