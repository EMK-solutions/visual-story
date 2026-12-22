import type { FreeSegment } from '../free/faults';
import type { UpdateRequest } from '../key-frames/update';
import type { SceneNote } from '../voice/scene-notes';

/**
 * Two storyboard answers (ADR-010) that assemble without faults: `parcel` (pictures with areas, two
 * scenes) and `shops` (free pictures with cameras, one scene). Plain data, as a model would answer;
 * examples for tests, the guide and the studio.
 */

export interface KeyFramesFixture {
  /** The storyboard answer, as `parseAnswer` gives it. */
  answer: Record<string, unknown>;
  /** The script's speech segments, `s1` to `s<n>`. */
  segments: FreeSegment[];
  /** The author's scenes the answer follows. */
  scenes: SceneNote[];
}

const segmentsOf = (texts: readonly string[]): FreeSegment[] => texts.map((text, index) => ({ id: `s${index + 1}`, text }));
const icon = (id: string, name: string, tone?: string): Record<string, unknown> => ({ id, ...(tone ? { tone } : {}), content: { kind: 'icon', icon: `lucide:${name}`, shape: 'circle' } });
const text = (id: string, words: string, style: string): Record<string, unknown> => ({ id, content: { kind: 'text', text: words, style, align: 'center' } });
const beat = (id: string, snapshotId: string, speechSegmentId: string): Record<string, unknown> => ({ id, snapshotId, speechSegmentId });

const HEADER_MAIN = { template: 'header-main' };
const row = (ids: readonly string[]): Record<string, unknown> => ({ main: { arrange: 'row', ids: [...ids] } });

const PARCEL: KeyFramesFixture = {
  segments: segmentsOf([
    'Every order starts in our warehouse.',
    'Within an hour, a parcel leaves the shelf.',
    "It travels to the customer's door.",
    'Ninety-eight of a hundred arrive the next day.',
  ]),
  scenes: [
    { title: 'In the warehouse', description: 'Where an order starts and its parcel is packed.', first: 1, last: 2 },
    { title: 'On the road', description: 'The parcel travels to the customer, nearly always by the next day.', first: 3, last: 4 },
  ],
  answer: {
    title: 'From shelf to door',
    keyVisuals: [
      { id: 'warehouse', name: 'The warehouse', role: 'Where every order starts.', elementId: 'warehouse' },
      { id: 'parcel', name: 'The parcel', role: 'One order on its way to the customer.', elementId: 'parcel' },
    ],
    elements: [
      text('title', 'From shelf to door', 'title'),
      icon('warehouse', 'warehouse', 'primary'),
      icon('parcel', 'package', 'accent'),
      icon('house', 'house', 'primary'),
      { id: 'on-time', tone: 'positive', content: { kind: 'figure', value: 98, suffix: '%', label: 'Arrive the next day' } },
    ],
    snapshots: [
      { id: 'p1', title: 'The warehouse', areas: HEADER_MAIN, contents: { header: { ids: ['title'] }, main: { ids: ['warehouse'] } } },
      {
        id: 'p2',
        title: 'A parcel leaves the shelf',
        areas: HEADER_MAIN,
        contents: row(['warehouse', 'parcel']),
        hint: { moves: ['build'], text: 'The warehouse makes room and the parcel appears beside it.', keeps: ['title', 'warehouse'] },
      },
      {
        id: 'p3',
        title: 'To the door',
        areas: HEADER_MAIN,
        contents: row(['parcel', 'house']),
        hint: { moves: ['move', 'replace'], text: "The parcel goes on while the customer's house takes the warehouse's place.", keeps: ['parcel'] },
      },
      {
        id: 'p4',
        title: 'The next day',
        areas: HEADER_MAIN,
        states: { 'on-time': { counting: true } },
        contents: row(['parcel', 'on-time']),
        hint: { moves: ['move', 'count'], text: 'The parcel steps aside while the share of next-day deliveries counts up to 98%.', keeps: ['parcel'] },
      },
    ],
    scenes: [
      { id: 'warehouse', title: 'In the warehouse', beats: [beat('b1', 'p1', 's1'), beat('b2', 'p2', 's2')] },
      { id: 'delivery', title: 'On the road', beats: [beat('b3', 'p3', 's3'), beat('b4', 'p4', 's4')] },
    ],
  },
};

/** The whole city, and a close view on one shop with its words (centred on y 600): 16:9 windows of the world. */
const CITY = { x: 0, y: 0, width: 1920, height: 1080 };
const closeOn = (centreX: number): Record<string, number> => ({ x: centreX - 480, y: 330, width: 960, height: 540 });
const box = (x: number, y: number, width: number, height: number, opacity = 1): Record<string, number> => ({ x, y, width, height, opacity });

/** The shops' icons, far apart, so that a close view holds one whole and none of the others in part. */
const SHOP_BOXES = { old: box(200, 440, 200, 200), market: box(860, 440, 200, 200), station: box(1520, 440, 200, 200) };
const shopsAt = (opacity: Partial<Record<keyof typeof SHOP_BOXES, number>> = {}): Record<string, Record<string, number>> => ({
  'shop-old': { ...SHOP_BOXES.old, opacity: opacity.old ?? 1 },
  'shop-market': { ...SHOP_BOXES.market, opacity: opacity.market ?? 1 },
  'shop-station': { ...SHOP_BOXES.station, opacity: opacity.station ?? 1 },
});
/** A shop's label and detail under its icon, seen or not. */
const oldTown = (opacity: number): Record<string, Record<string, number>> => ({ 'old-label': box(100, 660, 400, 50, opacity), 'old-detail': box(100, 720, 400, 40, opacity) });
const station = (opacity: number): Record<string, Record<string, number>> => ({ 'station-label': box(1420, 660, 400, 50, opacity), 'station-detail': box(1420, 720, 400, 40, opacity) });

