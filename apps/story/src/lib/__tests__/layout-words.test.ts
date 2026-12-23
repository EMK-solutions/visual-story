import type { Staging } from '@visual-flow/story-core';
import { expect, it } from 'vitest';
import { layoutWords } from '../layout-words';

it.each<[string, Staging]>([
  ['Content only', { kind: 'content' }],
  ['Speaker only', { kind: 'speaker' }],
  ['Speaker left, animation 60%', { kind: 'beside', side: 'left' }],
  ['Speaker right, animation 70%', { kind: 'beside', side: 'right', share: 70 }],
  ['Speaker below, animation 50%', { kind: 'stacked', speaker: 'bottom' }],
  ['Speaker above, animation 60%', { kind: 'stacked', speaker: 'top', share: 60 }],
  ['Speaker in the bottom left corner', { kind: 'over', corner: 'bottom-left' }],
  ['Speaker in the bottom right corner', { kind: 'over', corner: 'bottom-right' }],
])('says %s', (words, staging) => {
  expect(layoutWords(staging)).toBe(words);
});
