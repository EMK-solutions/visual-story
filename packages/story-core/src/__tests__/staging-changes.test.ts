import { describe, expect, it } from 'vitest';
import { assembleFreeScene } from '../free/assemble';
import type { Staging } from '../staging/types';
import { resolveTimeline } from '../timeline';
import { DEMO_FRAME, VERTICAL_FRAME, type Frame, type Project, type Transition } from '../types';
import {
  HOLD_SECONDS,
  MOVE_SECONDS,
  backwardFaults,
  endFaults,
  gapFaults,
  headerFaults,
  isCovered,
  jumpFaults,
  lookAt,
  moveLooks,
  shapeFaults,
  stagedStory,
  titleFaults,
  type Look,
  type StagedPicture,
} from './staging-helpers';
import { voiceOf, withVoice } from './voice-helpers';

const CONTENT: Staging = { kind: 'content' };
const SPEAKER: Staging = { kind: 'speaker' };
const beside = (side: 'left' | 'right', share?: 60 | 70): Staging => ({ kind: 'beside', side, ...(share ? { share } : {}) });
const stacked = (speaker: 'top' | 'bottom', share: 50 | 60): Staging => ({ kind: 'stacked', speaker, share });
const OVER: Staging[] = [{ kind: 'over', corner: 'bottom-left' }, { kind: 'over', corner: 'bottom-right' }];

const LAYOUTS: ReadonlyArray<[Frame, Staging[]]> = [
  [DEMO_FRAME, [CONTENT, SPEAKER, beside('left', 60), beside('left', 70), beside('right', 60), beside('right', 70), ...OVER]],
  [VERTICAL_FRAME, [CONTENT, SPEAKER, stacked('top', 50), stacked('top', 60), stacked('bottom', 50), stacked('bottom', 60), ...OVER]],
];
/** The zooms of the two pictures of a pair: none, or up to 1.5 times. */
const ZOOMS: ReadonlyArray<[number, number] | null> = [null, [1.5, 1.2]];

const nameOf = (staging: Staging): string => Object.values(staging).join(' ');

interface Pair {
  name: string;
  frame: Frame;
  a: StagedPicture;
  b: StagedPicture;
}

const PAIRS: Pair[] = LAYOUTS.flatMap(([frame, layouts]) =>
  layouts.flatMap((from) =>
    layouts
      .filter((to) => to !== from)
      .flatMap((to) =>
        ZOOMS.map((zooms): Pair => {
          const picture = (id: string, staging: Staging, zoom: number | undefined): StagedPicture => ({ id, staging, ...(zoom && staging.kind !== 'speaker' ? { zoom } : {}) });
          return { name: `${frame.aspectRatio} ${nameOf(from)} to ${nameOf(to)}${zooms ? ', zoomed' : ''}`, frame, a: picture('a', from, zooms?.[0]), b: picture('b', to, zooms?.[1]) };
        }),
      ),
  ),
);

/** The side of the output on which a speaker stands beside the animation. */
const sideOf = (staging: Staging): string | null => (staging.kind === 'beside' ? staging.side : staging.kind === 'stacked' ? staging.speaker : null);
/** D5: with a corner, or when the speaker changes sides, the stage colour shows for a while. */
function mayHaveGaps({ a, b }: Pair): boolean {
  const [from, to] = [sideOf(a.staging), sideOf(b.staging)];
  return [a, b].some(({ staging }) => staging.kind === 'over') || (from !== null && to !== null && from !== to);
}
const isResized = (looks: readonly Look[]): boolean => looks[0].viewport.width !== looks[looks.length - 1].viewport.width || looks[0].viewport.height !== looks[looks.length - 1].viewport.height;

/** The rules for one move: what breaks one, named with its moment. */
function moveFaults(pair: Pair, project: Project, looks: readonly Look[]): string[] {
  const { frame } = pair;
  return [
    ...endFaults(looks[0], lookAt(project, HOLD_SECONDS / 2), frame),
    ...endFaults(looks[looks.length - 1], lookAt(project, HOLD_SECONDS + MOVE_SECONDS + HOLD_SECONDS / 2), frame),
    ...jumpFaults(looks, frame),
    ...shapeFaults(looks),
    ...(mayHaveGaps(pair) ? [] : gapFaults(looks, frame)),
    ...headerFaults(looks),
    ...titleFaults(looks),
  ];
}

describe('a move between any two layouts', () => {
  it('covers every ordered pair, with and without cameras', () => {
    expect(PAIRS).toHaveLength(2 * 8 * 7 * 2);
    expect(PAIRS.some((pair) => isResized(moveLooks(stagedStory([pair.a, pair.b], pair.frame))[0]))).toBe(true);
  });

  it.each(PAIRS.map((pair): [string, Pair] => [pair.name, pair]))('%s', (_, pair) => {
    const project = stagedStory([pair.a, pair.b], pair.frame);
    expect(moveFaults(pair, project, moveLooks(project)[0])).toEqual([]);
  });

  it('is the same move backwards', () => {
    const faults = PAIRS.flatMap(({ name, frame, a, b }) => {
      const project = stagedStory([a, b], frame, [['a', 'b', 'a']], { ease: 'linear' });
      const [there, back] = moveLooks(project);
      return backwardFaults(there, back, frame).map((fault) => `${name}: ${fault}`);
    });
    expect(faults).toEqual([]);
  });
});

/** Every hold and move of a story one after the other. */
const wholeLooks = (project: Project): Look[] => {
  const holds = resolveTimeline(project).segments.filter(({ kind }) => kind === 'hold');
  return [...holds.map(({ startSeconds, durationSeconds }) => lookAt(project, startSeconds + durationSeconds / 2)), ...moveLooks(project).flat()].sort((a, b) => a.seconds - b.seconds);
};

