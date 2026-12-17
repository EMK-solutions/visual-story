import { parseProject } from '../load';
import type { Camera, Element, ElementState, Project, SlotContent, TimingWindow, ToneRole, Transition, TransitionVia } from '../types';

/**
 * "Gold" version of the test script `script-warehouse`, made by hand with everything the engine
 * has, to see how good a story can look at best. It speaks the words of the script, unchanged.
 * It is written as a project, not as a story script: one hall with free places and one route
 * through it is beyond what the verbs can lay out today.
 * See `docs/product-modules/story/test-plans/visual-appeal-phase1.md`.
 */

type States = Record<string, ElementState>;

const box = (x: number, y: number, width: number, height = width, opacity = 1): ElementState => ({ x, y, width, height, opacity });
const view = (x: number, y: number, width: number): Camera => ({ x, y, width, height: (width * 9) / 16 });
const faded = (states: States, ids: readonly string[], opacity: number): States =>
  Object.fromEntries(ids.flatMap((id) => (states[id] ? [[id, { ...states[id], opacity }]] : [])));
const numbered = (prefix: string, count: number): string[] => Array.from({ length: count }, (_, index) => `${prefix}-${index + 1}`);

// The morning's parcels: 90 icons, 10 parcels each. One of them is the order the story follows.
const COLUMNS = 10;
const PARCELS = numbered('parcel', 90);
const ORDER = 'parcel-45';
const OTHERS = PARCELS.filter((id) => id !== ORDER);
const PACKING = numbered('packing', 2);
const FINDING = numbered('finding', 5);
const BOARDS = FINDING.flatMap((id) => numbered(`${id}-board`, 3));
const UPSTAIRS = numbered('shelf-up', 2);
const STEPS = numbered('step', 4);
const ITEMS = ['lamp', 'cable', 'screws'];
const LABELS = ITEMS.map((id) => `${id}-label`);
const ROUTE = ['way-lamp', 'way-cable', 'way-screws', 'way-home'];

const path = (...points: Array<[number, number]>): SlotContent => ({ kind: 'path', points: points.map(([x, y]) => ({ x, y })) });
const toned = (ids: readonly string[], content: SlotContent, tone: ToneRole): Element[] => ids.map((id) => ({ id, content, tone }));

const ELEMENTS: Element[] = [
  { id: 'hall', content: { kind: 'lane', title: 'Ground floor' } },
  { id: 'upper', content: { kind: 'lane', title: 'Upstairs' } },
  ...toned(PARCELS, { kind: 'icon', icon: 'lucide:package', shape: 'plain' }, 'warning'),
  // Standing numbers are words on the stage: a `stat` is always drawn on a white card.
  { id: 'parcels', content: { kind: 'text', text: '≈900', style: 'title', align: 'center' } },
  { id: 'parcels-label', content: { kind: 'text', text: 'parcels every morning', style: 'caption', align: 'center' } },
  { id: 'key', content: { kind: 'text', text: '1 box = 10 parcels', style: 'caption', align: 'center' } },
  ...toned(PACKING, { kind: 'shape', shape: 'rect' }, 'neutral'),
  ...toned([...FINDING, ...UPSTAIRS], { kind: 'shape', shape: 'rect' }, 'accent'),
  ...toned(BOARDS, { kind: 'shape', shape: 'line' }, 'ink'),
  ...toned(STEPS, { kind: 'shape', shape: 'line' }, 'neutral'),
  { id: 'packing-hours', content: { kind: 'text', text: '2 h', style: 'title' } },
  { id: 'packing-label', content: { kind: 'text', text: 'Packing', style: 'caption' } },
  { id: 'finding-hours', content: { kind: 'text', text: '5 h', style: 'title' }, tone: 'accent' },
  { id: 'finding-label', content: { kind: 'text', text: 'Finding the right items', style: 'title' }, tone: 'accent' },
  { id: 'one-order', content: { kind: 'text', text: '1 order', style: 'title' } },
  { id: 'lamp', content: { kind: 'icon', icon: 'lucide:lamp', shape: 'circle' }, tone: 'primary' },
  { id: 'cable', content: { kind: 'icon', icon: 'lucide:cable', shape: 'circle' }, tone: 'primary' },
  { id: 'screws', content: { kind: 'icon', icon: 'lucide:bolt', shape: 'circle' }, tone: 'primary' },
  { id: 'lamp-label', content: { kind: 'text', text: 'Lamp', style: 'title', align: 'center' } },
  { id: 'cable-label', content: { kind: 'text', text: 'Cable', style: 'title', align: 'center' } },
  { id: 'screws-label', content: { kind: 'text', text: 'Box of screws', style: 'title', align: 'center' } },
  { id: 'door', content: { kind: 'text', text: 'Door', style: 'caption', align: 'center' } },
  { id: 'person', content: { kind: 'icon', icon: 'lucide:user', shape: 'circle' }, tone: 'positive' },
  { id: 'way-lamp', content: path([240, 1130], [475, 1130]) },
  { id: 'way-cable', content: path([475, 1130], [2055, 1130]) },
  { id: 'way-screws', content: path([2055, 1130], [2210, 1130], [2210, 480], [1525, 480]) },
  { id: 'way-home', content: path([1525, 480], [1525, 515], [2245, 515], [2245, 1170], [240, 1170]) },
  // A tenth of the whole way, as 40 m is of 400 m.
  { id: 'way-short', content: path([240, 1130], [557, 1130], [557, 1170], [240, 1170]) },
  { id: 'distance', content: { kind: 'stat', value: 400, suffix: ' m', label: 'for 1 parcel', sizedBy: 'box' }, tone: 'ink' },
  { id: 'same-shelf', content: { kind: 'text', text: 'Same shelf', style: 'title', align: 'center' } },
];

