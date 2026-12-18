import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROLE_FACTS, assembleFreeStory, cameraOrFrame, estimateMeasurer, resolveWorldStates, resolveTimeline, stateAt, storyLines, toView, type ElementState, type Project, type Snapshot } from '@visual-flow/story-core';
import { DEMO_STORIES } from '@/components/demo-stories';
import { FRAME_AREA_IDS, FRAME_AREA_PROJECTS, FRAME_AREA_STORIES, frameAreaStory, type FrameAreaId } from '@/components/frame-area-demos';
import { placeOf, STORY_SECTIONS } from '@/components/story-sections';
import { compileFrameAreaStory, frameAreasDir, readFrameAreaAnswer } from '../frame-areas';
import { isKnownIcon } from '../icons';

type Json = Record<string, unknown>;
type Box = Pick<ElementState, 'x' | 'y' | 'width' | 'height'>;

interface Expected {
  /** Key snapshots (not reveal steps) in story order. */
  keys: string[];
  /** Each scene: its id and the first and last segment number it speaks. */
  scenes: Array<[string, number, number]>;
  /** An element that keeps the same box from one key picture to another while no picture after the first lists it in `contents` (keep by role). */
  kept: Array<{ id: string; from: string; to: string }>;
  /** Elements the engine draws that the story must have (backdrops, dividers, placeholders). */
  drawn: string[];
  /** The deepest area level of the story. */
  levels: 1 | 2 | 3;
  /** Key snapshots without areas (free pictures). */
  free?: string[];
  /** Elements that must have `anchor: "view"`; every other element must not. */
  anchored?: string[];
}

const EXPECTED: Record<FrameAreaId, Expected> = {
  'fa-agenda': { keys: ['p1'], scenes: [['agenda', 1, 3]], kept: [], drawn: [], levels: 1 },
  'fa-quarterly-results': { keys: ['p1', 'p2', 'p3', 'p4'], scenes: [['results', 1, 4]], kept: [{ id: 'title', from: 'p1', to: 'p4' }], drawn: [], levels: 1 },
  'fa-now-next-later': {
    keys: ['p1', 'p2', 'p3'],
    scenes: [['plans', 1, 6]],
    kept: [
      { id: 'title', from: 'p1', to: 'p3' },
      { id: 'label-now', from: 'p1', to: 'p3' },
      { id: 'label-later', from: 'p1', to: 'p3' },
    ],
    drawn: ['now--area', 'next--area', 'later--area'],
    levels: 2,
  },
  'fa-four-corners': {
    keys: ['p1'],
    scenes: [['assessment', 1, 4]],
    kept: [],
    drawn: ['strengths--area', 'weaknesses--area', 'opportunities--area', 'threats--area'],
    levels: 2,
  },
  'fa-old-new': {
    keys: ['p1', 'p2'],
    scenes: [['onboarding', 1, 6]],
    kept: [
      { id: 'title', from: 'p1', to: 'p2' },
      { id: 'label-old', from: 'p1', to: 'p2' },
      { id: 'label-new', from: 'p1', to: 'p2' },
    ],
    drawn: ['view--divider-1'],
    levels: 2,
  },
  'fa-planning-board': {
    keys: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8', 'p9', 'p10', 'p11', 'p12'],
    scenes: [
      ['october', 1, 8],
      ['november', 9, 13],
    ],
    kept: [
      { id: 'title', from: 'p1', to: 'p7' },
      { id: 'title--text-2', from: 'p8', to: 'p12' },
      { id: 'label-done', from: 'p3', to: 'p4' },
      { id: 'label-carried', from: 'p10', to: 'p11' },
    ],
    drawn: ['october--slot-1', 'november--slot-1'],
    levels: 3,
  },
  'fa-food-bank-history': {
    keys: ['p1', 'p2'],
    scenes: [['history', 1, 6]],
    kept: [],
    drawn: ['y1999--y2006--line', 'y2006--y2014--line', 'y2014--y2020--line', 'y2020--y2024--line'],
    levels: 1,
  },
  'fa-org-chart': {
    keys: ['p1', 'p2'],
    scenes: [['team', 1, 5]],
    kept: [{ id: 'title', from: 'p1', to: 'p2' }],
    drawn: ['dana--leo--elbow--line', 'dana--priya--elbow--line', 'dana--sam--elbow--line', 'dana--nina--elbow--line'],
    levels: 1,
  },
  'fa-genetics': {
    keys: ['p1', 'p2', 'p3'],
    scenes: [
      ['topics', 1, 4],
      ['genetics', 5, 9],
    ],
    kept: [{ id: 'title', from: 'p1', to: 'p3' }],
    drawn: [],
    levels: 1,
    anchored: ['title'],
  },
  'fa-launch-review': {
    keys: ['p1', 'p2', 'p3', 'p4'],
    scenes: [
      ['overview', 1, 1],
      ['audience', 2, 3],
      ['message', 4, 5],
      ['ask', 6, 7],
    ],
    kept: [
      { id: 'title', from: 'p1', to: 'p4' },
      { id: 'audience', from: 'p2', to: 'p4' },
      { id: 'message', from: 'p2', to: 'p4' },
      { id: 'ask', from: 'p2', to: 'p4' },
    ],
    drawn: [],
    levels: 1,
    anchored: [],
  },
  'fa-keep-goal': {
    keys: ['p1', 'p2', 'p3', 'p4', 'p5'],
    scenes: [
      ['goal', 1, 1],
      ['sources', 2, 5],
    ],
    kept: [
      { id: 'sources-title', from: 'p2', to: 'p5' },
      { id: 'goal', from: 'p2', to: 'p5' },
    ],
    drawn: [],
    levels: 1,
    anchored: ['sources-title', 'goal'],
  },
  'fa-place-route': {
    keys: ['m1', 'm2', 'm3', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'c1', 'c2'],
    scenes: [
      ['morning', 1, 3],
      ['hall', 4, 11],
      ['change', 12, 14],
    ],
    kept: [{ id: 'route-title', from: 'h1', to: 'c2' }],
    drawn: ['header--area'],
    levels: 1,
    free: ['m1', 'm2', 'm3'],
    anchored: ['route-title', 'header--area'],
  },
};