describe('changes of layout in a whole story', () => {
  const besideLeft: StagedPicture = { id: 'beside', staging: beside('left'), zoom: 1.4 };
  const content: StagedPicture = { id: 'content', staging: CONTENT };
  const speaker: StagedPicture = { id: 'speaker', staging: SPEAKER };
  const over: StagedPicture = { id: 'over', staging: OVER[0], zoom: 1.2 };

  /** The move from one picture into another gets more fields. */
  const withMove = (project: Project, id: string, more: Partial<Transition>): Project => ({
    ...project,
    story: { ...project.story, transitions: project.story.transitions.map((move) => (move.id === id ? { ...move, ...more } : move)) },
  });

  it('is smooth with one speaker picture at the start, between and at the end', () => {
    const project = stagedStory([speaker, besideLeft, content, over], DEMO_FRAME, [['speaker', 'beside', 'content', 'speaker', 'over', 'speaker']]);
    const looks = wholeLooks(project);
    expect(jumpFaults(looks, DEMO_FRAME)).toEqual([]);
    expect(isCovered(looks[0], DEMO_FRAME) && isCovered(looks[looks.length - 1], DEMO_FRAME)).toBe(true);
    // Its view at rest is one and the same, so it changes under the speaker, where nobody sees it.
    expect(looks.slice(1).some((look, index) => isCovered(look, DEMO_FRAME) && look.viewport.width !== looks[index].viewport.width)).toBe(true);
  });

  it('is smooth through a join and a return to a staged picture', () => {
    const project = stagedStory([besideLeft, content], DEMO_FRAME, [['beside', 'content'], ['content', 'beside'], ['beside']]);
    const looks = wholeLooks(project);
    expect(jumpFaults(looks, DEMO_FRAME)).toEqual([]);
    expect(moveLooks(project)).toHaveLength(2);
    expect(endFaults(looks[looks.length - 1], looks[0], DEMO_FRAME)).toEqual([]);
  });

  it('cuts to the layout at rest in a move of 0 seconds', () => {
    const project = stagedStory([content, besideLeft], DEMO_FRAME, undefined, { durationSeconds: 0 });
    const still = lookAt(project, HOLD_SECONDS * 1.5);
    expect(endFaults(lookAt(project, HOLD_SECONDS - 0.001), lookAt(project, 0), DEMO_FRAME)).toEqual([]);
    expect(endFaults(lookAt(project, HOLD_SECONDS), still, DEMO_FRAME)).toEqual([]);
    expect(still.speaker?.slot).toEqual({ x: 0, y: 0, width: 768, height: 1080 });
  });

  it('is smooth through a picture on the way with a layout of its own', () => {
    const way: StagedPicture = { id: 'way', staging: beside('left', 70) };
    const base = stagedStory([content, over, way], DEMO_FRAME, [['content', 'over']]);
    const project = withMove(base, 'content>over', { via: [{ snapshotId: 'way', durationSeconds: 1 }] });
    const moves = moveLooks(project);
    expect(moves).toHaveLength(2);
    expect(moves.map((looks) => looks[looks.length - 1].viewport.width)).toEqual([1344, 1920]);
    expect(jumpFaults(wholeLooks(project), DEMO_FRAME)).toEqual([]);
    expect(moves.flatMap(shapeFaults)).toEqual([]);
  });

  it('is smooth when a voice leaves it less time', () => {
    const project = withVoice(stagedStory([content, besideLeft, over], DEMO_FRAME), voiceOf(4, { b0: 0, b1: 2, b2: 2.4 }));
    const move = resolveTimeline(project).segments.find(({ kind }) => kind === 'transition');
    expect(move?.durationSeconds).toBeLessThan(0.4);
    expect(jumpFaults(wholeLooks(project), DEMO_FRAME)).toEqual([]);
    expect(moveLooks(project).flatMap(shapeFaults)).toEqual([]);
  });

  it('happens once, in the first step of a picture that is revealed', () => {
    const icon = (id: string): Record<string, unknown> => ({ id, content: { kind: 'icon', icon: 'lucide:star', shape: 'circle' } });
    const areas = { areas: { template: 'header-main' } };
    const scene = {
      elements: [{ id: 'title', content: { kind: 'text', text: 'The plan', style: 'title', align: 'left' } }, icon('a'), icon('b'), icon('c')],
      snapshots: [
        { id: 'p1', title: 'One', ...areas, contents: { header: { ids: ['title'] }, main: { ids: ['c'] } } },
        { id: 'p2', title: 'Two', staging: beside('left'), ...areas, contents: { main: { ids: ['a', 'b'] } }, reveal: { steps: [['a'], ['b']] } },
      ],
      beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }, { id: 'b2', snapshotId: 'p2', speechSegmentId: 's2', moreSegmentIds: ['s3'] }],
      transitions: [{ id: 't1', fromSnapshotId: 'p1', toSnapshotId: 'p2', durationSeconds: 1, ease: 'settle' }],
    };
    const { project, faults } = assembleFreeScene(scene, ['s1', 's2', 's3'].map((id) => ({ id, text: 'Some words.' })), 'revealed');
    if (project === null) throw new Error(faults.join('\n'));
    const moves = moveLooks(project);
    expect(moves.map(isResized)).toEqual([true, false]);
    expect(moves.flatMap(shapeFaults)).toEqual([]);
    expect(jumpFaults(wholeLooks(project), DEMO_FRAME)).toEqual([]);
    expect(moves.flatMap(titleFaults)).toEqual([]);
  });
});
