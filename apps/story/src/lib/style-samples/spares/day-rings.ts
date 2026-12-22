import type { ColourTone } from '@visual-flow/story-core';
import { arc, at, drawing, lettersAt, line, ring, words } from '../shapes';
import type { SampleSource } from '../types';

const HOURS: readonly (readonly [string, number, ColourTone])[] = [
  ['Sleep', 8, 'primary'],
  ['Work', 7, 'accent'],
  ['Family', 4, 'positive'],
  ['Chores', 3, 'warning'],
  ['Travel', 2, 'negative'],
];
const SIZE = 860;
const CENTRE = SIZE / 2;
/** A whole ring is half a day, so that the arcs are long enough to compare. */
const RING_HOURS = 12;
const ROW_STEP = 132;
const radius = (index: number): number => 400 - index * 66;

/** Spare for *Colours*: rings of one day. */
export const DAY_RINGS_SAMPLE: SampleSource = {
  id: 'spare-rings',
  title: 'Where a day goes',
  elements: [
    words('title', 'Where a day goes', 'title'),
    drawing(
      'rings',
      HOURS.flatMap(([, hours, tone], index) => [
        line(ring(CENTRE, CENTRE, radius(index)), 'tone:neutral', 40, { strokeOpacity: 0.22, strokeLinecap: 'butt' }),
        line(arc(CENTRE, CENTRE, radius(index), 0, hours / RING_HOURS), `tone:${tone}`, 40),
      ]),
      { width: SIZE, height: SIZE },
    ),
    ...HOURS.flatMap(([name, hours, tone]) => [words(`hours-${tone}`, `${hours} h`, 'title', { colour: tone }), words(`name-${tone}`, name, 'caption')]),
  ],
  states: {
    title: lettersAt(84, 110, 90, 830),
    rings: at(960, 110, SIZE, SIZE),
    ...Object.fromEntries(
      HOURS.flatMap(([, , tone], index) => [
        [`hours-${tone}`, lettersAt(70, 110, 300 + index * ROW_STEP, 210)],
        [`name-${tone}`, lettersAt(50, 330, 319 + index * ROW_STEP, 420)],
      ]),
    ),
  },
};
