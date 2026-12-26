import type { ColourTone } from '@visual-flow/story-core';
import { at, circle, drawing, label, lettersAt, line, rect, words } from '../shapes';
import type { SampleSource } from '../types';

interface Step {
  name: string;
  x: number;
  width: number;
  tone: ColourTone;
}

const STEPS: readonly Step[] = [
  { name: 'Design', x: 0, width: 520, tone: 'neutral' },
  { name: 'Build', x: 380, width: 600, tone: 'neutral' },
  { name: 'Test', x: 820, width: 560, tone: 'primary' },
  { name: 'Launch', x: 1180, width: 370, tone: 'primary' },
];
const PLAN = { x: 110, y: 250, width: 1700, height: 750 } as const;
const LANE_HEIGHT = 120;
const laneY = (index: number): number => 60 + index * 170;

/** Spare for *Business presentation*: four steps on lanes, with today and the goal. */
export const LAUNCH_PLAN_SAMPLE: SampleSource = {
  id: 'spare-plan',
  title: 'Ready for 1 March',
  elements: [
    words('title', 'Ready for 1 March', 'title'),
    drawing(
      'lanes',
      [
        ...STEPS.map((_, index) => rect(0, laneY(index), PLAN.width, LANE_HEIGHT, 'tone:neutral', { rx: LANE_HEIGHT / 2, fillOpacity: 0.16 })),
        line('M1100 10 V740', 'tone:neutral', 6, { strokeDasharray: '2 18' }),
        circle(1620, 630, 60, 'tone:accent'),
        line('M1594 632 l18 18 l34 -38', 'tone:light', 12),
      ],
      { width: PLAN.width, height: PLAN.height },
    ),
    ...STEPS.map(({ name, tone }) => label(name.toLowerCase(), name, tone)),
  ],
  states: {
    title: lettersAt(100, 110, 70, 1300),
    lanes: at(PLAN.x, PLAN.y, PLAN.width, PLAN.height),
    ...Object.fromEntries(STEPS.map(({ name, x, width }, index) => [name.toLowerCase(), at(PLAN.x + x, PLAN.y + laneY(index), width, LANE_HEIGHT)])),
  },
};
