// @vitest-environment node
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { compareKeyFrames, fixedFrameFaults, mergeUpdateAnswer, parseAnswer, type Project } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { checkDraftValue, draftSide } from '../draft-side';

const read = (name: string): string => readFileSync(path.join(__dirname, '../../../../frame-areas', name), 'utf8');
const stored = JSON.parse(read('fa-genetics.project.json')) as Project;
const answer = read('fa-genetics.answer.json');
const segments = stored.speech.segments.map(({ id, text }) => ({ id, text }));

describe('the sides of an update of a stored draft', () => {
  const base = draftSide(answer, segments, stored);

  it('assembles the draft again as it is stored', () => {
    expect(base).not.toBeNull();
    expect(base?.project.story).toEqual({ ...stored.story, id: 'v3-story' });
  });

  it('finds nothing changed when the changes are empty', () => {
    if (!base) throw new Error('The draft assembles');
    const merged = mergeUpdateAnswer(parseAnswer(base.answerText), {}, { isDraft: true });
    const checked = checkDraftValue(base, merged.answer, segments);
    if (!checked.project || !checked.sheet) throw new Error('The merged answer assembles');
    const after = { project: checked.project, sheet: checked.sheet };
    expect(compareKeyFrames(base, after, { moves: true }).frames.every(({ change }) => change === 'same')).toBe(true);
    expect(fixedFrameFaults(base, after, { frames: base.sheet.rows.map((row) => row.snapshotId), approved: [], keyVisuals: [] }, { moves: true })).toEqual([]);
  });

  it('is null for an answer that does not read', () => {
    expect(draftSide('{', segments, stored)).toBeNull();
    expect(draftSide(null, segments, stored)).toBeNull();
  });
});

describe('a draft made before panels had types', () => {
  const typed = read('fa-launch-review.answer.json');
  const project = JSON.parse(read('fa-launch-review.project.json')) as Project;
  const words = project.speech.segments.map(({ id, text }) => ({ id, text }));

  it('is not held to panel types in its update either', () => {
    const untyped = typed.replace(/"type": *"(card|tile|bar|note|badge|generic)",?/g, '');
    expect(untyped).not.toBe(typed);
    expect(draftSide(untyped, words, project)?.requirePanelTypes).toBe(false);
    expect(draftSide(typed, words, project)?.requirePanelTypes).toBe(true);
  });
});
