import { describe, expect, it } from 'vitest';
import { goldWarehouseStory, lineWords, resolveTimeline, silences, stateAt, storyLines, varietyReport } from '../index';
import { keySnapshotIssues } from '../lint';
import { WAREHOUSE } from './narration-scripts';

const project = goldWarehouseStory();

describe('goldWarehouseStory', () => {
  it('speaks the words of the script, unchanged and in order', () => {
    expect(storyLines(project).flatMap(({ text }) => lineWords(text))).toEqual(lineWords(WAREHOUSE.text));
  });

  it('shows no overlapping elements in a key snapshot', () => {
    expect(keySnapshotIssues(project).filter(({ issue }) => issue.kind === 'overlap')).toEqual([]);
  });

  it('leaves no long silence', () => {
    expect(silences(project)).toEqual([]);
  });

  it('counts the number from 400 down to 40 in one element', () => {
    const { durationSeconds } = resolveTimeline(project);
    const values = Array.from({ length: 200 }, (_, index) => stateAt(project, (index / 200) * durationSeconds)).flatMap(({ elements }) =>
      elements.filter(({ opacity, value }) => opacity > 0.9 && value !== undefined).map(({ value }) => value ?? 0),
    );
    expect(Math.max(...values)).toBe(400);
    expect(values[values.length - 1]).toBe(40);
  });

  it('carries or transforms something in most of its changes', () => {
    expect(varietyReport(project).carryOrTransformShare).toBeGreaterThan(0.8);
  });
});