/** The parcels in rows of ten, each `size` wide, `pitch` apart. */
const parcelGrid = (x: number, y: number, pitch: number, size: number, opacity = 1): States =>
  Object.fromEntries(PARCELS.map((id, index) => [id, box(x + (index % COLUMNS) * pitch, y + Math.floor(index / COLUMNS) * pitch, size, size, opacity)]));

const shelfBoards = (shelf: number, opacity: number): States =>
  Object.fromEntries(numbered(`${FINDING[shelf]}-board`, 3).map((id, row) => [id, box(SHELF_X + shelf * SHELF_PITCH + 10, 890 + row * 62, 170, 8, opacity)]));

const SHELF_X = 620;
const SHELF_PITCH = 270;
const shelves = (opacity: number): States => ({
  ...Object.fromEntries(FINDING.map((id, index) => [id, box(SHELF_X + index * SHELF_PITCH, 830, 190, 250, opacity)])),
  ...Object.assign({}, ...FINDING.map((_, index) => shelfBoards(index, opacity))),
});

const HOUR = 220;
const HOUR_PITCH = 236;
const hours = (ids: readonly string[], first: number, opacity = 1): States =>
  Object.fromEntries(ids.map((id, index) => [id, box(-2560 + (first + index) * HOUR_PITCH + (first > 0 ? 24 : 0), 790, HOUR, HOUR, opacity)]));

const labelUnder = (id: string, item: ElementState, height = 60): States => ({ [`${id}-label`]: box(item.x + item.width / 2 - 125, item.y + item.height + 10, 250, height) });

// The stills. Each one is the one before it, with what changes.

const hidden = (ids: readonly string[], at: ElementState): States => Object.fromEntries(ids.map((id) => [id, { ...at, opacity: 0 }]));

const one: States = { ...hidden(OTHERS, box(-1760, 580, 40)), [ORDER]: box(-1920, 420, 360) };

const morning: States = {
  ...parcelGrid(-1640, 235, 78, 74),
  parcels: box(-2640, 330, 920, 340),
  'parcels-label': box(-2640, 690, 920, 90),
  key: box(-1640, 965, 776, 60, 0.8),
  ...hidden([...PACKING, ...FINDING], box(-1300, 560, 60)),
};

const packing: States = {
  ...parcelGrid(-2560, 150, 23, 22, 0.8),
  parcels: box(-2310, 150, 360, 130, 0.8),
  'parcels-label': box(-2310, 290, 480, 56, 0.8),
  ...hours(PACKING, 0),
  'packing-hours': box(-2560, 440, 456, 230),
  'packing-label': box(-2560, 685, 456, 80),
  ...hidden(FINDING, box(-2324, 790, HOUR)),
};

const finding: States = {
  ...faded(packing, PARCELS, 0.3),
  ...faded(packing, ['parcels', 'parcels-label'], 0),
  ...hours(PACKING, 0, 0.6),
  'packing-hours': box(-2560, 570, 340, 130, 0.6),
  'packing-label': box(-2560, 705, 456, 60, 0.6),
  ...hours(FINDING, 2),
  'finding-hours': box(-2064, 150, 1190, 480),
  'finding-label': box(-2064, 650, 1190, 110),
};

