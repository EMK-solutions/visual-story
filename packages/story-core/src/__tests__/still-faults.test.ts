import { describe, expect, it } from 'vitest';
import decomposeDemo from '../../../../apps/story/scripts/uc-struct-006.script.json';
import { compileScript, parseScript } from '../verbs/script';
import { bodyCutFaults, cameraShapeFaults, stillFaults, textOverlapFaults, twoLineFaults } from '../free/still-faults';
import { perCharMeasurer } from './measurer-helpers';
import { wrappedBodyLines } from '../text-lines';
import { DEMO_FRAME, SCHEMA_VERSION, type Camera, type Element, type ElementState, type Project, type Snapshot } from '../types';

/** One still with the given camera. */
function withCamera(camera?: Camera): Project {
  return {
    schemaVersion: SCHEMA_VERSION,
    frame: DEMO_FRAME,
    speech: { segments: [{ id: 's1', text: 'One.', durationSeconds: 2 }] },
    story: {
      id: 'story',
      elements: [{ id: 'a', content: { kind: 'icon', icon: 'lucide:box' } }],
      snapshots: [{ id: 'p1', title: 'One', states: { a: { x: 100, y: 100, width: 200, height: 200, opacity: 1 } }, ...(camera ? { camera } : {}) }],
      sceneIds: ['sc'],
      scenes: { sc: { id: 'sc', beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }] } },
      transitions: [],
    },
  };
}

describe('cameraShapeFaults (review of P5, nit 1)', () => {
  it('accepts a camera of the frame\'s shape, within a unit, and a still without a camera', () => {
    expect(cameraShapeFaults(withCamera())).toEqual([]);
    expect(cameraShapeFaults(withCamera({ x: 0, y: 0, width: 960, height: 540 }))).toEqual([]);
    expect(cameraShapeFaults(withCamera({ x: 0, y: 0, width: 1000, height: 563 }))).toEqual([]);
  });

  it('faults a camera of another shape', () => {
    expect(cameraShapeFaults(withCamera({ x: 800, y: 300, width: 960, height: 720 }))).toEqual([
      'Picture "One": a camera keeps the frame\'s shape (height = width × 9/16); this one is 960 × 720.',
    ]);
  });
});

const box = (x: number, y: number, width: number, height: number): ElementState => ({ x, y, width, height, opacity: 1 });
const text = (id: string, words: string, parentId?: string): Element => ({ id, content: { kind: 'text', text: words, style: 'body', align: 'left' }, ...(parentId ? { parentId } : {}) });

/** One story of the given elements and stills. */
function stills(elements: Element[], snapshots: Snapshot[]): Project {
  const base = withCamera();
  const beats = snapshots.map((snapshot, index) => ({ id: `b${index}`, snapshotId: snapshot.id, speechSegmentId: 's1' }));
  return { ...base, story: { ...base.story, elements, snapshots, scenes: { sc: { id: 'sc', beats } } } };
}

describe('textOverlapFaults (review of P5, V1)', () => {
  it('faults a text that covers another text or an icon by more than a fifth of the smaller box', () => {
    const elements = [text('door', 'Door'), text('hall', 'Hall'), { id: 'cable', content: { kind: 'icon', icon: 'lucide:cable' } } as Element];
    const project = stills(elements, [{ id: 'p1', title: 'The hall', states: { door: box(100, 100, 240, 110), hall: box(150, 120, 240, 110), cable: box(800, 100, 150, 150) } }]);
    expect(textOverlapFaults(project)).toEqual(['Picture "The hall": texts overlap: "door" and "hall".']);
  });

  it('accepts a small overlap, an icon on an icon and an element not seen', () => {
    const elements = [text('a', 'A'), text('b', 'B'), { id: 'i', content: { kind: 'icon', icon: 'lucide:box' } } as Element, { id: 'j', content: { kind: 'icon', icon: 'lucide:box' } } as Element];
    const project = stills(elements, [{ id: 'p1', title: 'One', states: { a: box(0, 0, 200, 100), b: box(180, 0, 200, 100), i: box(500, 500, 100, 100), j: box(520, 500, 100, 100) } }, { id: 'p2', title: 'Two', states: { a: box(0, 0, 200, 100), b: { ...box(0, 0, 200, 100), opacity: 0 } } }]);
    expect(textOverlapFaults(project)).toEqual([]);
  });

  it('accepts two parts of one panel and a part on its parent', () => {
    const panel: Element = { id: 'panel', content: { kind: 'text', text: 'Panel', style: 'body', align: 'left' } };
    const project = stills([panel, text('name', 'Name', 'panel'), text('words', 'Words', 'panel')], [{ id: 'p1', title: 'One', states: { panel: box(0, 0, 400, 300), name: box(20, 20, 300, 100), words: box(40, 40, 300, 100) } }]);
    expect(textOverlapFaults(project)).toEqual([]);
  });

  it('counts a lane\'s title as a text in the lane\'s top left corner, also in an interim still', () => {
    const lane: Element = { id: 'hall', content: { kind: 'lane', title: 'Ground floor' } };
    const project = stills([lane, text('door', 'Door')], [{ id: 'p1', title: 'Step', kind: 'interim', states: { hall: box(100, 700, 1800, 500), door: box(140, 740, 240, 110) } }]);
    expect(textOverlapFaults(project)).toEqual(['Picture "Step": texts overlap: "hall" and "door".']);
    expect(stillFaults(project)).toEqual(['Picture "Step": texts overlap: "hall" and "door".']);
  });
});

