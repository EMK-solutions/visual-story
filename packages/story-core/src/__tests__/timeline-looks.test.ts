import { describe, expect, it } from 'vitest';
import { KEY_FRAMES_BLOCKS_FIXTURE } from '../fixtures/key-frames-blocks';
import { easeProgress } from '../interpolate';
import { assembleKeyFrames } from '../key-frames/assemble';
import { blendSnapshots, stateAt } from '../timeline';
import { DEMO_FRAME, SCHEMA_VERSION, type ElementFrameState, type ElementState, type Project, type StateLook, type TimingWindow, type Transition } from '../types';

const ACTIVE: StateLook = { variant: 'active', border: { width: 8, tone: 'accent' }, shadow: 'strong' };
const DONE: StateLook = { variant: 'done', fill: { tone: 'neutral', strength: 0.35 } };
const NAME_LOOK: StateLook = { variant: 'active', tone: 'accent' };

const CARD: ElementState = { x: 100, y: 100, width: 400, height: 300, opacity: 1 };
const NAME: ElementState = { x: 0.1, y: 0.1, width: 0.8, height: 0.3, opacity: 1 };
const BADGE: ElementState = { x: 700, y: 100, width: 200, height: 200, opacity: 1 };

type Looks = Partial<Record<'a' | 'b' | 'c', StateLook>>;
const withLook = (state: ElementState, look: StateLook | undefined): ElementState => (look === undefined ? state : { ...state, look });

interface Options {
  /** The card's look in each still. */
  looks?: Looks;
  /** The card's name's look in each still. */
  nameLooks?: Looks;
  /** The card's timing window in the move a→b. */
  timing?: TimingWindow;
  /** The stills the badge is in, with its look. */
  badge?: Looks;
  /** Only the move b→a is stored, and the story plays b, then a (no c). */
  reversed?: boolean;
}

/** Stills a, b, c of a group `card` with an attached child `card-name`; holds of 1 s and settle moves of 1 s between them. */
function project(options: Options = {}): Project {
  const { looks = {}, nameLooks = {}, badge = {} } = options;
  const states = (id: 'a' | 'b' | 'c'): Record<string, ElementState> => ({
    card: withLook(CARD, looks[id]),
    'card-name': withLook(NAME, nameLooks[id]),
    ...(id in badge ? { badge: withLook(BADGE, badge[id]) } : {}),
  });
  const order = options.reversed ? (['b', 'a'] as const) : (['a', 'b', 'c'] as const);
  const transitions: Transition[] = order.slice(1).map((id, index) => ({
    id: `${order[index]}-${id}`,
    fromSnapshotId: order[index] as string,
    toSnapshotId: id,
    durationSeconds: 1,
    ease: 'settle',
    ...(index === 0 && options.timing ? { timing: { card: options.timing } } : {}),
  }));
  return {
    schemaVersion: SCHEMA_VERSION,
    frame: DEMO_FRAME,
    speech: { segments: order.map((id) => ({ id: `s-${id}`, text: `${id}.`, durationSeconds: 1 })) },
    story: {
      id: 'story',
      elements: [
        { id: 'card', content: { kind: 'group' } },
        { id: 'card-name', parentId: 'card', content: { kind: 'text', text: 'Step' } },
        { id: 'badge', content: { kind: 'icon', icon: 'star' } },
      ],
      snapshots: order.map((id) => ({ id, title: id, states: states(id) })),
      sceneIds: ['scene'],
      scenes: { scene: { id: 'scene', beats: order.map((id) => ({ id: `beat-${id}`, snapshotId: id, speechSegmentId: `s-${id}` })) } },
      transitions,
    },
  };
}

const frameOf = (frames: readonly ElementFrameState[], id: string): ElementFrameState => {
  const frame = frames.find((one) => one.elementId === id);
  if (frame === undefined) throw new Error(`No frame of ${id}`);
  return frame;
};
const at = (story: Project, time: number, id = 'card'): ElementFrameState => frameOf(stateAt(story, time).elements, id);
/** Holds: a 0–1, b 2–3, c 4–5; moves a→b 1–2, b→c 3–4. */
const HOLD_A = 0.5;
const HOLD_B = 2.5;
const MID_AB = 1.5;
const MID_BC = 3.5;

