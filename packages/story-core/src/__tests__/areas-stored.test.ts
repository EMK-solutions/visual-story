import { describe, expect, it } from 'vitest';
import type { SnapshotArea } from '../areas/types';
import { parseProject } from '../load';
import { DEMO_FRAME, SCHEMA_VERSION, type Project } from '../types';
import { validateProject } from '../validate';

const box = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });

/** The README's nested example as the engine stores it (boxes of the worked example in P3-areas.md). */
const nestedAreas: SnapshotArea[] = [
  { name: 'plan', role: 'section', level: 1, box: box(80, 80, 1760, 528) },
  { name: 'header', role: 'header', level: 2, parent: 'plan', box: box(80, 80, 1760, 110), ids: ['title'] },
  { name: 'now', role: 'section', level: 2, parent: 'plan', box: box(80, 230, 560, 378), ids: ['invoice'] },
  { name: 'next', role: 'section', level: 2, parent: 'plan', box: box(680, 230, 560, 378), ids: [] },
  { name: 'later', role: 'section', level: 2, parent: 'plan', box: box(1280, 230, 560, 378) },
  { name: 'a', role: 'section', level: 3, parent: 'later', box: box(1280, 230, 260, 169), ids: ['export'] },
  { name: 'b', role: 'section', level: 3, parent: 'later', box: box(1580, 230, 260, 169), ids: [] },
  { name: 'story', role: 'main', level: 1, box: box(80, 648, 1760, 352), ids: ['route'] },
];

const state = { x: 0, y: 0, width: 100, height: 100, opacity: 1 };

function projectWith(areas: unknown): Project {
  const ids = ['title', 'invoice', 'export', 'route'];
  return {
    schemaVersion: SCHEMA_VERSION,
    frame: DEMO_FRAME,
    speech: { segments: [{ id: 's1', text: 'The plan.', durationSeconds: 2 }] },
    story: {
      id: 'story',
      elements: ids.map((id) => ({ id, content: { kind: 'text', text: id } })),
      snapshots: [{ id: 'p1', title: 'Plan', states: Object.fromEntries(ids.map((id) => [id, state])), ...(areas === undefined ? {} : { areas }) }],
      sceneIds: ['scene-1'],
      scenes: { 'scene-1': { id: 'scene-1', beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }] } },
      transitions: [],
    },
  } as Project;
}

const issuesOf = (areas: unknown): string[] => {
  const result = validateProject(projectWith(areas));
  return result.ok ? [] : result.issues;
};

const changed = (name: string, change: Partial<SnapshotArea>): SnapshotArea[] =>
  nestedAreas.map((area) => (area.name === name ? { ...area, ...change } : area));

describe('Snapshot.areas', () => {
  it('parses and keeps the stored areas', () => {
    const project = parseProject(projectWith(nestedAreas));
    expect(project.story.snapshots[0]?.areas).toEqual(nestedAreas);
  });

  it('parses a project without areas as before', () => {
    const project = parseProject(projectWith(undefined));
    expect(project.story.snapshots[0]).not.toHaveProperty('areas');
  });

  it('finds an area listed twice', () => {
    expect(issuesOf([...nestedAreas, { ...nestedAreas[2], ids: [] }])).toEqual(['snapshot "p1": area "now" is listed twice']);
  });

  it('finds an unknown parent', () => {
    expect(issuesOf(changed('next', { parent: 'plans' }))).toEqual(['snapshot "p1": area "next": unknown parent "plans"']);
  });

  it('finds a level that does not follow its parent', () => {
    const { parent: _dropped, ...orphan } = nestedAreas[2] as SnapshotArea;
    expect(issuesOf(nestedAreas.map((area) => (area.name === 'now' ? orphan : area)))).toEqual([`snapshot "p1": area "now": level 2 does not follow its parent's 0`]);
    expect(issuesOf(changed('a', { parent: 'plan' }))).toEqual([`snapshot "p1": area "a": level 3 does not follow its parent's 1`]);
  });

  it('finds a split area that lists elements', () => {
    expect(issuesOf(changed('later', { ids: ['invoice'] }))).toEqual([
      'snapshot "p1": area "later" holds areas and cannot list elements',
      'snapshot "p1": element "invoice" is in the areas "now" and "later"',
    ]);
  });

  it('finds an unknown element and an element in two areas', () => {
    expect(issuesOf(changed('next', { ids: ['ghost'] }))).toEqual(['snapshot "p1": area "next": unknown element "ghost"']);
    expect(issuesOf(changed('b', { ids: ['export'] }))).toEqual(['snapshot "p1": element "export" is in the areas "a" and "b"']);
  });

  it('fails the schema with the path for a bad role or a negative width', () => {
    expect(issuesOf(changed('now', { role: 'boss' as SnapshotArea['role'] }))[0]).toMatch(/^story\.snapshots\.0\.areas\.2\.role: /);
    expect(issuesOf(changed('now', { box: box(80, 230, -1, 378) }))[0]).toMatch(/^story\.snapshots\.0\.areas\.2\.box\.width: must not be negative/);
    expect(issuesOf(changed('now', { name: 'Now' }))[0]).toMatch(/^story\.snapshots\.0\.areas\.2\.name: /);
  });

  it('keeps the schema version at 2', () => {
    expect(SCHEMA_VERSION).toBe(2);
  });
});
