import { describe, expect, it } from 'vitest';
import cardDemo from '../../../../apps/story/scripts/uc-struct-006.script.json';
import { beyondSlidesStory, varietyReport, type ElementState, type Project, type VarietyReport } from '../index';
import { compileScript, parseScript, type VerbStep } from '../verbs/script';
import type { ScriptElement } from '../verbs/cards';
import { cards } from './place-helpers';

const ELEMENTS: ScriptElement[] = [
  ...cards(['a', 'b', 'c', 'd', 'e', 'f']),
  { id: 'sales', content: { kind: 'stat', value: 1000, label: 'Sales', sizedBy: 'box' } },
];

const place = (items: string[], rest: Partial<VerbStep> = {}): VerbStep =>
  ({ verb: 'place', picture: { body: { layout: 'row', items } }, lines: ['Here.'], reveal: 'together', ...rest }) as VerbStep;

function reportOf(steps: VerbStep[], elements: ScriptElement[] = ELEMENTS): VarietyReport {
  const project: Project = compileScript({ id: 'variety', elements, scenes: [{ title: 'S', steps }] });
  return varietyReport(project);
}

const kindsOf = (report: VarietyReport): string[][] => report.changes.map(({ kinds }) => kinds);

describe('varietyReport: changes', () => {
  it('calls a one-by-one reveal a build', () => {
    const report = reportOf([{ verb: 'place', picture: { body: { layout: 'row', items: ['a', 'b', 'c'] } }, lines: ['One.', 'Two.', 'Three.'] } as VerbStep]);
    expect(report.changes).toHaveLength(2);
    expect(kindsOf(report)).toEqual([['build'], ['build']]);
    expect(report.builds).toBe(2);
    expect(report.pictureChanges).toBe(0);
  });

  it('calls a picture that takes the place of another a replace', () => {
    const report = reportOf([place(['a', 'b']), place(['c', 'd'], { others: 'leave' })]);
    expect(kindsOf(report)[0]).toContain('replace');
    expect(report.changes[0]?.stayed).toEqual([]);
    expect(report.replace.share).toBe(1);
  });

  it('calls an item that stays while others come and go a carry', () => {
    const report = reportOf([place(['a', 'b']), place(['b', 'c'], { others: 'leave' })]);
    expect(kindsOf(report)[0]).toContain('carry');
    expect(report.changes[0]).toMatchObject({ stayed: ['b'], arrived: ['c'], left: ['a'] });
    expect(report.carryOrTransformShare).toBe(1);
  });

  it('counts a zoom into an item, and the way back, as zoom in, zoom out and a return', () => {
    const report = reportOf([place(['a', 'b', 'c']), { verb: 'zoom', into: 'a', line: 'Closer.', return: { line: 'Back.' } } as VerbStep]);
    expect(report.moves).toMatchObject({ zoomIn: 1, zoomOut: 1, returns: 1 });
    expect(report.changes.every(({ kinds }) => kinds.includes('camera'))).toBe(true);
    expect(report.camera.share).toBe(1);
  });

  it('sees a camera that moves in a silent step between two spoken holds', () => {
    const report = reportOf([place(['a', 'b', 'c']), { verb: 'zoom', into: 'a' } as VerbStep, { verb: 'back', line: 'Back.' } as VerbStep]);
    expect(report.changes).toHaveLength(1);
    expect(report.changes[0]?.kinds).toContain('camera');
  });

  it('calls a number that changes a transform, and a number that enters counting up a count-up', () => {
    const counted = reportOf([place(['sales']), { verb: 'count', values: { sales: 2000 }, line: 'More.' } as VerbStep]);
    expect(counted.changes[0]?.kinds).toContain('transform');
    expect(counted.transforms.counted).toBe(1);
    expect(counted.countUps).toBe(0);
    const entering = reportOf([place(['a']), place(['a', 'sales'], { counting: true })]);
    expect(entering.countUps).toBe(1);
    expect(entering.transforms.counted).toBe(0);
  });

  it('does not call a plain entrance, which rises, an emergence', () => {
    const report = reportOf([place(['a', 'b']), place(['c', 'd'], { others: 'leave' })]);
    expect(report.changes[0]).toMatchObject({ emerged: 0 });
    expect(kindsOf(report)[0]).toEqual(['replace']);
  });

  it('calls a build that makes what is there smaller no transform', () => {
    const report = reportOf([place(['a']), place(['a', 'b', 'c', 'd', 'e'])]);
    expect(report.changes[0]?.resized).toBe(1);
    expect(kindsOf(report)).toEqual([['build']]);
    expect(report.pictureChanges).toBe(0);
  });

  it('calls a card that gives out its parts a transform that opens', () => {
    const report = varietyReport(compileScript(parseScript(cardDemo)));
    expect(report.transforms.opened).toBeGreaterThan(0);
    expect(report.changes.some(({ kinds }) => kinds.includes('transform'))).toBe(true);
  });
});

describe('varietyReport: pictures', () => {
  it('finds a picture that is led by what is not dimmed', () => {
    const report = reportOf([place(['a', 'b', 'c']), place(['d'], { others: 'dim' } as Partial<VerbStep>)]);
    const last = report.stills[report.stills.length - 1];
    expect(last).toMatchObject({ isSpotlight: true, leads: true });
    expect(report.leads).toBeGreaterThanOrEqual(1);
    expect(report.changes[0]?.kinds).toEqual(['build', 'transform']);
    expect(report.transforms.emphasised).toBe(3);
  });

  it('tells a big item from an even row', () => {
    const big = reportOf([{ verb: 'place', picture: { body: { layout: 'row', items: ['a', 'b', 'c'], bigger: 'a' } }, lines: ['Big.'], reveal: 'together' } as VerbStep]);
    const even = reportOf([place(['a', 'b', 'c'])]);
    expect(big.stills[0]?.ratio ?? 0).toBeGreaterThanOrEqual(1.2);
    expect(even.evenRows).toBe(1);
    expect(even.stills[0]?.items).toBe(3);
    expect(even.medianFill).toBeGreaterThan(0.1);
  });

  it('counts a shape as an item, and a shape behind several items as a panel', () => {
    const at = (x: number, width = 200): ElementState => ({ x, y: 300, width, height: 200, opacity: 1 });
    const shape = { kind: 'shape', shape: 'rect' } as const;
    const base = compileScript({ id: 'shapes', elements: ELEMENTS, scenes: [{ title: 'S', steps: [place(['a'])] }] });
    const [snapshot] = base.story.snapshots.slice(-1);
    const withStates = (states: Record<string, ElementState>): Project => ({
      ...base,
      story: {
        ...base.story,
        elements: ['p', 'q', 'r'].map((id) => ({ id, content: shape })),
        snapshots: base.story.snapshots.map((each) => ({ ...each, states: each.id === snapshot?.id ? states : {} })),
      },
    });
    const itemsOf = (states: Record<string, ElementState>): number | undefined => varietyReport(withStates(states)).stills.at(-1)?.items;
    expect(itemsOf({ p: at(100), q: at(400), r: at(700) })).toBe(3);
    expect(itemsOf({ p: { ...at(50, 1000), y: 200, height: 400 }, q: at(400), r: at(700) })).toBe(2);
  });

  it('runs on a whole demo', () => {
    const report = varietyReport(beyondSlidesStory());
    expect(report.keyStills).toBeGreaterThan(0);
    expect(report.seconds).toBeGreaterThan(0);
  });
});
