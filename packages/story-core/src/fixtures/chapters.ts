import { applyLine, requireFills, type StoryPreset } from '../preset';
import {
  DEMO_FRAME,
  SCHEMA_VERSION,
  type Element,
  type ElementState,
  type Project,
  type SlotContent,
  type Snapshot,
  type StoryMenu,
} from '../types';

const HOLD = 2.4;
const MOVE = 1.2;
const LABEL = 0.4;
const SETTLE = 0.15;
const HIDDEN = 0.4;

export const CHAPTER_IDS = ['chapter-1', 'chapter-2', 'chapter-3'] as const;
type ChapterId = (typeof CHAPTER_IDS)[number];
type ChapterLine = ChapterId | 'menu';

const CHAPTER_SLOTS = [
  { id: 'chapter-1' as const, role: 'Opens as one card, then its icon parks in the rail' },
  { id: 'chapter-2' as const, role: 'Slides in as the next card' },
  { id: 'chapter-3' as const, role: 'Slides in after the second icon parks' },
];

const CHAPTER_LINES = [
  { id: 'chapter-1' as const, role: 'The opening card', text: 'One card: a big icon and the problem.' },
  { id: 'chapter-2' as const, role: 'After the first icon parks', text: 'The icon takes the rail, and the approach slides in.' },
  { id: 'chapter-3' as const, role: 'After the second icon parks', text: 'A second icon joins it, and the result takes the stage.' },
  { id: 'menu' as const, role: 'The rail stays and becomes a menu', text: 'The icons stay. Choose one.' },
];

export const CHAPTER_SNAPSHOTS = {
  hidden: 'snap-chapters-hidden',
  'chapter-1': 'snap-chapter-1',
  'settle-1': 'snap-chapter-settle-1',
  'chapter-2': 'snap-chapter-2',
  'settle-2': 'snap-chapter-settle-2',
  'chapter-3': 'snap-chapter-3',
  'settle-3': 'snap-chapter-settle-3',
  menu: 'snap-chapters-menu',
} as const;

/**
 * Hidden hold, four speech holds, the opening move plus three icon moves,
 * three settle pauses, and three label fades.
 * 0.4 + 2.4 * 4 + 1.2 * 4 + 0.15 * 3 + 0.4 * 3 = 16.45
 */
export const CHAPTERS_DURATION_SECONDS =
  HIDDEN + HOLD * 4 + MOVE * 4 + SETTLE * 3 + LABEL * 3;

const HERO_PLATE = { x: 300, y: 150, width: 1500, height: 780 };
const HERO_ICON = { x: 390, y: 390, width: 300, height: 300 };
const HERO_COPY = { x: 780, y: 250, width: 920, height: 560 };
const ENTER_SHIFT = 1620;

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
    title: 'Any step can be opened',
    body: 'The icons stay on the left. Choosing one changes the note.',
  },
};

/**
 * Three chapters. Each fill is one card: icon, rail label, title, and note.
 * Internally the card is a plate, an icon, a label, and the copy, so the icon
 * can leave for the rail while the next card slides in. The label fades in
 * after the icon has settled. The last still is a menu: every icon stays in
 * the rail and a choice swaps the note on the right.
 */
export const chaptersPreset: StoryPreset<ChapterId, ChapterLine> = {
  id: 'preset-chapters',
  title: 'Chapters',
  summary: 'Icons park in a rail, labels arrive once they settle, and the last frame is a menu.',
  slots: CHAPTER_SLOTS,
  lines: CHAPTER_LINES,
  create(content, lines) {
    const filled = requireFills(CHAPTER_SLOTS, content);
    const chapters = CHAPTER_IDS.map((id) => chapterOf(id, filled[id]));
    const say = (id: ChapterLine) => applyLine(CHAPTER_LINES, id, lines);
    return buildChapters(chapters, say);
  },
};

export function chaptersStory(): Project {
  return chaptersPreset.create(CHAPTER_CONTENT);
}

interface ChapterParts {
  id: ChapterId;
  icon: string;
  label: string;
  title: string;
  body: string;
}

function chapterOf(id: ChapterId, content: SlotContent): ChapterParts {
  if (content.kind !== 'chapter') {
    throw new Error(`Slot "${id}" expects chapter content`);
  }
  return { id, icon: content.icon, label: content.label, title: content.title, body: content.body };
}

type Role = 'approach' | 'hero' | 'rail' | 'rail-quiet' | 'waiting' | 'menu' | 'menu-quiet' | 'menu-hidden';