const compiled = new Map<FrameAreaId, Promise<Awaited<ReturnType<typeof compileFrameAreaStory>>>>();
/** Each story is compiled once for all its cases. */
const compile = (id: FrameAreaId) => {
  const known = compiled.get(id);
  if (known) return known;
  const fresh = compileFrameAreaStory(id);
  compiled.set(id, fresh);
  return fresh;
};

const near = (a: Box | undefined, b: Box | undefined): boolean =>
  a !== undefined && b !== undefined && Math.abs(a.x - b.x) <= 1 && Math.abs(a.y - b.y) <= 1 && Math.abs(a.width - b.width) <= 1 && Math.abs(a.height - b.height) <= 1;
const snapshotOf = (project: Project, id: string): Snapshot => {
  const snapshot = project.story.snapshots.find((one) => one.id === id);
  if (!snapshot) throw new Error(`No snapshot "${id}"`);
  return snapshot;
};
const stateOf = (project: Project, snapshot: string, id: string): ElementState | undefined => snapshotOf(project, snapshot).states[id];
/** A box as seen through a camera, in design pixels of the 1920 × 1080 frame. Without a camera it is the world box. */
const asSeen = (project: Project, box: ElementState | undefined, camera: Snapshot['camera']): Box | undefined => {
  if (box === undefined) return undefined;
  const { frame } = project;
  const shares = toView(box, cameraOrFrame(frame, camera));
  return { x: shares.x * frame.designWidth, y: shares.y * frame.designHeight, width: shares.width * frame.designWidth, height: shares.height * frame.designHeight };
};
const seenIn = (project: Project, snapshot: string, id: string): Box | undefined => asSeen(project, stateOf(project, snapshot, id), snapshotOf(project, snapshot).camera);
const isSeen = (project: Project, snapshot: string, id: string): boolean => (stateOf(project, snapshot, id)?.opacity ?? 0) > 0.5;
const beatsOf = (project: Project) => project.story.sceneIds.flatMap((scene) => project.story.scenes[scene]?.beats ?? []);
const segmentNumber = (id: string): number => Number(id.replace(/^s/, ''));
const sceneBeats = (project: Project, scene: string) => project.story.scenes[scene]?.beats ?? [];
const areaOf = (project: Project, snapshot: string, name: string) => snapshotOf(project, snapshot).areas?.find((area) => area.name === name)?.box;
const timingOf = (project: Project, to: string) => project.story.transitions.find((transition) => transition.toSnapshotId === to)?.timing ?? {};
const answerSnapshots = (answer: unknown): Json[] => ((answer as { snapshots?: Json[] }).snapshots ?? []);
const contentIds = (snapshot: Json): string[] =>
  Object.values((snapshot.contents ?? {}) as Record<string, { ids?: string[]; free?: Json }>).flatMap((entry) => entry.ids ?? Object.keys(entry.free ?? {}));

/**
 * Case 9: during each move, every element anchored to the view whose box as seen is the same at both ends stays
 * at that box as seen (25%, 50% and 75% of the move), within 1 design pixel.
 */
function anchorDrifts(project: Project): string[] {
  const anchored = project.story.elements.filter((element) => element.anchor === 'view').map((element) => element.id);
  const drifts: string[] = [];
  for (const segment of resolveTimeline(project).segments) {
    if (segment.kind !== 'transition') continue;
    for (const id of anchored) {
      const from = seenIn(project, segment.fromSnapshotId, id);
      if (!near(from, seenIn(project, segment.toSnapshotId, id))) continue;
      for (const share of [0.25, 0.5, 0.75]) {
        const frame = stateAt(project, segment.startSeconds + segment.durationSeconds * share);
        const now = asSeen(project, frame.elements.find((element) => element.elementId === id), frame.camera);
        if (!near(now, from)) drifts.push(`${segment.fromSnapshotId} → ${segment.toSnapshotId} at ${share}: "${id}" moved on screen`);
      }
    }
  }
  return drifts;
}

