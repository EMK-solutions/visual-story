import { DEMO_FRAME, SCHEMA_VERSION, type Camera, type Element, type ElementState, type Project, type TransitionEase } from '../types';

const HOLD = 1.6;
const MOVE = 1.2;

interface BeatDraft {
  id: string;
  title: string;
  line: string;
  hold?: number;
  camera?: Camera;
  states: Record<string, ElementState>;
}

function box(x: number, y: number, width: number, height: number, extra: Partial<ElementState> = {}): ElementState {
  return { x, y, width, height, opacity: 1, ...extra };
}

function stroke(draw: number): ElementState {
  return { x: 0, y: 0, width: 0, height: 0, opacity: 1, draw };
}

function storyOf(id: string, elements: Element[], beats: BeatDraft[], ease: TransitionEase): Project {
  const sceneId = `scene-${id}`;
  return {
    schemaVersion: SCHEMA_VERSION,
    frame: DEMO_FRAME,
    speech: {
      segments: beats.map((beat) => ({ id: `say-${beat.id}`, text: beat.line, durationSeconds: beat.hold ?? HOLD })),
    },
    story: {
      id: `story-${id}`,
      elements,
      snapshots: beats.map((beat) => ({
        id: beat.id,
        title: beat.title,
        states: beat.states,
        ...(beat.camera ? { camera: beat.camera } : {}),
      })),
      sceneIds: [sceneId],
      scenes: {
        [sceneId]: {
          id: sceneId,
          beats: beats.map((beat) => ({
            id: `beat-${beat.id}`,
            snapshotId: beat.id,
            speechSegmentId: `say-${beat.id}`,
          })),
        },
      },
      transitions: beats.slice(1).map((beat, index) => ({
        id: `move-${id}-${index}`,
        fromSnapshotId: beats[index]?.id ?? beat.id,
        toSnapshotId: beat.id,
        durationSeconds: MOVE,
        ease,
        path: 'straight' as const,
      })),
    },
  };
}

const MILESTONES = [
  { id: 'mile-1', label: 'Start', icon: 'sun', x: 180 },
  { id: 'mile-2', label: 'Build', icon: 'leaf', x: 1160 },
  { id: 'mile-3', label: 'Review', icon: 'bolt', x: 2140 },
  { id: 'mile-4', label: 'Ship', icon: 'home', x: 3120 },
] as const;

function milestoneStates(): Record<string, ElementState> {
  return Object.fromEntries(MILESTONES.map((card) => [card.id, box(card.x, 300, 460, 480)]));
}

/** Cards stay put on a board wider than the frame. The window slides from the first to the last. */
export function panStripStory(): Project {
  const states = milestoneStates();
  const elements: Element[] = MILESTONES.map((card) => ({
    id: card.id,
    content: { kind: 'icon-label', icon: card.icon, label: card.label },
  }));
  return storyOf(
    'pan-strip',
    elements,
    [
      { id: 'pan-start', title: 'Start', line: 'The first milestone fills the window.', states },
      {
        id: 'pan-end',
        title: 'Ship',
        line: 'The window slides to the last milestone. The cards stay put.',
        camera: { x: 1660, y: 0, width: 1920, height: 1080 },
        states,
      },
    ],
    'linear',
  );
}

const CLUSTER = [
  { id: 'cluster-1', label: 'Audience', icon: 'sun', x: 560 },
  { id: 'cluster-2', label: 'Change', icon: 'leaf', x: 980 },
  { id: 'cluster-3', label: 'Next', icon: 'bolt', x: 1400 },
] as const;

function clusterStates(): Record<string, ElementState> {
  return Object.fromEntries(CLUSTER.map((card) => [card.id, box(card.x, 390, 280, 360)]));
}

/** The cards keep their boxes. The window closes on the cluster, then opens again. */
export function zoomViewStory(): Project {
  const states = clusterStates();
  const elements: Element[] = CLUSTER.map((card) => ({
    id: card.id,
    content: { kind: 'icon-label', icon: card.icon, label: card.label },
  }));
  const close: Camera = { x: 480, y: 270, width: 960, height: 540 };
  return storyOf(
    'zoom-view',
    elements,
    [
      { id: 'zoom-wide', title: 'Wide', line: 'Three cards, and the whole frame.', states },
      { id: 'zoom-close', title: 'Close', line: 'The window closes on the cluster. The cards do not grow.', camera: close, states },
      { id: 'zoom-back', title: 'Wide again', line: 'The window opens back out.', states },
    ],
    'linear',
  );
}

const STOPS = [
  { id: 'stop-1', label: 'Brief', icon: 'sun', x: 820 },
  { id: 'stop-2', label: 'Build', icon: 'leaf', x: 1900 },
  { id: 'stop-3', label: 'Ship', icon: 'bolt', x: 2980 },
] as const;

function tokenBox(stopX: number): ElementState {
  return box(stopX + 60, 700, 160, 160);
}

function followStates(stopX: number): Record<string, ElementState> {
  return {
    ...Object.fromEntries(STOPS.map((stop) => [stop.id, box(stop.x, 200, 280, 420)])),
    token: tokenBox(stopX),
  };
}

function followCamera(stopX: number): Camera {
  const token = tokenBox(stopX);
  return { x: token.x + token.width / 2 - 960, y: 0, width: 1920, height: 1080 };
}

