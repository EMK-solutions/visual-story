import { describe, expect, it } from 'vitest';
import { resolveTimeline, stateAt } from '../timeline';
import type { ElementFrameState, HoldSegment, Project, TransitionSegment } from '../types';
import { compileScript } from '../verbs/script';
import { cards } from './place-helpers';

/** A stat on its own, counting up to 1,000 on the first still of the story. */
const ELEMENTS = [
  { id: 'sales', content: { kind: 'stat', value: 1000, label: 'Sales', sizedBy: 'box' } },
  { id: 'users', content: { kind: 'stat', value: 40, label: 'Users', sizedBy: 'box' } },
  ...cards(['a']),
];

function scripted(steps: unknown[], counting = true): Project {
  return compileScript({
    id: 'count',
    elements: ELEMENTS,
    scenes: [{ title: 'S', steps: [{ verb: 'place', picture: { body: { layout: 'center', items: ['sales'] } }, lines: ['We sold a lot.'], ...(counting ? { counting: true } : {}) }, ...steps] }],
  });
}

const holds = (project: Project) => resolveTimeline(project).segments.filter((segment): segment is HoldSegment => segment.kind === 'hold');
const counted = (project: Project, time: number, id: string): number | undefined => stateAt(project, time).elements.find((element: ElementFrameState) => element.elementId === id)?.counted;

describe('a number that counts up while its line is spoken', () => {
  const project = scripted([]);
  const [hold] = holds(project);
  const at = (share: number) => counted(project, hold!.startSeconds + hold!.durationSeconds * share, 'sales');

  it('starts at 0, counts with an ease, and has its value at 60% of the line', () => {
    expect(at(0)).toBe(0);
    expect(at(0.3)).toBeGreaterThan(0.2);
    expect(at(0.3)).toBeLessThan(0.8);
    // Eased: more than half done at the middle of the count, as the ease of a move is.
    expect(at(0.3)).toBeCloseTo(0.5, 1);
    expect(at(0.6)).toBeUndefined();
    expect(at(0.9)).toBeUndefined();
  });

  it('marks the stat on the still where it first shows', () => {
    expect(project.story.snapshots[0]!.states.sales!.counting).toBe(true);
  });

  it('does not count without the step asking for it', () => {
    const plain = scripted([], false);
    expect(plain.story.snapshots[0]!.states.sales!.counting).toBeUndefined();
    expect(counted(plain, holds(plain)[0]!.startSeconds, 'sales')).toBeUndefined();
  });

  it('shows 0 while it moves into its still', () => {
    const next = scripted([{ verb: 'place', picture: { body: { layout: 'row', items: ['users'] } }, lines: ['And users.'], counting: true }]);
    const move = resolveTimeline(next).segments.filter((segment): segment is TransitionSegment => segment.kind === 'transition').at(-1);
    const during = move!.startSeconds + move!.durationSeconds * 0.7;
    expect(counted(next, during, 'users')).toBe(0);
  });

  it('does not count a number that stays again', () => {
    const next = scripted([{ verb: 'place', picture: { body: { layout: 'row', items: ['sales', 'users'] } }, lines: ['And users.'], counting: true }]);
    const last = holds(next).at(-1)!;
    expect(counted(next, last.startSeconds, 'sales')).toBeUndefined();
    expect(counted(next, last.startSeconds, 'users')).toBe(0);
    expect(next.story.snapshots.at(-1)!.states.sales!.counting).toBeUndefined();
  });
});

describe('a number that counts down', () => {
  it('starts at countFrom and keeps it with the frame while it counts', () => {
    const project = scripted([]);
    const snapshot = project.story.snapshots[0]!;
    const down: Project = { ...project, story: { ...project.story, snapshots: [{ ...snapshot, states: { ...snapshot.states, sales: { ...snapshot.states.sales!, countFrom: 5000 } } }, ...project.story.snapshots.slice(1)] } };
    const [hold] = holds(down);
    const frame = stateAt(down, hold!.startSeconds + hold!.durationSeconds * 0.3).elements.find((element) => element.elementId === 'sales');
    expect(frame?.countFrom).toBe(5000);
    expect(frame?.counted).toBeGreaterThan(0);
    expect(frame?.counted).toBeLessThan(1);
  });
});