/** Ids that moved inside a keeping area whose box stayed, between consecutive beat pictures. */
function continuityBreaks(project: Project): string[] {
  const pictures = beatsOf(project).map((beat) => snapshotOf(project, beat.snapshotId));
  const breaks: string[] = [];
  pictures.slice(1).forEach((b, index) => {
    const a = pictures[index];
    if (!a?.areas || !b.areas) return;
    for (const leaf of a.areas) {
      const other = b.areas.find((area) => area.name === leaf.name && area.role === leaf.role);
      if (!other || !ROLE_FACTS[leaf.role].keeps || !near(leaf.box, other.box)) continue;
      for (const id of (leaf.ids ?? []).filter((one) => other.ids?.includes(one))) {
        if (!near(asSeen(project, a.states[id], a.camera), asSeen(project, b.states[id], b.camera))) breaks.push(`${a.id} → ${b.id}: "${id}" moved in the kept area "${leaf.name}"`);
      }
    }
  });
  return breaks;
}

describe.each(FRAME_AREA_IDS)('frame-area story %s', (id) => {
  const expected = EXPECTED[id];

  it('compiles without faults to the project file the player shows', async () => {
    const { project, faults } = await compile(id);
    expect(faults).toEqual([]);
    expect(project).not.toBeNull();
    expect(JSON.parse(JSON.stringify(project))).toEqual(FRAME_AREA_PROJECTS[id]);
  });

  it('assembles the same project with the estimate passed in (TM P2)', async () => {
    const { answer, segments } = await compile(id);
    const stored = FRAME_AREA_PROJECTS[id] as Json & { theme?: Json };
    const passed = assembleFreeStory(answer, segments, id, { measurer: estimateMeasurer });
    expect(JSON.parse(JSON.stringify(passed.project))).toEqual(stored);
    const inInter = assembleFreeStory(answer, segments, id, { measurer: estimateMeasurer, font: 'inter' });
    expect(JSON.parse(JSON.stringify(inInter.project))).toEqual({ ...stored, theme: { ...(stored.theme ?? { palette: {} }), font: 'inter' } });
  });

  it('speaks its words (its own file or its gallery pattern\'s), in order', async () => {
    const { segments } = await compile(id);
    expect(storyLines(frameAreaStory(id)).map((line) => line.text)).toEqual(segments.map((segment) => segment.text));
  });

  it('has areas in every key picture but its free ones, known icons and no moves inside a kept area', async () => {
    const { answer } = await compile(id);
    const project = frameAreaStory(id);
    const free = expected.free ?? [];
    for (const snapshot of project.story.snapshots.filter((one) => one.kind !== 'interim' && !free.includes(one.id.replace(/--step-\d+$/, '')))) expect(snapshot.areas, snapshot.id).toBeDefined();
    for (const key of free) expect(snapshotOf(project, key).areas, key).toBeUndefined();
    const icons = [...JSON.stringify(answer).matchAll(/"lucide:([a-z0-9-]+)"/g)].map((match) => `lucide:${match[1]}`);
    expect(icons.filter((icon) => !isKnownIcon(icon))).toEqual([]);
    expect(continuityBreaks(project)).toEqual([]);
  });

  it('is listed in the player and in the gallery', async () => {
    const { label, old, gallery } = FRAME_AREA_STORIES[id];
    const section = STORY_SECTIONS.find((one) => one.id === 'static-presets');
    const [first, ...others] = section?.groups.find((group) => group.title === label)?.rows ?? [];
    expect(first).toEqual({ id, versions: ['v1'] });
    expect(others.filter((row) => !(old ?? []).some((one) => one === row.id))).toEqual([]);
    expect(DEMO_STORIES[id]).toBeDefined();
    if (gallery === undefined) return;
    const pattern = JSON.parse(await readFile(path.join(process.cwd(), 'gallery', gallery, 'pattern.json'), 'utf8')) as { versions: Json[] };
    // The author may delete the hand version from the gallery; one that is there shows this story.
    const hand = pattern.versions.find((version) => version.id === 'v3-hand');
    if (hand !== undefined) expect(hand).toEqual(expect.objectContaining({ fixture: id }));
  });

  it('has the key pictures, scenes, kept elements, drawn elements and levels of the plan', async () => {
    const { answer } = await compile(id);
    const project = frameAreaStory(id);
    const keys = beatsOf(project).map((beat) => beat.snapshotId).filter((snapshot) => !snapshot.includes('--step-'));
    expect([...new Set(keys)]).toEqual(expected.keys);
    const scenes = project.story.sceneIds.map((scene) => {
      const numbers = sceneBeats(project, scene).flatMap((beat) => [beat.speechSegmentId, ...(beat.moreSegmentIds ?? [])]).map(segmentNumber);
      return [scene, Math.min(...numbers), Math.max(...numbers)];
    });
    expect(scenes).toEqual(expected.scenes);
    for (const { id: element, from, to } of expected.kept) {
      const span = expected.keys.slice(expected.keys.indexOf(from), expected.keys.indexOf(to) + 1);
      for (const key of span) expect(near(seenIn(project, key, element), seenIn(project, from, element)), `${element} in ${key}`).toBe(true);
      const later = answerSnapshots(answer).filter((snapshot) => span.slice(1).includes(String(snapshot.id)));
      for (const snapshot of later) expect(contentIds(snapshot), `${String(snapshot.id)} names ${element}`).not.toContain(element);
    }
    const elementIds = new Set(project.story.elements.map((element) => element.id));
    expect(expected.drawn.filter((drawn) => !elementIds.has(drawn))).toEqual([]);
    expect(Math.max(...project.story.snapshots.flatMap((snapshot) => (snapshot.areas ?? []).map((area) => area.level)))).toBe(expected.levels);
    const anchored = project.story.elements.filter((element) => element.anchor === 'view').map((element) => element.id);
    expect(anchored.sort()).toEqual([...(expected.anchored ?? [])].sort());
  });

  it('keeps its elements anchored to the view still on screen during camera moves', () => {
    const project = frameAreaStory(id);
    if (!project.story.snapshots.some((snapshot) => snapshot.camera !== undefined)) return;
    expect(anchorDrifts(project)).toEqual([]);
  });
});

