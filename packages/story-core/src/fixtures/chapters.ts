import { applyLine, requireFills, type StoryPreset } from '../preset';
import { measureLayout } from '../layout';
import {
  DEMO_FRAME,
  SCHEMA_VERSION,
  type Element,
  type ElementState,
  type FrameLayout,
  type LayoutChild,
  type Project,
  type SlotContent,
  type Snapshot,
  type StoryMenu,
} from '../types';

const HOLD = 2.4;
const MOVE = 1.2;
const HIDDEN = 0.4;
/** Draw the full card into the interim still. More than twice the previous 0.35s pass. */
const INSET = 1;
/** The interim still is not held. The next move starts as the draw-in lands. */
const INTERIM_HOLD = 0;

export const CHAPTER_IDS = ['chapter-1', 'chapter-2', 'chapter-3'] as const;
type ChapterId = (typeof CHAPTER_IDS)[number];
type ChapterLine = ChapterId | 'full' | 'menu';

const CHAPTER_SLOTS = [
  { id: 'chapter-1' as const, role: 'Opens as one card, then its icon parks in the rail' },
  { id: 'chapter-2' as const, role: 'Slides in as the next card' },
  { id: 'chapter-3' as const, role: 'Slides in after the second icon parks' },
];

const CHAPTER_LINES = [
  { id: 'full' as const, role: 'The opening card fills the frame', text: 'One card: a big icon and the problem.' },
  { id: 'chapter-1' as const, role: 'The card draws in', text: 'The card draws in and leaves the rail clear.' },
  { id: 'chapter-2' as const, role: 'After the first icon parks', text: 'The icon takes the rail, and the approach slides in.' },
  { id: 'chapter-3' as const, role: 'After the second icon parks', text: 'The result takes the stage, and every step has a name.' },
  { id: 'menu' as const, role: 'The rail stays and becomes a menu', text: 'The icons stay. Choose one.' },
];

export const CHAPTER_SNAPSHOTS = {
  hidden: 'snap-chapters-hidden',
  full: 'snap-chapters-full',
  'chapter-1': 'snap-chapter-1',
  'chapter-2': 'snap-chapter-2',
  'chapter-3': 'snap-chapter-3',
  'static-1': 'snap-chapters-static-1',
  'static-2': 'snap-chapters-static-2',
  'static-3': 'snap-chapters-static-3',
  settled: 'snap-chapters-settled',
  menu: 'snap-chapters-menu',
  'menu-1': 'snap-chapters-menu-1',
  'menu-2': 'snap-chapters-menu-2',
} as const;

/**
 * Focus variant for the three-chapter demo: hidden hold, the full card, the interim
 * card, the later chapters, the summary, and the moves between them.
 * 0.4 + 2.4 * 4 + 0 + 1.2 * 4 + 1 = 15.8
 */
export const CHAPTERS_DURATION_SECONDS = durationFor(CHAPTER_IDS.length);

/** Rail variant has the same beat count. Its last still keeps every icon in the rail. */
export const CHAPTERS_RAIL_DURATION_SECONDS = CHAPTERS_DURATION_SECONDS;

/** One row: the rail column and the paper share a top and a bottom. */
const FRAME = { x: 64, y: 72, width: 1792, height: 936 };
const RAIL_WIDTH = 240;
const COLUMN_GAP = 56;
const MINI_ICON = 140;
const MINI_LABEL = { width: 200, height: 56 };
const MINI_GAP = 12;
const HERO_ICON_SIZE = 300;
const NOTE_HEIGHT = 560;
const ENTER_SHIFT = 1620;
/** Same card as the first chapter, filling the frame before the rail exists. */
const FULL_PLATE = { x: 48, y: 48, width: 1824, height: 984 };
const FULL_ICON = { x: 138, y: 390, width: 300, height: 300 };
const FULL_COPY = { x: 528, y: 260, width: 1244, height: 560 };

const SUMMARY_TITLE = 'Summary';
const SUMMARY_BODY = 'One brief, three steps, and a team that can walk them in order.';
const SUMMARY_CHOICE = 'summary';