describe('looks in the timeline (TT P5.2)', () => {
  it('holds a still with its look and no move between looks', () => {
    const story = project({ looks: { b: ACTIVE } });
    expect(at(story, HOLD_B).look).toEqual(ACTIVE);
    expect(at(story, HOLD_B).lookMove).toBeUndefined();
    expect(at(story, HOLD_A).look).toBeUndefined();
    expect(at(story, HOLD_A).lookMove).toBeUndefined();
  });

  it('moves from its own look into a variant', () => {
    const story = project({ looks: { b: ACTIVE } });
    expect(at(story, MID_AB)).toMatchObject({ look: ACTIVE, lookMove: { from: null, share: easeProgress('settle', 0.5) } });
    expect(at(story, 1).lookMove).toEqual({ from: null, share: 0 });
  });

  it('moves from a variant back to its own look', () => {
    const frame = at(project({ looks: { b: ACTIVE } }), MID_BC);
    expect(frame.look).toBeUndefined();
    expect(frame.lookMove?.from).toEqual(ACTIVE);
  });

  it('moves between two variants in the element timing window', () => {
    const story = project({ looks: { a: DONE, b: ACTIVE }, timing: { start: 0.5, end: 1 } });
    expect(at(story, 1.25)).toMatchObject({ look: ACTIVE, lookMove: { from: DONE, share: 0 } });
    expect(at(story, 1.75).lookMove?.share).toBeCloseTo(easeProgress('settle', 0.5));
  });

  it('has no move between two same looks', () => {
    const frame = at(project({ looks: { a: ACTIVE, b: { ...ACTIVE } } }), MID_AB);
    expect(frame.look).toEqual(ACTIVE);
    expect(frame.lookMove).toBeUndefined();
  });

  it('gives an element that enters or leaves the look of the end it is in', () => {
    const story = project({ badge: { b: ACTIVE } });
    expect(at(story, MID_AB, 'badge')).toMatchObject({ look: ACTIVE });
    expect(at(story, MID_AB, 'badge').lookMove).toBeUndefined();
    expect(at(story, MID_BC, 'badge')).toMatchObject({ look: ACTIVE });
    expect(at(story, MID_BC, 'badge').lookMove).toBeUndefined();
  });

  it('keeps the look of an attached child in the hold and in the move', () => {
    const story = project({ nameLooks: { b: NAME_LOOK } });
    expect(at(story, HOLD_B, 'card-name').look).toEqual(NAME_LOOK);
    expect(at(story, MID_AB, 'card-name')).toMatchObject({ look: NAME_LOOK, lookMove: { from: null } });
  });

  it('gives a pose the look fields of the frame half-way through the move', () => {
    const story = project({ looks: { a: DONE, b: ACTIVE } });
    const pose = frameOf(blendSnapshots(story, 'a', 'b', 0.5).elements, 'card');
    expect(pose.look).toEqual(at(story, MID_AB).look);
    expect(pose.lookMove).toEqual(at(story, MID_AB).lookMove);
  });

  it('mixes a reversed pose the right way round', () => {
    const story = project({ reversed: true, looks: { a: DONE, b: ACTIVE } });
    const pose = frameOf(blendSnapshots(story, 'a', 'b', 0.25).elements, 'card');
    expect(pose.look).toEqual(DONE);
    expect(pose.lookMove?.from).toEqual(ACTIVE);
    expect(pose.lookMove?.share).toBeCloseTo(easeProgress('settle', 0.75));
  });

  it('gives no look fields in a story without looks', () => {
    const assembled = assembleKeyFrames(JSON.parse(JSON.stringify(KEY_FRAMES_BLOCKS_FIXTURE.answer)), KEY_FRAMES_BLOCKS_FIXTURE.segments, 'blocks');
    if (assembled.project === null) throw new Error('The blocks fixture did not assemble.');
    const { project: blocks } = assembled;
    for (const time of [0.5, 3, 6, 9]) {
      for (const frame of stateAt(blocks, time).elements) {
        expect(frame.look).toBeUndefined();
        expect(frame.lookMove).toBeUndefined();
      }
    }
  });
});
