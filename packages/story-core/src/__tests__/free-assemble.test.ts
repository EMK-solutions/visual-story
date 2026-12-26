import { describe, expect, it } from 'vitest';
import { assembleFreeProject, assembleFreeScene, freeSegments } from '../free/assemble';
import { freeFaults } from '../free/faults';

const WORDS = 'We sold 40 units last year.\nThis year we sold 90.';
const camera = { x: 0, y: 0, width: 1920, height: 1080 };
const box = (x: number, y: number, width: number, height: number) => ({ x, y, width, height, opacity: 1 });

const answer = (beats: Array<Record<string, unknown>> = [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }, { id: 'b2', snapshotId: 'p2', speechSegmentId: 's2' }]) => ({
  elements: [
    { id: 'sales', content: { kind: 'stat', value: 40, label: 'units', sizedBy: 'box' }, tone: 'primary' },
    { id: 'note', content: { kind: 'text', text: 'Sales', style: 'caption', align: 'center' } },
  ],
  snapshots: [
    { id: 'p1', title: 'Last year', kind: 'key', camera, states: { sales: { ...box(660, 300, 600, 400), value: 40 }, note: box(760, 800, 400, 80) } },
    { id: 'p2', title: 'This year', kind: 'key', camera, states: { sales: { ...box(660, 300, 600, 400), value: 90 }, note: box(760, 800, 400, 80) } },
  ],
  scenes: [{ id: 'main', title: 'Sales', beats }],
  transitions: [{ id: 't1', fromSnapshotId: 'p1', toSnapshotId: 'p2', durationSeconds: 1.2, ease: 'settle', path: 'straight' }],
  palette: { primary: '#2563eb' },
});

const segments = freeSegments(WORDS);
const assembled = (value: unknown) => {
  const result = assembleFreeProject(value, segments, 'test');
  if (!result.ok) throw new Error(result.faults.join('; '));
  return result.project;
};

describe('freeSegments', () => {
  it('numbers the segments from s1', () => {
    expect(segments).toEqual([
      { id: 's1', text: 'We sold 40 units last year.' },
      { id: 's2', text: 'This year we sold 90.' },
    ]);
  });
});

describe('assembleFreeProject', () => {
  it('builds a project around a valid answer', () => {
    const project = assembled(answer());
    expect(project.speech.segments.map(({ id }) => id)).toEqual(['s1', 's2']);
    expect(project.story.sceneIds).toEqual(['main']);
    expect(project.theme?.palette?.primary).toBe('#2563eb');
    expect(freeFaults(project, segments)).toEqual([]);
  });

  it('answers with faults for a broken answer', () => {
    expect(assembleFreeProject(null, segments, 'test')).toEqual({ ok: false, faults: ['The answer is not one JSON object.'] });
    const result = assembleFreeProject({ ...answer(), snapshots: [{ id: 'p1' }] }, segments, 'test');
    expect(result.ok).toBe(false);
    const missing = assembleFreeProject({ elements: [] }, segments, 'test');
    expect(missing.ok === false && missing.faults).toContain('The answer has no "snapshots" list.');
  });
});

