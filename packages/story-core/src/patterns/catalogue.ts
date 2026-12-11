import type { Size } from '../verbs/arrange';
import type { VerbStep } from '../verbs/script';
import type { StartStep } from '../verbs/start';
import type { SpecKeySnapshot, SpecLook, SpecReveal, SpecSize } from '../storyboard-spec';

/**
 * The pattern catalogue: named arrangements plus motion that a key snapshot of
 * the storyboard spec picks. Each pattern says when to use it, has its own
 * defaults, and compiles onto the existing motion verbs. The spec guide's
 * catalogue section is generated from these entries (`patternCatalogueText`),
 * so the prompt and the engine cannot drift apart.
 */

export interface PatternContext {
  /** Element id for an item label. */
  idOf: (label: string) => string;
  /** The story has opened (`start` is set). */
  started: boolean;
  /** Element ids shown so far. */
  shown: ReadonlySet<string>;
  /** This key snapshot is the first of a scene after the first. */
  opensScene: boolean;
  /** Base size of an element, by id, for size tokens. */
  baseSize: (id: string) => Size;
  /** Boxes on screen in this scene, left to right (box patterns add to it). */
  boxRow: readonly string[];
  /** The element the scene's latest intro showed: box patterns move it to the top as the snapshot's title. */
  header?: string;
}

export interface PatternOutput {
  start?: StartStep;
  steps: VerbStep[];
  /** Problems with this key snapshot; the spec does not compile while there are any. */
  issues: string[];
  /** The row of boxes after this key snapshot, when it changes it. */
  boxRow?: string[];
}

export interface PatternDefaults {
  reveal?: SpecReveal;
  lines?: boolean;
  size?: SpecSize;
  look?: SpecLook;
}

/** Optional key snapshot fields a pattern may act on. */
export type PatternField = 'size' | 'reveal' | 'lines' | 'arrange';

export interface Pattern {
  name: string;
  purpose: string;
  useWhen: string;
  avoidWhen: string;
  /** Fields the pattern reads, as the guide lists them. */
  fields: string;
  defaults: PatternDefaults;
  /** A minimal key snapshot in spec text. */
  example: string;
  /** False until the engine can do it; the spec checker then names the phase it arrives in. */
  supported: boolean;
  arrivesIn?: string;
  /** The look of its main element, whatever the snapshot's look (which then applies to the items). */
  mainLook?: 'emblem' | 'box';
  /** The look of its items, whatever the snapshot's look. */
  itemLook?: 'box';
  /** Its items are children of its main element (the box they fill). */
  itemsInside?: boolean;
  /** Its items are elements shown earlier (it rearranges them), not new ones. */
  reusesItems?: boolean;
  /** The optional fields it acts on; the checker refuses the others, so a revision cannot look applied and do nothing. */
  reads: readonly PatternField[];
  /** Say lines the key snapshot needs. */
  beats: (snapshot: SpecKeySnapshot) => number;
  /** How the say lines are counted, for the checker's message. */
  sayRule: string;
  compile: (snapshot: SpecKeySnapshot, context: PatternContext) => PatternOutput;
}

const SIZE_FACTOR: Record<SpecSize, number> = { hero: 1.6, large: 1.25, normal: 1, small: 0.75 };
/** Widest box a size token gives, in design pixels (the frame is 1920 wide). */
const MAX_TOKEN_WIDTH = 1760;

/** The size token as a box for these elements, or nothing for the kind's own size. */
export function sizeFor(token: SpecSize | undefined, ids: string[], context: PatternContext): { size?: Size } {
  const first = ids[0];
  if (!token || token === 'normal' || !first) return {};
  const base = context.baseSize(first);
  // A size token never makes an element wider than MAX_TOKEN_WIDTH: a long statement stays inside the frame.
  const factor = Math.min(SIZE_FACTOR[token], Math.max(1, MAX_TOKEN_WIDTH / base.width));
  return { size: { width: Math.round(base.width * factor), height: Math.round(base.height * factor) } };
}

const revealOf = (snapshot: SpecKeySnapshot, pattern: PatternDefaults): SpecReveal =>
  snapshot.reveal === 'typing' ? 'one-by-one' : (snapshot.reveal ?? pattern.reveal ?? 'one-by-one');
