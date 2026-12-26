import { describe, expect, it } from 'vitest';
import { flatParts, selectionKey, siblingPart, type Selection, type SelectionTarget } from '../selection';
import { areaRef, elementRef, stepsParts } from './steps-parts';

const PARTS = stepsParts('k2');

describe('flatParts', () => {
  it('lists every part with its own parts after it', () => {
    const ids = flatParts(PARTS).map(({ id }) => id);
    expect(ids.slice(0, 8)).toEqual(['header', 'heading', 'main', 'pen', 'rail', 'brief', 'brief--number', 'brief--label']);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('siblingPart', () => {
  it.each([
    ['areas', areaRef('main'), 'header', 'rail'],
    ['cards in an area', elementRef('call'), 'brief', 'offer'],
  ])('finds the %s beside one', (_, ref, before, after) => {
    expect(siblingPart(PARTS, ref, -1)?.id).toBe(before);
    expect(siblingPart(PARTS, ref, 1)?.id).toBe(after);
  });

  it('goes through the texts of a card and stops at both ends', () => {
    expect(siblingPart(PARTS, elementRef('brief--number'), 1)?.id).toBe('brief--label');
    expect(siblingPart(PARTS, elementRef('brief--number'), -1)).toBeNull();
    expect(siblingPart(PARTS, elementRef('brief--label'), 1)).toBeNull();
    expect(siblingPart(PARTS, areaRef('header'), -1)).toBeNull();
    expect(siblingPart(PARTS, areaRef(PARTS.at(-1)?.id ?? ''), 1)).toBeNull();
  });

  it('knows no neighbour of an unknown part', () => {
    expect(siblingPart(PARTS, elementRef('gone'), 1)).toBeNull();
    expect(siblingPart(PARTS, elementRef('gone'), -1)).toBeNull();
  });
});

describe('selectionKey', () => {
  const key = (target: SelectionTarget, more: Partial<Selection> = {}) => selectionKey({ frameId: 'k2', sceneId: 'steps', target, isChosen: true, ...more });

  it('differs by frame, kind and part', () => {
    const keys = [
      key({ kind: 'frame' }),
      key({ kind: 'frame' }, { frameId: 'k3' }),
      key({ kind: 'scene' }),
      key({ kind: 'story' }),
      key({ kind: 'part', part: areaRef('main') }),
      key({ kind: 'part', part: elementRef('main') }),
      key({ kind: 'part', part: elementRef('pen') }),
    ];
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('does not say whether the author chose it', () => {
    expect(key({ kind: 'frame' }, { isChosen: false })).toBe(key({ kind: 'frame' }));
  });
});