/** What stays behind in the morning's picture while the story is in the hall. */
const hallEmpty: States = { hall: box(120, 720, 2160, 510) };
const shelvesFirst: States = { ...finding, ...hallEmpty, ...shelves(1), 'finding-hours': box(620, 545, 420, 170), 'finding-label': box(800, 590, 700, 90, 0) };

const upper: States = {
  upper: box(1360, 110, 920, 470),
  'shelf-up-1': box(1760, 230, 150, 190, 0.45),
  'shelf-up-2': box(1960, 230, 150, 190, 0.45),
  ...Object.fromEntries(STEPS.map((id, index) => [id, box(2165, 604 + index * 30, 100, 10, 0.9)])),
};
const wholeHall: States = { [ORDER]: { ...(finding[ORDER] as ElementState) }, ...hallEmpty, ...upper, ...shelves(0.75), 'finding-hours': box(160, 130, 1000, 360), 'finding-label': box(168, 505, 1000, 100) };

const orderBox = box(330, 860, 250);
const singleOrder: States = {
  ...hallEmpty,
  ...upper,
  ...shelves(0.12),
  [ORDER]: orderBox,
  'one-order': box(625, 930, 360, 110),
  ...hidden(ITEMS, box(435, 965, 40)),
};

const unpacked = { lamp: box(240, 825, 180), cable: box(490, 825, 180), screws: box(740, 825, 180) };
const threeItems: States = {
  ...hallEmpty,
  ...upper,
  ...shelves(0.06),
  [ORDER]: box(515, 1095, 125),
  ...unpacked,
  ...labelUnder('lamp', unpacked.lamp),
  ...labelUnder('cable', unpacked.cable),
  ...labelUnder('screws', unpacked.screws),
  person: box(155, 1090, 80, 80, 0),
};

const homes = { lamp: box(400, 860, 150), cable: box(1980, 860, 150), screws: box(1450, 220, 150) };
const atTheDoor: States = {
  ...hallEmpty,
  ...upper,
  ...shelves(0.35),
  ...homes,
  ...labelUnder('lamp', homes.lamp),
  ...labelUnder('cable', homes.cable),
  ...labelUnder('screws', homes.screws),
  [ORDER]: box(165, 880, 130),
  door: box(150, 1010, 160, 40, 0.8),
};

const person = (x: number, y: number): ElementState => box(x - 40, y - 40, 80);
const drawn = (...shares: number[]): States => Object.fromEntries(ROUTE.map((id, index) => [id, { ...box(0, 0, 1), draw: shares[index] ?? 0 }]));

const nearDoor: States = { ...atTheDoor, ...drawn(1), person: person(475, 1130) };
const otherEnd: States = { ...atTheDoor, ...drawn(1, 1), person: person(2055, 1130) };
const atStairs: States = { ...atTheDoor, ...drawn(1, 1, 0.104), person: person(2210, 1130) };
const upTheStairs: States = { ...atTheDoor, ...drawn(1, 1, 0.54), person: person(2210, 480) };
const atScrews: States = { ...atTheDoor, ...drawn(1, 1, 1), person: person(1525, 480) };
const backToStairs: States = { ...atTheDoor, ...drawn(1, 1, 1, 0.221), person: person(2245, 515) };
const downTheStairs: States = { ...atTheDoor, ...drawn(1, 1, 1, 0.413), person: person(2245, 1170) };
const wholeWay: States = {
  ...atTheDoor,
  ...drawn(1, 1, 1, 1),
  person: person(240, 1150),
  distance: { ...box(150, 90, 1150, 560), value: 400, counting: true },
  'way-short': { ...box(0, 0, 1, 1, 0), draw: 0 },
};

const together = { lamp: box(290, 960, 96), cable: box(396, 960, 96), screws: box(502, 960, 96) };
const sideBySide: States = {
  ...hallEmpty,
  ...upper,
  ...shelves(0.2),
  ...faded(wholeWay, ROUTE, 0.16),
  'way-short': { ...box(0, 0, 1), draw: 1 },
  [ORDER]: box(150, 960, 96),
  person: person(240, 1150),
  ...together,
  distance: { ...box(150, 400, 560, 290), value: 40 },
};

const toChange: States = { ...sideBySide, ...faded(sideBySide, ROUTE, 0.08), ...shelves(0.1) };

const onShelf = { lamp: box(190, 800, 190), cable: box(445, 800, 190), screws: box(700, 800, 190) };
const sameShelf: States = {
  ...onShelf,
  [FINDING[0] as string]: box(110, 996, 860, 34),
  'same-shelf': box(130, 655, 820, 120),
};

