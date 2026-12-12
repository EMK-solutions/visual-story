import { describe, expect, it } from 'vitest';
import { SPEC_VIAS, compileStoryboardSpec, shownSnapshot, viaName, type SpecKeySnapshot, type SpecVia } from '../index';
import { formatStoryboardSpec, parseStoryboardSpec } from '../storyboard-spec';

function read(value: string): SpecKeySnapshot {
  const result = parseStoryboardSpec(`# Test\n\n## Scene\n### Key snapshot: one\n- via: ${value}\n- items: A (box)\n- say: One.`);
  if (!result.ok) throw new Error(result.issues.join('\n'));
  return result.spec.scenes[0]!.snapshots[0]!;
}

const written = (via: SpecVia): string => formatStoryboardSpec({ title: 'Test', scenes: [{ title: 'Scene', snapshots: [{ via, items: [], say: ['One.'] }] }] });
const zoom = (into: string): SpecVia => ({ move: 'zoom', into });

describe('via in the spec text', () => {
  it.each<[string, SpecVia | undefined]>([
    ['zoom into Sales', zoom('Sales')],
    ['Zoom in on Sales', zoom('Sales')],
    ['zoom to Sales', zoom('Sales')],
    ['zoom into "Sales"', zoom('Sales')],
    ['zoom into Sales (chart-bar)', zoom('Sales')],
    ['zoom into "Faster, cheaper"', zoom('Faster, cheaper')],
    ['zoom into "Plan · next"', zoom('Plan · next')],
    ['move on', { move: 'move-on' }],
    ['Move-on', { move: 'move-on' }],
    ['back', { move: 'back' }],
    ['go back', { move: 'back' }],
    ['zoom out', { move: 'back' }],
    ['back to overview', { move: 'back' }],
    ['back to the overview', { move: 'back' }],
    ['in place', undefined],
  ])('reads "%s"', (text, via) => {
    expect(read(text).via).toEqual(via);
  });

  it.each<SpecVia>([zoom('Sales'), zoom('Faster, cheaper'), zoom('Plan (draft)'), zoom('Plan · next'), zoom('10,000 users'), { move: 'move-on' }, { move: 'back' }])('writes %o so that it reads back', (via) => {
    const text = written(via);
    expect(text).toContain(`- via: ${viaName(via)}`);
    const result = parseStoryboardSpec(text);
    expect(result.spec.scenes[0]!.snapshots[0]!.via).toEqual(via);
  });

  it('does not write the default', () => {
    expect(viaName()).toBe('in place');
    expect(formatStoryboardSpec({ title: 'Test', scenes: [{ title: 'Scene', snapshots: [read('in place')] }] })).not.toContain('via');
  });

  it('has an entry for each', () => {
    expect(SPEC_VIAS.map(({ name }) => name)).toEqual(['in place', 'zoom into', 'move on', 'back']);
  });

  it('is not compiled yet', () => {
    const result = compileStoryboardSpec({ title: 'Test', scenes: [{ title: 'Scene', snapshots: [read('move on')] }] });
    expect(result.issues).toEqual(['1.1: "via" can be written, but is not compiled yet']);
  });
});

describe('shownSnapshot', () => {
  const details = [{ label: 'Arrival' }, { label: 'Check' }];
  const snapshot = (more: Partial<SpecKeySnapshot>): SpecKeySnapshot => ({ via: zoom('Triage'), items: [], say: ['One.'], ...more });

  it('shows X alone when nothing is listed', () => {
    expect(shownSnapshot(snapshot({ name: 'in', layout: 'row', widths: [50, 50] }))).toEqual({ name: 'in', via: zoom('Triage'), layout: 'center', items: [{ label: 'Triage' }], size: 'hero', say: ['One.'] });
    expect(shownSnapshot(snapshot({ size: 'normal' })).size).toBe('normal');
  });

  it('keeps another title over X alone, but not X twice', () => {
    expect(shownSnapshot(snapshot({ title: [{ label: 'Hospital' }] }))).toMatchObject({ title: [{ label: 'Hospital' }], items: [{ label: 'Triage' }] });
    expect(shownSnapshot(snapshot({ title: [{ label: 'triage' }] })).title).toBeUndefined();
  });

  it('makes X the title of a picture that has none', () => {
    expect(shownSnapshot(snapshot({ items: details })).title).toEqual([{ label: 'Triage' }]);
  });

  it.each<[string, Partial<SpecKeySnapshot>]>([
    ['as the title', { title: [{ label: 'Triage' }], items: details }],
    ['as main', { main: { label: 'Triage' }, layout: 'sidebar', items: details }],
    ['in another letter case', { items: [{ label: 'TRIAGE' }, ...details] }],
    ['in a column', { columns: [[{ label: 'Triage' }], details] }],
    ['inside a box', { items: [{ label: 'Care', subItems: [{ label: 'Triage' }] }] }],
    ['not at all, under another title', { title: [{ label: 'Hospital' }], items: details }],
  ])('leaves a picture that lists X %s as it is', (_name, more) => {
    const given = snapshot(more);
    expect(shownSnapshot(given)).toBe(given);
  });

  it.each<SpecVia | undefined>([undefined, { move: 'move-on' }, { move: 'back' }])('leaves the others as they are: %o', (via) => {
    const given: SpecKeySnapshot = { ...(via ? { via } : {}), items: [], say: ['One.'] };
    expect(shownSnapshot(given)).toBe(given);
  });
});
