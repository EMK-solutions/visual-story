import type { DrawingGradient } from '@visual-flow/story-core';
import { at, drawing, fade, lettersAt, line, path, words } from '../shapes';
import type { SampleSource } from '../types';

const CURVE = 'M0 640 C260 620 330 520 560 520 S900 400 1120 380 S1500 200 1920 60';
const AREA: DrawingGradient = fade('area', 'primary', 0.55, 0, 'down');
const FACTS = [
  ['customers', 'New customers', '1,240'],
  ['orders', 'Repeat orders', '64%'],
  ['returns', 'Returns', '2%'],
] as const;
const ROW_STEP = 112;

/** Spare for *Business presentation*: one large figure over a curve, and a small card of facts. */
export const BIG_NUMBER_SAMPLE: SampleSource = {
  id: 'spare-number',
  title: 'Sales this quarter',
  elements: [
    drawing('curve', [path(`${CURVE} V760 H0 Z`, 'url(#area)'), line(CURVE, 'tone:primary', 14, { strokeLinecap: 'butt' })], { height: 760, gradients: [AREA] }),
    words('kicker', 'Sales this quarter', 'caption'),
    words('figure', '+18%', 'title'),
    { id: 'card', content: { kind: 'plate' }, look: { corners: 36, shadow: 'strong' } },
    ...FACTS.flatMap(([id, name, value]) => [words(`${id}-name`, name, 'caption', { tone: 'dark' }), words(`${id}-value`, value, 'title', { tone: 'dark', align: 'right' })]),
  ],
  states: {
    curve: at(0, 320, 1920, 760),
    kicker: lettersAt(46, 110, 85, 900),
    figure: lettersAt(280, 100, 180, 1000),
    card: at(1130, 600, 680, 390),
    ...Object.fromEntries(
      FACTS.flatMap(([id], index) => [
        [`${id}-name`, lettersAt(42, 1185, 634 + index * ROW_STEP, 340)],
        [`${id}-value`, lettersAt(52, 1540, 624 + index * ROW_STEP, 215)],
      ]),
    ),
  },
};
