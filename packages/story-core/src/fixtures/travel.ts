import { measureLayout } from '../layout';
import { applyLine, elementsInSlotOrder, requireFills, type PresetLine, type PresetSlot, type StoryPreset } from '../preset';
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

const HOLD = 2.2;
const MOVE = 1.15;
const HIDDEN = 0.4;

function box(x: number, y: number, width: number, height: number, opacity = 1): ElementState {
  return { x, y, width, height, opacity };
}

function fillPreset<SlotId extends string, LineId extends string>(
  slots: readonly PresetSlot<SlotId>[],
  lines: readonly PresetLine<LineId>[],
  content: Partial<Record<SlotId, SlotContent>>,
  overrides: Partial<Record<LineId, string>> | undefined,
  build: (filled: Record<SlotId, SlotContent>, say: (id: LineId) => string) => Project,
): Project {
  const filled = requireFills(slots, content);
  return build(filled, (id) => applyLine(lines, id, overrides));
}

function still(
  id: string,
  title: string,
  states: Record<string, ElementState>,
  parentSnapshotId?: string,
  layout?: FrameLayout,
): Snapshot {
  return {
    id,
    title,
    ...(parentSnapshotId ? { parentSnapshotId } : {}),
    ...(layout ? { layout } : {}),
    states,
  };
}

interface StoryParts {
  id: string;
  elements: Element[];
  snapshots: Snapshot[];
  speech: { id: string; text: string; durationSeconds: number }[];
  beats: { id: string; snapshotId: string; speechSegmentId: string; kind?: 'key' | 'interim' }[];
  transitions: {
    id: string;
    fromSnapshotId: string;
    toSnapshotId: string;
    ease?: 'linear' | 'arrive' | 'settle' | 'depart';
    path?: 'straight' | 'arc';
  }[];
  menu?: StoryMenu;
}

function storyProject(parts: StoryParts): Project {
  const sceneId = `${parts.id}-scene`;
  return {
    schemaVersion: SCHEMA_VERSION,
    frame: DEMO_FRAME,
    speech: { segments: parts.speech },
    story: {
      id: parts.id,
      elements: parts.elements,
      snapshots: parts.snapshots,
      sceneIds: [sceneId],
      scenes: { [sceneId]: { id: sceneId, beats: parts.beats } },
      transitions: parts.transitions.map((transition) => ({
        ...transition,
        durationSeconds: MOVE,
      })),
      ...(parts.menu ? { menu: parts.menu } : {}),
    },
  };
}

type SlideSlot = 'keep' | 'shift' | 'arrive' | 'notes';
type SlideLine = 'row' | 'slid';

const SLIDE_SLOTS: readonly PresetSlot<SlideSlot>[] = [
  { id: 'keep', role: 'Stays in the row' },
  { id: 'shift', role: 'Stays in the row' },
  { id: 'arrive', role: 'Stays in the row' },
  { id: 'notes', role: 'Joins from the right' },
];

const SLIDE_LINES: readonly PresetLine<SlideLine>[] = [
  { id: 'row', role: 'The row is holding', text: 'Three ideas hold the frame.' },
  { id: 'slid', role: 'Notes joins the row', text: 'The frame slides on, and Notes joins them.' },
];

export const SLIDE_ON_CONTENT: Record<SlideSlot, SlotContent> = {
  keep: { kind: 'icon-label', icon: 'sun', label: 'Keep' },
  shift: { kind: 'icon-label', icon: 'leaf', label: 'Shift' },
  arrive: { kind: 'icon-label', icon: 'bolt', label: 'Arrive' },
  notes: { kind: 'icon-label', icon: 'home', label: 'Notes' },
};

/**
 * The row slides left as one picture. Keep, Shift, and Arrive stay the same
 * size. Notes travels in from the right to join them.
 */
export const slideOnPreset: StoryPreset<SlideSlot, SlideLine> = {
  id: 'preset-slide-on',
  title: 'Slide on',
  summary: 'A row keeps its size and slides aside as one slot joins.',
  slots: SLIDE_SLOTS,
  lines: SLIDE_LINES,
  create(content, lines) {
    return fillPreset(SLIDE_SLOTS, SLIDE_LINES, content, lines, (filled, say) => buildSlideOn(filled, say));
  },
};

export function slideOnStory(): Project {
  return slideOnPreset.create(SLIDE_ON_CONTENT);
}