export const CHAPTER_CONTENT: Record<ChapterId, SlotContent> = {
  'chapter-1': {
    kind: 'chapter',
    icon: 'sun',
    label: 'Problem',
    title: 'The brief is fuzzy',
    body: 'The team can see the goal, and the goal is still one long paragraph.',
  },
  'chapter-2': {
    kind: 'chapter',
    icon: 'leaf',
    label: 'Approach',
    title: 'Cut it into steps',
    body: 'Each step is one picture: an icon, a title, and a short note.',
  },
  'chapter-3': {
    kind: 'chapter',
    icon: 'bolt',
    label: 'Result',
    title: 'Each step has a name',
    body: 'Problem, approach, and result line up on the left, in that order.',
  },
};

/**
 * Chapters share one grid: a rail column and a paper. The column holds as many
 * mini-cards as the story has, packed from the paper's top to its bottom.
 * Playback opens each chapter with its icon in the paper, then parks that icon
 * in the column. The closing still is a summary with no icon in the paper.
 * Static mode keeps every mini-card in the column and swaps only the note:
 * each chapter, then the same summary.
 */
export const chaptersPreset: StoryPreset<ChapterId, ChapterLine> = {
  id: 'preset-chapters',
  title: 'Chapters',
  summary:
    'Each chapter is one key frame. The last still is a summary: every mini-card stays in the rail, and the note has no icon.',
  slots: CHAPTER_SLOTS,
  lines: CHAPTER_LINES,
  create(content, lines) {
    return chaptersProject(
      CHAPTER_IDS.map((id) => chapterOf(id, requireFills(CHAPTER_SLOTS, content)[id])),
      { variant: 'focus', lines: spokenLines(lines) },
    );
  },
};

export const chaptersRailPreset: StoryPreset<ChapterId, ChapterLine> = {
  id: 'preset-chapters-rail',
  title: 'Launch review',
  summary: 'A launch review. Every icon stays in the column, and choosing one slides that part into the paper.',
  slots: CHAPTER_SLOTS,
  lines: CHAPTER_LINES,
  create(content, lines) {
    return chaptersProject(
      CHAPTER_IDS.map((id) => chapterOf(id, requireFills(CHAPTER_SLOTS, content)[id])),
      { variant: 'rail', lines: spokenLines(lines) },
    );
  },
};

export function chaptersStory(): Project {
  return chaptersPreset.create(CHAPTER_CONTENT);
}

const LAUNCH_CONTENT: Record<ChapterId, SlotContent> = {
  'chapter-1': {
    kind: 'chapter',
    icon: 'flag',
    label: 'Audience',
    title: 'Who it is for',
    body: 'The launch is for team leads who present the same update every week.',
  },
  'chapter-2': {
    kind: 'chapter',
    icon: 'users',
    label: 'Message',
    title: 'One line they remember',
    body: 'The update names the change, the date, and what the team does next.',
  },
  'chapter-3': {
    kind: 'chapter',
    icon: 'check',
    label: 'Ask',
    title: 'What they should do',
    body: 'Each person leaves with one action and the date it is due.',
  },
};

export function chaptersRailStory(): Project {
  return chaptersRailPreset.create(LAUNCH_CONTENT, {
    full: 'One card: who the launch is for.',
    'chapter-1': 'The card draws in and leaves the column clear.',
    'chapter-2': 'The audience icon parks, and the message slides in.',
    'chapter-3': 'The ask takes the stage.',
    menu: 'The icons stay. Open one.',
  });
}

/** One chapter the preset can be filled with. The count is the number of mini-cards. */
export interface ChapterFill {
  id: string;
  icon: string;
  label: string;
  title: string;
  body: string;
}

/**
 * Build a chapters story for any number of steps. Three is the demo.
 * A fourth fill adds a fourth mini-card in the same column and a fourth static note.
 */
