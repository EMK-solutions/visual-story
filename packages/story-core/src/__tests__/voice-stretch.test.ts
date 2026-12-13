import { describe, expect, it } from 'vitest';
import { nextStop, previousStop, stopTime, storylineOutline } from '../outline';
import { resolveTimeline, stateAt } from '../timeline';
import type { ElementState, Project, ProjectVoice, Snapshot, TransitionSegment, VoiceCue } from '../types';
import { HEADING, PAYMENTS, PAYMENT_CARDS, beatIds, headingStep, opacityAt, rowStep, scriptStory, testStory, withVoice, type TestElement } from './voice-helpers';

const CARDS = PAYMENT_CARDS.map(({ id }) => id);
const cue = (elementId: string, startSeconds: number, endSeconds = startSeconds + 0.6): VoiceCue => ({ elementId, startSeconds, endSeconds });
const STORY = scriptStory(PAYMENTS, [headingStep(), rowStep('All four topics.'), headingStep('Only the heading.')]);

/** The spoken beats start every 4 s; the second one has the cues. */
function onVoice(story: Project, cues?: VoiceCue[], more: Partial<ProjectVoice> = {}): Project {
  const spoken = new Set(story.speech.segments.filter(({ text }) => text !== '').map(({ id }) => id));
  const beats = story.story.sceneIds.flatMap((id) => story.story.scenes[id].beats).filter((beat) => spoken.has(beat.speechSegmentId));
  return withVoice(story, { durationSeconds: 12, beats: beats.map(({ id }, index) => ({ beatId: id, startSeconds: index * 4, ...(index === 1 && cues ? { cues } : {}) })), ...more });
}
const segmentsOf = (project: Project) => resolveTimeline(project).segments;
/** The last move of the second beat: the one that brings the cards. */
const moveOf = (project: Project): TransitionSegment => segmentsOf(project).filter((segment): segment is TransitionSegment => segment.kind === 'transition' && segment.startSeconds < 8 - 1e-6).at(-1)!;
const endOf = ({ startSeconds, durationSeconds }: { startSeconds: number; durationSeconds: number }): number => startSeconds + durationSeconds;
/** From `from` to `to` in steps of one frame. */
const frames = (from: number, to: number): number[] => Array.from({ length: Math.round((to - from) * 60) + 1 }, (_, index) => from + index / 60);
const SPOKEN = [cue('checkout', 4.8), cue('refunds', 5.2), cue('fraud', 5.6), cue('invoices', 6.4)];

describe('a stretched move', () => {
  const project = onVoice(STORY, SPOKEN);

  it('brings each card in its own time', () => {
    for (const { elementId, startSeconds, endSeconds } of SPOKEN) {
      expect(opacityAt(project, elementId, startSeconds), elementId).toBe(0);
      expect(opacityAt(project, elementId, startSeconds + 0.1), elementId).toBeGreaterThan(0);
      expect(opacityAt(project, elementId, endSeconds - 0.05), elementId).toBeLessThan(1);
      for (const seconds of [endSeconds, endSeconds + 0.3, 7.9]) expect(opacityAt(project, elementId, seconds), elementId).toBeCloseTo(1, 9);
      expect(stateAt(project, startSeconds).elements.find((element) => element.elementId === `${elementId}-title`)?.opacity).toBe(0);
    }
  });

  it('follows the cues, not the order of the story', () => {
    const turned = onVoice(STORY, [cue('checkout', 6), cue('refunds', 5.5), cue('fraud', 5), cue('invoices', 4.5)]);
    const startOf = (id: string): number => frames(4, 8).find((seconds) => opacityAt(turned, id, seconds) > 0)!;
    expect([...CARDS].sort((a, b) => startOf(a) - startOf(b))).toEqual(['invoices', 'fraud', 'refunds', 'checkout']);
  });

  it('lasts until the last card is there, and the hold takes the rest', () => {
    expect(endOf(moveOf(project))).toBeCloseTo(7, 9);
    const plain = segmentsOf(onVoice(STORY));
    const cued = segmentsOf(project);
    const shape = (segments: typeof plain) => segments.map((segment) => (segment.kind === 'hold' ? [segment.kind, segment.beatId] : [segment.kind, segment.transitionId]));
    expect(shape(cued)).toEqual(shape(plain));
    cued.slice(1).forEach((segment, index) => expect(segment.startSeconds).toBeCloseTo(endOf(cued[index]), 9));
    const move = cued.findIndex((segment) => segment.startSeconds === 4 && segment.kind === 'transition');
    expect(move).toBeGreaterThan(0);
    cued.forEach((segment, index) => {
      if (index !== move && index !== move + 1) expect(segment).toEqual(plain[index]);
    });
  });

  it('is the move as it was when there are no cues', () => {
    expect(segmentsOf(onVoice(STORY, []))).toEqual(segmentsOf(onVoice(STORY)));
  });

  it('gives the same picture in any order', () => {
    const times = frames(3.5, 8.5);
    const played = times.map((seconds) => JSON.stringify(stateAt(project, seconds)));
    times.forEach((_, index) => {
      const other = (index * 17) % times.length;
      expect(JSON.stringify(stateAt(project, times[other]))).toBe(played[other]);
    });
  });
});

