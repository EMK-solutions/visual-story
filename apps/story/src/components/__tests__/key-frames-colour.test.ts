import { describe, expect, it } from 'vitest';
import { assembleKeyFrames, KEY_FRAMES_FIXTURES, type Project } from '@visual-flow/story-core';
import { elementColor } from '../theme';

type Json = Record<string, unknown>;
const { parcel } = KEY_FRAMES_FIXTURES;

/** The parcel with the warehouse naming no tone, as a panel's icon often does. */
const TONELESS: Json = { ...parcel.answer, elements: (parcel.answer.elements as Json[]).map((element) => (element.id === 'warehouse' ? { id: element.id, content: element.content } : element)) };
/** The same with a backdrop behind the main area of p3: the engine puts it first in the element list. */
const WITH_BACKDROP: Json = { ...TONELESS, snapshots: (TONELESS.snapshots as Json[]).map((snapshot) => (snapshot.id === 'p3' ? { ...snapshot, areas: { template: 'header-main', show: { main: {} } } } : snapshot)) };

function projectOf(answer: Json): Project {
  const { project } = assembleKeyFrames(answer, parcel.segments, 'colour');
  if (project === null) throw new Error('The answer did not assemble.');
  return project;
}

/** The colour the stage gives an element (`Stage.tsx`: `elementColor(project, element, index)`). */
function colourOf(project: Project, id: string): string {
  const index = project.story.elements.findIndex((element) => element.id === id);
  const element = project.story.elements[index];
  if (element === undefined) throw new Error(`No element "${id}".`);
  return elementColor(project, element, index);
}

describe('the colour of a toneless element of a storyboard', () => {
  it('does not depend on its position in the element list', () => {
    const before = projectOf(TONELESS);
    const after = projectOf(WITH_BACKDROP);
    expect(after.story.elements.findIndex((element) => element.id === 'warehouse')).not.toBe(before.story.elements.findIndex((element) => element.id === 'warehouse'));
    expect(colourOf(after, 'warehouse')).toBe(colourOf(before, 'warehouse'));
  });

  it('holds for a light panel (a plate) and the rows of a list with paper (their bullets)', () => {
    const note = { id: 'note', look: { surface: 'outline' }, content: { kind: 'panel', width: 600, height: 300, children: [{ id: 'note-text', content: { kind: 'text', text: 'Open 24/7', style: 'title' }, box: { x: 40, y: 100, width: 520, height: 100 } }] } };
    const steps = { id: 'steps', content: { kind: 'list', items: ['Pick', 'Pack'] } };
    const withExtras = (answer: Json): Json => ({
      ...answer,
      elements: [...(answer.elements as Json[]), note, steps],
      snapshots: (answer.snapshots as Json[]).map((snapshot) => (snapshot.id === 'p1' ? { ...snapshot, contents: { header: { ids: ['title'] }, main: { arrange: 'row', ids: ['warehouse', 'note', 'steps'] } } } : snapshot)),
    });
    const before = projectOf(withExtras(TONELESS));
    const after = projectOf(withExtras(WITH_BACKDROP));
    const rows = before.story.elements.filter((element) => element.parentId === 'steps').map((element) => element.id);
    expect(rows.length).toBeGreaterThan(0);
    for (const id of ['note', ...rows]) expect(colourOf(after, id)).toBe(colourOf(before, id));
  });
});
