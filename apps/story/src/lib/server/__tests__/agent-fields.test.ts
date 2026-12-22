import { describe, expect, it } from 'vitest';
import { guideSettingsField, retryNote } from '../agent-fields';

describe('retryNote', () => {
  it('lists the faults and asks for the whole object', () => {
    expect(retryNote(['Fault one.', 'Fault two.'])).toBe(
      '## Faults of your last answer\n\nFault one.\nFault two.\n\nFix them and answer with the whole corrected JSON object, nothing else.',
    );
  });
});

describe('guideSettingsField', () => {
  it('takes the studio settings and trims them', () => {
    const parsed = guideSettingsField.parse({ style: 'editorial', pace: 'by-content', theme: 'forest', styleText: '  ours  ', goal: { audience: ' Board ', takeaway: '', purpose: '' } });
    expect(parsed).toEqual({ style: 'editorial', pace: 'by-content', theme: 'forest', styleText: 'ours', goal: { audience: 'Board', takeaway: '', purpose: '' } });
  });

  it('takes no guide at all', () => {
    expect(guideSettingsField.parse(undefined)).toBeUndefined();
  });

  it.each([
    ['the model-choice word as a theme', { theme: 'model' }],
    ['an unknown style', { style: 'fancy' }],
    ['a blank own text', { styleText: '   ' }],
    ['an own text over the limit', { paceText: 'x'.repeat(4001) }],
    ['a goal field over the limit', { goal: { audience: 'x'.repeat(301), takeaway: '', purpose: '' } }],
    ['an unknown key', { colour: 'red' }],
    ['an unknown goal key', { goal: { audience: '', takeaway: '', purpose: '', mood: 'x' } }],
  ])('refuses %s', (_name, value) => {
    expect(guideSettingsField.safeParse(value).success).toBe(false);
  });

  it('takes an own text at the limit', () => {
    expect(guideSettingsField.safeParse({ styleText: 'x'.repeat(4000) }).success).toBe(true);
  });
});
