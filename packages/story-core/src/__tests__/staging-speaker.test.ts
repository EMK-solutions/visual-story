import { describe, expect, it } from 'vitest';
import { outputLayers, speakerAt, speakerBetween, speakerOf, type SpeakerView } from '../staging/speaker';
import type { Staging } from '../staging/types';
import { DEMO_FRAME, SCHEMA_VERSION, VERTICAL_FRAME, type Frame, type Project, type TransitionEase, type ViewBox } from '../types';

const HOLD = 2;
const MOVE = 1;

/** Two pictures with a move between them, `a` to `b`. */
function story(a: Staging | undefined, b: Staging | undefined, { frame = DEMO_FRAME, ease = 'linear' }: { frame?: Frame; ease?: TransitionEase } = {}): Project {
  const picture = (id: string, staging: Staging | undefined) => ({ id, title: id, states: {}, ...(staging ? { staging } : {}) });
  return {
    schemaVersion: SCHEMA_VERSION,
    frame,
    speech: { segments: [{ id: 's', text: 'Words.', durationSeconds: HOLD }] },
    story: {
      id: 'speaker',
      elements: [],
      snapshots: [picture('a', a), picture('b', b)],
      sceneIds: ['main'],
      scenes: { main: { id: 'main', beats: ['a', 'b'].map((id) => ({ id: `b-${id}`, snapshotId: id, speechSegmentId: 's' })) } },
      transitions: [{ id: 't', fromSnapshotId: 'a', toSnapshotId: 'b', durationSeconds: MOVE, ease }],
    },
  };
}

const box = (x: number, y: number, width: number, height: number): ViewBox => ({ x, y, width, height });
const WIDE = box(0, 0, 1920, 1080);
const TALL = box(0, 0, 1080, 1920);

const CONTENT: Staging = { kind: 'content' };
const SPEAKER: Staging = { kind: 'speaker' };
const LEFT: Staging = { kind: 'beside', side: 'left' };
const RIGHT: Staging = { kind: 'beside', side: 'right' };
const TOP: Staging = { kind: 'stacked', speaker: 'top' };
const BOTTOM: Staging = { kind: 'stacked', speaker: 'bottom', share: 60 };
const CORNER_LEFT: Staging = { kind: 'over', corner: 'bottom-left' };
const CORNER_RIGHT: Staging = { kind: 'over', corner: 'bottom-right' };

const CORNER = box(48, 494, 538, 538);

function expectSpeaker(actual: SpeakerView | null, slot: ViewBox, opacity: number, keepClear: ViewBox[] = []): void {
  if (!actual) throw new Error('a speaker expected');
  for (const side of ['x', 'y', 'width', 'height'] as const) expect(actual.slot[side], side).toBeCloseTo(slot[side], 6);
  expect(actual.opacity).toBeCloseTo(opacity, 9);
  expect(actual.keepClear).toEqual(keepClear);
}

describe('the speaker of a picture at rest', () => {
  it.each<[string, Staging, Frame, ViewBox, ViewBox[]]>([
    ['speaker', SPEAKER, DEMO_FRAME, WIDE, []],
    ['speaker in 9:16', SPEAKER, VERTICAL_FRAME, TALL, []],
    ['beside', LEFT, DEMO_FRAME, box(0, 0, 768, 1080), []],
    ['stacked', BOTTOM, VERTICAL_FRAME, box(0, 1152, 1080, 768), []],
    ['over', CORNER_LEFT, DEMO_FRAME, CORNER, [CORNER]],
    ['over in 9:16', CORNER_RIGHT, VERTICAL_FRAME, box(546, 1224, 486, 648), [box(546, 1224, 486, 648)]],
  ])('%s', (_name, staging, frame, slot, keepClear) => {
    const project = story(staging, CONTENT, { frame });
    const expected: SpeakerView = { slot, opacity: 1, keepClear };
    expect(speakerOf(project, project.story.snapshots[0]!)).toEqual(expected);
    expect(speakerAt(project, 1)).toEqual(expected);
  });

  it('is nobody in a picture of content', () => {
    const project = story(CONTENT, undefined);
    for (const snapshot of project.story.snapshots) expect(speakerOf(project, snapshot)).toBeNull();
  });
});

type Row = [name: string, from: Staging, to: Staging, frame: Frame, at: Array<[share: number, slot: ViewBox, opacity: number]>];

