import { describe, expect, it } from 'vitest';
import { compactSize } from '../areas/compact';
import { assembleFreeProject, freeSegments } from '../free/assemble';
import { designFaults } from '../free/design-faults';
import { measureStyle, type Measuring } from '../measure';
import type { Element, Project } from '../types';
import { perCharMeasurer } from './measurer-helpers';

/** A real measurer's widths, as the P4 review measured Inter: 0.507 em per character. */
const REAL = perCharMeasurer(0.507);
const REAL_MEASURING: Measuring = { measurer: REAL, font: 'inter' };

describe('the compact look with a real measurer (TM P4.fix)', () => {
  const panel: Element = { id: 'panel', content: { kind: 'plate' } };
  const icon: Element = { id: 'panel-icon', parentId: 'panel', content: { kind: 'icon', icon: 'lucide:dna' } };

  it.each(['Evolution', 'Genes', 'A closer look at cells', 'Warehouse'])('gives "%s" 8% room beside its measured words', (words) => {
    const label: Element = { id: 'panel-label', parentId: 'panel', content: { kind: 'text', text: words, style: 'title' } };
    const look = compactSize(panel, [panel, icon, label], REAL_MEASURING);
    const share = look?.places.get('panel-label');
    expect(look).not.toBeNull();
    const width = (share?.width ?? 0) * (look?.size.width ?? 0);
    const measured = REAL.lineWidth(words, measureStyle('title', 'inter', { box: 66 }, { slack: 1, font: 'box' }));
    expect(width).toBeGreaterThanOrEqual(measured * 1.08 - 1e-9);
  });
});

const TEXT = 'Evolution of the species';
/** Height of the title's box in the world. */
const HEIGHT = 100;

/** A title whose box is exactly as wide as the real measurer says its words are (no room), seen through a camera at `scale`. */
function titleSeenAt(scale: number, narrower = 0): Project {
  const width = REAL.lineWidth(TEXT, measureStyle('title', 'inter', { box: HEIGHT }, { slack: 1, font: 'box' })) - narrower;
  const camera = { x: 0, y: 0, width: 1920 / scale, height: 1080 / scale };
  const answer = {
    elements: [{ id: 'title', content: { kind: 'text', text: TEXT, style: 'title' } }],
    snapshots: [{ id: 'p1', title: 'P1', kind: 'key', camera, states: { title: { x: 10, y: 10, width, height: HEIGHT, opacity: 1 } } }],
    scenes: [{ id: 'main', title: 'Main', beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }] }],
    transitions: [],
  };
  const result = assembleFreeProject(answer, freeSegments('Line number 1.'), 'cut-test');
  if (!result.ok) throw new Error(result.faults.join('; '));
  return result.project;
}

const isCut = (project: Project): boolean => designFaults(project, new Map(), REAL).some((fault) => fault.includes('text cut off with "…": "title"'));

describe('the cut-off check with a real measurer (TM P4.fix)', () => {
  it.each([0.5, 0.8, 1, 2])('finds no cut in a box sized to the words, seen at scale %s', (scale) => {
    expect(isCut(titleSeenAt(scale))).toBe(false);
  });

  it.each([0.5, 0.8, 1, 2])('still finds a box narrowed by hand, seen at scale %s', (scale) => {
    expect(isCut(titleSeenAt(scale, 12))).toBe(true);
  });
});
