/**
 * Hand-written free-scene answers for the player's *Growing boxes* section: the common ways
 * boxes fill, grow, open and move between containers, built only from the blocks and helpers
 * of the L0 guide. `scripts/box-demos.ts` assembles them into the project files the player
 * shows; a test keeps the two in step.
 */

type Json = Record<string, unknown>;
interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface BoxDemo {
  id: BoxDemoId;
  label: string;
  words: string[];
  answer: Json;
}

export const BOX_DEMO_IDS = ['boxes-fill', 'boxes-grow', 'boxes-open', 'boxes-kanban', 'boxes-share'] as const;
export type BoxDemoId = (typeof BOX_DEMO_IDS)[number];

const CAMERA = { x: 0, y: 0, width: 1920, height: 1080 };
const range = (count: number, from = 1): number[] => Array.from({ length: count }, (_, index) => index + from);
const shown = (box: Box, opacity = 1): Json => ({ ...box, opacity });
const shape = (id: string, tone: string): Json => ({ id, tone, content: { kind: 'shape', shape: 'rounded' } });
const text = (id: string, words: string, style = 'title', extra: Json = {}): Json => ({ id, content: { kind: 'text', text: words, style, ...extra } });

/** A move whose listed elements follow one another, each in its own part of the move. */
function staggered(id: string, from: string, to: string, ids: readonly string[], seconds = 1.6): Json {
  const share = 1 / Math.max(ids.length, 1);
  const timing = Object.fromEntries(ids.map((element, index) => [element, { start: Math.min(index * share * 0.7, 0.7), end: Math.min(index * share * 0.7 + 0.45, 1) }]));
  return { id, fromSnapshotId: from, toSnapshotId: to, durationSeconds: seconds, ease: 'settle', path: 'straight', via: [], timing };
}

function story(title: string, elements: Json[], snapshots: Json[], transitions: Json[], beats: number): Json {
  return {
    title,
    scenes: [
      {
        title,
        mode: 'free',
        elements,
        snapshots,
        beats: range(beats).map((n) => ({ id: `b${n}`, snapshotId: `p${n}`, speechSegmentId: `s${n}` })),
        transitions,
      },
    ],
  };
}

/** 1. A fixed container that fills one by one: twelve seats, booked week by week. */
function fill(): Json {
  const seats = range(12);
  const grid = { layout: 'grid', columns: 6, area: { x: 60, y: 150, width: 980, height: 330 }, gap: 30 };
  const room = {
    id: 'room',
    tone: 'neutral',
    content: {
      kind: 'panel',
      width: 1100,
      height: 540,
      paper: 'dark',
      children: [
        { ...text('room-name', 'Workshop room'), box: { x: 60, y: 30, width: 700, height: 100 } },
        ...seats.map((n) => shape(`seat-${n}`, 'neutral')),
        ...seats.map((n) => ({ id: `booked-${n}`, tone: 'primary', content: { kind: 'icon', icon: 'lucide:armchair', shape: 'rounded' } })),
      ],
      arrange: [
        { ...grid, ids: seats.map((n) => `seat-${n}`) },
        { ...grid, ids: seats.map((n) => `booked-${n}`) },
      ],
    },
  };
  const figure = { id: 'booked', content: { kind: 'figure', value: 0, label: 'seats booked' } };
  const roomBox = { x: 100, y: 270, width: 1100, height: 540 };
  const figureBox = { x: 1300, y: 330, width: 520, height: 420 };
  const counts = [0, 5, 9, 11];
  const snapshots = counts.map((count, index) => ({
    id: `p${index + 1}`,
    title: count === 0 ? 'Twelve free seats' : `${count} booked`,
    kind: 'key',
    camera: CAMERA,
    states: {
      room: shown(roomBox),
      booked: { ...shown(figureBox), value: count },
      ...Object.fromEntries(seats.map((n) => [`booked-${n}`, { opacity: n <= count ? 1 : 0 }])),
    },
  }));
  const transitions = range(3).map((n) =>
    staggered(`t${n}`, `p${n}`, `p${n + 1}`, seats.filter((seat) => seat > (counts[n - 1] ?? 0) && seat <= (counts[n] ?? 0)).map((seat) => `booked-${seat}`), 1.8),
  );
  return story('Seats fill one by one', [room, figure], snapshots, transitions, 4);
}

