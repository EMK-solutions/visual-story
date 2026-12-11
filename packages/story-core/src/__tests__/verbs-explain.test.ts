import { describe, expect, it } from 'vitest';
import type { Element, ElementState } from '../types';
import { finishStory, openScene, startStory, type StoryDraft } from '../verbs/builder';
import { explain, linkId, type ExplainStep } from '../verbs/explain';
import { start } from '../verbs/start';

const ELEMENTS: Element[] = [
  { id: 'main', content: { kind: 'icon-label', icon: 'lucide:box', label: 'Main' } },
  { id: 'a', content: { kind: 'icon', icon: 'lucide:star' } },
  { id: 'b', content: { kind: 'icon', icon: 'lucide:moon' } },
  { id: 'c', content: { kind: 'icon', icon: 'lucide:sun' } },
  { id: 'd', content: { kind: 'icon', icon: 'lucide:cloud' } },
];

function opened(): StoryDraft {
  return start(openScene(startStory({ id: 'x', elements: ELEMENTS }), 'One'), { show: ['main'], line: 'The main item.' });
}

function run(step: Partial<ExplainStep> & Pick<ExplainStep, 'layout'>): StoryDraft {
  const children = step.children ?? ['a', 'b'];
  return explain(opened(), { main: 'main', children, lines: children.map((id) => `About ${id}.`), ...step });
}

const mid = (box: ElementState) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });

describe('explain', () => {
  it('places children on the named side of the main item', () => {
    for (const layout of ['right', 'left', 'below', 'above'] as const) {
      const states = run({ layout }).current!.states;
      const main = states.main!;
      for (const id of ['a', 'b']) {
        const child = states[id]!;
        if (layout === 'right') expect(child.x).toBeGreaterThan(main.x + main.width);
        if (layout === 'left') expect(child.x + child.width).toBeLessThan(main.x);
        if (layout === 'below') expect(child.y).toBeGreaterThan(main.y + main.height);
        if (layout === 'above') expect(child.y + child.height).toBeLessThan(main.y);
      }
    }
  });

  it('splits children to both sides, or puts them on a ring', () => {
    const sides = run({ layout: 'sides', children: ['a', 'b', 'c', 'd'] }).current!.states;
    expect(sides.a!.x).toBeLessThan(sides.main!.x);
    expect(sides.c!.x).toBeGreaterThan(sides.main!.x + sides.main!.width);
    const ends = run({ layout: 'ends', children: ['a', 'b', 'c', 'd'] }).current!.states;
    expect(ends.a!.y).toBeLessThan(ends.main!.y);
    expect(ends.d!.y).toBeGreaterThan(ends.main!.y);
    const ring = run({ layout: 'around', children: ['a', 'b', 'c'] }).current!.states;
    const hub = mid(ring.main!);
    // Even angles from the top on an ellipse around the hub: one above, two mirrored below.
    expect(mid(ring.a!).x).toBeCloseTo(hub.x, 0);
    expect(mid(ring.a!).y).toBeLessThan(hub.y);
    expect(mid(ring.b!).y).toBeCloseTo(mid(ring.c!).y, 0);
    expect(mid(ring.b!).x - hub.x).toBeCloseTo(hub.x - mid(ring.c!).x, 0);
  });

  it('moves the main item first when mainAt is set', () => {
    const before = opened().current!.states.main!;
    const after = run({ layout: 'right', mainAt: 'left' }).current!.states.main!;
    expect(after.x).toBeLessThan(before.x);
    expect(after.width).toBe(before.width);
  });

  it('makes children emerge from the main item and joins them with drawn lines', () => {
    const project = finishStory(run({ layout: 'below' }));
    const [overview, first] = project.story.snapshots;
    const parked = overview!.states.a!;
    expect(mid(parked).x).toBeCloseTo(mid(overview!.states.main!).x);
    expect(parked.opacity).toBe(0);
    expect(project.story.elements.some((element) => element.id === linkId('main', 'a'))).toBe(true);
    expect(first!.states[linkId('main', 'a')]?.draw).toBe(1);
    expect(first!.states[linkId('main', 'b')]?.draw ?? 0).toBe(0);
  });

  it('shows all children in one beat with staggered windows when together', () => {
    const draft = explain(opened(), { main: 'main', children: ['a', 'b', 'c'], layout: 'below', together: true, line: 'Three parts.' });
    const project = finishStory(draft);
    expect(project.story.snapshots).toHaveLength(2);
    const timing = project.story.transitions[0]!.timing!;
    expect(timing.a!.start).toBeLessThan(timing.b!.start);
    expect(timing.b!.start).toBeLessThan(timing.c!.start);
    expect(timing[linkId('main', 'a')]!.start).toBeGreaterThan(timing.a!.start);
  });

  it('reads "lines" with one sentence as the line of a together beat, and refuses more', () => {
    const draft = explain(opened(), { main: 'main', children: ['a', 'b', 'c'], layout: 'below', together: true, lines: ['Three parts.'] });
    const project = finishStory(draft);
    expect(project.speech.segments.at(-1)?.text).toBe('Three parts.');
    expect(() =>
      explain(opened(), { main: 'main', children: ['a', 'b'], layout: 'below', together: true, lines: ['A.', 'B.'] }),
    ).toThrow(/replace "lines" \(2 sentences\) with one "line"/);
    expect(() => explain(opened(), { main: 'main', children: ['a'], layout: 'below', together: true })).toThrow(/add "line"/);
  });

  it('enters from a frame edge when asked, and skips lines when connect is false', () => {
    const draft = run({ layout: 'sides', enterFrom: 'left', connect: false });
    const project = finishStory(draft);
    expect(project.story.snapshots[0]!.states.a!.x + 1).toBeLessThan(0);
    expect(project.story.elements.some((element) => element.content.kind === 'connector')).toBe(false);
  });

  it('refuses a main item off screen, a child already shown, or missing lines', () => {
    const draft = openScene(startStory({ id: 'x', elements: ELEMENTS }), 'One');
    const shown = start(draft, { show: ['a'], line: 'Only a.' });
    expect(() => explain(shown, { main: 'main', children: ['b'], layout: 'right', lines: ['b'] })).toThrow(/not on screen/);
    const withA = start(draft, { show: ['main', 'a'], line: 'Main and a.' });
    expect(() => explain(withA, { main: 'main', children: ['a'], layout: 'right', lines: ['a'] })).toThrow(/already on screen/);
    expect(() => explain(opened(), { main: 'main', children: ['a', 'b'], layout: 'right', lines: ['a'] })).toThrow(/one line per child/);
  });
});

