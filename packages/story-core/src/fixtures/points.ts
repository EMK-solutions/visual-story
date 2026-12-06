import { applyLine, requireFills, type StoryPreset } from '../preset';
import {
  DEMO_FRAME,
  SCHEMA_VERSION,
  type Element,
  type ElementState,
  type Project,
  type SlotContent,
  type Snapshot,
} from '../types';

const HOLD = 2.1;
const MOVE = 0.8;
const HIDDEN = 0.35;

export const POINT_IDS = ['point-1', 'point-2', 'point-3'] as const;
type PointId = (typeof POINT_IDS)[number];
type PointLine = 'heading' | PointId;

const POINT_SLOTS = [
  { id: 'heading' as const, role: 'Stays on the card' },
  { id: 'point-1' as const, role: 'Arrives first' },
  { id: 'point-2' as const, role: 'Arrives second' },
  { id: 'point-3' as const, role: 'Arrives third' },
];

const POINT_LINES = [
  { id: 'heading' as const, role: 'The heading is alone', text: 'Three things to remember.' },
  { id: 'point-1' as const, role: 'The first point arrives', text: 'Name the audience first.' },
  { id: 'point-2' as const, role: 'The second point arrives', text: 'Then say what changes for them.' },
  { id: 'point-3' as const, role: 'The third point arrives', text: 'Close with the next step.' },
];

export const POINT_SNAPSHOTS = {
  hidden: 'snap-points-hidden',
  heading: 'snap-points-heading',
  'point-1': 'snap-points-1',
  'point-2': 'snap-points-2',
  'point-3': 'snap-points-3',
} as const;

/** 0.35 + 2.1 * 4 + 0.8 * 4 = 11.95 */
export const POINTS_DURATION_SECONDS = HIDDEN + HOLD * 4 + MOVE * 4;

export const POINT_CONTENT: Record<'heading' | PointId, SlotContent> = {
  heading: {
    kind: 'copy',
    title: 'Make the point',
    body: 'A heading stays. Each line joins it.',
  },
  'point-1': { kind: 'icon-label', icon: 'sun', label: 'Who it is for' },
  'point-2': { kind: 'icon-label', icon: 'leaf', label: 'What changes' },
  'point-3': { kind: 'icon-label', icon: 'bolt', label: 'What they do next' },
};

/** A heading holds still while three points slide up, one beat at a time. */
export const pointsPreset: StoryPreset<'heading' | PointId, PointLine> = {
  id: 'preset-points',
  title: 'Points',
  summary: 'A heading stays on a card while points arrive one by one.',
  slots: POINT_SLOTS,
  lines: POINT_LINES,
  create(content, lines) {
    const filled = requireFills(POINT_SLOTS, content);
    if (filled.heading.kind !== 'copy') throw new Error('Slot "heading" expects copy content');
    for (const id of POINT_IDS) {
      if (filled[id].kind !== 'icon-label') throw new Error(`Slot "${id}" expects an icon and a label`);
    }
    return buildPoints(filled, (id) => applyLine(POINT_LINES, id, lines));
  },
};

export function pointsStory(): Project {
  return pointsPreset.create(POINT_CONTENT);
}

function buildPoints(
  content: Record<'heading' | PointId, SlotContent>,
  say: (id: PointLine) => string,
): Project {
  const sceneId = 'scene-points';
  const elements: Element[] = [
    { id: 'points-plate', content: { kind: 'plate' } },
    { id: 'points-heading', content: content.heading },
    ...POINT_IDS.map((id) => ({ id, content: content[id] })),
  ];
  const shown = [0, 1, 2, 3];
  const frameIds = [
    POINT_SNAPSHOTS.hidden,
    POINT_SNAPSHOTS.heading,
    POINT_SNAPSHOTS['point-1'],
    POINT_SNAPSHOTS['point-2'],
    POINT_SNAPSHOTS['point-3'],
  ];
  const titles = ['Start', 'Make the point', 'Who it is for', 'What changes', 'What they do next'];
  const heading = content.heading.kind === 'copy' ? content.heading.title : 'Heading';
  titles[1] = heading;
  POINT_IDS.forEach((id, index) => {
    const face = content[id];
    if (face.kind === 'icon-label') titles[index + 2] = face.label;
  });
  const snapshots: Snapshot[] = frameIds.map((id, index) => ({
    id,
    title: titles[index] ?? id,
    states: pointStates(index === 0 ? -1 : shown[index - 1] ?? 0),
  }));
  const lineIds: PointLine[] = ['heading', ...POINT_IDS];
  const speech = [
    { id: 'seg-points-hidden', text: '', durationSeconds: HIDDEN },
    ...lineIds.map((id) => ({ id: `seg-points-${id}`, text: say(id), durationSeconds: HOLD })),
  ];
  const beats = speech.map((segment, index) => ({
    id: `beat-points-${index}`,
    snapshotId: frameIds[index] ?? POINT_SNAPSHOTS.hidden,
    speechSegmentId: segment.id,
  }));
  const transitions = frameIds.slice(1).map((to, index) => ({
    id: `tx-points-${index}`,
    fromSnapshotId: frameIds[index] ?? POINT_SNAPSHOTS.hidden,
    toSnapshotId: to,
    durationSeconds: MOVE,
    ease: 'arrive' as const,
  }));
  return {
    schemaVersion: SCHEMA_VERSION,
    frame: DEMO_FRAME,
    speech: { segments: speech },
    story: {
      id: 'story-points',
      elements,
      snapshots,
      sceneIds: [sceneId],
      scenes: { [sceneId]: { id: sceneId, beats } },
      transitions,
    },
  };
}

/** `count` is how many points are visible. -1 hides the heading too. */
function pointStates(count: number): Record<string, ElementState> {
  const states: Record<string, ElementState> = {
    'points-plate': { x: 160, y: 70, width: 1600, height: 340, opacity: count < 0 ? 0 : 1 },
    'points-heading': { x: 240, y: 120, width: 1440, height: 220, opacity: count < 0 ? 0 : 1 },
  };
  POINT_IDS.forEach((id, index) => {
    const y = 460 + index * 190;
    const visible = count > index;
    states[id] = visible
      ? { x: 240, y, width: 1440, height: 160, opacity: 1 }
      : { x: 720, y, width: 1440, height: 160, opacity: 0 };
  });
  return states;
}
