import { describe, expect, it } from 'vitest';
import { MOTION_REST_SECONDS, motionOnly } from '../motion-only';
import { resolveTimeline, stateAt } from '../timeline';
import { DEMO_FRAME, SCHEMA_VERSION, type Beat, type ElementState, type HoldSegment, type Project, type Transition } from '../types';
import { validateProject } from '../validate';
import { captionAt } from '../voice/captions';

const box: ElementState = { x: 10, y: 20, width: 400, height: 200, opacity: 1 };

interface Picture {
  id: string;
  states?: Record<string, ElementState>;
}

const picture = (id: string, extra: Partial<ElementState> = {}): Picture => ({
  id,
  states: { text: { ...box, x: id.length * 10, ...extra } },
});

const typingPicture = (id: string) => picture(id, { typing: true });

const countingPicture: Picture = { id: 'count', states: { figure: { ...box, value: 40, counting: true } } };

/** One scene per inner list of beats; a beat is `[snapshotId, seconds of each segment]`. */
function project(pictures: Picture[], scenes: [string, ...number[]][][]): Project {
  const segments: Project['speech']['segments'] = [];
  const beats: Beat[][] = scenes.map((scene, sceneIndex) =>
    scene.map(([snapshotId, ...seconds], beatIndex) => {
      const id = `beat-${sceneIndex}-${beatIndex}`;
      const [first, ...more] = seconds.map((durationSeconds, part) => {
        const segment = { id: `${id}-s${part}`, text: 'Some words to say.', durationSeconds };
        segments.push(segment);
        return segment.id;
      });
      return { id, snapshotId, speechSegmentId: first, ...(more.length > 0 ? { moreSegmentIds: more } : {}) };
    }),
  );
  const order = beats.flat().map((beat) => beat.snapshotId);
  const moves = new Map<string, Transition>();
  order.slice(1).forEach((to, index) => {
    const from = order[index];
    if (from !== to) moves.set(`${from}>${to}`, { id: `${from}>${to}`, fromSnapshotId: from, toSnapshotId: to, durationSeconds: 1 });
  });
  return {
    schemaVersion: SCHEMA_VERSION,
    frame: DEMO_FRAME,
    speech: { segments },
    story: {
      id: 'story',
      elements: [
        { id: 'text', content: { kind: 'text', text: 'Hello there', style: 'title' } },
        { id: 'figure', content: { kind: 'stat', value: 40, label: 'Offices' } },
      ],
      snapshots: pictures.map(({ id, states = {} }) => ({ id, title: id, states })),
      sceneIds: beats.map((_, index) => `scene-${index}`),
      scenes: Object.fromEntries(beats.map((list, index) => [`scene-${index}`, { id: `scene-${index}`, beats: list }])),
      transitions: [...moves.values()],
    },
  };
}

const holds = (story: Project): HoldSegment[] =>
  resolveTimeline(story).segments.filter((segment): segment is HoldSegment => segment.kind === 'hold');

const holdSeconds = (story: Project): number[] => holds(story).map((hold) => hold.durationSeconds);

/** The frame `elapsed` seconds into the hold at `index`. */
const into = (story: Project, index: number, elapsed: number) => stateAt(story, holds(story)[index].startSeconds + elapsed);

const elementOf = (story: Project, index: number, elapsed: number, elementId: string) =>
  into(story, index, elapsed).elements.find((element) => element.elementId === elementId);