/** The window's center tracks the token. The other cards do not move. */
export function followRouteStory(): Project {
  const elements: Element[] = [
    ...STOPS.map((stop) => ({
      id: stop.id,
      content: { kind: 'icon-label' as const, icon: stop.icon, label: stop.label },
    })),
    { id: 'token', content: { kind: 'icon', icon: 'home' } },
  ];
  return storyOf(
    'follow-route',
    elements,
    STOPS.map((stop, index) => ({
      id: `follow-${index + 1}`,
      title: stop.label,
      line: index === 0 ? 'The window stays with the token.' : `The token reaches ${stop.label}. The window follows.`,
      camera: followCamera(stop.x),
      states: followStates(stop.x),
    })),
    'linear',
  );
}

const LINK_A = box(280, 300, 420, 420);
const LINK_B = box(1220, 300, 420, 420);

function linkElements(flow: boolean): Element[] {
  return [
    { id: 'from-card', content: { kind: 'icon-label', icon: 'sun', label: 'Request' } },
    { id: 'to-card', content: { kind: 'icon-label', icon: 'leaf', label: 'Review' } },
    {
      id: 'link',
      content: { kind: 'connector', fromId: 'from-card', toId: 'to-card', arrow: 'end', ...(flow ? { flow: 'forward' as const } : {}) },
    },
  ];
}

function linkStates(draw: number): Record<string, ElementState> {
  return { 'from-card': LINK_A, 'to-card': LINK_B, link: stroke(draw) };
}

/** Two cards stay put. The connector draws from the first to the second and finishes with an arrow. */
export function drawLinkStory(): Project {
  return storyOf(
    'draw-link',
    linkElements(false),
    [
      { id: 'draw-0', title: 'Apart', line: 'Two steps, not yet connected.', states: linkStates(0) },
      { id: 'draw-1', title: 'Linked', line: 'The line draws across and finishes with an arrow.', states: linkStates(1) },
    ],
    'linear',
  );
}

/** The link is already drawn. Dashes travel from the first card to the second for the whole hold. */
export function flowLinkStory(): Project {
  return storyOf(
    'flow-link',
    linkElements(true),
    [
      {
        id: 'flow-hold',
        title: 'Current',
        line: 'The link is already there. A current runs from the request to the review.',
        hold: 4.8,
        states: linkStates(1),
      },
    ],
    'linear',
  );
}

const BRANCH = [
  { id: 'step-a', label: 'Design', icon: 'sun', x: 220, y: 80 },
  { id: 'step-b', label: 'Build', icon: 'leaf', x: 220, y: 400 },
  { id: 'step-c', label: 'Launch', icon: 'bolt', x: 220, y: 720 },
] as const;

function branchStates(drawn: number): Record<string, ElementState> {
  const states: Record<string, ElementState> = {
    hub: box(1180, 360, 420, 360),
  };
  BRANCH.forEach((step, index) => {
    states[step.id] = box(step.x, step.y, 360, 240);
    states[`link-${index + 1}`] = stroke(index < drawn ? 1 : 0);
  });
  return states;
}

/** One step, then three connectors draw out, one after another. The last one keeps a flow. */
export function branchStory(): Project {
  const elements: Element[] = [
    { id: 'hub', content: { kind: 'icon-label', icon: 'home', label: 'Decide' } },
    ...BRANCH.map((step) => ({
      id: step.id,
      content: { kind: 'icon-label' as const, icon: step.icon, label: step.label },
    })),
    ...BRANCH.map((step, index) => ({
      id: `link-${index + 1}`,
      content: {
        kind: 'connector' as const,
        fromId: 'hub',
        toId: step.id,
        arrow: 'end' as const,
        ...(index === BRANCH.length - 1 ? { flow: 'forward' as const } : {}),
      },
    })),
  ];
  const titles = ['Decide', 'Design', 'Build', 'Launch'];
  const lines = [
    'One decision, and three ways forward.',
    'The first branch draws out.',
    'The second branch draws out. The first stays still.',
    'The last branch draws out, and a current runs along it.',
  ];
  return storyOf(
    'branch',
    elements,
    [0, 1, 2, 3].map((drawn) => ({
      id: `branch-${drawn}`,
      title: titles[drawn] ?? 'Branch',
      line: lines[drawn] ?? '',
      states: branchStates(drawn),
    })),
    'linear',
  );
}

const LANES = [
  { id: 'lane-1', title: 'Discover', y: 80 },
  { id: 'lane-2', title: 'Build', y: 380 },
  { id: 'lane-3', title: 'Ship', y: 680 },
] as const;

const HANDOFF = [
  { x: 280, y: 220 },
  { x: 960, y: 520 },
  { x: 1560, y: 820 },
] as const;

function laneStates(step: number): Record<string, ElementState> {
  const hand = HANDOFF[step] ?? HANDOFF[0];
  return {
    ...Object.fromEntries(LANES.map((lane) => [lane.id, box(120, lane.y, 1680, 280)])),
    token: box(hand.x - 80, hand.y - 80, 160, 160),
    route: stroke(step / 2),
  };
}

/** Three bands stay. A token moves down, and a path draws along that handoff. */
export function lanesStory(): Project {
  const elements: Element[] = [
    ...LANES.map((lane) => ({ id: lane.id, fit: 'reflow' as const, content: { kind: 'lane' as const, title: lane.title } })),
    { id: 'token', content: { kind: 'icon', icon: 'bolt' } },
    { id: 'route', content: { kind: 'path' as const, points: HANDOFF.map((point) => ({ x: point.x, y: point.y })) } },
  ];
  return storyOf(
    'lanes',
    elements,
    LANES.map((lane, index) => ({
      id: `lanes-${index}`,
      title: lane.title,
      line: index === 0 ? 'The work sits in three bands.' : `The token moves into ${lane.title}, and the path draws with it.`,
      states: laneStates(index),
    })),
    'linear',
  );
}
