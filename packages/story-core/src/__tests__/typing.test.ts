import { describe, expect, it } from 'vitest';
import { MEDIA_QUESTION_SPEC } from '../fixtures/specs';
import { formatStoryboardSpec, parseStoryboardSpec } from '../storyboard-spec';
import { resolveTimeline, stateAt } from '../timeline';
import type { HoldSegment, Project, TransitionSegment } from '../types';
import { compileStoryboardSpec } from '../verbs/from-spec';
import { compileScript } from '../verbs/script';

function typedScript(steps: unknown[] = []) {
  return {
    id: 'w',
    title: 'Typing',
    intent: 'Typing',
    elements: [
      { id: 'question', content: { kind: 'text', text: 'Where do all your files live?' } },
      { id: 'answer', content: { kind: 'text', text: 'In one library' } },
    ],
    start: { show: ['question'], line: 'Where do all your files live?', typing: true },
    scenes: [{ title: 'S', steps }],
  };
}

const lettersAt = (project: Project, time: number, id: string) =>
  stateAt(project, time).elements.find((element) => element.elementId === id)?.letters;

const holds = (project: Project) => resolveTimeline(project).segments.filter((segment): segment is HoldSegment => segment.kind === 'hold');

describe('typing', () => {
  it('types the text in while its line is spoken, complete before the line ends', () => {
    const project = compileScript(typedScript());
    expect(project.story.snapshots).toHaveLength(1);
    const [hold] = holds(project);
    expect(lettersAt(project, hold!.startSeconds, 'question')).toBe(0);
    const middle = lettersAt(project, hold!.startSeconds + hold!.durationSeconds * 0.425, 'question');
    expect(middle).toBeGreaterThan(0.45);
    expect(middle).toBeLessThan(0.55);
    expect(lettersAt(project, hold!.startSeconds + hold!.durationSeconds * 0.9, 'question')).toBeUndefined();
  });

  it('keeps a text that travels in empty during the move, and types only once', () => {
    const project = compileScript(
      typedScript([
        { verb: 'travel', to: 'right', enter: ['answer'], line: 'In one library.', typing: true },
        { verb: 'travel', to: 'below', keep: ['answer'], line: 'Right there.' },
      ]),
    );
    const move = resolveTimeline(project).segments.find((segment): segment is TransitionSegment => segment.kind === 'transition');
    const during = move!.startSeconds + move!.durationSeconds / 2;
    expect(lettersAt(project, during, 'answer')).toBe(0);
    expect(lettersAt(project, during, 'question')).toBeUndefined();
    const last = holds(project).at(-1)!;
    expect(lettersAt(project, last.startSeconds + 0.01, 'answer')).toBeUndefined();
    expect(project.story.snapshots.at(-1)!.states.answer!.typing).toBeUndefined();
  });

  it('example 2: the question is typed, and the spec keeps "reveal: typing"', () => {
    const parsed = parseStoryboardSpec(MEDIA_QUESTION_SPEC);
    if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
    expect(formatStoryboardSpec(parsed.spec)).toContain('reveal: typing');
    const result = compileStoryboardSpec(parsed.spec);
    if (!result.ok) throw new Error(result.issues.join('\n'));
    const [first] = result.project.story.snapshots;
    expect(Object.values(first!.states).some((state) => state.typing)).toBe(true);
  });

  it('asks for look text', () => {
    const parsed = parseStoryboardSpec(MEDIA_QUESTION_SPEC.replace('- look: text ·', '- look: box ·'));
    if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
    expect(compileStoryboardSpec(parsed.spec).issues.join()).toMatch(/1\.1 \(center\): reveal typing needs layout center, look text and one new item/);
  });

  it('example 2: the question moves to the top alone before the first capability comes in', () => {
    const parsed = parseStoryboardSpec(MEDIA_QUESTION_SPEC);
    if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
    const result = compileStoryboardSpec(parsed.spec);
    if (!result.ok) throw new Error(result.issues.join('\n'));
    const [opening, settle, first] = result.project.story.snapshots;
    const question = Object.keys(opening!.states)[0]!;
    expect(settle).toMatchObject({ kind: 'interim' });
    expect(settle!.title).toMatch(/· settle$/);
    expect(settle!.states[question]!.y).toBeLessThan(opening!.states[question]!.y);
    expect(settle!.states.upload?.opacity ?? 0).toBeLessThan(0.01);
    expect(first!.states.upload!.opacity).toBeGreaterThan(0.99);
    const typedStills = result.project.story.snapshots.filter((snapshot) => Object.values(snapshot.states).some((state) => state.typing));
    expect(typedStills).toEqual([opening]);
    expect(first!.states[question]).toMatchObject({ x: settle!.states[question]!.x, y: settle!.states[question]!.y });
  });
});