const SHOPS: KeyFramesFixture = {
  segments: segmentsOf(['Our three shops lie across the city.', 'The first opened in the old town.', 'The newest stands by the station.', 'Together they serve the whole city.']),
  scenes: [{ title: 'Our shops', description: 'The three shops on the map of the city, then each up close.', first: 1, last: 4 }],
  answer: {
    title: 'Our shops',
    keyVisuals: [
      { id: 'old-town-shop', name: 'The old town shop', role: 'The first shop, where it all began.', elementId: 'shop-old' },
      { id: 'station-shop', name: 'The station shop', role: 'The newest shop.', elementId: 'shop-station' },
    ],
    elements: [
      icon('shop-old', 'store', 'primary'),
      icon('shop-market', 'store', 'primary'),
      icon('shop-station', 'store', 'accent'),
      text('old-label', 'Old town', 'caption'),
      text('old-detail', 'Opened in 1998', 'caption'),
      text('station-label', 'Station', 'caption'),
      text('station-detail', 'Opened this spring', 'caption'),
    ],
    snapshots: [
      { id: 'p1', title: 'Three shops', camera: CITY, states: { ...shopsAt(), ...oldTown(0), ...station(0) } },
      {
        id: 'p2',
        title: 'The old town',
        camera: closeOn(300),
        states: { ...shopsAt(), ...oldTown(1), ...station(0) },
        hint: { moves: ['zoom-in', 'build'], text: 'The camera goes close to the old town shop while its name and its year arrive one by one.', keeps: ['shop-old'] },
      },
      {
        id: 'p3',
        title: 'By the station',
        camera: closeOn(1620),
        states: { ...shopsAt(), ...oldTown(0), ...station(1) },
        hint: { moves: ['pan'], text: 'The camera slides across the city to the shop by the station.', keeps: ['shop-station'] },
      },
      {
        id: 'p4',
        title: 'The whole city',
        camera: CITY,
        states: { ...shopsAt(), ...oldTown(0), ...station(0) },
        hint: { moves: ['zoom-out', 'fade'], text: 'The camera goes back out to the whole city while the close-up words fade away.', keeps: ['shop-old', 'shop-station'] },
      },
    ],
    scenes: [{ id: 'shops', title: 'Our shops', beats: [beat('b1', 'p1', 's1'), beat('b2', 'p2', 's2'), beat('b3', 'p3', 's3'), beat('b4', 'p4', 's4')] }],
  },
};

/** The storyboard examples: `parcel` (areas, two scenes) and `shops` (free pictures with cameras). Each assembles without faults. */
export const KEY_FRAMES_FIXTURES: Readonly<Record<'parcel' | 'shops', KeyFramesFixture>> = { parcel: PARCEL, shops: SHOPS };

/** An update of a storyboard (SB P5): the base fixture, the author's notes and approvals, and the model's answer. */
export interface KeyFramesUpdateFixture {
  base: KeyFramesFixture;
  request: UpdateRequest;
  /** The update answer as a whole storyboard, as `parseAnswer` gives it, with its `notApplied` field. */
  answer: Record<string, unknown>;
  /** The same update as its changes only (ADR-013), for `mergeUpdateAnswer` after `splitUpdateAnswer`. */
  changes: Record<string, unknown>;
}

const PARCEL_P3 = (PARCEL.answer.snapshots as Array<Record<string, unknown>>)[2];

const TRUCK = icon('truck', 'truck', 'primary');
/** p3 with the truck in the house's place. */
const TRUCK_FRAME: Record<string, unknown> = {
  ...PARCEL_P3,
  contents: row(['parcel', 'truck']),
  hint: { ...(PARCEL_P3.hint as Record<string, unknown>), text: "The parcel goes on while a truck takes the warehouse's place." },
};
/** N2 (a green parcel) is not applied: the parcel is in the approved frame p2. */
const NOT_APPLIED = [{ note: 'N2', partly: false, reason: 'The parcel is in the approved key frame 1.2, so its colour stays as it is.' }];

/** The whole parcel answer with the house replaced by a truck in p3. */
const PARCEL_UPDATE_ANSWER: Record<string, unknown> = {
  ...PARCEL.answer,
  elements: (PARCEL.answer.elements as Array<Record<string, unknown>>).map((element) => (element.id === 'house' ? TRUCK : element)),
  snapshots: (PARCEL.answer.snapshots as Array<Record<string, unknown>>).map((snapshot) => (snapshot.id === 'p3' ? TRUCK_FRAME : snapshot)),
  notApplied: NOT_APPLIED,
};

/** The same update as its changes only (ADR-013). */
const PARCEL_UPDATE_CHANGES: Record<string, unknown> = { elements: [TRUCK], snapshots: [TRUCK_FRAME], remove: { elements: ['house'] }, notApplied: NOT_APPLIED };

/** An update of `parcel`: a note on p3 (a truck), a note on the parcel (green), p1 and p2 approved. Fixed: p1, p2 (approved), the warehouse. */
export const KEY_FRAMES_UPDATE_FIXTURE: KeyFramesUpdateFixture = {
  base: PARCEL,
  request: {
    notes: [
      { handle: 'N1', scope: 'frame', target: 'p3', text: 'Show a truck instead of the house.' },
      { handle: 'N2', scope: 'key-visual', target: 'parcel', text: 'Make the parcel green.' },
    ],
    approved: ['p1', 'p2'],
  },
  answer: PARCEL_UPDATE_ANSWER,
  changes: PARCEL_UPDATE_CHANGES,
};