describe('everything else in a stretched move', () => {
  const box = (x: number, opacity: number): ElementState => ({ x, y: 900, width: 100, height: 50, opacity });
  /** In the move with the cards: one element moves, one leaves, and one of another kind arrives. */
  const others: Record<string, [ElementState, ElementState]> = { mover: [box(0, 1), box(500, 1)], leaver: [box(800, 1), box(800, 0)], newcomer: [box(1200, 0), box(1200, 1)] };
  const withStates = (snapshot: Snapshot, at: 0 | 1): Snapshot => ({ ...snapshot, states: { ...snapshot.states, ...Object.fromEntries(Object.entries(others).map(([id, ends]) => [id, ends[at]])) } });
  const { story } = STORY;
  const cardsShot = story.scenes[story.sceneIds[0]].beats.find(({ id }) => id === beatIds(STORY)[1])!.snapshotId;
  const mixed: Project = {
    ...STORY,
    story: {
      ...story,
      elements: [...story.elements, ...Object.keys(others).map((id) => ({ id, content: { kind: 'shape' as const, shape: 'circle' as const } }))],
      snapshots: story.snapshots.map((snapshot) => withStates(snapshot, snapshot.id === cardsShot ? 1 : 0)),
      transitions: story.transitions.map((each) => (each.toSnapshotId === cardsShot ? { ...each, timing: { ...each.timing, newcomer: { start: 0.3, end: 0.8 } } } : each)),
    },
  };

  it('stands at every moment where it would stand without cues', () => {
    const plain = onVoice(mixed);
    const cued = onVoice(mixed, SPOKEN);
    expect(endOf(moveOf(cued))).toBeGreaterThan(endOf(moveOf(plain)) + 1);
    const parts = [...Object.keys(others), 'heading'];
    for (const seconds of frames(4, 8)) {
      const [was, is] = [plain, cued].map((project) => stateAt(project, seconds));
      expect(is.camera).toEqual(was.camera);
      for (const id of parts) {
        const [before, after] = [was, is].map(({ elements }) => elements.find(({ elementId }) => elementId === id)!);
        for (const side of ['x', 'y', 'width', 'height', 'opacity'] as const) expect(Math.abs(after[side] - before[side]), `${id} ${side} at ${seconds} s`).toBeLessThan(1e-6);
      }
    }
  });

  /** The hub settles first, then the cards arrive around it. Their move starts at 5.6 s. */
  const hub: TestElement = { id: 'hub', content: { kind: 'text', text: 'Work' } };
  const ring = scriptStory([hub, ...PAYMENT_CARDS], [
    { verb: 'place', picture: { body: { layout: 'center', items: ['hub'] } }, lines: ['This is the work.'] },
    { verb: 'place', reveal: 'together', picture: { body: { layout: 'ring', main: 'hub', items: CARDS, connect: true } }, lines: ['All four topics.'] },
    { verb: 'place', picture: { body: { layout: 'ring', main: 'hub', items: CARDS, connect: true } }, lines: ['The same.'] },
  ]);

  it('draws the lines from a hub when both ends are there', () => {
    const cues = [cue('checkout', 5.7), cue('refunds', 6.1), cue('fraud', 6.5), cue('invoices', 6.9)];
    const project = onVoice(ring, cues);
    const lines = new Map(ring.story.elements.flatMap(({ id, content }) => (content.kind === 'connector' ? [[content.toId, id]] : [])));
    expect(lines.size).toBe(4);
    const drawAt = (cardId: string, seconds: number): number => stateAt(project, seconds).elements.find(({ elementId }) => elementId === lines.get(cardId))?.draw ?? 0;
    for (const { elementId, endSeconds } of cues) {
      expect(drawAt(elementId, endSeconds - 0.01), elementId).toBe(0);
      expect(drawAt(elementId, endSeconds + 0.15), elementId).toBeGreaterThan(0);
      expect(drawAt(elementId, endSeconds + 0.3), elementId).toBeCloseTo(1, 9);
    }
    expect(endOf(moveOf(project))).toBeCloseTo(7.8, 9);
    for (const { elementId } of cues) expect(drawAt(elementId, endOf(moveOf(project)))).toBe(1);
  });

  it('keeps the moves before the last one, when the old picture leaves or settles first', () => {
    const [plain, cued] = [onVoice(ring), onVoice(ring, [cue('checkout', 6.9)])].map(segmentsOf);
    const last = cued.findIndex((segment) => segment.kind === 'transition' && Math.abs(endOf(segment) - 7.8) < 1e-9);
    // A move into the settle still, its hold, and the move that brings the cards.
    expect(plain.slice(1, last + 1).map(({ kind }) => kind)).toEqual(['transition', 'hold', 'transition']);
    expect(cued.slice(0, last)).toEqual(plain.slice(0, last));
    expect(cued[last].startSeconds).toBe(plain[last].startSeconds);
    expect(cued[last].durationSeconds).toBeGreaterThan(plain[last].durationSeconds);
  });
});

