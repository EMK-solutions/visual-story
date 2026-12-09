import { describe, expect, it } from 'vitest';
import { stateAt, resolveTimeline } from '../timeline';
import type { Element } from '../types';
import { finishStory, openScene, startStory, type StoryDraft } from '../verbs/builder';
import { explain, linkId } from '../verbs/explain';
import { focus } from '../verbs/focus';
import { start } from '../verbs/start';
import { grow } from '../verbs/grow';

const ELEMENTS: Element[] = [
  { id: 'title', content: { kind: 'text', text: 'Platform' } },
  { id: 'main', content: { kind: 'icon-label', icon: 'lucide:layers', label: 'Platform' } },
  { id: 'a', content: { kind: 'icon-label', icon: 'lucide:credit-card', label: 'Payments' } },
  { id: 'b', content: { kind: 'icon-label', icon: 'lucide:search', label: 'Search' } },
  { id: 'c', content: { kind: 'icon-label', icon: 'lucide:smartphone', label: 'Mobile' } },
  { id: 'x', content: { kind: 'icon', icon: 'lucide:star' } },
];

function explained(): StoryDraft {
  const opened = start(openScene(startStory({ id: 'f', elements: ELEMENTS }), 'One'), { show: ['main'], line: 'Platform.' });
  return explain(opened, { main: 'main', children: ['a', 'b', 'c'], layout: 'below', together: true, line: 'Three pillars.' });
}

describe('focus', () => {
  it('turns the child into a header at the top of the same view while the rest leaves', () => {
    const before = explained();
    const after = focus(before, { on: 'a', line: 'Payments first.' });
    const { states, camera } = after.current!;
    const header = states.a!;
    expect(camera).toEqual(before.current!.camera);
    expect(header.y).toBeLessThan(camera.y + camera.height * 0.15);
    const was = before.current!.states.a!;
    expect(header.width).toBeGreaterThan(was.width);
    expect(header.width / header.height).toBeCloseTo(was.width / was.height);
    for (const id of ['main', 'b', 'c']) expect(states[id]!.opacity).toBe(0);
  });

  it('retracts lines instead of fading them, before the focus lands', () => {
    const project = finishStory(focus(explained(), { on: 'a', line: 'Payments first.' }));
    const last = project.story.snapshots[project.story.snapshots.length - 1]!;
    expect(last.states[linkId('main', 'b')]).toEqual(expect.objectContaining({ draw: 0, opacity: 1 }));
    const move = project.story.transitions[project.story.transitions.length - 1]!;
    expect(move.timing?.[linkId('main', 'b')]?.end).toBeLessThan(move.timing!.a!.end);
    expect(move.timing?.b?.end).toBeLessThanOrEqual(0.5);
  });

  it('scatters the others away from the focus during the move', () => {
    const project = finishStory(focus(explained(), { on: 'a', line: 'Payments first.' }));
    const segment = resolveTimeline(project).segments.filter((item) => item.kind === 'transition').pop()!;
    const before = stateAt(project, segment.startSeconds).elements.find((item) => item.elementId === 'c')!;
    const during = stateAt(project, segment.startSeconds + segment.durationSeconds * 0.3).elements.find((item) => item.elementId === 'c')!;
    expect(during.x).toBeGreaterThan(before.x);
  });

  it('becomes a left rail in a fresh view with travel, and keeps what is listed', () => {
    const opened = start(openScene(startStory({ id: 'f', elements: ELEMENTS }), 'One'), { show: ['title'], area: 'top', line: 'Title.' });
    const grown = grow(opened, { group: ['a', 'b'], lines: ['A.', 'B.'] });
    const before = grown.current!.camera;
    const after = focus(grown, { on: 'b', as: 'rail', mode: 'travel', line: 'Search.' });
    const { states, camera } = after.current!;
    expect(camera.x).toBeGreaterThan(before.x);
    expect(states.b!.x).toBeGreaterThanOrEqual(camera.x);
    expect(states.b!.x).toBeLessThan(camera.x + camera.width * 0.1);
    expect(states.b!.y + states.b!.height / 2).toBeCloseTo(camera.y + camera.height / 2);
    expect(states.a!.opacity).toBe(0);
    expect(states.title!.opacity).toBe(0);
    const kept = focus(grown, { on: 'b', as: 'rail', mode: 'travel', keep: ['title'], line: 'Search.' }).current!;
    expect(kept.states.title!.opacity).toBe(1);
    expect(kept.camera.width).toBeGreaterThan(camera.width);
  });

  it('leaves free space below the header for the next explain', () => {
    const focused = focus(explained(), { on: 'a', line: 'Payments.' });
    const next = explain(focused, { main: 'a', children: ['x'], layout: 'below', lines: ['Its part.'] });
    expect(next.current!.states.x!.y).toBeGreaterThan(next.current!.states.a!.y + next.current!.states.a!.height);
    expect(() => finishStory(next)).not.toThrow();
  });

  it('refuses a focus that is not on screen', () => {
    const opened = start(openScene(startStory({ id: 'f', elements: ELEMENTS }), 'One'), { show: ['main'], line: 'Platform.' });
    expect(() => focus(opened, { on: 'a', line: 'x' })).toThrow(/not on screen/);
  });
});