function buildSlideOn(content: Record<SlideSlot, SlotContent>, say: (id: SlideLine) => string): Project {
  const width = 380;
  const height = 460;
  const y = 310;
  const row = [180, 640, 1100];
  const slide = 420;
  const states = (
    xs: number[],
    notesX: number,
    notesOpacity: number,
    rowOpacity = 1,
  ): Record<string, ElementState> => ({
    keep: box(xs[0] ?? 0, y, width, height, rowOpacity),
    shift: box(xs[1] ?? 0, y, width, height, rowOpacity),
    arrive: box(xs[2] ?? 0, y, width, height, rowOpacity),
    notes: box(notesX, y, width, height, notesOpacity),
  });
  const hidden = 'snap-slide-hidden';
  const rowId = 'snap-slide-row';
  const slid = 'snap-slide-on';
  return storyProject({
    id: 'story-slide-on',
    elements: elementsInSlotOrder(SLIDE_SLOTS, content),
    snapshots: [
      still(hidden, 'Start', states(row, 1680, 0, 0)),
      still(rowId, 'The row', states(row, 1680, 0)),
      still(slid, 'Slid on', states(row.map((x) => x - slide), 1100, 1)),
    ],
    speech: [
      { id: 'seg-slide-hidden', text: '', durationSeconds: HIDDEN },
      { id: 'seg-slide-row', text: say('row'), durationSeconds: HOLD },
      { id: 'seg-slide-on', text: say('slid'), durationSeconds: HOLD },
    ],
    beats: [
      { id: 'beat-slide-hidden', snapshotId: hidden, speechSegmentId: 'seg-slide-hidden' },
      { id: 'beat-slide-row', snapshotId: rowId, speechSegmentId: 'seg-slide-row' },
      { id: 'beat-slide-on', snapshotId: slid, speechSegmentId: 'seg-slide-on' },
    ],
    transitions: [
      { id: 'tx-slide-appear', fromSnapshotId: hidden, toSnapshotId: rowId, ease: 'arrive' },
      { id: 'tx-slide-on', fromSnapshotId: rowId, toSnapshotId: slid, ease: 'settle', path: 'arc' },
    ],
  });
}

export const SLIDE_ON_SNAPSHOTS = { row: 'snap-slide-row', slid: 'snap-slide-on' } as const;

type RailSlot = 'topic-1' | 'topic-2' | 'topic-3';
type RailLine = 'topics' | 'detail';

const RAIL_SLOTS: readonly PresetSlot<RailSlot>[] = [
  { id: 'topic-1', role: 'Shrinks into the rail and opens its note' },
  { id: 'topic-2', role: 'Shrinks into the rail' },
  { id: 'topic-3', role: 'Shrinks into the rail' },
];

const RAIL_LINES: readonly PresetLine<RailLine>[] = [
  { id: 'topics', role: 'Three items fill the frame', text: 'Three items to cover: cost, time, and risk.' },
  { id: 'detail', role: 'The rail stays and the first note opens', text: 'Here is the first one.' },
];

export const SHRINK_RAIL_CONTENT: Record<RailSlot, SlotContent> = {
  'topic-1': {
    kind: 'chapter',
    icon: 'sun',
    label: 'Cost',
    title: 'The brief',
    body: 'What this story has to carry, in one note.',
  },
  'topic-2': {
    kind: 'chapter',
    icon: 'leaf',
    label: 'Time',
    title: 'The hours',
    body: 'How long each part takes once the work is cut into steps.',
  },
  'topic-3': {
    kind: 'chapter',
    icon: 'bolt',
    label: 'Risk',
    title: 'What can slip',
    body: 'The part that needs a closer look before the story moves on.',
  },
};

type RailDetailLine = 'cost' | 'time' | 'risk';

const RAIL_DETAIL_LINES: readonly PresetLine<RailDetailLine>[] = [
  { id: 'cost', role: 'The first topic opens', text: 'Here is the first one.' },
  { id: 'time', role: 'The next topic opens', text: 'Cost returns, and Time takes the stage.' },
  { id: 'risk', role: 'The last topic opens', text: 'Risk opens last. Pick any card.' },
];

/**
 * Three topic cards fill one frame. Topic details is the other variant:
 * the cards gather into a column, then one card opens.
 */
export const shrinkRailPreset: StoryPreset<RailSlot, RailLine> = {
  id: 'preset-shrink-rail',
  title: 'Topics',
  summary: 'Three topic cards fill the frame.',
  slots: RAIL_SLOTS,
  lines: RAIL_LINES,
  create(content, lines) {
    return shrinkRailProject(content, { variant: 'topics', lines });
  },
};

/**
 * The same slots as Topics. The cards gather into the rail column, and that
 * picture is an interim frame. The first card then opens the way the later
 * cards do: it travels into the note and a copy stays in the column.
 */
export const shrinkRailDetailPreset: StoryPreset<RailSlot, RailDetailLine> = {
  id: 'preset-shrink-rail-detail',
  title: 'Topic details',
  summary: 'Topic cards gather into a column, then one opens into the note and stays in the column.',
  slots: RAIL_SLOTS,
  lines: RAIL_DETAIL_LINES,
  create(content, lines) {
    return shrinkRailProject(content, { variant: 'detail', lines });
  },
};

