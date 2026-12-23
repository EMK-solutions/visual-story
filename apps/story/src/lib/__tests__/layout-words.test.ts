import type { Staging } from '@visual-flow/story-core';
import { expect, it } from 'vitest';
import { formatWords, layoutSentence, layoutWords, speakerTitle, speakerWords } from '../layout-words';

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

it.each<[string, string, Staging]>([
  ['no speaker', 'The animation has the whole picture.', { kind: 'content' }],
  ['speaker only', 'The speaker fills the picture. Nothing is drawn.', { kind: 'speaker' }],
  ['speaker left', 'The speaker is on the left. The animation has 60% of the width.', { kind: 'beside', side: 'left' }],
  ['speaker right', 'The speaker is on the right. The animation has 70% of the width.', { kind: 'beside', side: 'right', share: 70 }],
  ['speaker above', 'The speaker is above. The animation has 60% of the height.', { kind: 'stacked', speaker: 'top', share: 60 }],
  ['speaker below', 'The speaker is below. The animation has 50% of the height.', { kind: 'stacked', speaker: 'bottom' }],
  ['speaker in the left corner', 'The animation has the whole picture. The speaker stands over it in the left corner.', { kind: 'over', corner: 'bottom-left' }],
  ['speaker in the right corner', 'The animation has the whole picture. The speaker stands over it in the right corner.', { kind: 'over', corner: 'bottom-right' }],
])('says "%s" for the author, with its sentence', (words, sentence, staging) => {
  expect(speakerWords(staging)).toBe(words);
  expect(speakerTitle(staging)).toBe(words.replace(/^./, (letter) => letter.toUpperCase()));
  expect(layoutSentence(staging)).toBe(sentence);
});

it('says the shape, and the usual layout as it is used in that shape', () => {
  expect(formatWords({ shape: '16:9', staging: { kind: 'content' } })).toBe('16:9');
  expect(formatWords({ shape: '16:9', staging: { kind: 'beside', side: 'left' } })).toBe('16:9, speaker left');
  expect(formatWords({ shape: '9:16', staging: { kind: 'beside', side: 'left' } })).toBe('9:16, speaker below');
});
