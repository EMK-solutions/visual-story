import { describe, expect, it } from 'vitest';
import { AREA_MOVE_WINDOWS, BACKDROP_SWAP_WINDOWS, FIRST_BACKDROP_WINDOW } from '../areas/move-timing';
import { assembleFreeProject, assembleFreeScene } from '../free/assemble';
import { expandFreeScene } from '../free/helpers';
import { assembleFreeStory } from '../free/story';
import { assembleKeyFrames } from '../key-frames/assemble';
import { DEMO_FRAME, VERTICAL_FRAME, type Element, type Frame, type Project, type Snapshot } from '../types';

type Json = Record<string, unknown>;

const BESIDE = { kind: 'beside', side: 'left' };
const STACKED = { kind: 'stacked', speaker: 'bottom' };
const SPEAKER = { kind: 'speaker' };
/** The margin the areas keep from the edge of the view. */
const MARGIN = 80;

const segments = ['One.', 'Two.', 'Three.'].map((text, index) => ({ id: `s${index + 1}`, text }));
const icon = (id: string, name: string): Json => ({ id, content: { kind: 'icon', icon: `lucide:${name}`, shape: 'circle' } });
const elements: Json[] = [{ id: 'title', content: { kind: 'text', text: 'The plan', style: 'title', align: 'left' } }, icon('a', 'star'), icon('b', 'users')];

const HEADER_MAIN = { areas: { template: 'header-main' } };
const first: Json = { id: 'p1', ...HEADER_MAIN, contents: { header: { ids: ['title'] }, main: { ids: ['a'] } } };
const second: Json = { id: 'p2', ...HEADER_MAIN, contents: { main: { ids: ['b'] } } };

/** A scene of the given pictures, one beat each, and a move between each two. */
function scene(pictures: Json[], more: Json = {}): Json {
  const ids = pictures.map(({ id }) => String(id));
  return {
    elements,
    snapshots: pictures.map((picture) => ({ title: String(picture.id), ...picture })),
    beats: ids.map((snapshotId, index) => ({ id: `b${index + 1}`, snapshotId, speechSegmentId: `s${index + 1}` })),
    transitions: ids.slice(1).map((id, index) => ({ id: `t${index + 1}`, fromSnapshotId: ids[index], toSnapshotId: id, durationSeconds: 1, ease: 'settle' })),
    ...more,
  };
}

function expanded(pictures: Json[], frame?: Frame, more: Json = {}): { snapshots: Snapshot[]; elements: Element[]; transitions: Json[] } {
  const { scene: done, faults } = expandFreeScene(scene(pictures, more), frame ? { frame } : {});
  expect(faults).toEqual([]);
  return done as unknown as { snapshots: Snapshot[]; elements: Element[]; transitions: Json[] };
}

function assembled(pictures: Json[], frame?: Frame): Project {
  const { project } = assembleFreeScene(scene(pictures), segments.slice(0, pictures.length), 'staged', frame ? { frame } : {});
  if (!project) throw new Error('no project');
  return project;
}

/** The size of the view a picture was laid out in: where its areas end, and the margin after them. */
function laidOutIn({ areas = [] }: Snapshot): [number, number] {
  return [Math.max(...areas.map(({ box }) => box.x + box.width)) + MARGIN, Math.max(...areas.map(({ box }) => box.y + box.height)) + MARGIN];
}

const anchored = (all: readonly Element[]): string[] => all.filter(({ anchor }) => anchor === 'view').map(({ id }) => id);

