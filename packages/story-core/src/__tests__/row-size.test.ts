import { describe, expect, it } from 'vitest';
import { parseStoryboardSpec, type StoryboardSpec } from '../storyboard-spec';
import { compileStoryboardSpec } from '../verbs/from-spec';
import { castSpec } from '../verbs/spec-cast';
import { pictureChanges } from '../verbs/spec-compare';

const specOf = (fields: string): StoryboardSpec => {
  const parsed = parseStoryboardSpec(`# T\n## S\n### Key snapshot: a\n${fields.split(' / ').map((line) => `- ${line}`).join('\n')}\n- reveal: together\n- say: Go.`);
  if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
  return parsed.spec;
};

/** The width of one element, in the key snapshot. */
function widthIn(fields: string, id: string): number {
  const result = compileStoryboardSpec(specOf(fields));
  if (!result.ok) throw new Error(result.issues.join('\n'));
  return result.project.story.snapshots.at(-1)?.states[id]?.width ?? 0;
}

describe('the default size of a row', () => {
  const three = 'layout: row / look: icon-top / items: Berlin (map-pin), Hamburg (map-pin), Cologne (map-pin)';

  it('fills the room like large with three to five items', () => {
    expect(widthIn(three, 'berlin')).toBeCloseTo(widthIn(`${three} / size: large`, 'berlin'), 6);
    expect(widthIn(three, 'berlin')).toBeGreaterThan(1.2 * widthIn(`${three} / size: normal`, 'berlin'));
  });

  it('stays as it was with two, and in other layouts', () => {
    const two = 'layout: row / look: icon-top / items: Berlin (map-pin), Hamburg (map-pin)';
    expect(widthIn(two, 'berlin')).toBeCloseTo(widthIn(`${two} / size: normal`, 'berlin'), 6);
    const grid = three.replace('row', 'grid');
    expect(widthIn(grid, 'berlin')).toBeCloseTo(widthIn(`${grid} / size: normal`, 'berlin'), 6);
  });

  it('is no change when written out, and normal is one', () => {
    const changes = (fields: string): string[] => {
      const [before, after] = [three, fields].map((each) => castSpec(specOf(each)).pictures[0]?.[0]);
      return before && after ? pictureChanges(before, after) : ['missing'];
    };
    expect(changes(`${three} / size: large`)).toEqual([]);
    expect(changes(`${three} / size: normal`)).toEqual(['size']);
  });
});