describe('freeFaults', () => {
  it('names a missing segment', () => {
    const project = assembled(answer([{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }]));
    expect(freeFaults(project, segments).join('\n')).toContain('no beat speaks: s2');
  });

  it('names a segment spoken twice, also through moreSegmentIds', () => {
    const project = assembled(answer([{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1', moreSegmentIds: ['s2'] }, { id: 'b2', snapshotId: 'p2', speechSegmentId: 's2' }]));
    expect(freeFaults(project, segments).join('\n')).toContain('more than once: s2 (2x)');
  });

  it('names segments out of order', () => {
    const project = assembled(answer([{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's2' }, { id: 'b2', snapshotId: 'p2', speechSegmentId: 's1' }]));
    expect(freeFaults(project, segments).join('\n')).toContain('out of order: s1');
  });

  it('names a segment that does not exist', () => {
    const faults = assembleFreeProject(answer([{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }, { id: 'b2', snapshotId: 'p2', speechSegmentId: 's9' }]), segments, 'test');
    const text = faults.ok ? freeFaults(faults.project, segments).join('\n') : faults.faults.join('\n');
    expect(text).toContain('s9');
  });

  it('reports elements that overlap in a key snapshot', () => {
    const value = answer();
    value.snapshots[0] = { ...value.snapshots[0]!, states: { ...value.snapshots[0]!.states, note: box(700, 350, 400, 300) } };
    const text = freeFaults(assembled(value), segments).join('\n');
    expect(text).toMatch(/Picture "Last year": "sales" and "note" overlap by \d+%/);
  });
});

describe('assembleFreeScene', () => {
  const sceneOf = (extra: Record<string, unknown>) => ({ ...answer().scenes[0], elements: answer().elements, snapshots: answer().snapshots, beats: answer().scenes[0]!.beats, transitions: answer().transitions, ...extra });
  const one = [{ id: 's1', text: 'Sales.' }];

  it('uses a template from options.templates, and the scene own template of the same name wins', () => {
    const tagged = (templates?: Record<string, unknown>) => ({
      elements: [{ id: 'a', use: 'tag', with: { text: 'Hello' } }],
      snapshots: [{ id: 'p1', title: 'One', kind: 'key', camera, states: { a: box(760, 400, 400, 80) } }],
      beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }],
      transitions: [],
      ...(templates ? { templates } : {}),
    });
    const tpl = (style: string) => ({ tag: { content: { kind: 'text', text: '{{text}}', style, align: 'center' } } });
    const fromOptions = assembleFreeScene(tagged(), one, 'x', { templates: tpl('caption') });
    expect(fromOptions.project?.story.elements[0]?.content).toMatchObject({ kind: 'text', text: 'Hello', style: 'caption' });
    const own = assembleFreeScene(tagged(tpl('title')), one, 'x', { templates: tpl('caption') });
    expect(own.project?.story.elements[0]?.content).toMatchObject({ style: 'title' });
  });

  it('returns the expansion faults and no project when an arrange names an unknown id', () => {
    const result = assembleFreeScene(sceneOf({ snapshots: [{ ...answer().snapshots[0], arrange: { ids: ['nope'], layout: 'row', area: { x: 0, y: 0, width: 100, height: 100 } } }] }), one, 'x');
    expect(result.project).toBeNull();
    expect(result.faults.join(' ')).toContain('do not exist');
  });

  it('returns the assembly faults when the scene is not a valid project', () => {
    const result = assembleFreeScene(sceneOf({ beats: [{ id: 'b1', snapshotId: 'p9', speechSegmentId: 's1' }] }), one, 'x');
    expect(result.project).toBeNull();
    expect(result.faults[0]).toContain('Invalid project');
  });

  it('names the entry of an "Invalid project" fault by its id, after a template copy and in a panel, and by its position without one', () => {
    const crate = (id?: string) => ({ ...(id ? { id } : {}), content: { kind: 'drawing', width: 100, height: 100, parts: [{ tag: 'rect', attrs: { x: 0, y: 0, width: 100, height: 100, fill: 'no colour' } }] } });
    const child = { ...crate('crate'), box: { x: 0, y: 0, width: 100, height: 100 } };
    const faultsOf = (elements: unknown[]): string[] => assembleFreeScene(sceneOf({ templates: { boxed: { content: { kind: 'panel', width: 200, height: 200, children: [child] } } }, elements }), segments, 'x').faults;
    const start = (id: string): string => `Invalid project: story.elements["${id}"].content.parts.0.attrs.fill: `;
    const faults = faultsOf([{ id: 'copy', use: 'boxed' }, { id: 'panel', content: { kind: 'panel', width: 200, height: 200, children: [{ ...child, id: 'inner' }] } }, crate('loose')]);
    for (const id of ['copy--crate', 'inner', 'loose']) expect(faults.some((fault) => fault.startsWith(start(id)))).toBe(true);
    const noId = assembleFreeProject({ ...answer(), elements: [...answer().elements, crate()] }, segments, 'x');
    expect(noId.ok === false && noId.faults.some((fault) => fault.startsWith('Invalid project: story.elements.2.id: '))).toBe(true);
  });

  it('puts options.palette and options.icons into the project', () => {
    const icons = { shelf: { viewBox: '0 0 24 24', paths: ['M3 6h18', 'M3 12h18'], strokeWidth: 2 } };
    const result = assembleFreeScene(sceneOf({}), segments, 'x', { palette: { primary: '#2563eb' }, icons });
    expect(result.project?.theme?.palette?.primary).toBe('#2563eb');
    expect(result.project?.assets?.icons).toHaveProperty('shelf');
  });

  it('takes the title of the scene for its one scene, Scene when it has none', () => {
    expect(assembleFreeScene(sceneOf({}), segments, 'x').project?.story.scenes.main?.title).toBe('Sales');
    expect(assembleFreeScene(sceneOf({ title: undefined }), segments, 'x').project?.story.scenes.main?.title).toBe('Scene');
  });
});