describe('motionOnly', () => {
  it('shortens a long line to the rest and leaves no caption', () => {
    const story = project([picture('a'), picture('bb')], [[['a', 10], ['bb', 10]]]);

    const short = motionOnly(story);

    expect(holdSeconds(short)).toEqual([MOTION_REST_SECONDS, MOTION_REST_SECONDS]);
    expect(captionAt(short, 0.1)).toBeNull();
    expect(validateProject(short)).toMatchObject({ ok: true });
  });

  it('keeps the length of every move, also through a via picture', () => {
    const base = project([picture('a'), picture('bb'), picture('ccc')], [[['a', 10], ['ccc', 10]]]);
    const [move] = base.story.transitions;
    const story = { ...base, story: { ...base.story, transitions: [{ ...move, via: [{ snapshotId: 'bb', durationSeconds: 0.7 }] }] } };
    const moves = (of: Project) =>
      resolveTimeline(of)
        .segments.filter((segment) => segment.kind === 'transition')
        .map((segment) => segment.durationSeconds);

    expect(moves(motionOnly(story))).toEqual([0.7, 1]);
    expect(moves(motionOnly(story))).toEqual(moves(story));
  });

  it.each([10, 2, 1])('counts at the same speed and reaches the value within a line of %s s', (line) => {
    const story = project([countingPicture], [[['count', line]]]);
    const short = motionOnly(story);
    const [length] = holdSeconds(short);

    expect(length).toBeLessThanOrEqual(Math.min(line, 1 / 0.6) + 1e-9);
    for (const elapsed of [0.1, 0.3, 0.5]) {
      expect(elementOf(short, 0, elapsed, 'figure')?.counted).toBeCloseTo(elementOf(story, 0, elapsed, 'figure')?.counted ?? 1);
    }
    expect(elementOf(short, 0, length - 0.01, 'figure')?.counted).toBeUndefined();
  });

  it('types at the same speed', () => {
    const story = project([typingPicture('a')], [[['a', 6]]]);
    const short = motionOnly(story);

    expect(holdSeconds(short)).toEqual([6]);
    expect(elementOf(short, 0, 2, 'text')?.letters).toBeCloseTo(elementOf(story, 0, 2, 'text')?.letters ?? 1);
  });

  it('only rests on a return to a typed picture', () => {
    const story = project([typingPicture('a'), picture('bb')], [[['a', 6], ['bb', 6], ['a', 6]]]);

    expect(holdSeconds(motionOnly(story))).toEqual([6, MOTION_REST_SECONDS, MOTION_REST_SECONDS]);
  });

  it('drops further segments, which have no motion', () => {
    const story = project([picture('a'), typingPicture('bb'), countingPicture], [[['a', 3, 4], ['bb', 3, 4], ['count', 5, 4]]]);

    const short = motionOnly(story);

    expect(holdSeconds(short)).toEqual([MOTION_REST_SECONDS, 3, 1 / 0.6]);
    expect(short.story.scenes['scene-0'].beats.every((beat) => beat.moreSegmentIds === undefined)).toBe(true);
    expect(short.speech.segments).toHaveLength(3);
  });

  it('gives two beats that share a segment their own lengths', () => {
    const base = project([typingPicture('a'), picture('bb')], [[['a', 6], ['bb', 6]]]);
    const [first, second] = base.story.scenes['scene-0'].beats;
    const beats = [first, { ...second, speechSegmentId: first.speechSegmentId }];
    const story = { ...base, story: { ...base.story, scenes: { 'scene-0': { id: 'scene-0', beats } } } };

    expect(holdSeconds(motionOnly(story))).toEqual([6, MOTION_REST_SECONDS]);
  });

  it('keeps a scene join as one hold, with a segment for the joined beat', () => {
    const story = project([picture('a'), picture('bb')], [[['a', 5]], [['a', 5], ['bb', 5]]]);

    const short = motionOnly(story);

    expect(holdSeconds(short)).toEqual([MOTION_REST_SECONDS, MOTION_REST_SECONDS]);
    expect(short.speech.segments.map((segment) => segment.id)).toContain('motion-only:beat-1-0');
    expect(validateProject(short)).toMatchObject({ ok: true });
  });

  it('never lengthens a hold that is shorter than the rest', () => {
    const story = project([picture('a'), countingPicture], [[['a', 0.2], ['count', 0.3]]]);

    expect(holdSeconds(motionOnly(story))).toEqual([0.2, 0.3]);
  });

  it('removes a voice and plays on estimated time', () => {
    const base = project([picture('a'), picture('bb')], [[['a', 10], ['bb', 10]]]);
    const story: Project = {
      ...base,
      voice: { durationSeconds: 40, beats: [{ beatId: 'beat-0-0', startSeconds: 0 }, { beatId: 'beat-0-1', startSeconds: 20 }] },
    };

    const short = motionOnly(story);

    expect(short.voice).toBeUndefined();
    expect(resolveTimeline(short)).toEqual(resolveTimeline(motionOnly(base)));
  });

  it('does not change its input', () => {
    const story = project([typingPicture('a'), picture('bb')], [[['a', 6, 2]], [['a', 1], ['bb', 6]]]);
    const before: unknown = JSON.parse(JSON.stringify(story));

    motionOnly(story);

    expect(story).toEqual(before);
  });

  it('holds the same still pictures', () => {
    const story = project([picture('a'), picture('bb'), countingPicture], [[['a', 8], ['bb', 8], ['count', 8]]]);
    const short = motionOnly(story);

    holds(story).forEach((hold, index) => {
      const original = into(story, index, hold.durationSeconds - 0.01);
      const shortened = into(short, index, holdSeconds(short)[index] - 0.01);
      expect(shortened.elements).toEqual(original.elements);
      expect(shortened.camera).toEqual(original.camera);
    });
  });
});

describe('motionOnly with a stay on key snapshots', () => {
  it('adds it to every key snapshot and to no interim one, without captions', () => {
    const story = project([picture('a'), picture('way'), picture('end')], [[['a', 5], ['way', 5], ['end', 5]]]);
    const snapshots = story.story.snapshots.map((snapshot) => (snapshot.id === 'way' ? { ...snapshot, kind: 'interim' as const } : snapshot));
    const played = motionOnly({ ...story, story: { ...story.story, snapshots } }, { keyStaySeconds: 2 });
    [MOTION_REST_SECONDS + 2, MOTION_REST_SECONDS, MOTION_REST_SECONDS + 2].forEach((seconds, index) => expect(holdSeconds(played)[index]).toBeCloseTo(seconds));
    expect(captionAt(played, holds(played)[0].startSeconds + 1)).toBeNull();
  });

  it('does not slow down a typed text or a count', () => {
    const story = project([typingPicture('typed'), countingPicture], [[['typed', 3], ['count', 5]]]);
    const [short, long] = [motionOnly(story), motionOnly(story, { keyStaySeconds: 2 })];
    expect(elementOf(long, 0, 1, 'text')).toEqual(elementOf(short, 0, 1, 'text'));
    expect(elementOf(long, 1, 0.5, 'figure')).toEqual(elementOf(short, 1, 0.5, 'figure'));
  });
});