export function shrinkRailProject(
  content: Partial<Record<RailSlot, SlotContent>>,
  options?: { variant?: 'topics' | 'detail'; lines?: Partial<Record<string, string>> },
): Project {
  if (options?.variant === 'detail') {
    return fillPreset(RAIL_SLOTS, RAIL_DETAIL_LINES, content, options.lines, (filled, say) =>
      buildShrinkRailDetail(filled, say),
    );
  }
  return fillPreset(RAIL_SLOTS, RAIL_LINES, content, options?.lines, (filled, say) => buildShrinkRail(filled, say));
}

export function shrinkRailStory(): Project {
  return shrinkRailPreset.create(SHRINK_RAIL_CONTENT);
}

/** Sizes inside a card. Position comes from the frame layout, not from these numbers. */
const MINI_ICON = 96;
const MINI_LABEL = { width: 180, height: 54 };
const LARGE_ICON = 220;
const LARGE_LABEL = { width: 300, height: 90 };
const GROWN_ICON = 280;
const GROWN_LABEL = { width: 300, height: 90 };
const CONTENT_SHIFT = 1280;

function buildShrinkRail(content: Record<RailSlot, SlotContent>, say: (id: RailLine) => string): Project {
  const topicsId = 'snap-rail-topics';
  const hidden = 'snap-rail-hidden';
  const topics = RAIL_SLOTS.map((slot) => railTopic(slot.id, content[slot.id]));
  return storyProject({
    id: 'story-shrink-rail',
    elements: railElements(topics),
    snapshots: [
      still(hidden, 'Start', railTopicsBoard(topics, 0)),
      still(topicsId, 'Topics', railTopicsBoard(topics, 1), undefined, topicsLayout(topics)),
    ],
    speech: [
      { id: 'seg-rail-hidden', text: '', durationSeconds: HIDDEN },
      { id: 'seg-rail-topics', text: say('topics'), durationSeconds: HOLD },
    ],
    beats: [
      { id: 'beat-rail-hidden', snapshotId: hidden, speechSegmentId: 'seg-rail-hidden' },
      { id: 'beat-rail-topics', snapshotId: topicsId, speechSegmentId: 'seg-rail-topics' },
    ],
    transitions: [{ id: 'tx-rail-appear', fromSnapshotId: hidden, toSnapshotId: topicsId, ease: 'arrive' }],
  });
}

function railTopic(id: RailSlot, content: SlotContent): { id: RailSlot; icon: string; label: string; title: string; body: string } {
  if (content.kind !== 'chapter') {
    throw new Error(`Slot "${id}" expects chapter content`);
  }
  return { id, icon: content.icon, label: content.label, title: content.title, body: content.body };
}

function railCardId(topicId: string): string {
  return `${topicId}-card`;
}

function railStayCardId(topicId: string): string {
  return `${topicId}-stay-card`;
}

function railStayIconId(topicId: string): string {
  return `${topicId}-stay-icon`;
}

function railStayLabelId(topicId: string): string {
  return `${topicId}-stay-label`;
}

function railIconId(topicId: string): string {
  return `${topicId}-icon`;
}

function railLabelId(topicId: string): string {
  return `${topicId}-label`;
}

function railDetailId(topicId: string): string {
  return `${topicId}-detail`;
}

function railSlideIconId(topicId: string): string {
  return `${topicId}-slide`;
}

export const SHRINK_RAIL_SNAPSHOTS = {
  topics: 'snap-rail-topics',
  column: 'snap-rail-next-column',
  detail: 'snap-rail-next-1',
} as const;

/** Passed through on the way from the topic row into the first open note. */
const COLUMN_HOLD = 0;

/**
 * Topic details. The topic row gathers into the rail column, and that still
 * is interim: playback does not hold it. Cost then opens the same way Time
 * and Risk do. Only Cost travels, because the note is not on screen yet.
 * A copy of Cost stays in the column.
 */
export function shrinkRailNextStory(): Project {
  return shrinkRailDetailPreset.create(SHRINK_RAIL_CONTENT);
}

