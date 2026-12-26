import type { DrawingNode } from '@visual-flow/story-core';
import { at, circle, drawing, line, path, rect, words } from './shapes';
import type { SampleSource } from './types';

/** The flask cut open on the right: wall, gap and tea. */
const BODY: DrawingNode[] = [
  path('M150 190 H450 q50 40 50 120 V840 q0 50 -50 50 H150 q-50 0 -50 -50 V310 q0 -80 50 -120 Z', 'tone:primary'),
  path('M300 232 H434 q26 32 26 90 V826 q0 26 -26 26 H300 Z', 'tone:stage'),
  path('M300 262 H398 q18 24 18 76 V790 q0 24 -24 24 H300 Z', 'tone:neutral'),
  path('M300 380 H386 V764 q0 14 -14 14 H300 Z', 'tone:warning'),
  path('M300 296 H380 q6 20 6 50 V380 H300 Z', 'tone:light'),
  line('M300 200 V888', 'tone:dark', 6, { strokeOpacity: 0.25 }),
];
const CAP: DrawingNode[] = [
  rect(180, 30, 240, 150, 'tone:accent', { rx: 30 }),
  rect(300, 30, 120, 150, 'tone:dark', { fillOpacity: 0.15, rx: 30 }),
  rect(160, 166, 280, 40, 'tone:neutral', { rx: 20 }),
];
const SHINE = path('M140 330 q10 -60 40 -80 V820 h-20 q-20 0 -20 -20 Z', 'tone:light', { fillOpacity: 0.25 });

const PARTS = [
  { id: 'tea', text: 'Hot tea', x: 342, y: 470, dot: 'tone:light' },
  { id: 'gap', text: 'Empty gap', x: 438, y: 620, dot: 'tone:neutral' },
  { id: 'wall', text: 'Steel wall', x: 480, y: 770, dot: 'tone:light' },
] as const;
const LINE_END = 700;

/** *Explainer*: an everyday thing cut open, with its three parts named. */
export const EXPLAINER_SAMPLE: SampleSource = {
  id: 'style-explainer',
  title: 'Why the tea stays hot',
  elements: [
    // No-break spaces: the line breaks after "tea" in every font.
    words('title', 'Why\u00a0the\u00a0tea stays\u00a0hot', 'title', { lines: 2 }),
    drawing('flask', [...BODY, ...CAP, SHINE, ...PARTS.flatMap(({ x, y, dot }) => [line(`M${x} ${y} H${LINE_END}`, 'tone:neutral', 8), circle(x, y, 15, dot)])], { width: 720, height: 920 }),
    ...PARTS.map(({ id, text }) => words(id, text, 'title')),
  ],
  states: {
    title: at(110, 405, 640, 270),
    flask: at(740, 60, 751, 960),
    tea: at(1490, 495, 400, 110),
    gap: at(1490, 652, 400, 110),
    wall: at(1490, 808, 400, 110),
  },
};