describe('a free picture is laid out in the viewport of its staging', () => {
  it.each<[string, Json, Frame | undefined, [number, number]]>([
    ['content', {}, undefined, [1920, 1080]],
    ['over', { staging: { kind: 'over', corner: 'bottom-left' } }, undefined, [1920, 1080]],
    ['beside 60', { staging: BESIDE }, undefined, [1152, 1080]],
    ['beside 70', { staging: { ...BESIDE, share: 70 } }, undefined, [1344, 1080]],
    ['stacked 50', { staging: STACKED }, VERTICAL_FRAME, [1080, 960]],
    ['content in 9:16', {}, VERTICAL_FRAME, [1080, 1920]],
  ])('%s', (_name, staged, frame, size) => {
    const [snapshot] = assembled([{ ...first, ...staged }], frame).story.snapshots;
    expect(laidOutIn(snapshot!)).toEqual(size);
    expect(snapshot!.staging).toEqual(staged.staging);
  });

  it('lays a kept header out again in the width it has after a change', () => {
    const { snapshots } = expanded([{ ...first, staging: BESIDE }, second]);
    expect(snapshots.map(({ states }) => states.title?.width)).toEqual([1152 - 2 * MARGIN, 1920 - 2 * MARGIN]);
  });

  it('puts the staging on every step of a reveal', () => {
    const steps = { id: 'p1', staging: BESIDE, ...HEADER_MAIN, contents: { header: { ids: ['title'] }, main: { ids: ['a', 'b'] } }, reveal: { steps: [['a'], ['b']] } };
    const { snapshots } = expanded([steps], undefined, { beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1', moreSegmentIds: ['s2'] }] });
    expect(snapshots.map(({ id, staging }) => [id, staging])).toEqual([['p1--step-1', BESIDE], ['p1', BESIDE]]);
  });

  it('measures a zoomed picture at the scale its viewport shows it', () => {
    // A label 36 high that is too long shrinks to 56 as seen: 28 of its 36 at scale 2, whatever the viewport.
    const label = { id: 'name', content: { kind: 'text', text: 'Team leads in every region we serve today', style: 'title', align: 'center', fit: 'shrink' }, box: { x: 20, y: 55, width: 440, height: 90 } };
    const panel = { id: 'team', content: { kind: 'panel', type: 'card', width: 480, height: 200, paper: 'dark', children: [label] } };
    const states = { team: { x: 40, y: 40, width: 192, height: 80, opacity: 1 } };
    const shown = (picture: Json): number => {
      const { scene: done } = expandFreeScene({ ...scene([{ id: 'p1', states, ...picture }]), elements: [panel] });
      const height = (done.snapshots as Snapshot[])[0]?.states.name?.height ?? NaN;
      return height * 80 * 2;
    };
    expect(shown({ camera: { x: 0, y: 0, width: 960, height: 540 } })).toBeCloseTo(56, 9);
    expect(shown({ staging: BESIDE, camera: { x: 0, y: 0, width: 576, height: 540 } })).toBeCloseTo(56, 9);
  });
});

describe('a picture that the speaker fills', () => {
  it('may leave out its states and areas', () => {
    const { story } = assembled([{ ...first, staging: BESIDE }, { id: 'p2', staging: SPEAKER }]);
    expect(story.snapshots[1]).toMatchObject({ staging: SPEAKER, states: {} });
  });

  it('is laid out in the view of its neighbour, camera included', () => {
    const camera = { x: 100, y: 50, width: 576, height: 540 };
    const zoomed = { ...first, staging: BESIDE, camera };
    const { snapshots } = expanded([zoomed, { ...first, id: 'p2', staging: SPEAKER }]);
    expect(snapshots[1]!.states.title).toEqual(snapshots[0]!.states.title);
    expect(snapshots[1]!.camera).toBeUndefined();
  });
});

describe('the output frame of an answer', () => {
  const answer = { elements, snapshots: scene([first]).snapshots, scenes: [{ id: 'main', title: 'Main', beats: scene([first]).beats }], transitions: [] };
  const one = segments.slice(0, 1);

  it('is 16:9 without the option, with its keys in the stored order', () => {
    const { project } = assembleFreeStory(answer, one, 'frame');
    expect(JSON.stringify(project?.frame)).toBe('{"aspectRatio":"16:9","designWidth":1920,"designHeight":1080}');
    expect(assembleFreeStory(answer, one, 'frame', { frame: DEMO_FRAME })).toEqual(assembleFreeStory(answer, one, 'frame'));
  });

  it('is the frame given, a copy of it', () => {
    const frames = [
      assembleFreeStory(answer, one, 'frame', { frame: VERTICAL_FRAME }).project?.frame,
      assembled([first], VERTICAL_FRAME).frame,
      assembleKeyFrames({ ...answer, transitions: undefined, keyVisuals: [{ id: 'a', name: 'Star', role: 'A star.', elementId: 'a' }] }, one, 'frame', { frame: VERTICAL_FRAME }).project?.frame,
    ];
    for (const frame of frames) {
      expect(frame).toEqual(VERTICAL_FRAME);
      expect(frame).not.toBe(VERTICAL_FRAME);
    }
    const plain = assembleFreeProject({ elements: [], snapshots: [{ id: 'p1', title: 'One', states: {} }], scenes: answer.scenes, transitions: [] }, one, 'frame', { frame: VERTICAL_FRAME });
    expect(plain.ok && plain.project.frame).toEqual(VERTICAL_FRAME);
  });

  it('decides which layouts fit', () => {
    const { faults } = assembleFreeScene(scene([{ ...first, staging: BESIDE }]), one, 'frame', { frame: VERTICAL_FRAME });
    expect(faults).toEqual(['Snapshot "p1": staging "beside" is for 16:9 stories; this one is 9:16. Use "stacked", "over", "speaker" or "content".']);
  });
});

describe('a move into another layout', () => {
  const zoomed = { ...second, camera: { x: 480, y: 270, width: 960, height: 540 } };

  it('is no camera move: nothing is anchored for beside ↔ content without cameras', () => {
    expect(anchored(expanded([{ ...first, staging: BESIDE }, second]).elements)).toEqual([]);
    expect(anchored(expanded([first, { ...second, staging: BESIDE }]).elements)).toEqual([]);
  });

  it('anchors a kept header when the content picture zooms', () => {
    expect(anchored(expanded([{ ...first, staging: BESIDE }, zoomed]).elements)).toEqual(['title']);
  });

  it('anchors nothing for a move to or from the speaker', () => {
    expect(anchored(expanded([zoomed, { id: 'p3', staging: SPEAKER }, { ...first, id: 'p4' }]).elements)).toEqual([]);
  });

  const windowOfTitle = (pictures: Json[], more: Json = {}): unknown => (expanded(pictures, undefined, more).transitions.at(-1)?.timing as Json | undefined)?.title;
  /** A second picture whose header leaves room for an aside, so the title's box changes. */
  const narrower: Json = { id: 'p2', areas: { template: 'header-main', margin: 200 }, contents: { main: { ids: ['b'] } } };

  it('lets what stays move at once with the edge, and what leaves and enters keep their windows', () => {
    const { transitions } = expanded([{ ...first, staging: BESIDE }, second]);
    expect(transitions[0]?.timing).toEqual({ a: AREA_MOVE_WINDOWS.leaving, b: AREA_MOVE_WINDOWS.entering });
  });

  it('keeps the window of what moves when the viewport keeps its size', () => {
    expect(windowOfTitle([first, narrower])).toEqual(AREA_MOVE_WINDOWS.moving);
    expect(windowOfTitle([{ ...first, staging: BESIDE }, { ...narrower, staging: { ...BESIDE, side: 'right' } }])).toEqual(AREA_MOVE_WINDOWS.moving);
    expect(windowOfTitle([{ ...first, staging: BESIDE }, { ...narrower, staging: SPEAKER }])).toEqual(AREA_MOVE_WINDOWS.moving);
  });

  it('asks the last leg of a "via", which its windows are for', () => {
    const transitions = [{ id: 't', fromSnapshotId: 'p1', toSnapshotId: 'p2', durationSeconds: 1, via: [{ snapshotId: 'p0', durationSeconds: 1 }] }];
    const beats = [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }, { id: 'b2', snapshotId: 'p2', speechSegmentId: 's2' }];
    const through = { ...first, id: 'p0', staging: BESIDE };
    expect(windowOfTitle([through, first, narrower], { transitions, beats })).toBeUndefined();
    expect(windowOfTitle([{ ...through, staging: undefined }, first, narrower], { transitions, beats })).toEqual(AREA_MOVE_WINDOWS.moving);
  });
});

describe('a stagger in a move into another layout', () => {
  const panel: Json = { id: 'b', content: { kind: 'panel', type: 'card', width: 400, height: 400, children: [{ id: 'sign', content: { kind: 'icon', icon: 'lucide:users' }, box: { x: 100, y: 100, width: 200, height: 200 } }] } };
  const more = [icon('c', 'truck'), icon('d', 'phone')];
  const after: Json = { ...second, contents: { main: { arrange: 'row', ids: ['b', 'c', 'd'] } } };
  const timingOf = (staging: Json, stagger: Json, own: Json = {}): Record<string, { start: number; end: number }> => {
    const transitions = [{ id: 't1', fromSnapshotId: 'p1', toSnapshotId: 'p2', durationSeconds: 1.6, ease: 'settle', stagger, ...own }];
    const { transitions: [move] } = expanded([{ ...first, ...staging }, after], undefined, { elements: [...elements.slice(0, 2), panel, ...more], transitions });
    return move?.timing as Record<string, { start: number; end: number }>;
  };

  it('waits for what leaves when it does not name it; a part goes with its panel, and what comes unnamed comes last', () => {
    const timing = timingOf({ staging: BESIDE }, { groups: ['b', 'c'], overlap: 0.5 });
    expect(timing.a).toEqual(AREA_MOVE_WINDOWS.leaving);
    expect(timing.b?.start).toBe(AREA_MOVE_WINDOWS.leaving.end);
    expect(timing.c?.start).toBeGreaterThan(timing.b?.start ?? 1);
    expect(timing.c?.end).toBeLessThanOrEqual(1);
    expect(timing.sign).toEqual(timing.b);
    expect(timing.d).toEqual(AREA_MOVE_WINDOWS.entering);
  });

  it('brings a ground before the cards on it, and gives what stays no window', () => {
    const shown = (tone: string): Json => ({ areas: { template: 'header-main', show: { main: { fill: tone } } } });
    const titled: Json = { ...after, contents: { header: { ids: ['title'] }, main: { arrange: 'row', ids: ['b', 'c'] } } };
    const transitions = [{ id: 't1', fromSnapshotId: 'p1', toSnapshotId: 'p2', durationSeconds: 1.6, ease: 'settle', stagger: { groups: ['b', 'c'], overlap: 0.3 } }];
    const windowsOf = (before: Json, into: Json): Record<string, { start: number; end: number }> =>
      expanded([{ ...first, ...before, staging: BESIDE }, { ...titled, ...into }], undefined, { elements: [...elements.slice(0, 2), panel, ...more], transitions }).transitions[0]?.timing as Record<string, { start: number; end: number }>;
    const swapped = windowsOf(shown('primary'), shown('warning'));
    expect([swapped['main--area'], swapped['main--area-2']]).toEqual([BACKDROP_SWAP_WINDOWS.leaving, BACKDROP_SWAP_WINDOWS.entering]);
    expect(swapped.title).toBeUndefined();
    const fresh = windowsOf({}, shown('warning'));
    expect(fresh['main--area']?.start).toBeLessThan(fresh.b?.start ?? 0);
    // Nothing leaves unnamed: the first card comes at once, so its ground does too.
    const kept = (more: Json): Json => ({ ...more, contents: { header: { ids: ['title'] }, main: { ids: ['b'] } } });
    const staying = windowsOf(kept({}), shown('warning'));
    expect([staying['main--area'], staying.b?.start]).toEqual([FIRST_BACKDROP_WINDOW, 0]);
    expect(staying.b?.end).toBeGreaterThan(FIRST_BACKDROP_WINDOW.end);
    const changed = windowsOf(kept(shown('primary')), shown('warning'));
    expect([changed['main--area'], changed['main--area-2']]).toEqual([BACKDROP_SWAP_WINDOWS.leaving, FIRST_BACKDROP_WINDOW]);
  });

  it('keeps its windows when it names what leaves, when the model times that, and in a move of one layout', () => {
    expect(timingOf({ staging: BESIDE }, { groups: ['a', 'b', 'c', 'd'] }).a?.start).toBe(0);
    const own = timingOf({ staging: BESIDE }, { groups: ['b', 'c'] }, { timing: { a: { start: 0, end: 0.2 } } });
    expect([own.a, own.b?.start]).toEqual([{ start: 0, end: 0.2 }, 0]);
    const plain = timingOf({}, { groups: ['b', 'c'] });
    expect([plain.a, plain.b?.start]).toEqual([undefined, 0]);
  });
});