const itemIds = (snapshot: SpecKeySnapshot, context: PatternContext) =>
  [...snapshot.items, ...(snapshot.columns ?? []).flat()].map((item) => context.idOf(item.label));
const perItem = (defaults: PatternDefaults) => (snapshot: SpecKeySnapshot) =>
  revealOf(snapshot, defaults) === 'together' ? 1 : snapshot.items.length + (snapshot.columns ?? []).flat().length;

/** The main element must be on screen already, shown by an earlier key snapshot. */
function needsMain(snapshot: SpecKeySnapshot, context: PatternContext, pattern: string): string[] {
  if (!snapshot.main) return [`pattern "${pattern}" needs a main element`];
  if (!context.shown.has(context.idOf(snapshot.main.label))) {
    return [`"${snapshot.main.label}" is not on screen yet; show it first, for example with an intro key snapshot`];
  }
  return [];
}

function needsItems(snapshot: SpecKeySnapshot, pattern: string): string[] {
  if (snapshot.items.length + (snapshot.columns ?? []).flat().length > 0) return [];
  return [
    `pattern "${pattern}" needs new items. Bringing items already on screen together around a hub is regroup-circle`,
  ];
}

/** `lines` or `line` + `together` for a reveal step, from the say list. */
function revealLines(snapshot: SpecKeySnapshot, reveal: SpecReveal, from = 0) {
  const say = snapshot.say.slice(from);
  return reveal === 'together' ? { together: true, line: say[0] ?? '' } : { lines: say };
}

const why = (snapshot: SpecKeySnapshot, pattern: string) => `pattern ${pattern}${snapshot.name ? ` (${snapshot.name})` : ''}`;

const intro: Pattern = {
  name: 'intro',
  reads: ['size', 'reveal'],
  purpose: 'One element alone and large: the subject of the story or of a new scene.',
  useWhen: 'Opening the story (the first key snapshot is always an intro) or opening a new subject.',
  avoidWhen: 'The element is already on screen; build on it with another pattern instead.',
  fields: 'main (required) · look · size (default hero) · reveal: typing (look text only: typed in letter by letter while the line is spoken)',
  defaults: { size: 'hero' },
  example: '- pattern: intro\n- main: AI Media Library (layers)\n- say: Meet the AI Media Library.',
  supported: true,
  beats: () => 1,
  sayRule: 'one line',
  compile: (snapshot, context) => {
    if (!snapshot.main) return { steps: [], issues: ['pattern "intro" needs a main element'] };
    const issues = snapshot.items.length > 0 || snapshot.columns ? ['pattern "intro" shows only its main element; move the items to the next key snapshot'] : [];
    const main = context.idOf(snapshot.main.label);
    const size = sizeFor(snapshot.size ?? 'hero', [main], context);
    const line = snapshot.say[0] ?? '';
    const typed = snapshot.reveal === 'typing';
    if (typed && snapshot.look !== 'text') issues.push('reveal "typing" needs look: text');
    if (snapshot.reveal && !typed) issues.push(`pattern "intro" shows one element; reveal "${snapshot.reveal}" does not apply`);
    const words = typed ? { typing: true } : {};
    if (!context.started) return { start: { show: [main], ...size, line, ...words }, steps: [], issues };
    if (context.shown.has(main)) issues.push(`"${snapshot.main.label}" is already on screen; an intro shows a new element`);
    return { steps: [{ verb: 'travel', to: 'right', enter: [main], ...size, line, ...words, why: why(snapshot, 'intro') }], issues };
  },
};

