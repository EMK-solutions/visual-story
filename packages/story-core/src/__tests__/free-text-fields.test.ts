import { describe, expect, it } from 'vitest';
import { assembleFreeStory } from '../free/story';
import { answerTextFields, withTextEdits } from '../free/text-fields';
import type { Project } from '../types';

type Json = Record<string, unknown>;

const keysOf = (answer: unknown): string[] => answerTextFields(answer).map((field) => field.key);
const fieldOf = (answer: unknown, key: string) => answerTextFields(answer).find((field) => field.key === key);

const deepFreeze = <T>(value: T): T => {
  if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
};

const chapter = {
  tone: 'primary',
  content: {
    kind: 'panel',
    type: 'card',
    width: 480,
    height: 360,
    children: [
      { id: 'icon', content: { kind: 'icon', icon: '{{icon}}' }, box: { x: 160, y: 40, width: 160, height: 160 } },
      { id: 'name', content: { kind: 'text', text: '{{name}}', style: 'title' }, box: { x: 20, y: 230, width: 440, height: 90 } },
    ],
  },
};

describe('answerTextFields', () => {
  it('finds the text of an element', () => {
    const answer = { elements: [{ id: 'title', content: { kind: 'text', text: 'Plan', style: 'title' } }] };
    expect(answerTextFields(answer)).toEqual([{ key: 'elements/#title/content/text', value: 'Plan', scope: 'element', elementIds: ['title'], label: 'text' }]);
  });

  it('finds a lane title, figure words and number, and a chip text', () => {
    const answer = {
      elements: [
        { id: 'l', content: { kind: 'lane', title: 'Now' } },
        { id: 'f', content: { kind: 'figure', label: 'Visitors', prefix: '$', suffix: 'k', value: 24 } },
        { id: 'c', content: { kind: 'chip', text: 'New' } },
      ],
    };
    expect(answerTextFields(answer).map((field) => [field.key, field.value])).toEqual([
      ['elements/#l/content/title', 'Now'],
      ['elements/#f/content/label', 'Visitors'],
      ['elements/#f/content/prefix', '$'],
      ['elements/#f/content/suffix', 'k'],
      ['elements/#f/content/value', 24],
      ['elements/#c/content/text', 'New'],
    ]);
  });

  it('gives no value field for a figure whose value is a string', () => {
    expect(keysOf({ elements: [{ id: 'f', content: { kind: 'figure', label: 'A', value: '24' } }] })).toEqual(['elements/#f/content/label']);
  });

  it('finds the slots of a template use that stand in words, not icons', () => {
    const answer = { templates: { chapter }, elements: [{ id: 'audience', use: 'chapter', with: { name: 'Audience', icon: 'lucide:users' } }] };
    const own = answerTextFields(answer).filter((field) => field.scope === 'element');
    expect(own).toEqual([{ key: 'elements/#audience/with/name', value: 'Audience', scope: 'element', elementIds: ['audience'], label: 'name' }]);
  });

  it('makes a number field of a slot inside words', () => {
    const year = { content: { kind: 'text', text: 'Year {{year}}' } };
    const answer = { templates: { year }, elements: [{ id: 'y', use: 'year', with: { year: 2019 } }] };
    expect(fieldOf(answer, 'elements/#y/with/year')?.value).toBe(2019);
  });

  it("finds a template's own words, with its users", () => {
    const note = { content: { kind: 'panel', children: [{ id: 'words', content: { kind: 'text', text: 'Fixed words' } }] } };
    const answer = { templates: { note }, elements: [{ id: 'a', use: 'note' }, { id: 'b', use: 'note' }, { id: 'c', content: { kind: 'text', text: 'x' } }] };
    const field = fieldOf(answer, 'templates/note/content/children/#words/content/text');
    expect(field).toEqual({ key: 'templates/note/content/children/#words/content/text', value: 'Fixed words', scope: 'template', elementIds: ['a', 'b'], template: 'note', label: 'template note › words › text' });
  });

  it('counts the users of a template used through another template', () => {
    const note = { content: { kind: 'panel', children: [{ id: 'words', content: { kind: 'text', text: 'Fixed words' } }] } };
    const outer = { content: { kind: 'panel', children: [{ id: 'inner', use: 'note' }] } };
    const answer = { templates: { note, outer }, elements: [{ id: 'a', use: 'outer' }, { id: 'b', use: 'note' }, { id: 'c', use: 'outer' }] };
    expect(fieldOf(answer, 'templates/note/content/children/#words/content/text')?.elementIds).toEqual(['a', 'b', 'c']);
  });

  it('does not count a node with its own content as a user of its template', () => {
    const note = { content: { kind: 'panel', children: [{ id: 'words', content: { kind: 'text', text: 'Fixed words' } }] } };
    const answer = { templates: { note }, elements: [{ id: 'a', use: 'note' }, { id: 'b', use: 'note', content: { kind: 'text', text: 'Own' } }] };
    expect(fieldOf(answer, 'templates/note/content/children/#words/content/text')?.elementIds).toEqual(['a']);
  });

  it('finds the words of a panel with inline children', () => {
    const answer = {
      templates: { chapter },
      elements: [{ id: 'board', content: { kind: 'panel', children: [{ id: 't1', content: { kind: 'text', text: 'One' } }, { id: 't2', use: 'chapter', with: { name: 'Two', icon: 'lucide:x' } }] } }],
    };
    const fields = answerTextFields(answer).filter((field) => field.scope === 'element');
    expect(fields.map((field) => [field.key, field.label, field.elementIds])).toEqual([
      ['elements/#board/content/children/#t1/content/text', 't1 › text', ['board']],
      ['elements/#board/content/children/#t2/with/name', 't2 › name', ['board']],
    ]);
  });

  it('finds the words of presets, and not of a panel without one', () => {
    const answer = {
      elements: [
        { id: 'st', content: { kind: 'panel', preset: 'status', state: 'Done', title: 'Login', note: 'Fast' } },
        { id: 'pl', content: { kind: 'panel', preset: 'plan', name: 'Pro', features: ['A', 'B'] } },
        { id: 'bare', content: { kind: 'panel', title: 'Nothing' } },
      ],
    };
    expect(answerTextFields(answer).map((field) => field.key)).toEqual([
      'elements/#st/content/title',
      'elements/#st/content/state',
      'elements/#st/content/note',
      'elements/#pl/content/name',
      'elements/#pl/content/features/0',
      'elements/#pl/content/features/1',
    ]);
    expect(fieldOf(answer, 'elements/#pl/content/features/1')?.label).toBe('features › 2');
  });

  it("finds a picture's texts", () => {
    const answer = { elements: [], snapshots: [{ id: 'p8', title: 'Eight', texts: { title: 'Team board · November' } }] };
    expect(answerTextFields(answer)).toEqual([
      { key: 'snapshots/#p8/texts/title', value: 'Team board · November', scope: 'picture', elementIds: ['title'], snapshotId: 'p8', label: 'title in picture p8' },
    ]);
  });

  it('leaves out what is not words', () => {
    const drawing = { id: 'd', content: { kind: 'drawing', parts: [{ text: 'Task' }] } };
    const tpl = { content: { kind: 'drawing', parts: [{ text: '{{label}}' }] } };
    const answer = {
      title: 'Story',
      templates: { tpl },
      elements: [drawing, { id: 'u', use: 'tpl', with: { label: 'L', tone: 'positive' } }, { id: 's', content: { kind: 'text', text: 'Hi {{x}}' } }],
      snapshots: [{ id: 'p1', title: 'One', states: { f: { value: 3 } } }],
      scenes: [{ id: 'sc', title: 'Scene' }],
    };
    expect(answerTextFields(answer)).toEqual([]);
  });

  it('lists elements (depth first), then templates, then pictures', () => {
    const note = { content: { kind: 'text', text: 'Own' } };
    const answer = {
      templates: { note },
      elements: [{ id: 'a', content: { kind: 'panel', children: [{ id: 'k', content: { kind: 'text', text: 'Kid' } }] } }, { id: 'b', content: { kind: 'text', text: 'B' } }, { id: 'n', use: 'note' }],
      snapshots: [{ id: 'p', texts: { b: 'B2' } }],
    };
    expect(answerTextFields(answer).map((field) => field.scope)).toEqual(['element', 'element', 'template', 'picture']);
    expect(keysOf(answer)[0]).toBe('elements/#a/content/children/#k/content/text');
  });

  it('encodes ids and keeps the first of a duplicate id', () => {
    const answer = { elements: [{ id: 'a/b', content: { kind: 'text', text: 'One' } }, { id: 'a/b', content: { kind: 'text', text: 'Two' } }] };
    expect(keysOf(answer)).toEqual(['elements/#a%2Fb/content/text']);
    const edited = withTextEdits(answer, { 'elements/#a%2Fb/content/text': 'New' }) as { elements: Json[] };
    expect((edited.elements[0]?.content as Json).text).toBe('New');
    expect((edited.elements[1]?.content as Json).text).toBe('Two');
  });

  it('gives no fields for what is not an answer', () => {
    for (const value of [null, [], 'x', { elements: 'x' }, undefined]) expect(answerTextFields(value)).toEqual([]);
  });
});