export function chaptersProject(
  chapters: ChapterFill[],
  options?: { variant?: 'focus' | 'rail'; lines?: Partial<Record<string, string>>; storyId?: string },
): Project {
  if (chapters.length === 0) throw new Error('Chapters needs at least one step');
  const variant = options?.variant ?? 'focus';
  const say = (id: string, fallback: string) => options?.lines?.[id] ?? fallback;
  const sceneId = variant === 'focus' ? 'scene-chapters' : 'scene-chapters-rail';
  const measured = measureChapters(chapters);
  const elements = [...chapters.flatMap(chapterElements), ...summaryElements()];
  const snapshots: Snapshot[] = [
    { id: CHAPTER_SNAPSHOTS.hidden, title: 'Start', states: statesFor(chapters, measured, roles(chapters.length, 'hidden')) },
    {
      id: CHAPTER_SNAPSHOTS.full,
      title: chapters[0]?.title ?? 'Chapter',
      states: statesFor(chapters, measured, roles(chapters.length, 'full')),
    },
    {
      id: beatSnapshotId(chapters[0]?.id ?? 'chapter-1'),
      title: chapters[0]?.title ?? 'Chapter',
      layout: heroLayout(chapters, measured, 0),
      states: statesFor(chapters, measured, roles(chapters.length, 'hero', 0)),
    },
  ];
  const speech = [
    { id: 'seg-chapters-hidden', text: '', durationSeconds: HIDDEN },
    { id: 'seg-chapters-full', text: say('full', 'One card: a big icon and the problem.'), durationSeconds: HOLD },
    {
      id: speechId(chapters[0]?.id ?? 'chapter-1'),
      text: say(chapters[0]?.id ?? 'chapter-1', 'The card draws in and leaves the rail clear.'),
      durationSeconds: INTERIM_HOLD,
    },
  ];
  const beats: Array<{ id: string; snapshotId: string; speechSegmentId: string; kind?: 'interim' }> = [
    { id: 'beat-chapters-hidden', snapshotId: CHAPTER_SNAPSHOTS.hidden, speechSegmentId: 'seg-chapters-hidden' },
    { id: 'beat-chapters-full', snapshotId: CHAPTER_SNAPSHOTS.full, speechSegmentId: 'seg-chapters-full' },
    {
      id: `beat-${chapters[0]?.id ?? 'chapter-1'}`,
      snapshotId: beatSnapshotId(chapters[0]?.id ?? 'chapter-1'),
      speechSegmentId: speechId(chapters[0]?.id ?? 'chapter-1'),
      kind: 'interim',
    },
  ];
  const transitions: Array<{ id: string; from: string; to: string; ease: 'arrive' | 'settle'; durationSeconds?: number }> = [
    { id: 'tx-chapters-appear', from: CHAPTER_SNAPSHOTS.hidden, to: CHAPTER_SNAPSHOTS.full, ease: 'arrive' },
    {
      id: 'tx-chapters-inset',
      from: CHAPTER_SNAPSHOTS.full,
      to: beatSnapshotId(chapters[0]?.id ?? 'chapter-1'),
      ease: 'settle',
      durationSeconds: INSET,
    },
  ];
  for (let index = 1; index < chapters.length; index += 1) {
    const chapter = chapters[index];
    if (!chapter) continue;
    const previous = chapters[index - 1];
    snapshots.push({
      id: beatSnapshotId(chapter.id),
      title: chapter.title,
      layout: heroLayout(chapters, measured, index),
      states: statesFor(chapters, measured, roles(chapters.length, 'hero', index)),
    });
    speech.push({
      id: speechId(chapter.id),
      text: say(chapter.id, 'The next step takes the stage.'),
      durationSeconds: HOLD,
    });
    beats.push({
      id: `beat-${chapter.id}`,
      snapshotId: beatSnapshotId(chapter.id),
      speechSegmentId: speechId(chapter.id),
    });
    transitions.push({
      id: `tx-${previous?.id ?? 'chapter'}-park`,
      from: beatSnapshotId(previous?.id ?? chapter.id),
      to: beatSnapshotId(chapter.id),
      ease: 'settle',
    });
  }
  const last = chapters[chapters.length - 1];
  if (!last) throw new Error('Chapters needs at least one step');
  if (variant === 'focus') {
    chapters.forEach((chapter, index) => {
      snapshots.push({
        id: staticSnapshotId(chapter.id),
        title: chapter.title,
        layout: staticLayout(chapters, measured, index),
        states: staticChapterBoard(chapters, measured, index),
      });
    });
    snapshots.push({
      id: CHAPTER_SNAPSHOTS.settled,
      title: SUMMARY_TITLE,
      layout: measured.summaryLayout,
      states: summaryBoard(chapters, measured),
    });
    speech.push({
      id: 'seg-chapters-settled',
      text: 'The steps stay on the left. This is the story in one line.',
      durationSeconds: HOLD,
    });
    beats.push({
      id: 'beat-chapters-settled',
      snapshotId: CHAPTER_SNAPSHOTS.settled,
      speechSegmentId: 'seg-chapters-settled',
    });
    transitions.push({
      id: 'tx-chapters-settled',
      from: beatSnapshotId(last.id),
      to: CHAPTER_SNAPSHOTS.settled,
      ease: 'settle',
    });
  } else {
    chapters.forEach((chapter, index) => {
      const id = index === chapters.length - 1 ? CHAPTER_SNAPSHOTS.menu : menuSnapshotId(chapter.id);
      snapshots.push({
        id,
        title: index === chapters.length - 1 ? 'Open one' : chapter.title,
        layout: noteLayout(chapters, measured, pieceId(chapter.id, 'plate'), pieceId(chapter.id, 'copy')),
        states: noteBoard(chapters, measured, index),
      });
    });
    speech.push({ id: 'seg-chapters-menu', text: say('menu', 'The icons stay. Choose one.'), durationSeconds: HOLD });
    beats.push({ id: 'beat-chapters-menu', snapshotId: CHAPTER_SNAPSHOTS.menu, speechSegmentId: 'seg-chapters-menu' });
    transitions.push({
      id: 'tx-chapters-menu',
      from: beatSnapshotId(last.id),
      to: CHAPTER_SNAPSHOTS.menu,
      ease: 'settle',
    });
  }
  return {
    schemaVersion: SCHEMA_VERSION,
    frame: DEMO_FRAME,
    speech: { segments: speech },
    story: {
      id: options?.storyId ?? (variant === 'focus' ? 'story-chapters' : 'story-chapters-rail'),
      elements,
      snapshots,
      sceneIds: [sceneId],
      scenes: { [sceneId]: { id: sceneId, beats } },
      transitions: transitions.map((transition) => ({
        id: transition.id,
        fromSnapshotId: transition.from,
        toSnapshotId: transition.to,
        durationSeconds: transition.durationSeconds ?? MOVE,
        ease: transition.ease,
      })),
      menu: variant === 'focus' ? focusMenu(chapters) : railMenu(chapters),
    },
  };
}