/** 2. A container that grows as it fills: the Done column lengthens with each finished task. */
function grow(): Json {
  const tasks = [
    ['search', 'Search', 'Sprint start', 'lucide:search'],
    ['login', 'Login', 'Tuesday', 'lucide:log-in'],
    ['orders', 'Order list', 'Thursday', 'lucide:list'],
    ['export', 'Export', 'Friday', 'lucide:download'],
  ] as const;
  const column = { x: 820, width: 640, top: 200 };
  const tile = { width: 560, height: 175, gap: 24 };
  const tileBox = (index: number): Box => ({ x: column.x + 40, y: column.top + 40 + index * (tile.height + tile.gap), width: tile.width, height: tile.height });
  const elements = [
    text('done-head', 'Done', 'title'),
    shape('done-column', 'neutral'),
    { id: 'done-count', content: { kind: 'figure', value: 1, label: 'tasks done' } },
    ...tasks.map(([id, title, caption, icon]) => ({ id, tone: 'positive', content: { kind: 'panel', preset: 'item', icon, title, caption } })),
  ];
  const snapshots = range(4).map((count) => ({
    id: `p${count}`,
    title: `${count} done`,
    kind: 'key',
    camera: CAMERA,
    states: {
      'done-head': shown({ x: column.x + 40, y: 70, width: 400, height: 120 }),
      'done-column': shown({ x: column.x, y: column.top, width: column.width, height: 80 + count * tile.height + (count - 1) * tile.gap }, 0.35),
      'done-count': { ...shown({ x: 240, y: 330, width: 460, height: 380 }), value: count },
      ...Object.fromEntries(tasks.map(([id], index) => [id, shown(tileBox(index), index < count ? 1 : 0)])),
    },
  }));
  const transitions = range(3).map((n) => ({ id: `t${n}`, fromSnapshotId: `p${n}`, toSnapshotId: `p${n + 1}`, durationSeconds: 1.2, ease: 'settle', path: 'straight', via: [], timing: { [tasks[n]?.[0] ?? 'export']: { start: 0.35, end: 1 } } }));
  return story('A column that grows', elements, snapshots, transitions, 4);
}

/** A dark plate with an icon over its name. */
function plate(id: string, name: string, icon: string, tone = 'primary'): Json {
  return {
    id,
    tone,
    content: {
      kind: 'panel',
      width: 400,
      height: 360,
      paper: 'dark',
      children: [
        { id: `${id}-icon`, tone, content: { kind: 'icon', icon, shape: 'circle' }, box: { x: 120, y: 40, width: 160, height: 160 } },
        { ...text(`${id}-name`, name, 'title', { align: 'center' }), box: { x: 20, y: 220, width: 360, height: 120 } },
      ],
    },
  };
}

