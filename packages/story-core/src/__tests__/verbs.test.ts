import { describe, expect, it } from 'vitest';
import quarterlyReview from '../fixtures/projects/quarterly-review.script.json';
import { quarterlyReviewStory, verbsDemoStory } from '../fixtures/verb-demos';
import { storylineOutline } from '../outline';
import { resolveTimeline, stateAt } from '../timeline';
import type { Element, Project } from '../types';
import { validateProject } from '../validate';
import { finishStory, openScene, startStory, type StoryDraft } from '../verbs/builder';
import { reshape } from '../verbs/reshape';
import { ScriptError, compileScript } from '../verbs/script';
import { start } from '../verbs/start';
import { travel } from '../verbs/travel';
import { zoomBetween } from '../verbs/arrange';
import { cameraOrFrame } from '../camera';

const ELEMENTS: Element[] = [
  { id: 'hub', content: { kind: 'shape', shape: 'circle' } },
  { id: 'a', content: { kind: 'icon', icon: 'lucide:users' } },
  { id: 'b', content: { kind: 'icon', icon: 'lucide:flag' } },
  { id: 'c', content: { kind: 'icon', icon: 'lucide:star' } },
];

function opened(): StoryDraft {
  const draft = openScene(startStory({ id: 't', elements: ELEMENTS }), 'One');
  return start(draft, { show: ['hub', 'a', 'b', 'c'], line: 'Four things in a row.' });
}

function snapshot(project: Project, id: string) {
  const found = project.story.snapshots.find((item) => item.id === id);
  if (!found) throw new Error(`no snapshot ${id}`);
  return found;
}

describe('reshape', () => {
  it('moves the same ids into the new shape, passing between their boxes', () => {
    const project = finishStory(
      reshape(opened(), { group: ['a', 'b', 'c'], into: 'cycle', around: 'hub', line: 'Now a loop.' }),
    );
    const [before, after] = project.story.snapshots;
    expect(Object.keys(after!.states).sort()).toEqual(Object.keys(before!.states).sort());
    expect(after!.states.hub).toEqual(before!.states.hub);
    const hold = resolveTimeline(project).segments.find((item) => item.kind === 'transition');
    const mid = stateAt(project, hold!.startSeconds + hold!.durationSeconds / 2).elements.find((item) => item.elementId === 'a');
    const fromY = before!.states.a!.y;
    const toY = after!.states.a!.y;
    expect(mid!.y).toBeLessThan(Math.max(fromY, toY));
    expect(mid!.y).toBeGreaterThan(Math.min(fromY, toY));
    expect(mid!.opacity).toBe(1);
  });

  it('refuses an element that is not on screen', () => {
    const draft = openScene(startStory({ id: 't', elements: ELEMENTS }), 'One');
    const shown = start(draft, { show: ['hub'], line: 'Only the hub.' });
    expect(() => reshape(shown, { group: ['a'], into: 'row', line: 'x' })).toThrow(/not on screen/);
  });
});

describe('travel', () => {
  it('parks entering elements on the previous still and leaves the rest in place', () => {
    const draft = openScene(startStory({ id: 't', elements: ELEMENTS }), 'One');
    const shown = start(draft, { show: ['hub'], line: 'The hub.' });
    const project = finishStory(travel(shown, { to: 'right', enter: ['a', 'b'], line: 'Next region.' }));
    const [first, second] = project.story.snapshots;
    expect(second!.states.hub).toEqual(first!.states.hub);
    expect(first!.states.a!.opacity).toBe(0);
    expect(first!.states.a!.y).toBeGreaterThan(second!.states.a!.y);
    expect(second!.camera!.x).toBeGreaterThan(1920);
    expect(second!.states.a!.x).toBeGreaterThan(second!.camera!.x);
  });

  it('refuses an element that is already on screen', () => {
    expect(() => travel(opened(), { to: 'right', enter: ['a'], line: 'x' })).toThrow(/already on screen/);
  });
});