function spokenLines(lines: Partial<Record<ChapterLine, string>> | undefined): Partial<Record<string, string>> {
  return Object.fromEntries(CHAPTER_LINES.map((line) => [line.id, applyLine(CHAPTER_LINES, line.id, lines)]));
}

function focusMenu(chapters: ChapterFill[]): StoryMenu {
  return {
    snapshotId: CHAPTER_SNAPSHOTS.settled,
    defaultChoiceId: SUMMARY_CHOICE,
    presentation: 'rearrange',
    motion: 'return',
    choices: [
      ...chapters.map((chapter) => ({
        id: chapter.id,
        label: chapter.label,
        triggerIds: [pieceId(chapter.id, 'icon'), pieceId(chapter.id, 'label')],
        panelIds: [pieceId(chapter.id, 'plate'), pieceId(chapter.id, 'copy')],
        snapshotId: staticSnapshotId(chapter.id),
      })),
      {
        id: SUMMARY_CHOICE,
        label: SUMMARY_TITLE,
        triggerIds: [],
        panelIds: ['summary-plate', 'summary-copy'],
        snapshotId: CHAPTER_SNAPSHOTS.settled,
      },
    ],
  };
}

function railMenu(chapters: ChapterFill[]): StoryMenu {
  const last = chapters[chapters.length - 1];
  return {
    snapshotId: CHAPTER_SNAPSHOTS.menu,
    defaultChoiceId: last?.id ?? 'chapter-1',
    presentation: 'rearrange',
    choices: chapters.map((chapter, index) => ({
      id: chapter.id,
      label: chapter.label,
      triggerIds: [pieceId(chapter.id, 'icon'), pieceId(chapter.id, 'label')],
      panelIds: [pieceId(chapter.id, 'plate'), pieceId(chapter.id, 'copy')],
      snapshotId: index === chapters.length - 1 ? CHAPTER_SNAPSHOTS.menu : menuSnapshotId(chapter.id),
    })),
  };
}

