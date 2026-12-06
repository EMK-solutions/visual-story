import { applyLine, elementsInSlotOrder, requireFills, type PresetLine, type PresetSlot, type StoryPreset } from '../preset';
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

function still(id: string, title: string, states: Record<string, ElementState>, parentSnapshotId?: string): Snapshot {
  return parentSnapshotId ? { id, title, parentSnapshotId, states } : { id, title, states };
}

interface StoryParts {
  id: string;
  elements: Element[];
  snapshots: Snapshot[];
  speech: { id: string; text: string; durationSeconds: number }[];
  beats: { id: string; snapshotId: string; speechSegmentId: string }[];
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

/**
 * Three topic cards shrink into a side rail. The last still keeps all three
 * cards there and opens the first card's note. Choosing another card swaps
 * the note. That still is a sub-frame of the topics.
 */
export const shrinkRailPreset: StoryPreset<RailSlot, RailLine> = {
  id: 'preset-shrink-rail',
  title: 'Shrink rail',
  summary: 'Cards shrink into a rail. The last frame keeps them there and opens one note.',
  slots: RAIL_SLOTS,
  lines: RAIL_LINES,
  create(content, lines) {
    return fillPreset(RAIL_SLOTS, RAIL_LINES, content, lines, (filled, say) => buildShrinkRail(filled, say));
  },
};

export function shrinkRailStory(): Project {
  return shrinkRailPreset.create(SHRINK_RAIL_CONTENT);
}

function buildShrinkRail(content: Record<RailSlot, SlotContent>, say: (id: RailLine) => string): Project {
  const topicsId = 'snap-rail-topics';
  const detailId = 'snap-rail-detail';
  const hidden = 'snap-rail-hidden';
  const topics = RAIL_SLOTS.map((slot) => railTopic(slot.id, content[slot.id]));
  const large = (index: number): ElementState => box(120 + index * 600, 200, 480, 680);
  const rail = (index: number): ElementState => box(72, 80 + index * 320, 240, 280);
  const note = box(480, 220, 1240, 640);
  const noteOff = box(1680, 220, 1240, 640, 0);
  const plate = box(400, 140, 1400, 800);
  const plateOff = box(1680, 140, 1400, 800, 0);
  const cards = (place: (index: number) => ElementState): Record<string, ElementState> => {
    const states: Record<string, ElementState> = {};
    topics.forEach((topic, index) => {
      states[topic.id] = place(index);
    });
    return states;
  };
  const notes = (openId: string | null): Record<string, ElementState> => {
    const states: Record<string, ElementState> = {
      'rail-plate': openId ? plate : plateOff,
    };
    topics.forEach((topic) => {
      states[railDetailId(topic.id)] = openId === topic.id ? note : openId ? { ...note, opacity: 0 } : noteOff;
    });
    return states;
  };
  return storyProject({
    id: 'story-shrink-rail',
    elements: [
      { id: 'rail-plate', content: { kind: 'plate' } },
      ...topics.flatMap((topic) => [
        { id: topic.id, content: { kind: 'icon-label' as const, icon: topic.icon, label: topic.label } },
        { id: railDetailId(topic.id), content: { kind: 'copy' as const, title: topic.title, body: topic.body } },
      ]),
    ],
    snapshots: [
      still(hidden, 'Start', { ...cards((index) => ({ ...large(index), opacity: 0 })), ...notes(null) }),
      still(topicsId, 'Topics', { ...cards(large), ...notes(null) }),
      still(detailId, topics[0]?.title ?? 'The brief', { ...cards(rail), ...notes('topic-1') }, topicsId),
    ],
    speech: [
      { id: 'seg-rail-hidden', text: '', durationSeconds: HIDDEN },
      { id: 'seg-rail-topics', text: say('topics'), durationSeconds: HOLD },
      { id: 'seg-rail-detail', text: say('detail'), durationSeconds: HOLD },
    ],
    beats: [
      { id: 'beat-rail-hidden', snapshotId: hidden, speechSegmentId: 'seg-rail-hidden' },
      { id: 'beat-rail-topics', snapshotId: topicsId, speechSegmentId: 'seg-rail-topics' },
      { id: 'beat-rail-detail', snapshotId: detailId, speechSegmentId: 'seg-rail-detail' },
    ],
    transitions: [
      { id: 'tx-rail-appear', fromSnapshotId: hidden, toSnapshotId: topicsId, ease: 'arrive' },
      { id: 'tx-rail-shrink', fromSnapshotId: topicsId, toSnapshotId: detailId, ease: 'settle' },
    ],
    menu: railMenu(topics),
  });
}

function railTopic(id: RailSlot, content: SlotContent): { id: RailSlot; icon: string; label: string; title: string; body: string } {
  if (content.kind !== 'chapter') {
    throw new Error(`Slot "${id}" expects chapter content`);
  }
  return { id, icon: content.icon, label: content.label, title: content.title, body: content.body };
}

function railDetailId(topicId: string): string {
  return `${topicId}-detail`;
}

function railMenu(topics: Array<{ id: string; label: string }>): StoryMenu {
  return {
    snapshotId: 'snap-rail-detail',
    defaultChoiceId: 'topic-1',
    choices: topics.map((topic) => ({
      id: topic.id,
      label: topic.label,
      triggerIds: [topic.id],
      panelIds: [railDetailId(topic.id)],
    })),
  };
}

export const SHRINK_RAIL_SNAPSHOTS = { topics: 'snap-rail-topics', detail: 'snap-rail-detail' } as const;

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
