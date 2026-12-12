import { describe, expect, it } from 'vitest';
import { offFrameConnectors, pictureIssues } from '../lint';
import { parseStoryboardSpec } from '../storyboard-spec';
import { compileStoryboardSpec } from '../verbs/from-spec';
import type { StoryScript } from '../verbs/script';
import { REPLAY_CASES } from './replay-specs';

const layoutsOf = ({ scenes }: StoryScript): string => scenes.flatMap(({ steps }) => steps.map((step) => (step.verb === 'place' ? (step.picture.body?.layout ?? 'title') : step.verb))).join(', ');

describe('the specs of the KL6 test round', () => {
  it('are all there', () => {
    expect(REPLAY_CASES).toHaveLength(70);
    expect(new Set(REPLAY_CASES.map(({ id }) => id)).size).toBe(70);
  });

  it.each(REPLAY_CASES.map((each) => [each.id, each] as const))('%s compiles as its brief expects, with nothing overlapping, cut off or off the frame', (_id, { spec, expected }) => {
    const parsed = parseStoryboardSpec(spec);
    if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
    const result = compileStoryboardSpec(parsed.spec);
    if (!result.ok) throw new Error(result.issues.join('\n'));
    expect(layoutsOf(result.script)).toBe(expected);
    const { story, frame } = result.project;
    expect(story.snapshots.flatMap((still) => pictureIssues(story.elements, still, frame))).toEqual([]);
    expect(offFrameConnectors(result.project)).toEqual([]);
  });
});
