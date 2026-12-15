import { describe, expect, it } from 'vitest';
import { assembleFreeProject, freeFaults, freePrompt, freeSegments } from '../free-story';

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

describe('freeSegments and freePrompt', () => {
  it('numbers the segments from s1', () => {
    expect(segments).toEqual([
      { id: 's1', text: 'We sold 40 units last year.' },
      { id: 's2', text: 'This year we sold 90.' },
    ]);
  });

  it('puts the guide, the segments and the note into one message', () => {
    const prompt = freePrompt('THE GUIDE', segments, 'Segments no beat speaks: s2.');
    expect(prompt.indexOf('THE GUIDE')).toBeLessThan(prompt.indexOf('s1: We sold'));
    expect(prompt.indexOf('s2: This year')).toBeLessThan(prompt.indexOf('Segments no beat speaks: s2.'));
    expect(freePrompt('G', segments)).not.toContain('Faults of your last answer');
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