interface MeasuredChapters {
  block: number;
  iconSize: number;
  labelHeight: number;
  paper: ElementState;
  icons: ElementState[];
  labels: ElementState[];
  heroIcon: ElementState;
  heroCopy: ElementState;
  noteCopy: ElementState;
  summaryLayout: FrameLayout;
}

function measureChapters(chapters: ChapterFill[]): MeasuredChapters {
  const block = miniBlockHeight(chapters.length, FRAME.height);
  const iconSize = Math.min(MINI_ICON, Math.max(48, block - MINI_GAP - 36));
  const labelHeight = Math.min(MINI_LABEL.height, Math.max(24, block - MINI_GAP - iconSize));
  const summaryLayout = noteLayout(chapters, { block, iconSize, labelHeight }, 'summary-plate', 'summary-copy');
  const placed = measureLayout(summaryLayout);
  const paper = placed['summary-plate'];
  const noteCopy = placed['summary-copy'];
  if (!paper || !noteCopy) throw new Error('Chapters grid did not place the paper');
  const hero = measureLayout(heroInner(), paper);
  const heroIcon = hero['hero-icon'];
  const heroCopy = hero['hero-copy'];
  if (!heroIcon || !heroCopy) throw new Error('Chapters grid did not place the open chapter');
  return {
    block,
    iconSize,
    labelHeight,
    paper,
    icons: chapters.map((chapter) => {
      const icon = placed[pieceId(chapter.id, 'icon')];
      if (!icon) throw new Error(`Missing rail icon for ${chapter.id}`);
      return icon;
    }),
    labels: chapters.map((chapter) => {
      const label = placed[pieceId(chapter.id, 'label')];
      if (!label) throw new Error(`Missing rail label for ${chapter.id}`);
      return label;
    }),
    heroIcon,
    heroCopy,
    noteCopy,
    summaryLayout,
  };
}

/** Rail slots for every chapter, and a paper filled by one note. The first icon shares the paper's top. */
function noteLayout(
  chapters: ChapterFill[],
  sizes: { block: number; iconSize: number; labelHeight: number },
  plateId: string,
  copyId: string,
): FrameLayout {
  return {
    display: 'grid',
    box: FRAME,
    columns: [RAIL_WIDTH, { fr: 1 }],
    rows: [{ fr: 1 }],
    gap: COLUMN_GAP,
    children: [
      railColumn(chapters, sizes, chapters.map((_, index) => index)),
      {
        id: plateId,
        column: 2,
        layout: {
          display: 'grid',
          columns: [{ fr: 1 }],
          rows: [{ fr: 1 }],
          padding: 72,
          align: 'center',
          children: [{ id: copyId, height: NOTE_HEIGHT }],
        },
      },
    ],
  };
}