/** 3. A row where one box opens into its parts while the others make room, then closes again. */
function open(): Json {
  const stages = [
    ['plan', 'Plan', 'lucide:map'],
    ['build', 'Build', 'lucide:hammer'],
    ['test', 'Test', 'lucide:flask-conical'],
    ['launch', 'Launch', 'lucide:rocket'],
  ] as const;
  const parts = [
    ['front', 'Front end', 'lucide:monitor'],
    ['back', 'Back end', 'lucide:server'],
    ['data', 'Data', 'lucide:database'],
  ] as const;
  const others = ['plan', 'test', 'launch'];
  const elements = [
    ...stages.map(([id, name, icon]) => plate(id, name, icon)),
    ...parts.map(([id, name, icon]) => plate(id, name, icon, 'accent')),
    ...parts.map(([id]) => ({ id: `to-${id}`, tone: 'accent', content: { kind: 'connector', fromId: 'build', toId: id, arrow: 'end', route: 'elbow' } })),
  ];
  const row = { layout: 'row', area: { x: 100, y: 360, width: 1720, height: 360 }, gap: 40 };
  const partsRow = { layout: 'row', area: { x: 520, y: 600, width: 1300, height: 360 }, gap: 50 };
  const p1 = { id: 'p1', title: 'Four stages', kind: 'key', camera: CAMERA, arrange: [{ ...row, ids: stages.map(([id]) => id) }], states: {} };
  const p2 = {
    id: 'p2',
    title: 'Build opens',
    kind: 'key',
    camera: CAMERA,
    arrange: [
      { layout: 'column', area: { x: 80, y: 80, width: 340, height: 920 }, gap: 30, ids: others },
      { ...partsRow, ids: parts.map(([id]) => id) },
    ],
    states: {
      ...Object.fromEntries(others.map((id) => [id, { opacity: 0.45 }])),
      build: shown({ x: 970, y: 100, width: 400, height: 360 }),
      ...Object.fromEntries(parts.map(([id]) => [`to-${id}`, { ...shown({ x: 0, y: 0, width: 1, height: 1 }), draw: 1 }])),
    },
  };
  const p3 = { id: 'p3', title: 'Back to the row', kind: 'key', camera: CAMERA, arrange: [{ ...row, ids: stages.map(([id]) => id) }], states: {} };
  const transitions = [
    { id: 't1', fromSnapshotId: 'p1', toSnapshotId: 'p2', durationSeconds: 2, ease: 'settle', path: 'straight', via: [], timing: { build: { start: 0, end: 0.4 }, plan: { start: 0.1, end: 0.5 }, test: { start: 0.35, end: 0.75 }, launch: { start: 0.45, end: 0.85 }, front: { start: 0.6, end: 1 }, back: { start: 0.65, end: 1 }, data: { start: 0.7, end: 1 } } },
    { id: 't2', fromSnapshotId: 'p2', toSnapshotId: 'p3', durationSeconds: 1.4, ease: 'settle', path: 'straight', via: [] },
  ];
  return story('One box opens', elements, [p1, p2, p3], transitions, 3);
}

/** 4. Items move from one container to the next: a Kanban board over a week. */
function kanban(): Json {
  const columns = [
    ['todo', 'To do', 100],
    ['doing', 'In progress', 700],
    ['done', 'Done', 1300],
  ] as const;
  const tasks = ['Login', 'Search', 'Export', 'Invoices', 'Reports'];
  const taskId = (name: string): string => name.toLowerCase();
  const tile = { height: 130, gap: 24 };
  const elements = [
    ...columns.flatMap(([id, name]) => [text(`${id}-head`, name, 'title'), shape(`${id}-column`, id === 'done' ? 'positive' : 'neutral')]),
    ...tasks.map((name) => ({
      id: taskId(name),
      tone: 'primary',
      content: { kind: 'panel', width: 480, height: 130, paper: 'light', children: [{ ...text(`${taskId(name)}-name`, name, 'title', { tone: 'dark' }), box: { x: 36, y: 20, width: 420, height: 90 } }] },
    })),
  ];
  const boards: Array<Record<(typeof columns)[number][0], string[]>> = [
    { todo: tasks, doing: [], done: [] },
    { todo: ['Export', 'Invoices', 'Reports'], doing: ['Login', 'Search'], done: [] },
    { todo: ['Invoices', 'Reports'], doing: ['Search', 'Export'], done: ['Login'] },
    { todo: ['Reports'], doing: ['Export', 'Invoices'], done: ['Login', 'Search'] },
  ];
  const fixed = Object.fromEntries(
    columns.flatMap(([id, , x]) => [
      [`${id}-head`, shown({ x: x + 20, y: 90, width: 480, height: 120 })],
      [`${id}-column`, shown({ x, y: 230, width: 520, height: 780 }, 0.3)],
    ]),
  );
  const snapshots = boards.map((board, index) => ({
    id: `p${index + 1}`,
    title: `Week, step ${index + 1}`,
    kind: 'key',
    camera: CAMERA,
    arrange: columns
      .filter(([id]) => board[id].length > 0)
      .map(([id, , x]) => ({ ids: board[id].map(taskId), layout: 'column', gap: tile.gap, fit: 'fill', area: { x: x + 20, y: 250, width: 480, height: board[id].length * tile.height + (board[id].length - 1) * tile.gap } })),
    states: fixed,
  }));
  const moved = (from: number): string[] => tasks.map(taskId).filter((id) => columns.some(([column]) => boards[from - 1]?.[column].map(taskId).includes(id) !== boards[from]?.[column].map(taskId).includes(id)));
  const transitions = range(3).map((n) => ({ ...staggered(`t${n}`, `p${n}`, `p${n + 1}`, moved(n), 1.8), path: 'arc' }));
  return story('Tasks move across the board', elements, snapshots, transitions, 4);
}