describe('Agenda (fa-agenda)', () => {
  const project = frameAreaStory('fa-agenda');

  it('stacks the three topics in one column, in order', () => {
    const [results, customers, plan] = ['results', 'customers', 'plan'].map((id) => stateOf(project, 'p1', id));
    for (const topic of [customers, plan]) {
      expect(topic?.x).toBeCloseTo(results?.x ?? 0);
      expect(topic?.width).toBeCloseTo(results?.width ?? 0);
    }
    expect(results?.y ?? 0).toBeLessThan(customers?.y ?? 0);
    expect(customers?.y ?? 0).toBeLessThan(plan?.y ?? 0);
  });

  it('brings the topics one by one, one segment each, with the title there at once', () => {
    const beats = sceneBeats(project, 'agenda');
    expect(beats.map((beat) => beat.id)).toEqual(['b1--step-1', 'b1--step-2', 'b1--step-3']);
    expect(beats.map((beat) => beat.speechSegmentId)).toEqual(['s1', 's2', 's3']);
    expect(beats.at(-1)?.snapshotId).toBe('p1');
    expect(isSeen(project, 'p1--step-1', 'results')).toBe(true);
    expect(stateOf(project, 'p1--step-1', 'customers')?.opacity ?? 0).toBeLessThan(0.5);
    expect(isSeen(project, 'p1--step-1', 'title')).toBe(true);
  });
});

describe('Quarterly results (fa-quarterly-results)', () => {
  const project = frameAreaStory('fa-quarterly-results');
  const figures = ['revenue', 'customers', 'churn'];

  it('counts revenue in p1, customers in p2 and churn never', () => {
    expect(stateOf(project, 'p1', 'revenue')?.counting).toBe(true);
    expect(stateOf(project, 'p2', 'customers')?.counting).toBe(true);
    expect(project.story.snapshots.some((snapshot) => snapshot.states.churn?.counting === true)).toBe(false);
  });

  it('lines the three figures up in p3 and keeps each figure in one shape', () => {
    const [revenue, ...rest] = figures.map((id) => stateOf(project, 'p3', id));
    for (const other of rest) {
      expect(other?.y).toBeCloseTo(revenue?.y ?? 0);
      expect(other?.height).toBeCloseTo(revenue?.height ?? 0);
    }
    for (const id of figures) {
      const shapes = ['p1', 'p2', 'p3'].map((key) => stateOf(project, key, id)).filter((state) => (state?.opacity ?? 0) > 0.5).map((state) => (state?.width ?? 0) / (state?.height ?? 1));
      for (const shape of shapes) expect(shape, id).toBeCloseTo(shapes[0] ?? 0, 2);
    }
  });

  it('moves revenue to make room before customers comes in', () => {
    const timing = timingOf(project, 'p2');
    expect(timing.revenue?.start ?? 1).toBeLessThan(timing.customers?.start ?? 0);
  });

  it('thanks the team under the kept title', () => {
    for (const id of ['thanks', 'thanks-icon', 'title']) expect(isSeen(project, 'p4', id), id).toBe(true);
  });
});

describe('Now, next, later (fa-now-next-later)', () => {
  const project = frameAreaStory('fa-now-next-later');

  it('brings the later plans one by one, one segment each', () => {
    const steps = sceneBeats(project, 'plans').filter((beat) => beat.id.startsWith('b3'));
    expect(steps.map((beat) => beat.id)).toEqual(['b3--step-1', 'b3--step-2', 'b3--step-3']);
    expect(steps.map((beat) => beat.snapshotId)).toEqual(['p3--step-1', 'p3--step-2', 'p3']);
    expect(steps.map((beat) => beat.speechSegmentId)).toEqual(['s4', 's5', 's6']);
    expect(isSeen(project, 'p3--step-1', 'camp')).toBe(true);
    expect(isSeen(project, 'p3--step-1', 'supplies')).toBe(false);
  });

  it('keeps the three backdrops in one place', () => {
    for (const id of ['now--area', 'next--area', 'later--area']) expect(near(stateOf(project, 'p1', id), stateOf(project, 'p3', id)), id).toBe(true);
  });

  it('starts every list at the top, equally wide, inside its backdrop', () => {
    const [food, ...rest] = ['food-drive', 'coats', 'camp'].map((id) => stateOf(project, 'p3', id));
    for (const other of rest) {
      expect(other?.y).toBeCloseTo(food?.y ?? 0);
      expect(other?.width).toBeCloseTo(food?.width ?? 0);
    }
    const backdrop = stateOf(project, 'p3', 'now--area');
    expect(food?.x ?? 0).toBeGreaterThan(backdrop?.x ?? 0);
    expect((food?.x ?? 0) + (food?.width ?? 0)).toBeLessThan((backdrop?.x ?? 0) + (backdrop?.width ?? 0));
  });
});