function buildShrinkRailDetail(
  content: Record<RailSlot, SlotContent>,
  say: (id: RailDetailLine) => string,
): Project {
  const topics = RAIL_SLOTS.map((slot) => railTopic(slot.id, content[slot.id]));
  const columnId = SHRINK_RAIL_SNAPSHOTS.column;
  const openId = (index: number) => `snap-rail-next-${index + 1}`;
  return storyProject({
    id: 'story-shrink-rail-next',
    elements: railElements(topics),
    snapshots: [
      still(columnId, 'Topics column', railColumnBoard(topics), undefined, railColumnLayout(topics)),
      still(openId(0), topics[0]?.label ?? 'Cost', railOpenBoard(topics, 0), undefined, railLayout(topics, 0)),
      still(openId(1), topics[1]?.label ?? 'Time', railOpenBoard(topics, 1), undefined, railLayout(topics, 1)),
      still(openId(2), topics[2]?.label ?? 'Risk', railOpenBoard(topics, 2), undefined, railLayout(topics, 2)),
    ],
    speech: [
      { id: 'seg-rail-next-column', text: '', durationSeconds: COLUMN_HOLD },
      { id: 'seg-rail-next-1', text: say('cost'), durationSeconds: HOLD },
      { id: 'seg-rail-next-2', text: say('time'), durationSeconds: HOLD },
      { id: 'seg-rail-next-3', text: say('risk'), durationSeconds: HOLD },
    ],
    beats: [
      {
        id: 'beat-rail-next-column',
        snapshotId: columnId,
        speechSegmentId: 'seg-rail-next-column',
        kind: 'interim',
      },
      { id: 'beat-rail-next-1', snapshotId: openId(0), speechSegmentId: 'seg-rail-next-1' },
      { id: 'beat-rail-next-2', snapshotId: openId(1), speechSegmentId: 'seg-rail-next-2' },
      { id: 'beat-rail-next-3', snapshotId: openId(2), speechSegmentId: 'seg-rail-next-3' },
    ],
    transitions: [
      { id: 'tx-rail-next-cost', fromSnapshotId: columnId, toSnapshotId: openId(0), ease: 'settle' },
      { id: 'tx-rail-next-2', fromSnapshotId: openId(0), toSnapshotId: openId(1), ease: 'settle' },
      { id: 'tx-rail-next-3', fromSnapshotId: openId(1), toSnapshotId: openId(2), ease: 'settle' },
    ],
    menu: {
      snapshotId: openId(2),
      defaultChoiceId: 'topic-3',
      presentation: 'rearrange',
      choices: topics.map((topic, index) => ({
        id: topic.id,
        label: topic.label,
        triggerIds: [railCardId(topic.id), railStayCardId(topic.id), railStayIconId(topic.id), railStayLabelId(topic.id)],
        panelIds: [railDetailId(topic.id)],
        snapshotId: openId(index),
      })),
    },
  });
}

/**
 * Same pair as Shrink rail, with the open card absent from the rail.
 * The intro ends on the three topics. The next story starts on Cost.
 * The other two mini-cards sit in two centered slots.
 * Choosing one moves it into the slide, and the card that was open takes that slot.
 */
const SWAP_PLAYBACK: Array<{ open: number; slots: [number, number] }> = [
  { open: 0, slots: [1, 2] },
  { open: 1, slots: [0, 2] },
  { open: 2, slots: [0, 1] },
];

export function shrinkRailSwapStory(): Project {
  const topics = swapTopics();
  const topicsId = 'snap-rail-swap-topics';
  const hidden = 'snap-rail-swap-hidden';
  return storyProject({
    id: 'story-shrink-rail-swap',
    elements: swapElements(topics),
    snapshots: [
      still(hidden, 'Start', swapTopicsBoard(topics, 0)),
      still(topicsId, 'Topics', swapTopicsBoard(topics, 1), undefined, topicsLayout(topics)),
    ],
    speech: [
      { id: 'seg-rail-swap-hidden', text: '', durationSeconds: HIDDEN },
      { id: 'seg-rail-swap-topics', text: 'Three topics, side by side.', durationSeconds: HOLD },
    ],
    beats: [
      { id: 'beat-rail-swap-hidden', snapshotId: hidden, speechSegmentId: 'seg-rail-swap-hidden' },
      { id: 'beat-rail-swap-topics', snapshotId: topicsId, speechSegmentId: 'seg-rail-swap-topics' },
    ],
    transitions: [{ id: 'tx-rail-swap-appear', fromSnapshotId: hidden, toSnapshotId: topicsId, ease: 'arrive' }],
  });
}

export function shrinkRailSwapNextStory(): Project {
  const topics = swapTopics();
  const home = SWAP_PLAYBACK[0];
  const time = SWAP_PLAYBACK[1];
  const risk = SWAP_PLAYBACK[2];
  if (!home || !time || !risk) throw new Error('Missing swap playback');
  const costId = swapSnapshotId(home);
  return storyProject({
    id: 'story-shrink-rail-swap-next',
    elements: swapElements(topics),
    snapshots: [
      still(costId, topics[0]?.label ?? 'Cost', swapOpenBoard(topics, home), undefined, swapLayout(topics, home)),
      ...swapArrangements()
        .filter((item) => !sameSwap(item, home))
        .map((item) =>
          still(
            swapSnapshotId(item),
            topics[item.open]?.label ?? 'Open',
            swapOpenBoard(topics, item),
            undefined,
            swapLayout(topics, item),
          ),
        ),
    ],
    speech: [
      { id: 'seg-rail-swap-next-cost', text: 'Cost is open. Time and Risk stay centered.', durationSeconds: HOLD },
      { id: 'seg-rail-swap-next-time', text: 'Time flows into the slide. Cost takes its place.', durationSeconds: HOLD },
      { id: 'seg-rail-swap-next-risk', text: 'Risk opens last. Cost stays where it is.', durationSeconds: HOLD },
    ],
    beats: [
      { id: 'beat-rail-swap-next-cost', snapshotId: costId, speechSegmentId: 'seg-rail-swap-next-cost' },
      { id: 'beat-rail-swap-next-time', snapshotId: swapSnapshotId(time), speechSegmentId: 'seg-rail-swap-next-time' },
      { id: 'beat-rail-swap-next-risk', snapshotId: swapSnapshotId(risk), speechSegmentId: 'seg-rail-swap-next-risk' },
    ],
    transitions: [
      { id: 'tx-rail-swap-next-time', fromSnapshotId: costId, toSnapshotId: swapSnapshotId(time), ease: 'settle' },
      { id: 'tx-rail-swap-next-risk', fromSnapshotId: swapSnapshotId(time), toSnapshotId: swapSnapshotId(risk), ease: 'settle' },
    ],
    menu: swapMenu(topics, risk),
  });
}