function buildChapters(chapters: ChapterParts[], say: (id: ChapterLine) => string): Project {
  const sceneId = 'scene-chapters';
  const elements = chapters.flatMap(chapterElements);
  const titleAt = (index: number, fallback: string) => chapters[index]?.title ?? fallback;
  const frames: Array<{ id: string; title: string; roles: Role[] }> = [
    { id: CHAPTER_SNAPSHOTS.hidden, title: 'Start', roles: ['approach', 'waiting', 'waiting'] },
    { id: CHAPTER_SNAPSHOTS['chapter-1'], title: titleAt(0, 'Chapter 1'), roles: ['hero', 'waiting', 'waiting'] },
    { id: CHAPTER_SNAPSHOTS['settle-1'], title: titleAt(1, 'Chapter 2'), roles: ['rail-quiet', 'hero', 'waiting'] },
    { id: CHAPTER_SNAPSHOTS['chapter-2'], title: titleAt(1, 'Chapter 2'), roles: ['rail', 'hero', 'waiting'] },
    { id: CHAPTER_SNAPSHOTS['settle-2'], title: titleAt(2, 'Chapter 3'), roles: ['rail', 'rail-quiet', 'hero'] },
    { id: CHAPTER_SNAPSHOTS['chapter-3'], title: titleAt(2, 'Chapter 3'), roles: ['rail', 'rail', 'hero'] },
    {
      id: CHAPTER_SNAPSHOTS['settle-3'],
      title: 'Choose a step',
      roles: ['menu-hidden', 'menu-hidden', 'menu-quiet'],
    },
    { id: CHAPTER_SNAPSHOTS.menu, title: 'Choose a step', roles: ['menu-hidden', 'menu-hidden', 'menu'] },
  ];
  const snapshots: Snapshot[] = frames.map((frame) => ({
    id: frame.id,
    title: frame.title,
    states: statesFor(chapters, frame.roles),
  }));
  const speech = [
    { id: 'seg-chapters-hidden', text: '', durationSeconds: HIDDEN },
    { id: speechId('chapter-1'), text: say('chapter-1'), durationSeconds: HOLD },
    { id: 'seg-settle-1', text: '', durationSeconds: SETTLE },
    { id: speechId('chapter-2'), text: say('chapter-2'), durationSeconds: HOLD },
    { id: 'seg-settle-2', text: '', durationSeconds: SETTLE },
    { id: speechId('chapter-3'), text: say('chapter-3'), durationSeconds: HOLD },
    { id: 'seg-settle-3', text: '', durationSeconds: SETTLE },
    { id: 'seg-chapters-menu', text: say('menu'), durationSeconds: HOLD },
  ];
  const beats = [
    { id: 'beat-chapters-hidden', snapshotId: CHAPTER_SNAPSHOTS.hidden, speechSegmentId: 'seg-chapters-hidden' },
    { id: 'beat-chapter-1', snapshotId: CHAPTER_SNAPSHOTS['chapter-1'], speechSegmentId: speechId('chapter-1') },
    { id: 'beat-settle-1', snapshotId: CHAPTER_SNAPSHOTS['settle-1'], speechSegmentId: 'seg-settle-1' },
    { id: 'beat-chapter-2', snapshotId: CHAPTER_SNAPSHOTS['chapter-2'], speechSegmentId: speechId('chapter-2') },
    { id: 'beat-settle-2', snapshotId: CHAPTER_SNAPSHOTS['settle-2'], speechSegmentId: 'seg-settle-2' },
    { id: 'beat-chapter-3', snapshotId: CHAPTER_SNAPSHOTS['chapter-3'], speechSegmentId: speechId('chapter-3') },
    { id: 'beat-settle-3', snapshotId: CHAPTER_SNAPSHOTS['settle-3'], speechSegmentId: 'seg-settle-3' },
    { id: 'beat-chapters-menu', snapshotId: CHAPTER_SNAPSHOTS.menu, speechSegmentId: 'seg-chapters-menu' },
  ];
  const transitions: Array<{
    id: string;
    from: string;
    to: string;
    durationSeconds: number;
    ease: 'arrive' | 'settle';
  }> = [
    { id: 'tx-chapters-appear', from: CHAPTER_SNAPSHOTS.hidden, to: CHAPTER_SNAPSHOTS['chapter-1'], durationSeconds: MOVE, ease: 'arrive' },
    { id: 'tx-chapter-1-park', from: CHAPTER_SNAPSHOTS['chapter-1'], to: CHAPTER_SNAPSHOTS['settle-1'], durationSeconds: MOVE, ease: 'settle' },
    { id: 'tx-chapter-1-label', from: CHAPTER_SNAPSHOTS['settle-1'], to: CHAPTER_SNAPSHOTS['chapter-2'], durationSeconds: LABEL, ease: 'arrive' },
    { id: 'tx-chapter-2-park', from: CHAPTER_SNAPSHOTS['chapter-2'], to: CHAPTER_SNAPSHOTS['settle-2'], durationSeconds: MOVE, ease: 'settle' },
    { id: 'tx-chapter-2-label', from: CHAPTER_SNAPSHOTS['settle-2'], to: CHAPTER_SNAPSHOTS['chapter-3'], durationSeconds: LABEL, ease: 'arrive' },
    { id: 'tx-chapter-3-park', from: CHAPTER_SNAPSHOTS['chapter-3'], to: CHAPTER_SNAPSHOTS['settle-3'], durationSeconds: MOVE, ease: 'settle' },
    { id: 'tx-chapter-3-label', from: CHAPTER_SNAPSHOTS['settle-3'], to: CHAPTER_SNAPSHOTS.menu, durationSeconds: LABEL, ease: 'arrive' },
  ];
  return {
    schemaVersion: SCHEMA_VERSION,
    frame: DEMO_FRAME,
    speech: { segments: speech },
    story: {
      id: 'story-chapters',
      elements,
      snapshots,
      sceneIds: [sceneId],
      scenes: { [sceneId]: { id: sceneId, beats } },
      transitions: transitions.map((transition) => ({
        id: transition.id,
        fromSnapshotId: transition.from,
        toSnapshotId: transition.to,
        durationSeconds: transition.durationSeconds,
        ease: transition.ease,
      })),
      menu: chaptersMenu(chapters),
    },
  };
}