describe('Four-corner assessment (fa-four-corners)', () => {
  const project = frameAreaStory('fa-four-corners');
  const QUADRANTS = [
    ['strengths', 'donors', 'positive'],
    ['weaknesses', 'staff', 'negative'],
    ['opportunities', 'grants', 'accent'],
    ['threats', 'costs', 'warning'],
  ] as const;

  it('lays the four corners out as a two-by-two grid', () => {
    const [strengths, weaknesses, opportunities, threats] = QUADRANTS.map(([name]) => areaOf(project, 'p1', `${name}-item`));
    expect(strengths?.x ?? 0).toBeLessThan(weaknesses?.x ?? 0);
    expect(strengths?.y).toBeCloseTo(weaknesses?.y ?? 0);
    expect(opportunities?.x).toBeCloseTo(strengths?.x ?? 0);
    expect(strengths?.y ?? 0).toBeLessThan(opportunities?.y ?? 0);
    expect(threats?.x).toBeCloseTo(weaknesses?.x ?? 0);
    expect(threats?.y).toBeCloseTo(opportunities?.y ?? 0);
  });

  it('tints each backdrop in its tone and holds each item inside its quadrant', () => {
    for (const [name, item, tone] of QUADRANTS) {
      expect(project.story.elements.find((element) => element.id === `${name}--area`)?.tone).toBe(tone);
      const quadrant = areaOf(project, 'p1', name);
      const box = stateOf(project, 'p1', item);
      expect(box?.x ?? 0).toBeGreaterThanOrEqual(quadrant?.x ?? 0);
      expect(box?.y ?? 0).toBeGreaterThanOrEqual(quadrant?.y ?? 0);
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual((quadrant?.x ?? 0) + (quadrant?.width ?? 0));
      expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual((quadrant?.y ?? 0) + (quadrant?.height ?? 0));
    }
  });

  it('brings donors, staff, grants and costs in this order', () => {
    const pictures = sceneBeats(project, 'assessment').map((beat) => beat.snapshotId);
    const arrivals = pictures.map((picture, index) => QUADRANTS.map(([, item]) => item).filter((item) => isSeen(project, picture, item) && (index === 0 || !isSeen(project, pictures[index - 1] ?? '', item))));
    expect(arrivals).toEqual([['donors'], ['staff'], ['grants'], ['costs']]);
  });
});

describe('Old way and new way (fa-old-new)', () => {
  const project = frameAreaStory('fa-old-new');
  const OLD = ['forms', 'meetings', 'laptop-late'];

  it('draws the divider between the two sides in both pictures', () => {
    for (const key of ['p1', 'p2']) {
      const divider = stateOf(project, key, 'view--divider-1');
      const before = areaOf(project, key, 'before');
      const after = areaOf(project, key, 'after');
      expect(divider?.x ?? 0).toBeGreaterThanOrEqual((before?.x ?? 0) + (before?.width ?? 0));
      expect((divider?.x ?? 0) + (divider?.width ?? 0)).toBeLessThanOrEqual(after?.x ?? 0);
    }
  });

  it('brings the new way one item per segment', () => {
    const steps = sceneBeats(project, 'onboarding').filter((beat) => beat.id.startsWith('b2'));
    expect(steps.map((beat) => beat.speechSegmentId)).toEqual(['s4', 's5', 's6']);
    const pictures = steps.map((beat) => beat.snapshotId);
    const arrivals = pictures.map((picture, index) => ['checklist', 'call', 'laptop-ready'].filter((id) => isSeen(project, picture, id) && (index === 0 || !isSeen(project, pictures[index - 1] ?? '', id))));
    expect(arrivals).toEqual([['checklist'], ['call'], ['laptop-ready']]);
  });

  it('dims the old way in p2 and keeps it in place', () => {
    for (const id of OLD) {
      expect(stateOf(project, 'p2', id)?.opacity, id).toBe(0.55);
      expect(near(stateOf(project, 'p2', id), stateOf(project, 'p1', id)), id).toBe(true);
    }
  });
});