const ROWS: Row[] = [
  ['beside to speaker', LEFT, SPEAKER, DEMO_FRAME, [[0, box(0, 0, 768, 1080), 1], [0.5, box(0, 0, 1344, 1080), 1], [1, WIDE, 1]]],
  ['beside to over', LEFT, CORNER_LEFT, DEMO_FRAME, [[0, box(0, 0, 768, 1080), 1], [0.5, box(24, 247, 653, 809), 1], [1, CORNER, 1]]],
  ['left to right', LEFT, RIGHT, DEMO_FRAME, [[0, box(0, 0, 768, 1080), 1], [0.5, box(576, 0, 768, 1080), 1], [1, box(1152, 0, 768, 1080), 1]]],
  ['beside left to content', LEFT, CONTENT, DEMO_FRAME, [[0, box(0, 0, 768, 1080), 1], [0.5, box(-384, 0, 768, 1080), 1], [1, box(-768, 0, 768, 1080), 1]]],
  ['beside right to content', RIGHT, CONTENT, DEMO_FRAME, [[0, box(1152, 0, 768, 1080), 1], [0.5, box(1536, 0, 768, 1080), 1], [1, box(1920, 0, 768, 1080), 1]]],
  ['stacked, above, to content', TOP, CONTENT, VERTICAL_FRAME, [[0, box(0, 0, 1080, 960), 1], [0.5, box(0, -480, 1080, 960), 1], [1, box(0, -960, 1080, 960), 1]]],
  ['stacked, below, to content', BOTTOM, CONTENT, VERTICAL_FRAME, [[0, box(0, 1152, 1080, 768), 1], [0.5, box(0, 1536, 1080, 768), 1], [1, box(0, 1920, 1080, 768), 1]]],
  ['over, left, to content', CORNER_LEFT, CONTENT, DEMO_FRAME, [[0, CORNER, 1], [0.5, box(48, 601.6, 430.4, 430.4), 0.5], [1, box(48, 709.2, 322.8, 322.8), 0]]],
  ['over, right, to content', CORNER_RIGHT, CONTENT, DEMO_FRAME, [[0, box(1334, 494, 538, 538), 1], [0.5, box(1441.6, 601.6, 430.4, 430.4), 0.5], [1, box(1549.2, 709.2, 322.8, 322.8), 0]]],
  ['speaker to content', SPEAKER, CONTENT, DEMO_FRAME, [[0, WIDE, 1], [0.5, WIDE, 0.5], [1, WIDE, 0]]],
];

describe('the speaker in a move', () => {
  it.each(ROWS)('%s', (_name, from, to, frame, at) => {
    const project = story(from, to, { frame });
    for (const [share, slot, opacity] of at) expectSpeaker(speakerBetween(project, 'a', 'b', share), slot, opacity);
  });

  it.each(ROWS)('backwards it is the same picture: %s', (_name, from, to, frame) => {
    const [there, back] = [story(from, to, { frame }), story(to, from, { frame })];
    for (const share of [0, 0.25, 0.5, 0.75, 1]) {
      const expected = speakerBetween(there, 'a', 'b', share);
      if (!expected) throw new Error('a speaker expected');
      expectSpeaker(speakerBetween(back, 'a', 'b', 1 - share), expected.slot, expected.opacity);
    }
  });

  it.each<[string, Staging, Frame]>([
    ['bottom left', CORNER_LEFT, DEMO_FRAME],
    ['bottom right', CORNER_RIGHT, DEMO_FRAME],
    ['bottom right in 9:16', CORNER_RIGHT, VERTICAL_FRAME],
  ])('a corner stays 48 px from the bottom and its side while it grows: %s', (_name, corner, frame) => {
    const project = story(CONTENT, corner, { frame });
    for (const share of [0, 0.2, 0.4, 0.6, 0.8, 1]) {
      const slot = speakerBetween(project, 'a', 'b', share)?.slot;
      if (!slot) throw new Error('a slot expected');
      expect(frame.designHeight - slot.y - slot.height).toBeCloseTo(48, 6);
      expect(corner === CORNER_LEFT ? slot.x : frame.designWidth - slot.x - slot.width).toBeCloseTo(48, 6);
    }
  });

  it('keeps nothing clear, also between two corners', () => {
    const project = story(CORNER_LEFT, CORNER_RIGHT);
    for (const share of [0, 0.5, 1]) expect(speakerBetween(project, 'a', 'b', share)?.keepClear).toEqual([]);
    expect(speakerAt(project, HOLD + MOVE / 2)?.keepClear).toEqual([]);
  });

  it('is nobody between two pictures of content', () => {
    expect(speakerBetween(story(CONTENT, undefined), 'a', 'b', 0.5)).toBeNull();
  });
});

describe('speakerBetween and speakerAt', () => {
  it.each(['settle', 'arrive', 'depart'] as const)('agree at the matching time, also against the stored direction (%s)', (ease) => {
    const project = story(LEFT, CORNER_LEFT, { ease });
    for (const share of [0, 0.25, 0.5, 0.75]) {
      const atTime = speakerAt(project, HOLD + MOVE * share);
      expect(atTime).not.toBeNull();
      expect(speakerBetween(project, 'a', 'b', share)).toEqual(atTime);
      expect(speakerBetween(project, 'b', 'a', 1 - share)).toEqual(atTime);
    }
  });

  it('follow the curve of the move', () => {
    expect(speakerAt(story(LEFT, CONTENT, { ease: 'arrive' }), HOLD + MOVE / 2)?.slot.x).toBe(-768 * 0.875);
  });

  it('refuse a picture that does not exist', () => {
    expect(() => speakerBetween(story(LEFT, CONTENT), 'a', 'nowhere', 0.5)).toThrow('Unknown snapshot "nowhere"');
  });
});

describe('a story without a speaker', () => {
  it('has nobody at any time', () => {
    const project = story(undefined, undefined);
    for (const time of [0, HOLD + MOVE / 2, HOLD + MOVE + 1]) expect(speakerAt(project, time)).toBeNull();
  });

  it('has nobody without segments', () => {
    const project = story(LEFT, CONTENT);
    expect(speakerAt({ ...project, story: { ...project.story, sceneIds: [] } }, 0)).toBeNull();
  });

  it('has the animation as its only layer', () => {
    expect(outputLayers(story(undefined, CONTENT))).toEqual(['animation']);
    expect(outputLayers(story(undefined, LEFT))).toEqual(['animation', 'speaker']);
    expect(outputLayers(story(SPEAKER, undefined))).toEqual(['animation', 'speaker']);
  });
});