describe('explain fits the view', () => {
  it('keeps a ring around a wide hub inside the view, without zooming out', () => {
    const draft = run({ layout: 'around', children: ['a', 'b', 'c', 'd'] });
    const camera = draft.current!.camera;
    expect(camera.width).toBe(draft.frame.designWidth);
    for (const id of ['a', 'b', 'c', 'd']) {
      const box = draft.current!.states[id]!;
      expect(box.x).toBeGreaterThanOrEqual(camera.x);
      expect(box.y).toBeGreaterThanOrEqual(camera.y);
      expect(box.x + box.width).toBeLessThanOrEqual(camera.x + camera.width);
      expect(box.y + box.height).toBeLessThanOrEqual(camera.y + camera.height);
    }
  });

  it('places square children around a square hub on a circle', () => {
    const square: Element[] = [{ id: 'hub', content: { kind: 'icon', icon: 'lucide:box' } }, ...ELEMENTS.slice(1)];
    const opened = start(openScene(startStory({ id: 'y', elements: square }), 'One'), { show: ['hub'], line: 'Hub.' });
    const states = explain(opened, { main: 'hub', children: ['a', 'b', 'c', 'd'], layout: 'around', together: true, line: 'All.' }).current!.states;
    const hub = mid(states.hub!);
    const distances = ['a', 'b', 'c', 'd'].map((id) => Math.hypot(mid(states[id]!).x - hub.x, mid(states[id]!).y - hub.y));
    expect(Math.max(...distances) - Math.min(...distances)).toBeLessThan(1);
  });
});

describe('explain columns', () => {
  it('puts the children in two columns under the main item, split as asked', () => {
    const states = run({ layout: 'columns', mainAt: 'top', children: ['a', 'b', 'c'], split: 1 }).current!.states;
    const main = states.main!;
    for (const id of ['a', 'b', 'c']) expect(states[id]!.y).toBeGreaterThan(main.y + main.height);
    expect(states.a!.x + states.a!.width).toBeLessThan(states.b!.x);
    expect(states.b!.x).toBe(states.c!.x);
    expect(states.c!.y).toBeGreaterThan(states.b!.y);
  });

  it('makes one centred column when every child is in the first', () => {
    const states = run({ layout: 'columns', children: ['a', 'b'], split: 2 }).current!.states;
    expect(states.a!.x).toBe(states.b!.x);
    expect(mid(states.a!).x).toBeCloseTo(mid(states.main!).x, 0);
  });
});

describe('explain reveal keys', () => {
  const kinds = (draft: StoryDraft) => draft.snapshots.map((snapshot) => snapshot.kind ?? 'key');

  it('makes only the end state a key snapshot; the steps before it are interim', () => {
    expect(kinds(run({ layout: 'below', children: ['a', 'b', 'c'] }))).toEqual(['key', 'interim', 'interim', 'key']);
  });

  it('keeps every step a key snapshot with keys: each', () => {
    expect(kinds(run({ layout: 'below', children: ['a', 'b', 'c'], keys: 'each' }))).toEqual(['key', 'key', 'key', 'key']);
  });

  it('keeps a single child, or children together, as one key snapshot', () => {
    expect(kinds(run({ layout: 'below', children: ['a'] }))).toEqual(['key', 'key']);
    expect(kinds(run({ layout: 'below', children: ['a', 'b'], together: true, lines: ['Both.'] }))).toEqual(['key', 'key']);
  });

  it('plays as before: one beat per line, and the story stays valid', () => {
    const project = finishStory(run({ layout: 'below', children: ['a', 'b', 'c'] }));
    const beats = Object.values(project.story.scenes).flatMap((scene) => scene.beats);
    expect(beats).toHaveLength(4);
  });
});