describe('cues that do not fit', () => {
  const plain = onVoice(STORY);
  const finite = (project: Project): void => {
    for (const seconds of frames(3.9, 8.1)) {
      const { elements, camera } = stateAt(project, seconds);
      const numbers = [...Object.values(camera), ...elements.flatMap(({ x, y, width, height, opacity }) => [x, y, width, height, opacity])];
      expect(numbers.every(Number.isFinite), `at ${seconds} s`).toBe(true);
    }
  };

  it('are cut just before the end of the beat', () => {
    const project = onVoice(STORY, [cue('checkout', 5), cue('fraud', 7.8, 9), cue('invoices', 8.5, 9)]);
    expect(endOf(moveOf(project))).toBeCloseTo(7.95, 9);
    finite(project);
    expect(segmentsOf(project).at(-1)).toEqual(segmentsOf(plain).at(-1));
    for (const id of CARDS) expect(opacityAt(project, id, 8)).toBeCloseTo(1, 9);
  });

  it('count from the start of the move when they are earlier', () => {
    const project = onVoice(STORY, [cue('checkout', 3, 3.5), cue('refunds', 3.8, 4.4)]);
    finite(project);
    expect(opacityAt(project, 'checkout', 4.001)).toBe(1);
    expect(opacityAt(project, 'refunds', 4)).toBe(0);
    expect(opacityAt(project, 'refunds', 4.4)).toBeCloseTo(1, 9);
  });

  it('change nothing for an unknown element, or one that is not new', () => {
    expect(segmentsOf(onVoice(STORY, [cue('nope', 5), cue('heading', 5), cue('checkout-title', 5)]))).toEqual(segmentsOf(plain));
  });

  it('change nothing while the camera moves', () => {
    const move = moveOf(plain);
    const moving: Project = { ...STORY, story: { ...STORY.story, snapshots: STORY.story.snapshots.map((each) => (each.id === move.toSnapshotId ? { ...each, camera: { x: 0, y: 0, width: 1600, height: 900 } } : each)) } };
    expect(segmentsOf(onVoice(moving, SPOKEN))).toEqual(segmentsOf(onVoice(moving)));
  });

  it('change nothing in a beat without a move, in the first one, and in one without length', () => {
    const [one, two, three] = beatIds(STORY);
    const same = testStory([{ id: 'b1', shot: 'a', text: 'One.' }, { id: 'b2', shot: 'a', text: 'Two.' }]);
    const starts = { durationSeconds: 9, beats: [{ beatId: 'b1', startSeconds: 0 }, { beatId: 'b2', startSeconds: 3 }] };
    expect(segmentsOf(withVoice(same, { ...starts, beats: starts.beats.map((beat) => ({ ...beat, cues: [cue('dot', 4)] })) }))).toEqual(segmentsOf(withVoice(same, starts)));
    const empty = { durationSeconds: 9, beats: [{ beatId: one, startSeconds: 0 }, { beatId: two, startSeconds: 4 }, { beatId: three, startSeconds: 4 }] };
    const cued = withVoice(STORY, { ...empty, beats: empty.beats.map((beat) => (beat.beatId === two ? { ...beat, cues: SPOKEN } : beat)) });
    expect(segmentsOf(cued)).toEqual(segmentsOf(withVoice(STORY, empty)));
    finite(cued);
  });
});