const titleAndColumnsDefaults: PatternDefaults = { reveal: 'one-by-one', lines: false };
const titleAndColumns: Pattern = {
  name: 'title-and-columns',
  reads: ['size', 'reveal', 'lines'],
  purpose: 'The main element moves to the top and stays there as a title; items appear under it in one or two columns.',
  useWhen: 'Listing the capabilities, parts or points of one subject, without showing relations between them.',
  avoidWhen: 'The items relate to the main element in different ways (use hub-and-spoke), or there is no subject.',
  fields: 'main (required, on screen) · columns: left items | right items (or items for one column) · reveal (default one by one) · lines (default no) · size',
  defaults: titleAndColumnsDefaults,
  example: '- pattern: title-and-columns\n- main: AI Media Library\n- columns: Face detection (scan-face), Search (search) | Analysis (chart-bar), Data extraction (database)\n- say:\n  - (one line per item)',
  supported: true,
  beats: perItem(titleAndColumnsDefaults),
  sayRule: 'one line per item, or one line with reveal together',
  compile: (snapshot, context) => {
    const issues = [...needsMain(snapshot, context, 'title-and-columns'), ...needsItems(snapshot, 'title-and-columns')];
    const columns = snapshot.columns ?? [];
    if (columns.length > 2) issues.push('title-and-columns takes one or two columns');
    if (issues.length > 0 || !snapshot.main) return { steps: [], issues };
    const children = itemIds(snapshot, context);
    const step: VerbStep = {
      verb: 'explain',
      main: context.idOf(snapshot.main.label),
      children,
      layout: 'columns',
      // With items and no columns, one column under the title.
      split: columns.length === 2 ? (columns[0]?.length ?? 0) : children.length,
      mainAt: 'top',
      settleFirst: true,
      connect: snapshot.lines ?? false,
      ...revealLines(snapshot, revealOf(snapshot, titleAndColumnsDefaults)),
      ...sizeFor(snapshot.size, children, context),
      why: why(snapshot, 'title-and-columns'),
    };
    return { steps: [step], issues };
  },
};

const gridDefaults: PatternDefaults = { reveal: 'one-by-one' };
const gridCatalogue: Pattern = {
  name: 'grid-catalogue',
  reads: ['size', 'reveal', 'arrange'],
  purpose: 'Items of equal weight in a grid, row or column, with no main element.',
  useWhen: 'A set of peers: products, features, risks, team members.',
  avoidWhen: 'The items belong to a subject on screen (use title-and-columns or hub-and-spoke).',
  fields: 'items (required) · arrange (default grid) · reveal (default one by one) · size',
  defaults: gridDefaults,
  example: '- pattern: grid-catalogue\n- items: Photos (image), Videos (video), Documents (file-text)\n- say:\n  - (one line per item)',
  supported: true,
  beats: perItem(gridDefaults),
  sayRule: 'one line per item, or one line with reveal together',
  compile: (snapshot, context) => {
    const issues = needsItems(snapshot, 'grid-catalogue');
    if (snapshot.main) issues.push('grid-catalogue has no main element; use title-and-columns for a subject and its items');
    if (!context.started) issues.push('open the story with an intro key snapshot first');
    if (issues.length > 0) return { steps: [], issues };
    const group = itemIds(snapshot, context);
    const arrange = snapshot.arrange ?? 'grid';
    const size = sizeFor(snapshot.size, group, context);
    if (revealOf(snapshot, gridDefaults) === 'together') {
      return { steps: [{ verb: 'travel', to: 'right', enter: group, arrange, ...size, line: snapshot.say[0] ?? '', why: why(snapshot, 'grid-catalogue') }], issues };
    }
    const grow: VerbStep = { verb: 'grow', group, lines: snapshot.say, arrange, ...size, ...(context.opensScene ? { clear: true } : {}), why: why(snapshot, 'grid-catalogue') };
    return { steps: [grow], issues };
  },
};

const hubDefaults: PatternDefaults = { reveal: 'one-by-one', lines: true };
const hubAndSpoke: Pattern = {
  name: 'hub-and-spoke',
  reads: ['size', 'reveal', 'lines'],
  purpose: 'The main element in the centre with its items on a ring around it, a line from it to each.',
  useWhen: 'Showing how parts relate to, serve or depend on one central thing.',
  avoidWhen: 'A plain list of points (use title-and-columns): the lines would claim relations that are not there.',
  fields: 'main (required, on screen) · items (required) · reveal (default one by one) · lines (default yes) · size',
  defaults: hubDefaults,
  example: '- pattern: hub-and-spoke\n- main: Platform\n- items: Payments (wallet), Search (search), Mobile (smartphone)\n- say:\n  - (one line per item)',
  supported: true,
  beats: perItem(hubDefaults),
  sayRule: 'one line per item, or one line with reveal together',
  compile: (snapshot, context) => {
    const issues = [...needsMain(snapshot, context, 'hub-and-spoke'), ...needsItems(snapshot, 'hub-and-spoke')];
    if (issues.length > 0 || !snapshot.main) return { steps: [], issues };
    const children = itemIds(snapshot, context);
    const step: VerbStep = {
      verb: 'explain',
      main: context.idOf(snapshot.main.label),
      children,
      layout: 'around',
      mainAt: 'center',
      connect: snapshot.lines ?? true,
      ...revealLines(snapshot, revealOf(snapshot, hubDefaults)),
      ...sizeFor(snapshot.size, children, context),
      why: why(snapshot, 'hub-and-spoke'),
    };
    return { steps: [step], issues };
  },
};