describe('overflow faults (TM P6.3)', () => {
  const m = perCharMeasurer(0.5);
  /** Sixty characters: 900 wide on one line at 30 px and 0.5 em, so two lines at 560. */
  const LONG = 'Revenue grew in every region we serve, quarter after quarter';
  /** 84 characters: a two-line title 1080 wide needs a third line at a box 180 high, not at 135. */
  const T2 = 'The change, the date, and what the team does next for every customer in every region';
  const body = (id: string, words: string): Element => ({ id, content: { kind: 'text', text: words, style: 'body', align: 'left' } });
  const twoLine = (id: string, words: string): Element => ({ id, content: { kind: 'text', text: words, style: 'title', lines: 2 } });
  const hidden = (x: number, y: number, width: number, height: number): ElementState => ({ ...box(x, y, width, height), opacity: 0 });
  const bodyFault = (picture: string, fits: number, lines: number, id: string): string =>
    `Picture "${picture}": body text longer than its box, ${fits} of its ${lines} lines fit: "${id}". Give its box more height or width (a body keeps its letter size), or say it in fewer words.`;

  it('faults a body whose lines are more than its box holds', () => {
    expect(bodyCutFaults(stills([body('b', LONG)], [{ id: 'p1', title: 'One', states: { b: box(0, 0, 560, 81) } }]), m)).toEqual([]);
    expect(bodyCutFaults(stills([body('b', LONG)], [{ id: 'p1', title: 'One', states: { b: box(0, 0, 560, 50) } }]), m)).toEqual([bodyFault('One', 1, 2, 'b')]);
    expect(bodyCutFaults(stills([body('b', 'Weekly numbers')], [{ id: 'p1', title: 'One', states: { b: box(0, 0, 560, 30) } }]), m)).toEqual([
      'Picture "One": body text longer than its box, 0 of its 1 lines fit: "b". Give its box more height or width (a body keeps its letter size), or say it in fewer words.',
    ]);
  });

  it('judges a body at its resting box, once', () => {
    const resting = stills([body('b', LONG)], [
      { id: 'p1', title: 'One', states: { b: hidden(0, 0, 560, 50) } },
      { id: 'p2', title: 'Two', states: { b: box(0, 0, 560, 81) } },
    ]);
    expect(bodyCutFaults(resting, m)).toEqual([]);
    const everywhere = stills([body('b', LONG)], ['One', 'Two', 'Three'].map((title, index) => ({ id: `p${index}`, title, states: { b: box(0, 0, 560, 50) } })));
    expect(bodyCutFaults(everywhere, m)).toEqual([bodyFault('One', 1, 2, 'b')]);
  });

  it('measures a body in a group at its world box', () => {
    const group: Element = { id: 'g', content: { kind: 'group' } };
    const child: Element = { ...body('b', LONG), parentId: 'g' };
    const project = stills([group, child], [{ id: 'p1', title: 'One', states: { g: box(0, 0, 1000, 200), b: box(0, 0, 0.56, 0.25) } }]);
    expect(bodyCutFaults(project, m)).toEqual([bodyFault('One', 1, 2, 'b')]);
  });

  it('faults a two-line text that needs a third line, in every still, once per still', () => {
    const cut = (picture: string, ids: string): string => `Picture "${picture}": text cut off after two lines: ${ids}. Make its box wider, lower its box, or say it in fewer words.`;
    const one = stills([twoLine('q', T2)], [
      { id: 'p1', title: 'One', states: { q: box(0, 0, 1080, 180) } },
      { id: 'p2', title: 'Two', kind: 'interim', states: { q: box(0, 0, 1080, 135) } },
    ]);
    expect(twoLineFaults(one, m)).toEqual([cut('One', '"q"')]);
    const two = stills([twoLine('q', T2), twoLine('r', T2), twoLine('s', T2)], [
      { id: 'p1', title: 'One', states: { r: box(0, 400, 1080, 180), q: box(0, 0, 1080, 180), s: hidden(0, 800, 1080, 180) } },
    ]);
    expect(twoLineFaults(two, m)).toEqual([cut('One', '"q", "r"')]);
  });

  it('lists the faults of every still in order: camera, overlap, two lines, body', () => {
    const elements = [text('door', 'Door'), text('hall', 'Hall'), twoLine('q', T2), body('b', LONG)];
    const states = { door: box(100, 100, 240, 110), hall: box(150, 120, 240, 110), q: box(0, 400, 1080, 180), b: box(0, 700, 560, 50) };
    const project = stills(elements, [{ id: 'p1', title: 'One', states, camera: { x: 0, y: 0, width: 960, height: 720 } }]);
    expect(stillFaults(project, m)).toEqual([
      'Picture "One": a camera keeps the frame\'s shape (height = width × 9/16); this one is 960 × 720.',
      'Picture "One": texts overlap: "door" and "hall".',
      'Picture "One": text cut off after two lines: "q". Make its box wider, lower its box, or say it in fewer words.',
      bodyFault('One', 1, 2, 'b'),
    ]);
  });

  it('faults a cut body with the estimate too', () => {
    expect(bodyCutFaults(stills([body('b', LONG)], [{ id: 'p1', title: 'One', states: { b: box(0, 0, 560, 50) } }]))).toEqual([bodyFault('One', 1, 2, 'b')]);
  });
});

