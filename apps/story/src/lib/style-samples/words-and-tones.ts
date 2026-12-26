import type { ColourTone, Element, ElementState } from '@visual-flow/story-core';
import { at, label, lettersAt, words } from './shapes';
import type { SampleSource } from './types';

const TONE_WORDS: readonly (readonly [string, ColourTone])[] = [
  ['Main', 'primary'],
  ['Highlight', 'accent'],
  ['Good', 'positive'],
  ['Watch', 'warning'],
  ['Problem', 'negative'],
];

const row = (index: number): number => Math.floor(index / 2);
const column = (index: number): number => index % 2;

/** The same heading and text, once on the stage and once on the card. */
const heading = (id: string, where: string, tone?: 'dark'): Element[] => {
  const ink = tone ? { tone } : {};
  return [words(`${id}-where`, where, 'caption', ink), words(`${id}-title`, 'The big point comes first', 'title', { lines: 2, ...ink }), words(`${id}-text`, 'Text adds the detail.', 'caption', ink)];
};
const headingStates = (id: string, x: number): Record<string, ElementState> => ({
  [`${id}-where`]: lettersAt(42, x, 110, 700),
  [`${id}-title`]: lettersAt(94, x, 200, 740, 2),
  [`${id}-text`]: lettersAt(50, x, 495, 740),
});

/** *Colours*, first picture: how words look on the stage and on a card, and the five tones that mean something. */
export const WORDS_AND_TONES_SAMPLE: SampleSource = {
  id: 'colours-words',
  title: 'Words and colours',
  elements: [
    { id: 'card', content: { kind: 'plate' }, look: { corners: 36, shadow: 'soft' } },
    ...heading('stage', 'On the background'),
    ...TONE_WORDS.map(([text, tone]) => words(`word-${tone}`, text, 'title', { colour: tone })),
    ...heading('card', 'On a card', 'dark'),
    ...TONE_WORDS.map(([text, tone]) => label(`label-${tone}`, text, tone)),
  ],
  states: {
    card: at(980, 60, 880, 960),
    ...headingStates('stage', 110),
    ...headingStates('card', 1050),
    ...Object.fromEntries(TONE_WORDS.map(([, tone], index) => [`word-${tone}`, lettersAt(60, 110 + column(index) * 400, 640 + row(index) * 118, 390)])),
    ...Object.fromEntries(TONE_WORDS.map(([, tone], index) => [`label-${tone}`, at(1050 + column(index) * 380, 645 + row(index) * 118, 350, 96)])),
  },
};