interface Still {
  id: string;
  title: string;
  states: States;
  camera: Camera;
  /** Omitted: the move passes through it and nothing is said. */
  say?: string;
  seconds?: number;
  ease?: Transition['ease'];
  path?: Transition['path'];
  timing?: Record<string, TimingWindow>;
}

/** One after another: each takes `share` of the move. */
const staggered = (ids: readonly string[], share: number, from = 0, to = 1): Record<string, TimingWindow> =>
  Object.fromEntries(ids.map((id, index) => {
    const start = from + ((to - from - share) * index) / Math.max(1, ids.length - 1);
    return [id, { start, end: Math.min(1, start + share) }];
  }));

/** Parcels near the first one come first. */
const fromTheMiddle = [...OTHERS].sort((a, b) => distanceToOrder(a) - distanceToOrder(b));
function distanceToOrder(id: string): number {
  const place = (each: string) => ({ column: PARCELS.indexOf(each) % COLUMNS, row: Math.floor(PARCELS.indexOf(each) / COLUMNS) });
  const [a, b] = [place(id), place(ORDER)];
  return Math.hypot(a.column - b.column, a.row - b.row);
}

const MORNING = view(-2700, 60, 1920);
const HALL = view(0, 0, 2400);
const DOOR = view(120, 735, 920);

interface SceneStills {
  id: string;
  title: string;
  stills: Still[];
}

const SCENES: SceneStills[] = [
  {
    id: 'morning',
    title: 'Every morning',
    stills: [
      { id: 'one-parcel', title: 'One parcel', states: one, camera: MORNING, say: 'Every morning,' },
      { id: 'all-parcels', title: '900 parcels', states: morning, camera: MORNING, say: 'our warehouse in Basel sends out about 900 parcels.', seconds: 1.7, ease: 'arrive', timing: staggered(fromTheMiddle, 0.45) },
      { id: 'packing', title: 'Two hours of packing', states: packing, camera: MORNING, say: 'Packing them takes two hours.', seconds: 1.3, timing: { ...staggered(PACKING, 0.5, 0.35), 'packing-hours': { start: 0.5, end: 1 }, 'packing-label': { start: 0.5, end: 1 } } },
      { id: 'finding', title: 'Five hours of finding', states: finding, camera: MORNING, say: 'Finding the right items takes five.', seconds: 1.6, ease: 'arrive', timing: { ...staggered(FINDING, 0.35, 0.1), 'finding-hours': { start: 0.35, end: 1 }, 'finding-label': { start: 0.5, end: 1 } } },
    ],
  },
  {
    id: 'hall',
    title: 'One order',
    stills: [
      { id: 'shelves', title: 'Hours become shelves', states: shelvesFirst, camera: view(535, 530, 1440), say: "That's why we looked at the shelves first,", seconds: 2, path: 'arc', timing: { ...staggered([...FINDING].reverse(), 0.8), ...staggered(BOARDS, 0.12, 0.85), 'finding-label': { start: 0, end: 0.3 } } },
      { id: 'whole-hall', title: 'The whole hall', states: wholeHall, camera: HALL, say: 'and to see what we found there,', seconds: 1.4 },
      { id: 'single-order', title: 'One order arrives', states: singleOrder, camera: DOOR, say: "let's walk through one single order.", seconds: 1.8, timing: { 'one-order': { start: 0.75, end: 1 }, 'finding-hours': { start: 0, end: 0.35 }, 'finding-label': { start: 0, end: 0.35 } } },
      { id: 'three-items', title: 'What is in it', states: threeItems, camera: DOOR, say: 'It has three items: a lamp, a cable and a box of screws.', seconds: 1.4, path: 'arc', timing: { ...staggered(ITEMS, 0.6, 0.1), ...staggered(LABELS, 0.3, 0.5), 'one-order': { start: 0, end: 0.25 } } },
    ],
  },
  {
    id: 'way',
    title: 'The way through the hall',
    stills: [
      { id: 'near-door', title: 'Lamp: near the door', states: nearDoor, camera: view(110, 760, 830), say: 'The lamp is near the door.', seconds: 1.4, timing: { 'way-lamp': { start: 0.55, end: 1 }, person: { start: 0.55, end: 1 }, 'one-order': { start: 0, end: 0.2 } } },
      { id: 'other-end', title: 'Cable: the other end', states: otherEnd, camera: view(1560, 760, 830), say: 'The cable is at the other end of the hall.', seconds: 2.2 },
      { id: 'at-stairs', title: 'To the stairs', states: atStairs, camera: view(1640, 740, 830), seconds: 0.3, ease: 'linear' },
      { id: 'up-the-stairs', title: 'Up the stairs', states: upTheStairs, camera: view(1480, 190, 920), seconds: 0.8, ease: 'linear' },
      { id: 'upstairs', title: 'Screws: upstairs', states: atScrews, camera: view(1270, 70, 1080), say: 'And the screws are upstairs.', seconds: 0.8, ease: 'linear' },
      { id: 'back-to-stairs', title: 'Back to the stairs', states: backToStairs, camera: view(1080, 60, 1320), seconds: 0.5, ease: 'linear' },
      { id: 'down-the-stairs', title: 'Down the stairs', states: downTheStairs, camera: view(440, 40, 1960), seconds: 0.5, ease: 'linear' },
      { id: 'whole-way', title: '400 meters', states: wholeWay, camera: HALL, say: 'So one person walks 400 meters for one parcel.', seconds: 1.1, ease: 'arrive' },
    ],
  },
  {
    id: 'change',
    title: 'From 400 to 40',
    stills: [
      { id: 'side-by-side', title: '40 meters', states: sideBySide, camera: HALL, say: 'If the three items stood side by side, it would be 40.', seconds: 2, path: 'arc', timing: { 'way-short': { start: 0.7, end: 1 }, ...early([...ROUTE, ...LABELS, 'door'], 0.3) } },
      { id: 'to-change', title: 'What we want to change', states: toChange, camera: view(30, 330, 1520), say: "That's what we want to change:", seconds: 1.2 },
      { id: 'same-shelf', title: 'The same shelf', states: sameShelf, camera: view(60, 620, 960), say: 'items that are often ordered together move to the same shelf.', seconds: 1.6, timing: { distance: { start: 0, end: 0.4 }, 'same-shelf': { start: 0.65, end: 1 } } },
    ],
  },
];