function swapTopics(): Array<{ id: string; icon: string; label: string; title: string; body: string }> {
  return RAIL_SLOTS.map((slot) => railTopic(slot.id, SHRINK_RAIL_CONTENT[slot.id]));
}

function sameSwap(
  item: { open: number; slots: [number, number] },
  other: { open: number; slots: [number, number] },
): boolean {
  return item.open === other.open && item.slots[0] === other.slots[0] && item.slots[1] === other.slots[1];
}

function swapSnapshotId(item: { open: number; slots: [number, number] }): string {
  return `snap-rail-swap-${item.open}-${item.slots[0]}-${item.slots[1]}`;
}

function swapArrangements(): Array<{ open: number; slots: [number, number] }> {
  const result: Array<{ open: number; slots: [number, number] }> = [];
  for (let open = 0; open < 3; open += 1) {
    const rest = [0, 1, 2].filter((index) => index !== open);
    const top = rest[0];
    const bottom = rest[1];
    if (top == null || bottom == null) continue;
    result.push({ open, slots: [top, bottom] });
    result.push({ open, slots: [bottom, top] });
  }
  return result;
}

function swapElements(topics: Array<{ id: string; icon: string; label: string; title: string; body: string }>): Element[] {
  const first = topics[0];
  return [
    { id: 'rail-plate', content: { kind: 'plate' } },
    { id: railSlideIconId(first?.id ?? 'topic-1'), content: { kind: 'icon', icon: first?.icon ?? 'sun' } },
    ...topics.flatMap((topic) => [
      { id: railCardId(topic.id), content: { kind: 'plate' as const } },
      { id: railIconId(topic.id), content: { kind: 'icon' as const, icon: topic.icon } },
      { id: railLabelId(topic.id), content: { kind: 'text' as const, text: topic.label, tone: 'dark' as const } },
      { id: railDetailId(topic.id), content: { kind: 'copy' as const, title: topic.title, body: topic.body } },
    ]),
  ];
}

function swapMenu(topics: Array<{ id: string; label: string }>, home: { open: number; slots: [number, number] }): StoryMenu {
  const arrangements = swapArrangements();
  return {
    snapshotId: swapSnapshotId(home),
    defaultChoiceId: topics[home.open]?.id ?? 'topic-1',
    presentation: 'rearrange',
    choices: topics.map((topic, index) => ({
      id: topic.id,
      label: topic.label,
      triggerIds: [railCardId(topic.id)],
      panelIds: [railDetailId(topic.id)],
      snapshotId: swapSnapshotId(SWAP_PLAYBACK.find((item) => item.open === index) ?? home),
      targets: Object.fromEntries(
        arrangements
          .filter((item) => item.slots.includes(index))
          .map((item) => [swapSnapshotId(item), swapSnapshotId(swapped(item, index))]),
      ),
    })),
  };
}

function swapped(item: { open: number; slots: [number, number] }, pick: number): { open: number; slots: [number, number] } {
  const slots: [number, number] = [item.slots[0], item.slots[1]];
  const slot = slots.indexOf(pick);
  if (slot === 0 || slot === 1) slots[slot] = item.open;
  return { open: pick, slots };
}

function swapTopicsBoard(topics: Array<{ id: string }>, opacity: number): Record<string, ElementState> {
  const placed = paint(measureLayout(topicsLayout(topics)), opacity);
  const open = measureLayout(swapLayout(topics, SWAP_PLAYBACK[0] ?? { open: 0, slots: [1, 2] }));
  const parked = ['rail-plate', ...topics.map((topic) => railDetailId(topic.id))];
  const noteId = railDetailId(topics[0]?.id ?? 'topic-1');
  const note = open[noteId];
  const hiddenNotes: Record<string, ElementState> = {};
  topics.slice(1).forEach((topic) => {
    if (note) hiddenNotes[railDetailId(topic.id)] = { ...note, x: note.x + CONTENT_SHIFT, opacity: 0 };
  });
  return { ...placed, ...shift(pick(open, parked), CONTENT_SHIFT), ...hiddenNotes, ...hiddenSlide(topics) };
}