/** Open chapter: earlier icons stay in their slots. This icon sits in the paper, beside the note. */
function heroLayout(chapters: ChapterFill[], measured: MeasuredChapters, openIndex: number): FrameLayout {
  const sizes = { block: measured.block, iconSize: measured.iconSize, labelHeight: measured.labelHeight };
  const open = chapters[openIndex];
  return {
    display: 'grid',
    box: FRAME,
    columns: [RAIL_WIDTH, { fr: 1 }],
    rows: [{ fr: 1 }],
    gap: COLUMN_GAP,
    children: [
      railColumn(
        chapters,
        sizes,
        chapters.map((_, index) => index).filter((index) => index < openIndex),
      ),
      {
        id: pieceId(open?.id ?? 'chapter', 'plate'),
        column: 2,
        layout: {
          ...heroInner(),
          children: [
            { id: pieceId(open?.id ?? 'chapter', 'icon'), width: HERO_ICON_SIZE, height: HERO_ICON_SIZE },
            { id: pieceId(open?.id ?? 'chapter', 'copy'), height: NOTE_HEIGHT },
          ],
        },
      },
    ],
  };
}

function heroInner(): FrameLayout {
  return {
    display: 'grid',
    columns: [HERO_ICON_SIZE, { fr: 1 }],
    rows: [{ fr: 1 }],
    gap: 48,
    padding: 64,
    align: 'center',
    children: [
      { id: 'hero-icon', width: HERO_ICON_SIZE, height: HERO_ICON_SIZE },
      { id: 'hero-copy', height: NOTE_HEIGHT },
    ],
  };
}

function railColumn(
  chapters: ChapterFill[],
  sizes: { block: number; iconSize: number; labelHeight: number },
  filled: number[],
): LayoutChild {
  return {
    column: 1,
    layout: {
      display: 'flex',
      direction: 'column',
      justify: 'space-between',
      align: 'center',
      children: chapters.map((chapter, index) =>
        filled.includes(index) ? miniChild(chapter, sizes) : { width: RAIL_WIDTH, height: sizes.block },
      ),
    },
  };
}

function miniChild(
  chapter: ChapterFill,
  sizes: { block: number; iconSize: number; labelHeight: number },
): LayoutChild {
  return {
    width: RAIL_WIDTH,
    height: sizes.block,
    layout: {
      display: 'flex',
      direction: 'column',
      align: 'center',
      justify: 'start',
      gap: MINI_GAP,
      children: [
        { id: pieceId(chapter.id, 'icon'), width: sizes.iconSize, height: sizes.iconSize },
        { id: pieceId(chapter.id, 'label'), width: MINI_LABEL.width, height: sizes.labelHeight },
      ],
    },
  };
}

function miniBlockHeight(count: number, paperHeight: number): number {
  const preferred = MINI_ICON + MINI_GAP + MINI_LABEL.height;
  if (count <= 1) return Math.min(preferred, paperHeight);
  return Math.min(preferred, (paperHeight - 16 * (count - 1)) / count);
}

type Role = 'approach' | 'full' | 'hero' | 'rail' | 'waiting';

function roles(count: number, mode: 'hidden' | 'full' | 'hero', heroIndex = 0): Role[] {
  return Array.from({ length: count }, (_, index) => {
    if (mode === 'hidden') return index === 0 ? 'approach' : 'waiting';
    if (mode === 'full') return index === 0 ? 'full' : 'waiting';
    if (index < heroIndex) return 'rail';
    if (index === heroIndex) return 'hero';
    return 'waiting';
  });
}

function statesFor(chapters: ChapterFill[], measured: MeasuredChapters, assigned: Role[]): Record<string, ElementState> {
  const states: Record<string, ElementState> = {};
  chapters.forEach((chapter, index) => {
    const role = assigned[index] ?? 'waiting';
    const placed = placeChapter(measured, index, role);
    states[pieceId(chapter.id, 'plate')] = placed.plate;
    states[pieceId(chapter.id, 'icon')] = placed.icon;
    states[pieceId(chapter.id, 'label')] = placed.label;
    states[pieceId(chapter.id, 'copy')] = placed.copy;
    states[pieceId(chapter.id, 'badge')] = placed.badge;
  });
  return { ...states, ...summaryParked(measured) };
}

/**
 * Static chapter. Every mini-card icon stays in the column.
 * A copy of the chosen icon sits in the paper. Clicking another mini-card
 * sends that copy back to its slot and brings the new copy into the paper.
 */
