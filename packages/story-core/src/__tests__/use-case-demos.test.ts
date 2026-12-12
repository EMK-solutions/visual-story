import { describe, expect, it } from 'vitest';
import { REPLAY_CASES } from '../fixtures/replay-specs';
import { USE_CASE_DEMO_IDS, useCaseStory } from '../fixtures/use-case-demos';
import { SPEC_LAYOUT_NAMES } from '../spec-fields';

describe('the use cases shown as demos', () => {
  it.each(USE_CASE_DEMO_IDS)('%s compiles into a story of its own', (id) => {
    const project = useCaseStory(id);
    expect(project.story.id).toBe(`story-${id}`);
    expect(project.story.snapshots.length).toBeGreaterThan(1);
  });

  it('show every layout and camera move between them', () => {
    const shown = new Set(USE_CASE_DEMO_IDS.flatMap((id) => REPLAY_CASES.find((each) => each.id === id)?.expected.split(', ') ?? []));
    expect([...SPEC_LAYOUT_NAMES, 'zoom', 'back', 'travel'].filter((name) => !shown.has(name))).toEqual([]);
  });
});