describe('withTextEdits', () => {
  const answer = deepFreeze({
    templates: { chapter, note: { content: { kind: 'text', text: 'Fixed' } } },
    elements: [
      { id: 'audience', use: 'chapter', with: { name: 'Audience', icon: 'lucide:users' } },
      { id: 'n', use: 'note' },
      { id: 'pl', content: { kind: 'panel', preset: 'plan', name: 'Pro', features: ['A', 'B'] } },
    ],
    snapshots: [{ id: 'p2', texts: { title: 'Old' } }],
  });

  it('returns the same object without edits', () => {
    expect(withTextEdits(answer, {})).toBe(answer);
  });

  it('writes an edit along a copied path and leaves the rest the same', () => {
    const next = withTextEdits(answer, { 'elements/#audience/with/name': 'Readers' }) as typeof answer;
    expect((next.elements[0]?.with as Json).name).toBe('Readers');
    expect((answer.elements[0]?.with as Json).name).toBe('Audience');
    expect(next.templates).toBe(answer.templates);
    expect(next.snapshots).toBe(answer.snapshots);
    expect(next.elements[1]).toBe(answer.elements[1]);
  });

  it('returns the same object when no edit applies', () => {
    expect(withTextEdits(answer, { 'elements/#nope/with/name': 'x' })).toBe(answer);
    expect(withTextEdits(answer, { 'elements/#audience/with/name': 3 })).toBe(answer);
    expect(withTextEdits(answer, { 'elements/#audience/with/name': 'Audience' })).toBe(answer);
  });

  it("writes a template's words, a picture's texts and a feature", () => {
    const next = withTextEdits(answer, { 'templates/note/content/text': 'Changed', 'snapshots/#p2/texts/title': 'New', 'elements/#pl/content/features/1': 'Bee' }) as Json;
    expect(((next.templates as Json).note as Json).content).toEqual({ kind: 'text', text: 'Changed' });
    expect(((next.snapshots as Json[])[0] as Json).texts).toEqual({ title: 'New' });
    expect((((next.elements as Json[])[2] as Json).content as Json).features).toEqual(['A', 'Bee']);
  });
});