function staticChapterBoard(chapters: ChapterFill[], measured: MeasuredChapters, selectedIndex: number): Record<string, ElementState> {
  const states: Record<string, ElementState> = {};
  chapters.forEach((chapter, index) => {
    const selected = index === selectedIndex;
    const icon = measured.icons[index];
    const label = measured.labels[index];
    if (!icon || !label) return;
    states[pieceId(chapter.id, 'plate')] = selected ? box(measured.paper) : fade(shift(measured.paper));
    states[pieceId(chapter.id, 'icon')] = box(icon);
    states[pieceId(chapter.id, 'label')] = box(label);
    states[pieceId(chapter.id, 'copy')] = selected ? box(measured.heroCopy) : fade(shift(measured.heroCopy));
    states[pieceId(chapter.id, 'badge')] = selected ? box(measured.heroIcon) : fade(icon);
  });
  return { ...states, ...summaryParked(measured) };
}

function staticLayout(chapters: ChapterFill[], measured: MeasuredChapters, openIndex: number): FrameLayout {
  const open = chapters[openIndex];
  const sizes = { block: measured.block, iconSize: measured.iconSize, labelHeight: measured.labelHeight };
  return {
    display: 'grid',
    box: FRAME,
    columns: [RAIL_WIDTH, { fr: 1 }],
    rows: [{ fr: 1 }],
    gap: COLUMN_GAP,
    children: [
      railColumn(
        chapters,
        sizes,
        chapters.map((_, index) => index),
      ),
      {
        id: pieceId(open?.id ?? 'chapter', 'plate'),
        column: 2,
        layout: {
          ...heroInner(),
          children: [
            { id: pieceId(open?.id ?? 'chapter', 'badge'), width: HERO_ICON_SIZE, height: HERO_ICON_SIZE },
            { id: pieceId(open?.id ?? 'chapter', 'copy'), height: NOTE_HEIGHT },
          ],
        },
      },
    ],
  };
}

/** Every mini-card stays in the column. The selected note fills the paper. No icon enters the note. */
function noteBoard(chapters: ChapterFill[], measured: MeasuredChapters, selectedIndex: number): Record<string, ElementState> {
  const states: Record<string, ElementState> = {};
  chapters.forEach((chapter, index) => {
    const selected = index === selectedIndex;
    const icon = measured.icons[index];
    const label = measured.labels[index];
    if (!icon || !label) return;
    states[pieceId(chapter.id, 'plate')] = selected ? box(measured.paper) : fade(shift(measured.paper));
    states[pieceId(chapter.id, 'icon')] = box(icon);
    states[pieceId(chapter.id, 'label')] = box(label);
    states[pieceId(chapter.id, 'copy')] = selected ? box(measured.noteCopy) : fade(shift(measured.noteCopy));
    states[pieceId(chapter.id, 'badge')] = fade(icon);
  });
  return { ...states, ...summaryParked(measured) };
}

function summaryBoard(chapters: ChapterFill[], measured: MeasuredChapters): Record<string, ElementState> {
  const states = statesFor(
    chapters,
    measured,
    chapters.map(() => 'rail'),
  );
  return {
    ...states,
    'summary-plate': box(measured.paper),
    'summary-copy': box(measured.noteCopy),
  };
}

