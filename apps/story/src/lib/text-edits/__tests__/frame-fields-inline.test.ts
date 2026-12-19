import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { answerTextFields, parseProject } from '@visual-flow/story-core';
import type { AnswerTextField, Project } from '@visual-flow/story-core';
import { shownElements } from '@/lib/frame-origins';
import { frameFields } from '../frame-fields';

const FIGURE_KEY = 'elements/#goal/content/children/#tree-target/content/value';
const LABEL_KEY = 'elements/#goal/content/children/#tree-target/content/label';

let fields: AnswerTextField[];
let project: Project;

beforeAll(async () => {
  const answer: unknown = JSON.parse(await readFile(path.join(process.cwd(), 'frame-areas', 'drafts', 'fa-keep-goal.sol.answer.json'), 'utf8'));
  fields = answerTextFields(answer);
  const stored: unknown = JSON.parse(await readFile(path.join(process.cwd(), 'gallery', 'use-cases', 'kl3-06-move-on-keep-goal', 'v3-sol-gpt-6.2-sol.project.json'), 'utf8'));
  project = parseProject(stored);
});

const listed = (snapshotId: string) =>
  frameFields(fields, shownElements(project, snapshotId).map((element) => element.id), snapshotId).map((field) => field.key);

describe('a figure written inline in a panel (the Keep the goal draft)', () => {
  it('belongs to the panel that draws it, not to its own id', () => {
    const figure = fields.find((field) => field.key === FIGURE_KEY);
    expect(figure?.elementIds).toEqual(['goal']);
  });

  it('is listed on every frame that shows the panel, with the engine ids the stage draws it under', () => {
    for (const snapshot of project.story.snapshots) {
      const ids = shownElements(project, snapshot.id).map((element) => element.id);
      expect(ids).toContain('tree-target');
      expect(listed(snapshot.id)).toEqual(expect.arrayContaining([FIGURE_KEY, LABEL_KEY]));
    }
  });
});
