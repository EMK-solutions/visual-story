import type { DrawingNode } from '@visual-flow/story-core';
import { at, drawing, line, rect, words } from './shapes';
import type { SampleSource } from './types';

const COLUMNS = 12;
const ROWS = 7;
const CELL = 160;
const TILE = 136;
/** The tile the camera goes to. */
const LIT = { column: 7, row: 3 } as const;
/** No tiles behind the title. */
const TITLE_ROOM = { columns: 5, rows: 3 } as const;

/** A wall of photos that fades with the distance from the one that is looked for. */
const WALL: DrawingNode[] = Array.from({ length: COLUMNS * ROWS }, (_, index) => ({ column: index % COLUMNS, row: Math.floor(index / COLUMNS) }))
  .filter(({ column, row }) => column >= TITLE_ROOM.columns || row >= TITLE_ROOM.rows)
  .map(({ column, row }) => {
    const distance = Math.hypot(column - LIT.column, (row - LIT.row) * 1.2);
    const tone = (column * 5 + row * 3) % 4 === 0 ? 'tone:accent' : 'tone:primary';
    return rect(column * CELL + 12, row * CELL - 8, TILE, TILE, tone, { rx: 16, fillOpacity: Number(Math.max(0.08, 0.62 - distance * 0.09).toFixed(2)) });
  });

/** The photo itself, grown out of the wall: hills under a sun. */
const PHOTO: DrawingNode[] = [
  rect(0, 0, 640, 480, 'tone:light', { rx: 32 }),
  rect(28, 28, 584, 424, 'tone:primary', { rx: 18, fillOpacity: 0.35 }),
  { tag: 'circle', attrs: { cx: 460, cy: 150, r: 52, fill: 'tone:warning' } },
  { tag: 'path', attrs: { d: 'M28 360 L220 190 L380 340 L470 270 L612 390 V434 q0 18 -18 18 H46 q-18 0 -18 -18 Z', fill: 'tone:primary' } },
];

/** *Freestyle*: the camera goes into a wall of photos, to one of them. */
export const FREESTYLE_SAMPLE: SampleSource = {
  id: 'style-freestyle',
  title: 'One photo in thousands',
  elements: [
    drawing('wall', WALL),
    drawing('way', [line('M150 900 C420 980 560 700 800 640', 'tone:accent', 14, { strokeDasharray: '2 34' })]),
    drawing('photo', PHOTO, { width: 640, height: 480 }),
    words('title', 'One\u00a0photo in\u00a0thousands', 'title', { lines: 2, isBold: true }),
  ],
  states: {
    wall: at(0, 0, 1920, 1080),
    way: at(0, 0, 1920, 1080),
    photo: at(860, 270, 800, 600),
    title: at(110, 120, 680, 290),
  },
};