describe('a body box counts the lines whose letters it holds (TM P6.fix, B1)', () => {
  const demo = compileScript(parseScript(decomposeDemo));

  it('holds three lines in the decompose demo\'s 272 × 120 card bodies: only the four-line one is cut, after its third line', () => {
    const bodies = demo.story.elements.filter((element) => element.content.kind === 'text' && element.content.style === 'body').map((element) => element.id);
    expect(bodies).toEqual(['residency-body', 'translations-body', 'payments-body']);
    // Before P6.fix every body got "2 of its 3 lines fit" (or "2 of its 4"). "Customer data must stay in EU regions from day
    // one." needs 4 lines at 272 in Inter too ("Customer data" / "must stay in EU" / "regions from day" / "one."), so it stays cut.
    const fault = 'Picture "Data residency": body text longer than its box, 3 of its 4 lines fit: "residency-body". Give its box more height or width (a body keeps its letter size), or say it in fewer words.';
    expect(bodyCutFaults(demo)).toEqual([fault]);
    expect(bodyCutFaults(demo, perCharMeasurer(0.507))).toEqual([fault]);
  });
});

describe('a line height moves the cut checks (TT P2.3)', () => {
  const WORDS = 'Usually within a week of the first call';
  const titleOf = (lineHeight?: 'none'): Element => ({ id: 't', content: { kind: 'text', text: WORDS, style: 'title', lines: 2, ...(lineHeight ? { lineHeight } : {}) } });
  const bodyOf = (words: string, lineHeight?: 'relaxed'): Element => ({ id: 'b', content: { kind: 'text', text: words, style: 'body', align: 'left', ...(lineHeight ? { lineHeight } : {}) } });

  it('cuts a two-line title after two lines only with a smaller line height', () => {
    let width = 100;
    while (twoLineFaults(stills([titleOf()], [{ id: 'p1', title: 'One', states: { t: box(0, 0, width, 120) } }])).length > 0) width += 1;
    const at = (element: Element) => twoLineFaults(stills([element], [{ id: 'p1', title: 'One', states: { t: box(0, 0, width, 120) } }]));
    expect(at(titleOf())).toEqual([]);
    expect(at(titleOf('none'))).toHaveLength(1);
    expect(at(titleOf('none'))[0]).toContain('text cut off after two lines: "t"');
  });

  it('counts a body\'s lines by its line height', () => {
    const m = perCharMeasurer(0.5);
    const measuring = { measurer: m, font: 'inter' as const };
    let words = 'word';
    while (wrappedBodyLines(measuring, words, 560) < 6) words += ' word';
    expect(wrappedBodyLines(measuring, words, 560)).toBe(6);
    const at = (element: Element) => bodyCutFaults(stills([element], [{ id: 'p1', title: 'One', states: { b: box(0, 0, 560, 243) } }]), m);
    expect(at(bodyOf(words))).toEqual([]);
    expect(at(bodyOf(words, 'relaxed'))[0]).toContain('5 of its 6 lines fit');
  });
});