describe('edited answers assemble', () => {
  const segments = [{ id: 's1', text: 'One.' }, { id: 's2', text: 'Two.' }];
  const base = {
    templates: {
      chapter,
      note: { content: { kind: 'panel', type: 'generic', width: 300, height: 200, children: [{ id: 'words', content: { kind: 'text', text: 'Fixed words' }, box: { x: 10, y: 10, width: 280, height: 100 } }] } },
    },
    elements: [
      { id: 'title', content: { kind: 'text', text: 'Plan', style: 'title' } },
      { id: 'audience', use: 'chapter', with: { name: 'Audience', icon: 'lucide:users' } },
      { id: 'a', use: 'note' },
      { id: 'b', use: 'note' },
      { id: 'stat', content: { kind: 'stat', value: 24, label: 'Visitors' } },
    ],
    snapshots: [
      { id: 'p1', title: 'P1', kind: 'key', states: {}, areas: { template: 'header-main' }, contents: { header: { ids: ['title'] }, main: { ids: ['audience', 'a', 'b', 'stat'] } } },
      { id: 'p2', title: 'P2', kind: 'key', states: {}, areas: { template: 'header-main' }, texts: { title: 'Plan for spring' }, contents: { main: { ids: ['audience', 'a', 'b', 'stat'] } } },
    ],
    scenes: [
      { id: 'one', title: 'One', beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }] },
      { id: 'two', title: 'Two', beats: [{ id: 'b2', snapshotId: 'p2', speechSegmentId: 's2' }] },
    ],
    transitions: [{ id: 't1', fromSnapshotId: 'p1', toSnapshotId: 'p2', durationSeconds: 1, ease: 'settle', path: 'straight' }],
  };
  const assemble = (edits: Record<string, string | number>): Project => {
    const { project, faults } = assembleFreeStory(withTextEdits(base, edits), segments, 'story');
    expect(faults).toEqual([]);
    if (!project) throw new Error('no project');
    return project;
  };
  const element = (project: Project, id: string) => project.story.elements.find((candidate) => candidate.id === id);

  it('shows a template use edit', () => {
    expect(element(assemble({ 'elements/#audience/with/name': 'Readers' }), 'audience--name')?.content).toMatchObject({ text: 'Readers' });
  });

  it("shows a template's own words on every user", () => {
    const project = assemble({ 'templates/note/content/children/#words/content/text': 'Shared' });
    expect(element(project, 'a--words')?.content).toMatchObject({ text: 'Shared' });
    expect(element(project, 'b--words')?.content).toMatchObject({ text: 'Shared' });
  });

  it("shows a picture's texts edit", () => {
    expect(element(assemble({ 'snapshots/#p2/texts/title': 'Plan, later' }), 'title--text-2')?.content).toMatchObject({ text: 'Plan, later' });
  });

  it("shows a figure's value", () => {
    expect(element(assemble({ 'elements/#stat/content/value': 30 }), 'stat')?.content).toMatchObject({ kind: 'stat', value: 30 });
  });
});