describe('Monthly planning board (fa-planning-board)', () => {
  const project = frameAreaStory('fa-planning-board');
  const DONE = ['invoice', 'reminders', 'excel', 'login-fix', 'price-page'];
  const KEYS = EXPECTED['fa-planning-board'].keys;
  const areaNamed = (snapshot: string, name: string) => snapshotOf(project, snapshot).areas?.find((area) => area.name === name);

  it('splits to a third level in p5 and p8', () => {
    expect(areaNamed('p5', 'part-a')?.level).toBe(3);
    expect(areaNamed('p8', 'new')?.level).toBe(3);
  });

  it('moves the five done items into the done list one after another', () => {
    expect(areaNamed('p3', 'done-list')?.ids).toEqual(DONE);
    const tops = DONE.map((id) => stateOf(project, 'p3', id)?.y ?? 0);
    expect([...tops].sort((a, b) => a - b)).toEqual(tops);
    const starts = DONE.map((id) => timingOf(project, 'p3')[id]?.start ?? 0);
    starts.slice(1).forEach((start, index) => expect(start).toBeGreaterThan(starts[index] ?? 0));
  });

  it('widens the planned column in p1 and the progress column in p5', () => {
    expect(areaOf(project, 'p1', 'planned')?.width ?? 0).toBeGreaterThan(areaOf(project, 'p1', 'progress')?.width ?? 0);
    expect(areaOf(project, 'p5', 'planned')?.width ?? 0).toBeLessThan(areaOf(project, 'p5', 'progress')?.width ?? 0);
  });

  it('shows the October title up to p7 and the November title from p8 on, in one box', () => {
    KEYS.forEach((key, index) => {
      expect(isSeen(project, key, 'title'), `title in ${key}`).toBe(index < 7);
      expect(isSeen(project, key, 'title--text-2'), `title--text-2 in ${key}`).toBe(index >= 7);
    });
    expect(near(stateOf(project, 'p8', 'title--text-2'), stateOf(project, 'p7', 'title'))).toBe(true);
  });

  it('drops dark mode after p10', () => {
    expect(isSeen(project, 'p10', 'dark-mode')).toBe(true);
    for (const key of ['p11', 'p12']) expect(isSeen(project, key, 'dark-mode'), key).toBe(false);
  });

  it('adds a footer in p12 only, with the team note inside it', () => {
    for (const key of KEYS) expect(Boolean(areaNamed(key, 'footer')), key).toBe(key === 'p12');
    const footer = areaOf(project, 'p12', 'footer');
    const note = stateOf(project, 'p12', 'team-note');
    expect(note?.x ?? 0).toBeGreaterThanOrEqual(footer?.x ?? 0);
    expect(note?.y ?? 0).toBeGreaterThanOrEqual(footer?.y ?? 0);
    expect((note?.x ?? 0) + (note?.width ?? 0)).toBeLessThanOrEqual((footer?.x ?? 0) + (footer?.width ?? 0));
    expect((note?.y ?? 0) + (note?.height ?? 0)).toBeLessThanOrEqual((footer?.y ?? 0) + (footer?.height ?? 0));
  });
});

describe('Food bank history (fa-food-bank-history)', () => {
  const project = frameAreaStory('fa-food-bank-history');
  const STOPS = ['y1999', 'y2006', 'y2014', 'y2020', 'y2024'];

  it('stands the five stops on one line, left to right in year order', () => {
    const boxes = STOPS.map((id) => stateOf(project, 'p2', id));
    for (const box of boxes) expect(box?.y).toBeCloseTo(boxes[0]?.y ?? 0);
    boxes.slice(1).forEach((box, index) => expect(box?.x ?? 0).toBeGreaterThan(boxes[index]?.x ?? 0));
  });

  it('brings one stop per segment, each line once both its stops are there', () => {
    const beats = sceneBeats(project, 'history').filter((beat) => beat.id.startsWith('b2'));
    expect(beats.map((beat) => beat.id)).toEqual(['b2--step-1', 'b2--step-2', 'b2--step-3', 'b2--step-4', 'b2--step-5']);
    expect(beats.map((beat) => beat.snapshotId)).toEqual(['p2--step-1', 'p2--step-2', 'p2--step-3', 'p2--step-4', 'p2']);
    expect(beats.map((beat) => beat.speechSegmentId)).toEqual(['s2', 's3', 's4', 's5', 's6']);
    expect(isSeen(project, 'p2--step-1', 'y1999')).toBe(true);
    expect(stateOf(project, 'p2--step-1', 'y2006')?.opacity).toBe(0);
    expect(stateOf(project, 'p2--step-1', 'y1999--y2006--line')?.opacity).toBe(0);
    expect(isSeen(project, 'p2--step-2', 'y1999--y2006--line')).toBe(true);
  });

  it('moves the title from the middle of the picture into the header', () => {
    expect(stateOf(project, 'p1', 'title')?.y ?? 0).toBeGreaterThan(stateOf(project, 'p2', 'title')?.y ?? 0);
    expect(areaOf(project, 'p2', 'header')).toBeDefined();
    expect(snapshotOf(project, 'p2').areas?.find((area) => area.name === 'header')?.ids).toEqual(['title']);
  });
});

