import type { ColourTone, Element, ElementState } from '@visual-flow/story-core';
import { at, words } from './shapes';
import type { SampleSource } from './types';

interface Bar {
  id: string;
  label: string;
  count: number;
  tone: ColourTone;
}

/** One bar has a colour: `data-story.md` lights one value per picture. */
const BARS: readonly Bar[] = [
  { id: 'done', label: 'Done', count: 5, tone: 'positive' },
  { id: 'doing', label: 'In progress', count: 1, tone: 'neutral' },
  { id: 'open', label: 'Not started', count: 2, tone: 'neutral' },
];
const BAR_LEFT = 950;
const FIRST_ROW = 220;
const ROW_STEP = 225;
/** All bars on one scale: 5 items are 860 wide. */
const ITEM_WIDTH = 172;

const barElements = ({ id, label, count, tone }: Bar): Element[] => [
  words(`${id}-label`, label, 'caption'),
  words(`${id}-count`, String(count), 'title', { align: 'right' }),
  { id: `${id}-bar`, tone, content: { kind: 'shape', shape: 'rect' }, look: { corners: 12, shadow: 'none' } },
];

function barStates({ id, count }: Bar, index: number): [string, ElementState][] {
  const y = FIRST_ROW + index * ROW_STEP;
  return [
    [`${id}-label`, at(BAR_LEFT, y, 600, 90)],
    [`${id}-count`, at(1610, y, 200, 90)],
    [`${id}-bar`, at(BAR_LEFT, y + 95, count * ITEM_WIDTH, 70)],
  ];
}

/** *Data story*: one large figure beside three bars on one scale. */
export const DATA_STORY_SAMPLE: SampleSource = {
  id: 'style-data',
  title: 'October items done',
  elements: [words('figure', '5/8', 'title'), words('caption', 'October items done', 'caption'), ...BARS.flatMap(barElements)],
  states: {
    figure: at(110, 210, 720, 560),
    caption: at(110, 790, 720, 100),
    ...Object.fromEntries(BARS.flatMap(barStates)),
  },
};