const zoomInto: Pattern = {
  name: 'zoom-into',
  reads: ['size'],
  purpose: 'The camera moves into one element on screen; its detail (items) appears inside the zoomed view.',
  useWhen: 'A quick closer look at one part, before moving on.',
  avoidWhen: 'The story continues about that part for several key snapshots (use rail-detail).',
  fields: 'main (required, on screen) · items (detail, optional) · size',
  defaults: {},
  example: '- pattern: zoom-into\n- main: Face detection\n- items: Faces (user), Groups (users)\n- say: Look closer at face detection.',
  supported: true,
  beats: () => 1,
  sayRule: 'one line',
  compile: (snapshot, context) => {
    const issues = needsMain(snapshot, context, 'zoom-into');
    if (issues.length > 0 || !snapshot.main) return { steps: [], issues };
    const reveal = itemIds(snapshot, context);
    const step: VerbStep = {
      verb: 'zoom',
      into: context.idOf(snapshot.main.label),
      // Everything else fades in place first (an interim snapshot), then the camera moves.
      fadeFirst: true,
      ...(reveal.length > 0 ? { reveal, ...sizeFor(snapshot.size, reveal, context) } : {}),
      line: snapshot.say[0] ?? '',
      why: why(snapshot, 'zoom-into'),
    };
    return { steps: [step], issues };
  },
};

/** Id of the icon part of an icon-label card (see `expandCards`). */
const iconPartId = (id: string) => `${id}-icon`;

const railDefaults: PatternDefaults = { reveal: 'one-by-one', lines: false };
const railDetail: Pattern = {
  name: 'rail-detail',
  reads: ['size', 'reveal', 'lines'],
  purpose: 'Focus on one element: its icon moves to a rail on the left and grows, its label and the rest leave; its detail items appear on the right.',
  useWhen: 'The story moves on to one part and stays with it: its features, steps or facts.',
  avoidWhen: 'A brief look before going back (use zoom-into).',
  fields: 'main (required, on screen) · items (required; look text for lines of text) · reveal (default one by one) · lines (connectors, default no) · size',
  defaults: railDefaults,
  example: '- pattern: rail-detail\n- main: Face detection\n- items: Finds faces (scan-face), Groups people (users)\n- say:\n  - Let us look at face detection.\n  - (then one line per item)',
  supported: true,
  beats: (snapshot) => 1 + perItem(railDefaults)(snapshot),
  sayRule: 'one line while it moves to the rail, then one per item (or one more with reveal together)',
  compile: (snapshot, context) => {
    const issues = [...needsMain(snapshot, context, 'rail-detail'), ...needsItems(snapshot, 'rail-detail')];
    if (issues.length > 0 || !snapshot.main) return { steps: [], issues };
    const main = context.idOf(snapshot.main.label);
    const children = itemIds(snapshot, context);
    const steps: VerbStep[] = [
      // The icon flies to the rail and grows; the label and everything else leave.
      { verb: 'decompose', from: main, keep: ['icon'], into: 'rail', fadeFirst: true, line: snapshot.say[0] ?? '', interim: true, why: why(snapshot, 'rail-detail') },
      {
        verb: 'explain',
        main: iconPartId(main),
        children,
        layout: 'right',
        connect: snapshot.lines ?? false,
        ...revealLines(snapshot, revealOf(snapshot, railDefaults), 1),
        ...sizeFor(snapshot.size, children, context),
        why: why(snapshot, 'rail-detail'),
      },
    ];
    return { steps, issues };
  },
};

