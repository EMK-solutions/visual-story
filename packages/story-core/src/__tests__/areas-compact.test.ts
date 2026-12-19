import { describe, expect, it } from 'vitest';
import { COMPACT_HEIGHT, compactSize } from '../areas/compact';
import { assembleFreeScene } from '../free/assemble';
import { compactPanels, expandFreeScene } from '../free/helpers';
import { DESIGN_LIMITS, designFaults } from '../free/design-faults';
import type { Element } from '../types';
import { textFont } from '../verbs/children';
import { lineEms } from '../verbs/letters';

type Json = Record<string, unknown>;
type State = { x: number; y: number; width: number; height: number; opacity: number };

const segments = ['One.', 'Two.', 'Three.', 'Four.', 'Five.'].map((text, index) => ({ id: `s${index + 1}`, text }));

/** A topic panel: an icon over a name, and a note under it. */
const templates = {
  topic: {
    tone: 'primary',
    content: {
      kind: 'panel',
      width: 400,
      height: 300,
      paper: 'dark',
      children: [
        { id: 'icon', content: { kind: 'icon', icon: '{{icon}}', shape: 'rounded' }, box: { x: 130, y: 20, width: 140, height: 140 } },
        { id: 'name', content: { kind: 'text', text: '{{name}}', style: 'title', align: 'center' }, box: { x: 20, y: 170, width: 360, height: 70 } },
        { id: 'note', content: { kind: 'text', text: 'More', style: 'caption', align: 'center' }, box: { x: 20, y: 245, width: 360, height: 45 } },
      ],
    },
  },
};
const ICONS = ['microscope', 'dna', 'leaf', 'flag'];
const topic = (id: string, index: number) => ({ id, use: 'topic', with: { name: id[0]?.toUpperCase() + id.slice(1), icon: `lucide:${ICONS[index % ICONS.length]}` } });
const title = { id: 'title', content: { kind: 'text', text: 'Biology', style: 'title', align: 'left' } };
const elements = [title, topic('cells', 0), topic('genes', 1), topic('ecology', 2), { id: 'mark', content: { kind: 'icon', icon: 'lucide:star', shape: 'circle' } }];

const transition = (id: string, from: string, to: string) => ({ id, fromSnapshotId: from, toSnapshotId: to, durationSeconds: 1, ease: 'settle' });

function scene(snapshots: Json[], own: Json[] = elements): Json {
  const ids = snapshots.map((snapshot) => String(snapshot.id));
  const beats = ids.map((snapshotId, index) => ({ id: `b${index + 1}`, snapshotId, speechSegmentId: `s${index + 1}` }));
  const more = segments.slice(ids.length).map((segment) => segment.id);
  const last = beats[beats.length - 1];
  if (last && more.length > 0) Object.assign(last, { moreSegmentIds: more });
  return {
    title: 'Compact',
    mode: 'free',
    templates,
    elements: own,
    snapshots: snapshots.map((snapshot) => ({ title: String(snapshot.id), kind: 'key', states: {}, ...snapshot })),
    beats,
    transitions: ids.slice(1).map((id, index) => transition(`t${index + 1}`, ids[index] as string, id)),
  };
}

function expanded(snapshots: Json[]) {
  const result = expandFreeScene(scene(snapshots));
  const pictures = (result.scene.snapshots as Json[]) ?? [];
  const states = (id: string) => (pictures.find((snapshot) => snapshot.id === id)?.states ?? {}) as Record<string, State>;
  return { ...result, states };
}

const panel = (id: string, children: Element[]): Element[] => [{ id, tone: 'primary', content: { kind: 'group' } }, ...children.map((child) => ({ ...child, parentId: id }))];
const iconChild = (id: string): Element => ({ id, content: { kind: 'icon', icon: 'lucide:dna', shape: 'rounded' } });
const textChild = (id: string, text: string): Element => ({ id, content: { kind: 'text', text, style: 'title', align: 'center' } });

const mainOnly = (id: string, ids: string[]): Json => ({ id, areas: { template: 'main' }, contents: { main: { ids } } });
const asideMain = (id: string, contents: Json): Json => ({ id, areas: { template: 'aside-main' }, contents });

describe('compactSize (F7)', () => {
  it('draws an icon-and-name panel 110 high, as wide as its name, and hides its other children', () => {
    const elements = panel('p', [iconChild('p-icon'), textChild('p-name', 'Genetics'), textChild('p-note', 'More')]);
    const look = compactSize(elements[0] as Element, elements);
    const nameWidth = lineEms('Genetics') * textFont(66) * 1.08;
    expect(look?.size.height).toBe(COMPACT_HEIGHT);
    expect(look?.size.width).toBeCloseTo(110 + nameWidth + 16);
    const width = look?.size.width ?? 1;
    const name = look?.places.get('p-name');
    expect((name?.height ?? 0) * COMPACT_HEIGHT).toBeCloseTo(66);
    expect((name?.x ?? 0) * width).toBeCloseTo(110);
    expect((name?.width ?? 0) * width).toBeCloseTo(nameWidth);
    const icon = look?.places.get('p-icon');
    expect([(icon?.x ?? 0) * width, (icon?.width ?? 0) * width, (icon?.height ?? 0) * COMPACT_HEIGHT]).toEqual([16, 78, 78].map((value) => expect.closeTo(value)));
    expect(look?.hidden).toEqual(['p-note']);
  });

  it('starts the name at 16 without an icon, and is null without a text child', () => {
    const named = panel('p', [textChild('p-name', 'Genetics')]);
    const look = compactSize(named[0] as Element, named);
    expect((look?.places.get('p-name')?.x ?? 0) * (look?.size.width ?? 0)).toBeCloseTo(16);
    const icons = panel('q', [iconChild('q-icon')]);
    expect(compactSize(icons[0] as Element, icons)).toBeNull();
  });

  it('is null when the first text is written in two lines (review of P5, nit 4)', () => {
    const two = panel('r', [iconChild('r-icon'), textChild('r-name', 'Team leads who present every week')]).map((element) =>
      element.id === 'r-name' && element.content.kind === 'text' ? { ...element, content: { ...element.content, lines: 2 as const } } : element,
    );
    expect(compactSize(two[0] as Element, two)).toBeNull();
  });
});