function placeChapter(
  measured: MeasuredChapters,
  index: number,
  role: Role,
): { plate: ElementState; icon: ElementState; label: ElementState; copy: ElementState; badge: ElementState } {
  const railIcon = measured.icons[index];
  const railLabel = measured.labels[index];
  if (!railIcon || !railLabel) throw new Error(`Missing rail slot ${index}`);
  const labelOff = fade(railLabel);
  const parked = box(railIcon);
  const plate = box(measured.paper);
  const icon = box(measured.heroIcon);
  const copy = box(measured.heroCopy);
  const exitedCopy = fade({ ...measured.heroCopy, x: measured.heroCopy.x - 240 });
  const waiting = {
    plate: fade(shift(measured.paper)),
    icon: fade(shift(measured.heroIcon)),
    label: labelOff,
    copy: fade(shift(measured.heroCopy)),
    badge: fade(shift(measured.heroIcon)),
  };
  if (role === 'approach') {
    return { plate: fade(FULL_PLATE), icon: fade(FULL_ICON), label: labelOff, copy: fade(FULL_COPY), badge: fade(shift(FULL_ICON)) };
  }
  if (role === 'full') {
    return { plate: box(FULL_PLATE), icon: box(FULL_ICON), label: labelOff, copy: box(FULL_COPY), badge: fade(shift(FULL_ICON)) };
  }
  if (role === 'hero') return { plate, icon, label: labelOff, copy, badge: fade(railIcon) };
  if (role === 'rail') return { plate: fade(plate), icon: parked, label: box(railLabel), copy: exitedCopy, badge: fade(railIcon) };
  return waiting;
}

function summaryElements(): Element[] {
  return [
    { id: 'summary-plate', content: { kind: 'plate' }, fit: 'reflow' },
    { id: 'summary-copy', content: { kind: 'copy', title: SUMMARY_TITLE, body: SUMMARY_BODY }, fit: 'reflow' },
  ];
}

function summaryParked(measured: MeasuredChapters): Record<string, ElementState> {
  return {
    'summary-plate': fade(shift(measured.paper)),
    'summary-copy': fade(shift(measured.noteCopy)),
  };
}

function chapterElements(chapter: ChapterFill): Element[] {
  return [
    { id: pieceId(chapter.id, 'plate'), content: { kind: 'plate' }, fit: 'reflow' },
    { id: pieceId(chapter.id, 'icon'), content: { kind: 'icon', icon: chapter.icon } },
    { id: pieceId(chapter.id, 'badge'), content: { kind: 'icon', icon: chapter.icon } },
    { id: pieceId(chapter.id, 'label'), content: { kind: 'text', text: chapter.label } },
    { id: pieceId(chapter.id, 'copy'), content: { kind: 'copy', title: chapter.title, body: chapter.body }, fit: 'reflow' },
  ];
}

function chapterOf(id: ChapterId, content: SlotContent): ChapterFill {
  if (content.kind !== 'chapter') throw new Error(`Slot "${id}" expects chapter content`);
  return { id, icon: content.icon, label: content.label, title: content.title, body: content.body };
}

function durationFor(count: number): number {
  return HIDDEN + HOLD * (count + 1) + INTERIM_HOLD + MOVE * (count + 1) + INSET;
}

function beatSnapshotId(id: string): string {
  return `snap-${id}`;
}

function staticSnapshotId(id: string): string {
  if (id === 'chapter-1') return CHAPTER_SNAPSHOTS['static-1'];
  if (id === 'chapter-2') return CHAPTER_SNAPSHOTS['static-2'];
  if (id === 'chapter-3') return CHAPTER_SNAPSHOTS['static-3'];
  return `snap-${id}-static`;
}

function menuSnapshotId(id: string): string {
  if (id === 'chapter-1') return CHAPTER_SNAPSHOTS['menu-1'];
  if (id === 'chapter-2') return CHAPTER_SNAPSHOTS['menu-2'];
  return `snap-${id}-menu`;
}

function shift(value: { x: number; y: number; width: number; height: number }): ElementState {
  return { ...box(value), x: value.x + ENTER_SHIFT };
}

function box(value: { x: number; y: number; width: number; height: number }): ElementState {
  return { x: value.x, y: value.y, width: value.width, height: value.height, opacity: 1 };
}

function fade(value: { x: number; y: number; width: number; height: number }): ElementState {
  return { ...box(value), opacity: 0 };
}

function pieceId(chapterId: string, piece: 'plate' | 'icon' | 'label' | 'copy' | 'badge'): string {
  return `${chapterId}-${piece}`;
}

function speechId(chapterId: string): string {
  return `seg-${chapterId}`;
}

export function chapterPieceId(chapterId: string, piece: 'plate' | 'icon' | 'label' | 'copy' | 'badge'): string {
  return pieceId(chapterId, piece);
}
