import type { ColourTone, DrawingGradient, DrawingNode } from '@visual-flow/story-core';
import { at, drawing, lettersAt, path, rect, words } from './shapes';
import type { SampleSource } from './types';

interface Share {
  name: string;
  euros: number;
  tone: ColourTone;
}

const SHARES: readonly Share[] = [
  { name: 'Team', euros: 44, tone: 'primary' },
  { name: 'Product', euros: 24, tone: 'accent' },
  { name: 'Growth', euros: 16, tone: 'positive' },
  { name: 'Office', euros: 9, tone: 'warning' },
  { name: 'Fees', euros: 7, tone: 'negative' },
];

const FLOW = { x: 110, y: 250, width: 1140, height: 700 } as const;
/** The bar all bands start from. */
const BAR = { width: 44, top: 20, height: 660 } as const;
const BAND_END = 1080;
/** Height of one euro at the start, and at the end, where the bands stand apart. */
const START_UNIT = BAR.height / 100;
const END_UNIT = START_UNIT * 0.7;
const GAP = (FLOW.height - 100 * END_UNIT) / (SHARES.length - 1);

const bandGradient = ({ tone }: Share): DrawingGradient => ({
  id: `band-${tone}`,
  kind: 'linear',
  x1: 0,
  y1: 0,
  x2: 1,
  y2: 0,
  stops: [
    { offset: 0, color: 'tone:neutral', opacity: 0.55 },
    { offset: 0.55, color: `tone:${tone}`, opacity: 0.75 },
    { offset: 1, color: `tone:${tone}`, opacity: 1 },
  ],
});

/** Where the bands before this one end: euros and gaps. */
function bandOf(index: number) {
  const before = SHARES.slice(0, index).reduce((sum, { euros }) => sum + euros, 0);
  const { euros } = SHARES[index]!;
  return { start: BAR.top + before * START_UNIT, startHeight: euros * START_UNIT, end: before * END_UNIT + index * GAP, endHeight: euros * END_UNIT };
}

const px = (value: number): string => value.toFixed(1);

function band({ tone }: Share, index: number): DrawingNode {
  const { start, startHeight, end, endHeight } = bandOf(index);
  const middle = BAND_END / 2;
  const top = `M${BAR.width} ${px(start)} C${middle} ${px(start)} ${middle} ${px(end)} ${BAND_END} ${px(end)}`;
  const bottom = `V${px(end + endHeight)} C${middle} ${px(end + endHeight)} ${middle} ${px(start + startHeight)} ${BAR.width} ${px(start + startHeight)} Z`;
  return path(`${top} ${bottom}`, `url(#band-${tone})`);
}

/** The larger the share, the larger its number. */
const numberSize = (index: number): number => Math.max(48, Math.min(96, bandOf(index).endHeight * 0.6));

function labelStates({ tone }: Share, index: number) {
  const { end, endHeight } = bandOf(index);
  const middle = FLOW.y + end + endHeight / 2;
  const centred = (size: number, x: number, width: number) => {
    const box = lettersAt(size, x, 0, width);
    return { ...box, y: Math.round(middle - box.height / 2) };
  };
  return [
    [`name-${tone}`, centred(44, 1330, 260)],
    [`number-${tone}`, centred(numberSize(index), 1600, 210)],
  ] as const;
}

/** *Colours*, second picture: all six tones at work on the stage. */
export const MONEY_FLOW_SAMPLE: SampleSource = {
  id: 'colours-flow',
  title: 'Where 100 euros go',
  elements: [
    words('title', 'Where 100 euros go', 'title'),
    drawing('flow', [...SHARES.map(band), rect(0, BAR.top, BAR.width, BAR.height, 'tone:neutral', { rx: 10 })], { width: FLOW.width, height: FLOW.height, gradients: SHARES.map(bandGradient) }),
    ...SHARES.flatMap(({ name, euros, tone }) => [words(`name-${tone}`, name, 'caption', { isBold: true }), words(`number-${tone}`, String(euros), 'title', { align: 'right' })]),
  ],
  states: {
    title: lettersAt(84, 110, 60, 1300),
    flow: at(FLOW.x, FLOW.y, FLOW.width, FLOW.height),
    ...Object.fromEntries(SHARES.flatMap(labelStates)),
  },
};