const regroupCircle: Pattern = {
  name: 'regroup-circle',
  reads: ['size'],
  purpose: 'Items already on screen drop their labels; their icons gather on a circle and the main element enters its centre, as its icon above its label with no card.',
  useWhen: 'After listing separate capabilities, showing that they form one whole (the product, the team, the platform).',
  avoidWhen: 'The items are new (use hub-and-spoke), or they have no icons.',
  fields: 'main (required, new: the hub) · items (required, all shown before, with icons) · size (of the icons and hub on the circle)',
  defaults: {},
  example: '- pattern: regroup-circle\n- main: Media library (library)\n- items: Faces, Search, Analysis\n- say: Together, they make one media library.',
  supported: true,
  mainLook: 'emblem',
  reusesItems: true,
  beats: () => 1,
  sayRule: 'one line',
  compile: (snapshot, context) => {
    const issues: string[] = [];
    const items = itemIds(snapshot, context);
    if (!snapshot.main) issues.push('pattern "regroup-circle" needs a main element: the hub that enters the centre');
    else if (context.shown.has(context.idOf(snapshot.main.label))) {
      issues.push(`"${snapshot.main.label}" is already on screen; the hub of regroup-circle is a new element`);
    }
    if (items.length < 3) issues.push('pattern "regroup-circle" needs at least three items shown before');
    const missing = [...snapshot.items, ...(snapshot.columns ?? []).flat()].filter((item) => !context.shown.has(context.idOf(item.label)));
    if (missing.length > 0) {
      issues.push(`${missing.map((item) => `"${item.label}"`).join(', ')} not shown before: regroup-circle gathers items an earlier key snapshot showed`);
    }
    if (issues.length > 0 || !snapshot.main) return { steps: [], issues };
    const hub = context.idOf(snapshot.main.label);
    // The labels fade in place first (an interim snapshot), then the icons gather.
    const scale = snapshot.size ? { scale: SIZE_FACTOR[snapshot.size] } : {};
    const step: VerbStep = { verb: 'regroup', group: items, hub, fadeFirst: true, ...scale, line: snapshot.say[0] ?? '', why: why(snapshot, 'regroup-circle') };
    return { steps: [step], issues };
  },
};

/** The box patterns: titled boxes (groups) laid out by the `boxes` verb. */
const boxesSideBySide: Pattern = {
  name: 'boxes-side-by-side',
  reads: [],
  purpose: 'Titled boxes side by side. The main box appears (if new) and gains its items, one by one; the row shrinks to make room as boxes grow or join.',
  useWhen: 'Two or three parts that each contain things (frontend and backend, teams, plans), built up box by box.',
  avoidWhen: 'The items are not inside anything (use title-and-columns), or they relate to one centre (use hub-and-spoke).',
  fields: 'main (required: the box, new or already in the row) · items (its contents, new; may be empty)',
  defaults: { reveal: 'one-by-one' },
  example: '- pattern: boxes-side-by-side\n- main: Frontend (monitor)\n- items: Web app (globe), Mobile app (smartphone)\n- say:\n  - (one line per item)',
  supported: true,
  mainLook: 'box',
  itemsInside: true,
  beats: (snapshot) => Math.max(snapshot.items.length + (snapshot.columns ?? []).flat().length, 1),
  sayRule: 'one line per item, or one line when it has no items',
  compile: (snapshot, context) => {
    if (!snapshot.main) return { steps: [], issues: ['pattern "boxes-side-by-side" needs a main element: the box'] };
    const box = context.idOf(snapshot.main.label);
    const isNew = !context.shown.has(box);
    if (!isNew && !context.boxRow.includes(box)) {
      return { steps: [], issues: [`"${snapshot.main.label}" is on screen but not as a box; a box is first shown by boxes-side-by-side or text-boxes`] };
    }
    const row = isNew ? [...context.boxRow, box] : [...context.boxRow];
    const add = itemIds(snapshot, context);
    const step: VerbStep = {
      verb: 'boxes',
      boxes: row,
      fill: box,
      ...(add.length > 0 ? { add } : {}),
      lines: add.length > 0 ? snapshot.say : [snapshot.say[0] ?? ''],
      ...(context.header ? { header: context.header } : {}),
      why: why(snapshot, 'boxes-side-by-side'),
    };
    return { steps: [step], issues: [], boxRow: row };
  },
};