describe('steps over a stretched move', () => {
  const [, cardsBeat, lastBeat] = beatIds(STORY);

  it.each([
    ['after the last card', [...SPOKEN], 7.95],
    ['right after the last card, also when its cue lasts to the end of the line', [...SPOKEN.slice(0, 3), cue('invoices', 7.4, 8)], 7.975],
  ])('rest at the end of the line, %s', (_, cues, rest) => {
    const project = onVoice(STORY, cues);
    const outline = storylineOutline(project);
    const stop = outline.stops.find(({ beatId }) => beatId === cardsBeat)!;
    expect(outline.stops).toHaveLength(3);
    expect(stopTime(stop)).toBeCloseTo(rest, 9);
    for (const id of CARDS) expect(opacityAt(project, id, stopTime(stop)), id).toBeCloseTo(1, 9);
    expect(nextStop(outline, stopTime(outline.stops[0]))).toBe(stop);
    expect(nextStop(outline, stopTime(stop))?.beatId).toBe(lastBeat);
    expect(previousStop(outline, stopTime(stop))).toBe(outline.stops[0]);
  });

  it.each([
    ['a pause', 7.2, true],
    ['no pause', 8.3, false],
  ])('rest with every card there when a picture without words follows after %s', (_, lastWordEnd, isStop) => {
    const silent = scriptStory(PAYMENTS, [headingStep(), rowStep('All four topics.'), { verb: 'place', picture: { title: { items: ['heading'] }, body: { layout: 'grid', items: CARDS } }, lines: [] }]);
    const [one, two, three] = beatIds(silent).filter((id) => storylineOutline(silent).stops.some((stop) => stop.beatId === id));
    const words = [{ index: 0, startSeconds: 4.5, endSeconds: 5 }, { index: 2, startSeconds: 7, endSeconds: lastWordEnd }];
    const cues = [...SPOKEN.slice(0, 3), cue('invoices', 7.4, 8)];
    const project = withVoice(silent, { durationSeconds: 12, beats: [{ beatId: one, startSeconds: 0 }, { beatId: two, startSeconds: 4, words, cues }, { beatId: three, startSeconds: 8 }] });
    const { stops } = storylineOutline(project);
    expect(stops.map(({ beatId }) => beatId)).toEqual(isStop ? [one, two, three] : [one, three]);
    for (const stop of stops.slice(1)) for (const id of CARDS) expect(opacityAt(project, id, stopTime(stop)), id).toBeCloseTo(1, 9);
  });
});
