import type { Staging } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { layoutIdOf, layoutOptions, shareChoices } from '../layout-options';

const NONE: Staging = { kind: 'content' };
const stagingOf = (options: ReturnType<typeof layoutOptions>, id: string) => options.find((option) => option.id === id)?.staging;

describe('the layouts to choose from', () => {
  it('have an order per shape, and Speaker only last where it is offered', () => {
    expect(layoutOptions('16:9', NONE).map(({ title }) => title)).toEqual(['No speaker', 'Speaker left', 'Speaker right', 'Speaker in the left corner', 'Speaker in the right corner']);
    expect(layoutOptions('9:16', NONE).map(({ title }) => title)).toEqual(['No speaker', 'Speaker below', 'Speaker above', 'Speaker in the left corner', 'Speaker in the right corner']);
    expect(layoutOptions('9:16', NONE, { hasSpeakerOnly: true }).at(-1)).toEqual({ id: 'only', title: 'Speaker only', staging: { kind: 'speaker' } });
  });

  it('hold the current layout itself, and keep its share on the other side only', () => {
    const current: Staging = { kind: 'beside', side: 'left', share: 70 };
    const options = layoutOptions('16:9', current);
    expect(stagingOf(options, 'left')).toBe(current);
    expect(stagingOf(options, 'right')).toEqual({ kind: 'beside', side: 'right', share: 70 });
    expect(stagingOf(options, 'corner-left')).toEqual({ kind: 'over', corner: 'bottom-left' });
    expect(stagingOf(layoutOptions('9:16', { kind: 'stacked', speaker: 'top', share: 60 }), 'below')).toEqual({ kind: 'stacked', speaker: 'bottom', share: 60 });
  });

  it('can take the share from another layout than the current one', () => {
    const options = layoutOptions('16:9', { kind: 'speaker' }, { hasSpeakerOnly: true, shareOf: { kind: 'beside', side: 'left', share: 70 } });
    expect(stagingOf(options, 'right')).toEqual({ kind: 'beside', side: 'right', share: 70 });
  });

  it('have the id of their layout', () => {
    for (const shape of ['16:9', '9:16'] as const) {
      for (const { id, staging } of layoutOptions(shape, NONE, { hasSpeakerOnly: true })) expect(layoutIdOf(staging)).toBe(id);
    }
  });

  it('offer two shares where the picture is shared; the default one is not written', () => {
    expect(shareChoices({ kind: 'beside', side: 'right', share: 70 })).toEqual([
      { share: 60, staging: { kind: 'beside', side: 'right' } },
      { share: 70, staging: { kind: 'beside', side: 'right', share: 70 } },
    ]);
    expect(shareChoices({ kind: 'stacked', speaker: 'top' }).map(({ share }) => share)).toEqual([50, 60]);
    for (const staging of [NONE, { kind: 'speaker' }, { kind: 'over', corner: 'bottom-left' }] satisfies Staging[]) expect(shareChoices(staging)).toEqual([]);
  });
});