describe('quarterly review script', () => {
  const project = quarterlyReviewStory();
  const outline = storylineOutline(project);

  it('compiles into a valid project', () => {
    const result = validateProject(project);
    expect(result.ok ? [] : result.issues).toEqual([]);
  });

  it('has one beat per step and returns to the cycle by reusing its snapshot', () => {
    expect(outline.scenes.map((scene) => scene.title)).toEqual(['Who feeds the goal', 'The numbers']);
    const stops = outline.stops.map((stop) => stop.snapshotId);
    expect(stops).toHaveLength(5);
    expect(stops[4]).toBe(stops[2]);
    const drilled = snapshot(project, stops[3]!);
    expect(drilled.parentSnapshotId).toBe(stops[2]);
  });

  it('keeps every camera 16:9 and every move within 4×', () => {
    for (const still of project.story.snapshots) {
      const camera = cameraOrFrame(project.frame, still.camera);
      expect(camera.width / camera.height).toBeCloseTo(16 / 9);
    }
    for (const move of project.story.transitions) {
      const stops = [move.fromSnapshotId, ...(move.via ?? []).map((via) => via.snapshotId), move.toSnapshotId];
      for (let index = 1; index < stops.length; index += 1) {
        const from = cameraOrFrame(project.frame, snapshot(project, stops[index - 1]!).camera);
        const to = cameraOrFrame(project.frame, snapshot(project, stops[index]!).camera);
        expect(zoomBetween(from, to)).toBeLessThanOrEqual(4 + 1e-6);
      }
    }
  });

  it('lands the camera before the detail appears', () => {
    const move = project.story.transitions.find((item) => item.via);
    const landing = snapshot(project, move!.via![0]!.snapshotId);
    expect(landing.kind).toBe('interim');
    expect(landing.states.jul).toBeUndefined();
    expect(snapshot(project, move!.toSnapshotId).states.jul!.opacity).toBe(1);
  });

  it('never cuts the drilled element once it is on screen', () => {
    const duration = resolveTimeline(project).durationSeconds;
    const firstSeen = outline.stops[1]!.startSeconds;
    for (let time = firstSeen; time <= duration; time += 0.1) {
      const sales = stateAt(project, time).elements.find((item) => item.elementId === 'sales');
      expect(sales?.visible, `sales at ${time.toFixed(1)}s`).toBe(true);
    }
  });

  it('names the failing step when a script cannot compile', () => {
    const broken: unknown = JSON.parse(
      JSON.stringify(quarterlyReview).replace('"group":["eng","sales","ops"]', '"group":["eng","nobody"]'),
    );
    expect(() => compileScript(broken)).toThrow(ScriptError);
    expect(() => compileScript(broken)).toThrow(/scenes\.0\.steps\.1 \(reshape\): Unknown element "nobody"/);
  });

  it('rejects a script with an unknown verb', () => {
    const broken = { ...quarterlyReview, scenes: [{ title: 'x', steps: [{ verb: 'spin', line: 'x' }] }] };
    expect(() => compileScript(broken)).toThrow(/scenes\.0\.steps\.0/);
  });
});

describe('verbs demo', () => {
  it('rebuilds the persist and depth scenes as a valid project', () => {
    const project = verbsDemoStory();
    const result = validateProject(project);
    expect(result.ok ? [] : result.issues).toEqual([]);
    const outline = storylineOutline(project);
    expect(outline.scenes.map((scene) => scene.title)).toEqual(['Elements persist', 'Zoom for depth']);
    const stops = outline.stops.map((stop) => stop.snapshotId);
    expect(stops[stops.length - 1]).toBe(stops[stops.length - 3]);
  });

  it('draws a connector once both of its ends are on screen', () => {
    const project = verbsDemoStory();
    const cycle = project.story.snapshots.find((item) => item.title === 'Same elements, new shape');
    expect(cycle!.states['link-idea-people']).toMatchObject({ opacity: 1, draw: 1 });
  });
});