function chaptersMenu(chapters: ChapterParts[]): StoryMenu {
  return {
    snapshotId: CHAPTER_SNAPSHOTS.menu,
    defaultChoiceId: 'chapter-3',
    choices: chapters.map((chapter) => ({
      id: chapter.id,
      label: chapter.label,
      triggerIds: [pieceId(chapter.id, 'icon'), pieceId(chapter.id, 'label')],
      panelIds: [pieceId(chapter.id, 'plate'), pieceId(chapter.id, 'copy')],
    })),
  };
}

function chapterElements(chapter: ChapterParts): Element[] {
  return [
    { id: pieceId(chapter.id, 'plate'), content: { kind: 'plate' } },
    { id: pieceId(chapter.id, 'icon'), content: { kind: 'icon', icon: chapter.icon } },
    { id: pieceId(chapter.id, 'label'), content: { kind: 'text', text: chapter.label } },
    { id: pieceId(chapter.id, 'copy'), content: { kind: 'copy', title: chapter.title, body: chapter.body } },
  ];
}

function statesFor(chapters: ChapterParts[], roles: Role[]): Record<string, ElementState> {
  const states: Record<string, ElementState> = {};
  chapters.forEach((chapter, index) => {
    const role = roles[index] ?? 'waiting';
    const placed = placeChapter(index, role);
    states[pieceId(chapter.id, 'plate')] = placed.plate;
    states[pieceId(chapter.id, 'icon')] = placed.icon;
    states[pieceId(chapter.id, 'label')] = placed.label;
    states[pieceId(chapter.id, 'copy')] = placed.copy;
  });
  return states;
}

function placeChapter(index: number, role: Role): {
  plate: ElementState;
  icon: ElementState;
  label: ElementState;
  copy: ElementState;
} {
  const railIcon = { x: 64, y: 130 + index * 300, width: 140, height: 140 };
  const railLabel = { x: 28, y: railIcon.y + railIcon.height + 12, width: 210, height: 72 };
  const plate = box(HERO_PLATE);
  const icon = box(HERO_ICON);
  const copy = box(HERO_COPY);
  const labelOff = box({ ...railLabel, opacity: 0 });
  const labelOn = box(railLabel);
  const parked = box(railIcon);
  const exitedCopy = fade({ ...HERO_COPY, x: HERO_COPY.x - 240 });

  if (role === 'approach') {
    return { plate: fade(plate), icon: fade(icon), label: labelOff, copy: fade(copy) };
  }
  if (role === 'hero') {
    return { plate, icon, label: labelOff, copy };
  }
  if (role === 'rail-quiet') {
    return { plate: fade(plate), icon: parked, label: labelOff, copy: exitedCopy };
  }
  if (role === 'rail' || role === 'menu-hidden') {
    return { plate: fade(plate), icon: parked, label: labelOn, copy: fade(copy) };
  }
  if (role === 'menu-quiet') {
    return { plate, icon: parked, label: labelOff, copy };
  }
  if (role === 'menu') {
    return { plate, icon: parked, label: labelOn, copy };
  }
  return {
    plate: fade({ ...HERO_PLATE, x: HERO_PLATE.x + ENTER_SHIFT }),
    icon: fade({ ...HERO_ICON, x: HERO_ICON.x + ENTER_SHIFT }),
    label: labelOff,
    copy: fade({ ...HERO_COPY, x: HERO_COPY.x + ENTER_SHIFT }),
  };
}

function box(value: { x: number; y: number; width: number; height: number; opacity?: number }): ElementState {
  return {
    x: value.x,
    y: value.y,
    width: value.width,
    height: value.height,
    opacity: value.opacity ?? 1,
  };
}

function fade(value: { x: number; y: number; width: number; height: number }): ElementState {
  return box({ ...value, opacity: 0 });
}

function pieceId(chapterId: ChapterId, piece: 'plate' | 'icon' | 'label' | 'copy'): string {
  return `${chapterId}-${piece}`;
}

function speechId(chapterId: ChapterId): string {
  return `seg-${chapterId}`;
}

export function chapterPieceId(chapterId: ChapterId, piece: 'plate' | 'icon' | 'label' | 'copy'): string {
  return pieceId(chapterId, piece);
}
