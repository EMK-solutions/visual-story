import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROLE_FACTS, storyLines, type ElementState, type Project, type Snapshot } from '@visual-flow/story-core';
import { DEMO_STORIES } from '@/components/demo-stories';
import { FRAME_AREA_IDS, FRAME_AREA_PROJECTS, FRAME_AREA_STORIES, frameAreaStory, type FrameAreaId } from '@/components/frame-area-demos';
import { PLAYER_SECTIONS } from '@/components/player-sections';
import { compileFrameAreaStory } from '../frame-areas';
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
}

const EXPECTED: Record<FrameAreaId, Expected> = {
  'fa-agenda': { keys: ['p1'], scenes: [['agenda', 1, 3]], kept: [], drawn: [], levels: 1 },
  'fa-quarterly-results': { keys: ['p1', 'p2', 'p3', 'p4'], scenes: [['results', 1, 4]], kept: [{ id: 'title', from: 'p1', to: 'p4' }], drawn: [], levels: 1 },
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
const isSeen = (project: Project, snapshot: string, id: string): boolean => (stateOf(project, snapshot, id)?.opacity ?? 0) > 0.5;
const beatsOf = (project: Project) => project.story.sceneIds.flatMap((scene) => project.story.scenes[scene]?.beats ?? []);
const segmentNumber = (id: string): number => Number(id.replace(/^s/, ''));
const sceneBeats = (project: Project, scene: string) => project.story.scenes[scene]?.beats ?? [];
const timingOf = (project: Project, to: string) => project.story.transitions.find((transition) => transition.toSnapshotId === to)?.timing ?? {};
const answerSnapshots = (answer: unknown): Json[] => ((answer as { snapshots?: Json[] }).snapshots ?? []);
const contentIds = (snapshot: Json): string[] =>
  Object.values((snapshot.contents ?? {}) as Record<string, { ids?: string[]; free?: Json }>).flatMap((entry) => entry.ids ?? Object.keys(entry.free ?? {}));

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
        if (!near(a.states[id], b.states[id])) breaks.push(`${a.id} → ${b.id}: "${id}" moved in the kept area "${leaf.name}"`);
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

  it('speaks the words of its gallery pattern, in order', async () => {
    const { segments } = await compile(id);
    expect(storyLines(frameAreaStory(id)).map((line) => line.text)).toEqual(segments.map((segment) => segment.text));
  });

  it('has areas in every key picture, known icons and no moves inside a kept area', async () => {
    const { answer } = await compile(id);
    const project = frameAreaStory(id);
    for (const snapshot of project.story.snapshots.filter((one) => one.kind !== 'interim')) expect(snapshot.areas, snapshot.id).toBeDefined();
    const icons = [...JSON.stringify(answer).matchAll(/"lucide:([a-z0-9-]+)"/g)].map((match) => `lucide:${match[1]}`);
    expect(icons.filter((icon) => !isKnownIcon(icon))).toEqual([]);
    expect(continuityBreaks(project)).toEqual([]);
  });

  it('is listed in the player and in the gallery', async () => {
    const { label, old, gallery } = FRAME_AREA_STORIES[id];
    const section = PLAYER_SECTIONS.find((one) => one.title === 'Frame areas');
    expect(section?.groups.find((group) => group.title === label)?.items).toEqual([id, ...(old ? [old] : [])]);
    expect(DEMO_STORIES[id]).toBeDefined();
    const pattern = JSON.parse(await readFile(path.join(process.cwd(), 'gallery', gallery, 'pattern.json'), 'utf8')) as { versions: Json[] };
    expect(pattern.versions).toContainEqual(expect.objectContaining({ id: 'v3-hand', fixture: id }));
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
      for (const key of span) expect(near(stateOf(project, key, element), stateOf(project, from, element)), `${element} in ${key}`).toBe(true);
      const later = answerSnapshots(answer).filter((snapshot) => span.slice(1).includes(String(snapshot.id)));
      for (const snapshot of later) expect(contentIds(snapshot), `${String(snapshot.id)} names ${element}`).not.toContain(element);
    }
    const elementIds = new Set(project.story.elements.map((element) => element.id));
    expect(expected.drawn.filter((drawn) => !elementIds.has(drawn))).toEqual([]);
    expect(Math.max(...project.story.snapshots.flatMap((snapshot) => (snapshot.areas ?? []).map((area) => area.level)))).toBe(expected.levels);
  });
});

describe('Agenda (fa-agenda)', () => {
  const project = frameAreaStory('fa-agenda');

  it('stacks the three topics in one column, in order', () => {
    const [results, customers, plan] = ['results', 'customers', 'plan'].map((id) => stateOf(project, 'p1', id));
    expect(customers?.x).toBeCloseTo(results?.x ?? 0);
    expect(plan?.width).toBeCloseTo(results?.width ?? 0);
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
