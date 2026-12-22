import type { DrawingNode } from '@visual-flow/story-core';
import { arc, at, drawing, lettersAt, line, path, rect, ring, words } from './shapes';
import type { SampleSource } from './types';

const CORNERS = { rx: 40 } as const;
const REVENUE_CURVE = 'M0 440 C200 430 260 330 420 340 S700 210 800 220 S960 120 1050 90';
const GOAL_SHARE = 0.72;
const BAR_HEIGHTS = [90, 130, 110, 170, 210] as const;
const BAR_FLOOR = 870;

const quietTile = (x: number, y: number, width: number, height: number): DrawingNode => rect(x, y, width, height, 'tone:neutral', { ...CORNERS, fillOpacity: 0.24 });

/** Words in a drawing are light on the tile's own colour in every theme; a `text` would be dark there in light themes. */
const onTile = (text: string, x: number, y: number, fontSize: number, fontWeight: number): DrawingNode => ({ tag: 'text', attrs: { x, y, fontSize, fontWeight, fill: 'tone:light' }, text });

const lastBar = (index: number): boolean => index === BAR_HEIGHTS.length - 1;

const TILES: DrawingNode[] = [
  rect(0, 0, 1050, 560, 'tone:primary', CORNERS),
  path(`${REVENUE_CURVE} V520 q0 40 -40 40 H40 q-40 0 -40 -40 Z`, 'tone:light', { fillOpacity: 0.16 }),
  line(REVENUE_CURVE, 'tone:light', 10, { strokeLinecap: 'butt' }),
  onTile('Revenue in October', 60, 92, 44, 500),
  onTile('€4.2M', 56, 262, 170, 700),
  quietTile(1080, 0, 620, 560),
  line(ring(1390, 250, 150), 'tone:neutral', 44, { strokeOpacity: 0.45, strokeLinecap: 'butt' }),
  line(arc(1390, 250, 150, 0, GOAL_SHARE), 'tone:accent', 44),
  quietTile(0, 590, 510, 320),
  quietTile(540, 590, 510, 320),
  // The edge: on a light stage a white tile has none otherwise.
  rect(1082, 592, 616, 316, 'tone:light', { ...CORNERS, stroke: 'tone:neutral', strokeWidth: 4, strokeOpacity: 0.3 }),
  ...BAR_HEIGHTS.map((height, index) => rect(1140 + index * 104, BAR_FLOOR - height, 72, height, lastBar(index) ? 'tone:primary' : 'tone:neutral', lastBar(index) ? { rx: 12 } : { rx: 12, fillOpacity: 0.45 })),
];

/** *Business presentation*: a dashboard with one leading figure and four quiet tiles. */
export const BUSINESS_SAMPLE: SampleSource = {
  id: 'style-business',
  title: 'October at a glance',
  elements: [
    drawing('tiles', TILES, { width: 1700, height: 910 }),
    words('goal', '72%', 'title', { align: 'center' }),
    words('goal-label', 'of the year goal', 'caption', { align: 'center' }),
    words('customers', '312', 'title'),
    words('customers-label', 'new customers', 'caption'),
    words('rating', '4.8', 'title'),
    words('rating-label', 'rating, out of 5', 'caption'),
  ],
  states: {
    tiles: at(110, 85, 1700, 910),
    goal: lettersAt(84, 1340, 254, 320),
    'goal-label': lettersAt(42, 1230, 535, 540),
    customers: lettersAt(104, 165, 680, 420),
    'customers-label': lettersAt(42, 165, 885, 420),
    rating: lettersAt(104, 705, 680, 420),
    'rating-label': lettersAt(42, 705, 885, 420),
  },
};