function swapOpenBoard(
  topics: Array<{ id: string }>,
  item: { open: number; slots: [number, number] },
): Record<string, ElementState> {
  const placed = measureLayout(swapLayout(topics, item));
  const open = topics[item.open];
  const note = open ? placed[railDetailId(open.id)] : undefined;
  const hidden: Record<string, ElementState> = { ...hiddenSlide(topics) };
  topics.forEach((topic, index) => {
    if (index !== item.open && note) hidden[railDetailId(topic.id)] = { ...note, opacity: 0 };
  });
  return { ...placed, ...hidden };
}

/** Two centered mini-cards. The open card is the large card beside the note. */
function swapLayout(
  topics: Array<{ id: string }>,
  item: { open: number; slots: [number, number] },
): FrameLayout {
  return {
    display: 'grid',
    box: { x: 64, y: 80, width: 1792, height: 920 },
    columns: [240, { fr: 1 }],
    rows: [{ fr: 1 }],
    gap: 64,
    children: [
      {
        column: 1,
        layout: {
          display: 'flex',
          direction: 'column',
          justify: 'center',
          align: 'center',
          gap: 40,
          children: item.slots.map((index) => railMini(topics[index]?.id ?? 'topic-1')),
        },
      },
      contentChild(topics, item.open),
    ],
  };
}

function railMini(topicId: string): LayoutChild {
  return { ...cardChild(topicId, false, MINI_ICON, MINI_LABEL, 16), width: 240, height: 280 };
}

function railElements(topics: Array<{ id: string; icon: string; label: string; title: string; body: string }>): Element[] {
  const first = topics[0];
  return [
    { id: 'rail-plate', content: { kind: 'plate' } },
    { id: railSlideIconId(first?.id ?? 'topic-1'), content: { kind: 'icon', icon: first?.icon ?? 'sun' } },
    ...topics.flatMap((topic) => [
      { id: railCardId(topic.id), content: { kind: 'plate' as const } },
      { id: railIconId(topic.id), content: { kind: 'icon' as const, icon: topic.icon } },
      { id: railLabelId(topic.id), content: { kind: 'text' as const, text: topic.label, tone: 'dark' as const } },
      { id: railStayCardId(topic.id), content: { kind: 'plate' as const } },
      { id: railStayIconId(topic.id), content: { kind: 'icon' as const, icon: topic.icon } },
      { id: railStayLabelId(topic.id), content: { kind: 'text' as const, text: topic.label, tone: 'dark' as const } },
      { id: railDetailId(topic.id), content: { kind: 'copy' as const, title: topic.title, body: topic.body } },
    ]),
  ];
}

/** Every real card is a mini-card. The note is parked off the right side. */
function railColumnBoard(topics: Array<{ id: string }>): Record<string, ElementState> {
  const placed = measureLayout(railColumnLayout(topics));
  const open = measureLayout(railLayout(topics, 0));
  const stays: Record<string, ElementState> = {};
  topics.forEach((topic) => {
    const card = placed[railCardId(topic.id)];
    const icon = placed[railIconId(topic.id)];
    const label = placed[railLabelId(topic.id)];
    if (card) stays[railStayCardId(topic.id)] = { ...card, opacity: 0 };
    if (icon) stays[railStayIconId(topic.id)] = { ...icon, opacity: 0 };
    if (label) stays[railStayLabelId(topic.id)] = { ...label, opacity: 0 };
  });
  const parked = ['rail-plate', ...topics.map((topic) => railDetailId(topic.id))];
  return {
    ...placed,
    ...stays,
    ...shift(pick(open, parked), CONTENT_SHIFT),
    ...hiddenSlide(topics),
  };
}

function railTopicsBoard(topics: Array<{ id: string }>, opacity: number): Record<string, ElementState> {
  const placed = paint(measureLayout(topicsLayout(topics)), opacity);
  const open = measureLayout(railLayout(topics, 0));
  const stays = topics.flatMap((topic) => stayIds(topic.id));
  const parked = ['rail-plate', ...topics.map((topic) => railDetailId(topic.id))];
  return {
    ...placed,
    ...paint(pick(open, stays), 0),
    ...shift(pick(open, parked), CONTENT_SHIFT),
    ...hiddenSlide(topics),
  };
}

