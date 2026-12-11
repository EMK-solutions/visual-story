import { describe, expect, it } from 'vitest';
import { MEDIA_QUESTION_SPEC } from '../fixtures/specs';
import { interpolateElementState } from '../interpolate';
import { formatStoryboardSpec, parseStoryboardSpec } from '../storyboard-spec';
import { resolveTimeline, stateAt } from '../timeline';
import type { Project, TransitionSegment } from '../types';
import { compileStoryboardSpec } from '../verbs/from-spec';
import { compileScript } from '../verbs/script';

const box = { x: 0, y: 0, width: 100, height: 40, opacity: 1 };

function typedScript(steps: unknown[] = []) {
  return {
    id: 'w',
    title: 'Words',
    intent: 'Words',
    elements: [
      { id: 'question', content: { kind: 'text', text: 'Where do all your files live?' } },
      { id: 'answer', content: { kind: 'text', text: 'In one library' } },
    ],
    start: { show: ['question'], line: 'Where do all your files live?', wordByWord: true },
    scenes: [{ title: 'S', steps }],
  };
}

/** The transition into the still where `id` is fully typed. */
function typing(project: Project, id: string): TransitionSegment {
  const segment = resolveTimeline(project).segments.find(
    (item): item is TransitionSegment =>
      item.kind === 'transition' &&
      project.story.snapshots.find((snapshot) => snapshot.id === item.fromSnapshotId)?.states[id]?.words === 0,
  );
  if (!segment) throw new Error(`no typing move for ${id}`);
  return segment;
}

const wordsAt = (project: Project, time: number, id: string) =>
  stateAt(project, time).elements.find((element) => element.elementId === id)?.words;

describe('word by word', () => {
  it('interpolates the share of words at an even pace and drops it once all are shown', () => {
    const from = { ...box, words: 0 };
    const to = { ...box, words: 1 };
    expect(interpolateElementState(from, to, 0.5, { ease: 'settle' }).words).toBeCloseTo(0.5);
    expect(interpolateElementState(from, to, 1, { ease: 'settle' }).words).toBeUndefined();
    expect(interpolateElementState(box, box, 0.5, { ease: 'settle' }).words).toBeUndefined();
  });

  it('opens with the text empty in a silent interim snapshot, then types it in the key snapshot', () => {
    const project = compileScript(typedScript());
    const [empty, typed] = project.story.snapshots;
    expect(empty).toMatchObject({ kind: 'interim' });
    expect(empty!.states.question!.words).toBe(0);
    expect(typed!.kind ?? 'key').toBe('key');
    expect(typed!.states.question!.words ?? 1).toBe(1);
    const segment = typing(project, 'question');
    expect(segment.ease).toBe('linear');
    const middle = wordsAt(project, segment.startSeconds + segment.durationSeconds / 2, 'question');
    expect(middle).toBeGreaterThan(0.3);
    expect(middle).toBeLessThan(0.7);
  });

  it('types a text that travels in, and leaves other elements whole', () => {
    const project = compileScript(typedScript([{ verb: 'travel', to: 'right', enter: ['answer'], line: 'In one library.', wordByWord: true }]));
    const segment = typing(project, 'answer');
    expect(wordsAt(project, segment.startSeconds + segment.durationSeconds / 2, 'question')).toBeUndefined();
    expect(project.story.snapshots.filter((snapshot) => snapshot.kind === 'interim')).toHaveLength(2);
  });

  it('example 2: the question is typed in, and the spec keeps "reveal: word by word"', () => {
    const parsed = parseStoryboardSpec(MEDIA_QUESTION_SPEC);
    if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
    expect(formatStoryboardSpec(parsed.spec)).toContain('reveal: word by word');
    const result = compileStoryboardSpec(parsed.spec);
    if (!result.ok) throw new Error(result.issues.join('\n'));
    const [first] = result.project.story.snapshots;
    expect(first).toMatchObject({ kind: 'interim' });
    expect(Object.values(first!.states).some((state) => state.words === 0)).toBe(true);
  });

  it('asks for look text', () => {
    const parsed = parseStoryboardSpec(MEDIA_QUESTION_SPEC.replace('- look: text\n', ''));
    if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
    expect(compileStoryboardSpec(parsed.spec).issues.join()).toMatch(/word by word" needs look: text/);
  });
});