describe('Org chart (fa-org-chart)', () => {
  const project = frameAreaStory('fa-org-chart');
  const REPORTS = ['leo', 'priya', 'sam', 'nina'];

  it('stands Dana above her four reports, who share one line', () => {
    const dana = stateOf(project, 'p2', 'dana');
    const reports = REPORTS.map((id) => stateOf(project, 'p2', id));
    for (const report of reports) {
      expect((dana?.y ?? 0) + (dana?.height ?? 0)).toBeLessThan(report?.y ?? 0);
      expect(report?.y).toBeCloseTo(reports[0]?.y ?? 0);
    }
  });

  it('brings one report per segment, each with its line', () => {
    const beats = sceneBeats(project, 'team').filter((beat) => beat.id.startsWith('b2'));
    expect(beats.map((beat) => beat.speechSegmentId)).toEqual(['s2', 's3', 's4', 's5']);
    const pictures = beats.map((beat) => beat.snapshotId);
    pictures.forEach((picture, index) => {
      REPORTS.forEach((report, at) => {
        expect(isSeen(project, picture, report), `${report} in ${picture}`).toBe(at <= index);
        expect(isSeen(project, picture, `dana--${report}--elbow--line`), `line to ${report} in ${picture}`).toBe(at <= index);
      });
    });
  });
});

describe('Zoom into Genetics (fa-genetics)', () => {
  const project = frameAreaStory('fa-genetics');
  const TOPICS = ['cells', 'genetics', 'ecology', 'evolution'];

  it('zooms the camera into Genetics in p2 and p3 only', () => {
    expect(snapshotOf(project, 'p1').camera).toBeUndefined();
    const camera = snapshotOf(project, 'p2').camera;
    expect(camera).toEqual({ x: 254, y: 345, width: 960, height: 540 });
    expect(snapshotOf(project, 'p3').camera).toEqual(camera);
    const genetics = stateOf(project, 'p1', 'genetics');
    expect((genetics?.x ?? 0) + (genetics?.width ?? 0) / 2).toBeCloseTo((camera?.x ?? 0) + (camera?.width ?? 0) / 2, 0);
    expect((genetics?.y ?? 0) + (genetics?.height ?? 0) / 2).toBeCloseTo((camera?.y ?? 0) + (camera?.height ?? 0) / 2, 0);
  });

  it('walks the four topics into the aside, compact, with Genetics lit', () => {
    const aside = snapshotOf(project, 'p3').areas?.find((area) => area.name === 'aside');
    expect(aside?.ids).toEqual(TOPICS);
    for (const id of TOPICS) {
      expect(seenIn(project, 'p3', id)?.height ?? 0, id).toBeCloseTo(110, 0);
      expect(stateOf(project, 'p3', id)?.opacity, id).toBe(id === 'genetics' ? 1 : 0.55);
    }
  });

  it('brings dna, inheritance, mutations and lab one per segment', () => {
    const beats = sceneBeats(project, 'genetics').filter((beat) => beat.id.startsWith('b3'));
    expect(beats.map((beat) => beat.speechSegmentId)).toEqual(['s6', 's7', 's8', 's9']);
    const pictures = beats.map((beat) => beat.snapshotId);
    const arrivals = pictures.map((picture, index) => ['dna', 'inheritance', 'mutations', 'lab'].filter((id) => isSeen(project, picture, id) && (index === 0 || !isSeen(project, pictures[index - 1] ?? '', id))));
    expect(arrivals).toEqual([['dna'], ['inheritance'], ['mutations'], ['lab']]);
  });

  it('starts the windows of the four topics one after another in the move into p3', () => {
    const starts = TOPICS.map((id) => timingOf(project, 'p3--step-1')[id]?.start ?? -1);
    starts.slice(1).forEach((start, index) => expect(start).toBeGreaterThan(starts[index] ?? 0));
  });
});

describe('Launch review (fa-launch-review)', () => {
  const project = frameAreaStory('fa-launch-review');
  const CHAPTERS = ['audience', 'message', 'ask'];

  it('lights the chapter of each scene and fades the other two', () => {
    for (const [key, lit] of [['p2', 'audience'], ['p3', 'message'], ['p4', 'ask']] as const) {
      for (const id of CHAPTERS) expect(stateOf(project, key, id)?.opacity, `${id} in ${key}`).toBe(id === lit ? 1 : 0.55);
    }
  });

  it('draws the chapters compact in the rail, their names at least 56 high as seen', () => {
    for (const key of ['p2', 'p3', 'p4']) {
      for (const id of CHAPTERS) {
        expect(seenIn(project, key, id)?.height ?? 0, `${id} in ${key}`).toBeCloseTo(110, 0);
        const snapshot = snapshotOf(project, key);
        const name = asSeen(project, resolveWorldStates(project.story.elements, snapshot.states)[`${id}--name`], snapshot.camera);
        expect(name?.height ?? 0, `${id}--name in ${key}`).toBeGreaterThanOrEqual(56);
      }
    }
  });

  it('speaks words of its own and has no gallery version', () => {
    const story = FRAME_AREA_STORIES['fa-launch-review'];
    expect(story.gallery).toBeUndefined();
    expect(story.words).toBe('frame-areas/fa-launch-review.narration.md');
  });
});