function railOpenBoard(topics: Array<{ id: string }>, openIndex: number): Record<string, ElementState> {
  const placed = measureLayout(railLayout(topics, openIndex));
  const open = topics[openIndex];
  const note = open ? placed[railDetailId(open.id)] : undefined;
  const hidden: Record<string, ElementState> = { ...hiddenSlide(topics) };
  topics.forEach((topic, index) => {
    const selected = index === openIndex;
    stayIds(topic.id).forEach((id) => {
      const slot = placed[id];
      if (!slot) return;
      hidden[id] = selected
        ? { ...slot, opacity: 1, ...(id === railStayCardId(topic.id) ? { selection: 1 } : {}) }
        : { ...slot, opacity: 0 };
    });
    if (index !== openIndex && note) hidden[railDetailId(topic.id)] = { ...note, opacity: 0 };
  });
  return { ...placed, ...hidden };
}

/** The rail column only. The right side of the frame stays empty. */
function railColumnLayout(topics: Array<{ id: string }>): FrameLayout {
  return {
    display: 'grid',
    box: { x: 64, y: 80, width: 1792, height: 920 },
    columns: [240, { fr: 1 }],
    rows: [{ fr: 1 }],
    gap: 64,
    children: [
      {
        column: 1,
        layout: {
          display: 'grid',
          columns: [240],
          rows: [280, 280, 280],
          gap: 40,
          children: topics.map((topic, index) => ({ ...miniCard(topic.id, false), column: 1, row: index + 1 })),
        },
      },
    ],
  };
}

function topicsLayout(topics: Array<{ id: string }>): FrameLayout {
  return {
    display: 'grid',
    box: { x: 120, y: 140, width: 1680, height: 800 },
    columns: [{ fr: 1 }, { fr: 1 }, { fr: 1 }],
    rows: [{ fr: 1 }],
    gap: 48,
    children: topics.map((topic) => cardChild(topic.id, false, LARGE_ICON, LARGE_LABEL, 40)),
  };
}

/** Two columns: every mini-card stays in the rail, and the open card sits beside the note. */
function railLayout(topics: Array<{ id: string }>, openIndex: number): FrameLayout {
  return {
    display: 'grid',
    box: { x: 64, y: 80, width: 1792, height: 920 },
    columns: [240, { fr: 1 }],
    rows: [{ fr: 1 }],
    gap: 64,
    children: [
      {
        column: 1,
        layout: {
          display: 'grid',
          columns: [240],
          rows: [280, 280, 280],
          gap: 40,
          children: topics.flatMap((topic, index) => {
            const row = index + 1;
            const stay = { ...miniCard(topic.id, true), column: 1, row };
            if (index === openIndex) return [stay];
            return [stay, { ...miniCard(topic.id, false), column: 1, row }];
          }),
        },
      },
      contentChild(topics, openIndex),
    ],
  };
}

function contentChild(topics: Array<{ id: string }>, openIndex: number): LayoutChild {
  const open = topics[openIndex];
  return {
    id: 'rail-plate',
    column: 2,
    layout: {
      display: 'grid',
      columns: [420, { fr: 1 }],
      rows: [{ fr: 1 }],
      gap: 48,
      padding: 56,
      children: [
        { ...cardChild(open?.id ?? 'topic-1', false, GROWN_ICON, GROWN_LABEL, 28), width: 420, height: 700 },
        { id: railDetailId(open?.id ?? 'topic-1'), height: 520 },
      ],
    },
  };
}

function miniCard(topicId: string, stay: boolean): LayoutChild {
  return cardChild(topicId, stay, MINI_ICON, MINI_LABEL, 16);
}

function cardChild(
  topicId: string,
  stay: boolean,
  icon: number,
  label: { width: number; height: number },
  gap: number,
): LayoutChild {
  return {
    id: stay ? railStayCardId(topicId) : railCardId(topicId),
    layout: {
      display: 'flex',
      direction: 'column',
      align: 'center',
      justify: 'center',
      gap,
      children: [
        { id: stay ? railStayIconId(topicId) : railIconId(topicId), width: icon, height: icon },
        { id: stay ? railStayLabelId(topicId) : railLabelId(topicId), width: label.width, height: label.height },
      ],
    },
  };
}

function stayIds(topicId: string): string[] {
  return [railStayCardId(topicId), railStayIconId(topicId), railStayLabelId(topicId)];
}

function hiddenSlide(topics: Array<{ id: string }>): Record<string, ElementState> {
  return {
    [railSlideIconId(topics[0]?.id ?? 'topic-1')]: { x: 2200, y: 360, width: 280, height: 280, opacity: 0 },
  };
}

function paint(states: Record<string, ElementState>, opacity: number): Record<string, ElementState> {
  return Object.fromEntries(Object.entries(states).map(([id, box]) => [id, { ...box, opacity }]));
}

function pick(states: Record<string, ElementState>, ids: string[]): Record<string, ElementState> {
  const picked: Record<string, ElementState> = {};
  ids.forEach((id) => {
    const box = states[id];
    if (box) picked[id] = box;
  });
  return picked;
}

function shift(states: Record<string, ElementState>, dx: number): Record<string, ElementState> {
  return Object.fromEntries(Object.entries(states).map(([id, box]) => [id, { ...box, x: box.x + dx, opacity: 0 }]));
}