/** Gone, or faint, before the rest of the move. */
function early(ids: readonly string[], end: number): Record<string, TimingWindow> {
  return Object.fromEntries(ids.map((id) => [id, { start: 0, end }]));
}

type SpokenStill = Still & { say: string };
const isSpoken = (still: Still): still is SpokenStill => still.say !== undefined;

/** From one spoken still to the next, through the ones between them. */
function transitionsOf(stills: readonly Still[]): Transition[] {
  const transitions: Transition[] = [];
  let from = stills[0] as Still;
  let via: TransitionVia[] = [];
  for (const still of stills.slice(1)) {
    if (!isSpoken(still)) {
      via = [...via, { snapshotId: still.id, durationSeconds: still.seconds ?? 1 }];
      continue;
    }
    transitions.push({
      id: `${from.id}-to-${still.id}`,
      fromSnapshotId: from.id,
      toSnapshotId: still.id,
      durationSeconds: still.seconds ?? 1.2,
      ease: still.ease ?? 'settle',
      path: still.path ?? 'straight',
      ...(via.length > 0 ? { via } : {}),
      ...(still.timing ? { timing: still.timing } : {}),
    });
    from = still;
    via = [];
  }
  return transitions;
}

/** "From 400 m to 40 m", hand-made. */
export function goldWarehouseStory(): Project {
  const stills = SCENES.flatMap((scene) => scene.stills);
  return parseProject({
    schemaVersion: 2,
    frame: { aspectRatio: '16:9', designWidth: 1920, designHeight: 1080 },
    theme: { palette: { primary: '#2563eb', accent: '#f59e0b', neutral: '#64748b', surface: '#f8fafc', ink: '#0f172a', positive: '#10b981', warning: '#d9a05b' } },
    speech: { segments: stills.filter(isSpoken).map(({ id, say }) => ({ id: `say-${id}`, text: say })) },
    story: {
      id: 'gold-warehouse',
      elements: ELEMENTS,
      snapshots: stills.map(({ id, title, states, camera, say }) => ({ id, title, states, camera, kind: say === undefined ? 'interim' : 'key' })),
      sceneIds: SCENES.map(({ id }) => id),
      scenes: Object.fromEntries(
        SCENES.map(({ id, title, stills: own }) => [id, { id, title, beats: own.filter(isSpoken).map((still) => ({ id: `beat-${still.id}`, snapshotId: still.id, speechSegmentId: `say-${still.id}` })) }]),
      ),
      transitions: transitionsOf(stills),
    },
  });
}