describe('Goal stays visible (fa-keep-goal)', () => {
  const project = frameAreaStory('fa-keep-goal');
  const KEYS = ['p2', 'p3', 'p4', 'p5'];

  it('pins the goal to the footer, compact, from p2 to p5', () => {
    for (const key of KEYS) {
      expect(snapshotOf(project, key).areas?.find((area) => area.name === 'footer')?.ids, key).toEqual(['goal']);
      expect(seenIn(project, key, 'goal')?.height ?? 0, key).toBeCloseTo(110, 0);
    }
  });

  it('anchors the header and the footer, never a source', () => {
    for (const id of ['schools', 'companies', 'donors']) expect(project.story.elements.find((element) => element.id === id)?.anchor, id).toBeUndefined();
  });

  it('lets the sources that leave go where they are', () => {
    for (const id of ['companies', 'donors']) expect(stateOf(project, 'p3', id), `${id} in p3`).toBeUndefined();
    expect(stateOf(project, 'p4', 'schools')).toBeUndefined();
  });

  it('moves the camera from source to source, each centred on its box in p2', () => {
    for (const [key, id] of [['p3', 'schools'], ['p4', 'companies'], ['p5', 'donors']] as const) {
      const camera = snapshotOf(project, key).camera;
      const box = stateOf(project, 'p2', id);
      expect(camera?.width, key).toBe(1280);
      expect((box?.x ?? 0) + (box?.width ?? 0) / 2).toBeCloseTo((camera?.x ?? 0) + (camera?.width ?? 0) / 2, -1);
      expect((box?.y ?? 0) + (box?.height ?? 0) / 2).toBeCloseTo((camera?.y ?? 0) + (camera?.height ?? 0) / 2, -1);
    }
  });

  it('is listed alone, the v2 of its old use cases in Storyboards from speech', () => {
    const section = STORY_SECTIONS.find((one) => one.id === 'static-presets');
    expect(section?.groups.find((group) => group.title === 'Goal stays visible')?.rows.map((row) => row.id)).toEqual(['fa-keep-goal']);
    expect(placeOf('kl3-06-move-on-keep-goal', 'v2')?.section.id).toBe('from-speech');
    expect(placeOf('kl2-17-leftovers-logo-corner', 'v2')?.section.id).toBe('from-speech');
  });
});

describe('A place with a route (fa-place-route)', () => {
  const project = frameAreaStory('fa-place-route');
  const HALL_PICTURES = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'c1', 'c2'];
  const SHELVES = ['shelf-1', 'shelf-2', 'shelf-3', 'shelf-4', 'shelf-5'];
  /** The share of a box as seen that lies inside another. */
  const inside = (box: Box, area: Box): number => {
    const across = Math.max(0, Math.min(box.x + box.width, area.x + area.width) - Math.max(box.x, area.x));
    const down = Math.max(0, Math.min(box.y + box.height, area.y + area.height) - Math.max(box.y, area.y));
    return (across * down) / (box.width * box.height);
  };

  it('starts with three pictures without areas', () => {
    for (const key of ['m1', 'm2', 'm3']) expect(snapshotOf(project, key).areas, key).toBeUndefined();
  });

  it('keeps the header clear: nothing but the title and its backdrop lies in it, as seen', () => {
    for (const key of HALL_PICTURES) {
      const snapshot = snapshotOf(project, key);
      const header = asSeen(project, { ...(areaOf(project, key, 'header') ?? { x: 0, y: 0, width: 0, height: 0 }), opacity: 1 }, snapshot.camera);
      for (const [id, state] of Object.entries(snapshot.states)) {
        if (id === 'route-title' || id === 'header--area' || state.width <= 1 || state.opacity <= 0) continue;
        const seen = asSeen(project, state, snapshot.camera);
        if (header && seen) expect(inside(seen, header), `${id} in ${key}`).toBeLessThanOrEqual(0.02);
      }
    }
  });

  it('dims the shelves while the order is walked', () => {
    for (const key of ['h2', 'h3', 'h4', 'h5', 'h6']) for (const id of SHELVES) if (stateOf(project, key, id)) expect(stateOf(project, key, id)?.opacity, `${id} in ${key}`).toBe(0.55);
  });

  it('counts the distance in h6 and shows 40 in c1', () => {
    expect(stateOf(project, 'h6', 'distance')?.counting).toBe(true);
    expect(stateOf(project, 'c1', 'distance')?.value).toBe(40);
  });

  it('walks the person along the route through interim pictures at its corners', () => {
    const vias = (to: string) => project.story.transitions.find((transition) => transition.toSnapshotId === to)?.via?.map((via) => via.snapshotId);
    expect(vias('h5')).toEqual(['h4-stairs', 'h4-up']);
    expect(vias('h6')).toEqual(['h5-step', 'h5-stairs', 'h5-down']);
    for (const id of ['h4-stairs', 'h4-up', 'h5-step', 'h5-stairs', 'h5-down']) expect(snapshotOf(project, id).kind, id).toBe('interim');
  });
});

describe('readFrameAreaAnswer (TM P4.1)', () => {
  it('reads the parsed answer file of a story', async () => {
    const file = await readFile(path.join(frameAreasDir(), 'fa-agenda.answer.json'), 'utf8');
    expect(await readFrameAreaAnswer('fa-agenda')).toEqual(JSON.parse(file));
  });

  it('rejects when the file is not there', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'frame-areas-'));
    try {
      await expect(readFrameAreaAnswer('fa-agenda', root)).rejects.toThrow();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