type GatherSlot = 'north' | 'east' | 'south' | 'west';
type GatherLine = 'apart' | 'row' | 'lead';

const GATHER_SLOTS: readonly PresetSlot<GatherSlot>[] = [
  { id: 'north', role: 'Grows out of the row' },
  { id: 'east', role: 'Travels in from a corner' },
  { id: 'south', role: 'Travels in from a corner' },
  { id: 'west', role: 'Travels in from a corner' },
];

const GATHER_LINES: readonly PresetLine<GatherLine>[] = [
  { id: 'apart', role: 'Slots wait at the edges', text: 'Four points wait at the edges.' },
  { id: 'row', role: 'Slots gather into a row', text: 'They travel in and gather.' },
  { id: 'lead', role: 'North grows', text: 'North steps out and grows.' },
];

export const GATHER_CONTENT: Record<GatherSlot, SlotContent> = {
  north: { kind: 'icon-label', icon: 'sun', label: 'North' },
  east: { kind: 'icon-label', icon: 'leaf', label: 'East' },
  south: { kind: 'icon-label', icon: 'bolt', label: 'South' },
  west: { kind: 'icon', icon: 'home' },
};

/**
 * Four tokens travel from the corners into a row, then North leaves the row
 * and grows. The grown still is a sub-frame of the gathered row.
 */
export const gatherPreset: StoryPreset<GatherSlot, GatherLine> = {
  id: 'preset-gather',
  title: 'Gather',
  summary: 'Slots travel from the edges into a row, then one grows.',
  slots: GATHER_SLOTS,
  lines: GATHER_LINES,
  create(content, lines) {
    return fillPreset(GATHER_SLOTS, GATHER_LINES, content, lines, (filled, say) => buildGather(filled, say));
  },
};

export function gatherStory(): Project {
  return gatherPreset.create(GATHER_CONTENT);
}

function buildGather(content: Record<GatherSlot, SlotContent>, say: (id: GatherLine) => string): Project {
  const apart = 'snap-gather-apart';
  const gathered = 'snap-gather-row';
  const lead = 'snap-gather-lead';
  const hidden = 'snap-gather-hidden';
  const small = { width: 240, height: 300 };
  const corners: Record<string, ElementState> = {
    north: box(840, 40, small.width, small.height),
    east: box(1600, 390, small.width, small.height),
    south: box(840, 740, small.width, small.height),
    west: box(80, 390, small.width, small.height),
  };
  const rowY = 390;
  const row = (index: number): ElementState => box(180 + index * 440, rowY, small.width, small.height);
  const rowStates = {
    north: row(0),
    east: row(1),
    south: row(2),
    west: row(3),
  };
  return storyProject({
    id: 'story-gather',
    elements: elementsInSlotOrder(GATHER_SLOTS, content),
    snapshots: [
      still(hidden, 'Start', {
        north: { ...corners.north, opacity: 0 },
        east: { ...corners.east, opacity: 0 },
        south: { ...corners.south, opacity: 0 },
        west: { ...corners.west, opacity: 0 },
      }),
      still(apart, 'Apart', corners),
      still(gathered, 'Gathered', rowStates),
      still(
        lead,
        'North leads',
        {
          north: box(600, 60, 720, 700),
          east: box(140, 820, 220, 200),
          south: box(850, 820, 220, 200),
          west: box(1560, 820, 220, 200),
        },
        gathered,
      ),
    ],
    speech: [
      { id: 'seg-gather-hidden', text: '', durationSeconds: HIDDEN },
      { id: 'seg-gather-apart', text: say('apart'), durationSeconds: HOLD },
      { id: 'seg-gather-row', text: say('row'), durationSeconds: HOLD },
      { id: 'seg-gather-lead', text: say('lead'), durationSeconds: HOLD },
    ],
    beats: [
      { id: 'beat-gather-hidden', snapshotId: hidden, speechSegmentId: 'seg-gather-hidden' },
      { id: 'beat-gather-apart', snapshotId: apart, speechSegmentId: 'seg-gather-apart' },
      { id: 'beat-gather-row', snapshotId: gathered, speechSegmentId: 'seg-gather-row' },
      { id: 'beat-gather-lead', snapshotId: lead, speechSegmentId: 'seg-gather-lead' },
    ],
    transitions: [
      { id: 'tx-gather-appear', fromSnapshotId: hidden, toSnapshotId: apart, ease: 'arrive' },
      { id: 'tx-gather-in', fromSnapshotId: apart, toSnapshotId: gathered, ease: 'settle', path: 'arc' },
      { id: 'tx-gather-lead', fromSnapshotId: gathered, toSnapshotId: lead, ease: 'settle' },
    ],
  });
}

export const GATHER_SNAPSHOTS = {
  apart: 'snap-gather-apart',
  gathered: 'snap-gather-row',
  lead: 'snap-gather-lead',
} as const;