describe('the compact look in a picture (F7)', () => {
  it('takes it for a panel that moves from main into an aside, keeps it while the aside is kept, and drops it back in main', () => {
    const { faults, states } = expanded([
      mainOnly('p1', ['cells', 'genes']),
      asideMain('p2', { aside: { ids: ['cells'] }, main: { ids: ['genes'] } }),
      asideMain('p3', { main: { ids: ['genes'] } }),
      mainOnly('p4', ['cells', 'genes']),
    ]);
    expect(faults).toEqual([]);
    expect(states('p1').cells?.height).toBeGreaterThan(200);
    for (const picture of ['p2', 'p3']) {
      expect(states(picture).cells?.height, picture).toBeCloseTo(COMPACT_HEIGHT);
      expect(states(picture)['cells--note']?.opacity, picture).toBe(0);
      expect(states(picture)['cells--name']?.height, picture).toBeCloseTo(66 / COMPACT_HEIGHT);
    }
    expect(states('p4').cells?.height).toBeCloseTo(states('p1').cells?.height ?? 0);
    expect(states('p4')['cells--note']?.opacity).toBe(1);
  });

  it('does not take it for a panel first placed in an aside', () => {
    const { faults, states } = expanded([asideMain('p1', { aside: { ids: ['cells'] }, main: { ids: ['genes'] } }), asideMain('p2', { main: { ids: ['ecology'] } })]);
    expect(faults).toEqual([]);
    for (const picture of ['p1', 'p2']) {
      const box = states(picture).cells;
      expect((box?.width ?? 0) / (box?.height ?? 1), picture).toBeCloseTo(400 / 300);
      expect(states(picture)['cells--note']?.opacity, picture).toBe(1);
    }
  });

  it('leaves an icon element in a nav its shape', () => {
    const { faults, states } = expanded([mainOnly('p1', ['mark', 'genes']), { id: 'p2', areas: { template: 'nav-main' }, contents: { nav: { ids: ['mark'] }, main: { ids: ['genes'] } } }]);
    expect(faults).toEqual([]);
    expect(states('p2').mark?.width).toBeCloseTo(states('p2').mark?.height ?? 0);
  });

  it('keeps 110 for a compact panel in a footer auto row, not one line', () => {
    const { faults, states } = expanded([
      mainOnly('p1', ['cells', 'genes']),
      { id: 'p2', areas: { template: 'header-main-footer' }, contents: { header: { ids: ['title'] }, main: { ids: ['genes'] } }, pin: { ids: ['cells'] } },
    ]);
    expect(faults).toEqual([]);
    expect(states('p2').cells?.height).toBeCloseTo(COMPACT_HEIGHT);
  });

  it('gives a compact name that passes the design checks (56 high, per letter)', () => {
    const written = scene([mainOnly('p1', ['cells', 'genes']), asideMain('p2', { aside: { ids: ['cells', 'ecology'] }, main: { ids: ['genes'] } })]);
    const { project, faults } = assembleFreeScene(written, segments, 'compact');
    expect(faults.filter((fault) => fault.includes('cells--name') || fault.includes('ecology--name'))).toEqual([]);
    if (!project) throw new Error('no project');
    expect(designFaults(project).filter((fault) => fault.includes('cells--name'))).toEqual([]);
    const name = project.story.snapshots.find((snapshot) => snapshot.id === 'p2')?.states['cells--name'];
    expect(name).toBeDefined();
  });

  it('exempts compact panels from the shape check and checks their icons at 64 (P5.4b)', () => {
    const written = scene([mainOnly('p1', ['cells', 'genes']), asideMain('p2', { aside: { ids: ['cells', 'ecology'] }, main: { ids: ['genes'] } }), mainOnly('p3', ['cells', 'genes'])]);
    const { project, faults } = assembleFreeScene(written, segments, 'compact');
    const { compact = {} } = expandFreeScene(written);
    expect(compact.p2).toEqual(['cells']); // ecology is first placed in the aside: its own look
    expect(compact.p1).toBeUndefined();
    expect(faults.filter((fault) => fault.includes('"cells'))).toEqual([]);
    if (!project) throw new Error('no project');
    // Without the compact panels, going compact and back reads as a change of shape, and the 78 icon as too small.
    const unaware = designFaults(project).join('\n');
    expect(unaware).toContain('the card "cells" changes its shape');
    expect(unaware).toContain('panels or cards too small for their icons: "cells" (78)');
    expect(designFaults(project, compactPanels(compact)).filter((fault) => fault.includes('"cells'))).toEqual([]);
    expect(DESIGN_LIMITS.compactIcon).toBe(64);
    // Seen from twice as far, the compact icon is 39 across: below its own limit.
    const far = { x: 0, y: 0, width: 3840, height: 2160 };
    const zoomed = { ...project, story: { ...project.story, snapshots: project.story.snapshots.map((snapshot) => (snapshot.id === 'p2' ? { ...snapshot, camera: far } : snapshot)) } };
    expect(designFaults(zoomed, compactPanels(compact)).join('\n')).toContain('panels drawn small too small for their icons: "cells" (39)');
  });
});