const textBoxes: Pattern = {
  name: 'text-boxes',
  reads: ['size'],
  purpose: 'Two to four words in large boxes side by side, centred: the parts before their contents. text-to-containers turns them into containers next.',
  useWhen: 'Naming the parts first (Frontend, Backend), before showing what each holds.',
  avoidWhen: 'The parts can show their contents straight away (use boxes-side-by-side).',
  fields: 'items (required: the boxes, new) · size (default large)',
  defaults: { size: 'large' },
  example: '- pattern: text-boxes\n- items: Frontend, Backend\n- say: Every app has two halves.',
  supported: true,
  itemLook: 'box',
  beats: () => 1,
  sayRule: 'one line',
  compile: (snapshot, context) => {
    const row = itemIds(snapshot, context);
    if (row.length < 2 || row.length > 4) return { steps: [], issues: ['pattern "text-boxes" needs two to four items: the boxes'] };
    const step: VerbStep = {
      verb: 'boxes',
      boxes: [...context.boxRow, ...row],
      lines: [snapshot.say[0] ?? ''],
      align: 'center',
      scale: SIZE_FACTOR[snapshot.size ?? 'large'],
      ...(context.header ? { header: context.header } : {}),
      why: why(snapshot, 'text-boxes'),
    };
    return { steps: [step], issues: [], boxRow: [...context.boxRow, ...row] };
  },
};

const textToContainers: Pattern = {
  name: 'text-to-containers',
  reads: [],
  purpose: 'Text boxes on screen grow into titled containers in columns: the word becomes the title at the top, with room kept for the items to come.',
  useWhen: 'After text-boxes, before boxes-side-by-side fills each container.',
  avoidWhen: 'The boxes were not shown as text-boxes.',
  fields: 'items (required: the text boxes, shown before)',
  defaults: {},
  example: '- pattern: text-to-containers\n- items: Frontend, Backend\n- say: Each half holds its own parts.',
  supported: true,
  reusesItems: true,
  beats: () => 1,
  sayRule: 'one line',
  compile: (snapshot, context) => {
    const row = itemIds(snapshot, context);
    const missing = snapshot.items.filter((item) => !context.boxRow.includes(context.idOf(item.label)));
    if (row.length === 0 || missing.length > 0) {
      const names = missing.map((item) => `"${item.label}"`).join(', ');
      return { steps: [], issues: [`pattern "text-to-containers" turns boxes on screen into containers; ${names || 'its items'} are not boxes shown before (use text-boxes first)`] };
    }
    const step: VerbStep = {
      verb: 'boxes',
      boxes: [...context.boxRow],
      room: 'all',
      lines: [snapshot.say[0] ?? ''],
      ...(context.header ? { header: context.header } : {}),
      why: why(snapshot, 'text-to-containers'),
    };
    return { steps: [step], issues: [] };
  },
};

export const PATTERNS: readonly Pattern[] = [
  intro,
  titleAndColumns,
  gridCatalogue,
  hubAndSpoke,
  zoomInto,
  railDetail,
  regroupCircle,
  boxesSideBySide,
  textBoxes,
  textToContainers,
];

export function findPattern(name: string | undefined): Pattern | undefined {
  return PATTERNS.find((pattern) => pattern.name === name);
}

/** The catalogue as the spec guide shows it to a model. */
export function patternCatalogueText(): string {
  return PATTERNS.map((pattern) =>
    [
      `### ${pattern.name}${pattern.supported ? '' : ` (not supported yet, ${pattern.arrivesIn ?? 'later'})`}`,
      pattern.purpose,
      `- Use when: ${pattern.useWhen}`,
      `- Avoid when: ${pattern.avoidWhen}`,
      ...(pattern.supported ? [`- Fields: ${pattern.fields}`, '', '```', pattern.example, '```'] : []),
    ].join('\n'),
  ).join('\n\n');
}