/** 5. A share that fills: seven of ten boxes light up, with the figure beside them. */
function share(): Json {
  const boxes = range(10);
  const grid = { layout: 'grid', columns: 5, area: { x: 120, y: 300, width: 1000, height: 400 }, gap: 30 };
  const elements = [
    ...boxes.map((n) => shape(`empty-${n}`, 'neutral')),
    ...boxes.map((n) => ({ id: `yes-${n}`, tone: 'positive', content: { kind: 'icon', icon: 'lucide:thumbs-up', shape: 'rounded' } })),
    { id: 'share', tone: 'positive', content: { kind: 'figure', value: 70, suffix: '%', label: 'recommend us' } },
  ];
  const p1 = {
    id: 'p1',
    title: 'Ten customers',
    kind: 'key',
    camera: CAMERA,
    arrange: [{ ...grid, ids: boxes.map((n) => `empty-${n}`) }, { ...grid, ids: boxes.map((n) => `yes-${n}`) }],
    states: { ...Object.fromEntries(boxes.map((n) => [`yes-${n}`, { opacity: 0 }])), share: { ...shown({ x: 1220, y: 290, width: 600, height: 420 }, 0), value: 0 } },
  };
  const p2 = {
    ...p1,
    id: 'p2',
    title: 'Seven of ten',
    states: { ...Object.fromEntries(boxes.map((n) => [`yes-${n}`, { opacity: n <= 7 ? 1 : 0 }])), share: { ...shown({ x: 1220, y: 290, width: 600, height: 420 }), value: 70, counting: true } },
  };
  const transitions = [staggered('t1', 'p1', 'p2', [...range(7).map((n) => `yes-${n}`), 'share'], 2)];
  return story('Seven of ten', elements, [p1, p2], transitions, 2);
}

const WORDS: Record<BoxDemoId, string[]> = {
  'boxes-fill': ['The workshop room has twelve seats.', 'Five were booked in the first week.', 'Four more in the second week.', 'Two in the last days, and one stays free.'],
  'boxes-grow': ['Our Done column starts the sprint with one task.', 'Login is finished on Tuesday.', 'The order list on Thursday.', 'And the export on Friday: four tasks done.'],
  'boxes-open': ['A release has four stages.', 'Build is the longest: front end, back end and data.', 'Then it closes again, and we move on to testing.'],
  'boxes-kanban': ['Five tasks start the week in To do.', 'On Monday two of them move into progress.', 'By Wednesday one is done, and another starts.', 'On Friday two are done, two in progress, and one still waits.'],
  'boxes-share': ['We asked ten customers.', 'Seven of them would recommend us.'],
};

const BUILDERS: Record<BoxDemoId, { label: string; build: () => Json }> = {
  'boxes-fill': { label: 'Fill a container one by one', build: fill },
  'boxes-grow': { label: 'A container that grows as it fills', build: grow },
  'boxes-open': { label: 'One box opens, the others make room', build: open },
  'boxes-kanban': { label: 'Items move between containers', build: kanban },
  'boxes-share': { label: 'A share that fills (7 of 10)', build: share },
};

/** Every demo with its words and its answer. */
export function boxDemos(): BoxDemo[] {
  return BOX_DEMO_IDS.map((id) => ({ id, label: BUILDERS[id].label, words: WORDS[id], answer: BUILDERS[id].build() }));
}
