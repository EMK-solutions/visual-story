import { describe, expect, it } from 'vitest';
import { assembleFreeProject, freeSegments } from '../free/assemble';
import { designFaults } from '../free/design-faults';
import type { Project } from '../types';

const camera = { x: 0, y: 0, width: 1920, height: 1080 };
type States = Record<string, { x: number; y: number; width: number; height: number; opacity: number }>;

function story(elements: unknown[], pictures: Array<{ states: States; camera?: typeof camera }>): Project {
  const segments = freeSegments(pictures.map((_, index) => `Line number ${index + 1}.`).join('\n'));
  const answer = {
    elements,
    snapshots: pictures.map((picture, index) => ({ id: `p${index + 1}`, title: `P${index + 1}`, kind: 'key', camera: picture.camera ?? camera, states: picture.states })),
    scenes: [{ id: 'main', title: 'Main', beats: pictures.map((_, index) => ({ id: `b${index + 1}`, snapshotId: `p${index + 1}`, speechSegmentId: `s${index + 1}` })) }],
    transitions: pictures.slice(1).map((_, index) => ({ id: `t${index + 1}`, fromSnapshotId: `p${index + 1}`, toSnapshotId: `p${index + 2}`, durationSeconds: 1 })),
  };
  const result = assembleFreeProject(answer, segments, 'design-test');
  if (!result.ok) throw new Error(result.faults.join('; '));
  return result.project;
}

const text = (id: string, words: string) => ({ id, content: { kind: 'text', text: words, style: 'title' } });
const card = { id: 'card', content: { kind: 'stat', value: 9, label: 'days' } };
const box = (x: number, y: number, width: number, height: number) => ({ x, y, width, height, opacity: 1 });

describe('designFaults', () => {
  it('finds nothing in a full, readable picture', () => {
    expect(designFaults(story([text('title', 'Nine days'), card], [{ states: { title: box(160, 100, 1600, 160), card: box(560, 340, 800, 600) } }]))).toEqual([]);
  });

  it('names text that is too small as seen, the camera included', () => {
    const far = { x: 0, y: 0, width: 3840, height: 2160 };
    const faults = designFaults(story([text('title', 'Nine days'), card], [{ camera: far, states: { title: box(0, 0, 3000, 140), card: box(0, 300, 3600, 1800) } }]));
    expect(faults).toEqual([expect.stringContaining('text too small to read: "title" (70)')]);
  });

  it('lets many small icons of one kind stand as units', () => {
    const units = Array.from({ length: 8 }, (_, index) => ({ id: `unit-${index + 1}`, content: { kind: 'icon', icon: 'lucide:box' } }));
    const states = Object.fromEntries(units.map((unit, index) => [unit.id, box(100 + index * 220, 400, 60, 60)]));
    const faults = designFaults(story([...units, text('title', 'Eight boxes')], [{ states: { ...states, title: box(160, 100, 1600, 160) } }]));
    expect(faults.join(' ')).not.toContain('icons too small');
  });

  it('names a one-line text that its box would cut off, and not one that fits', () => {
    const caption = (id: string, words: string) => ({ id, content: { kind: 'text', text: words, style: 'caption' } });
    const states = { title: box(160, 100, 1600, 160), card: box(560, 300, 800, 500), narrow: box(160, 860, 280, 96), wide: box(900, 860, 700, 96) };
    const faults = designFaults(story([text('title', 'Nine days'), card, caption('narrow', 'Manager call'), caption('wide', 'Manager call')], [{ states }])).join(' ');
    expect(faults).toContain('text cut off with "…": "narrow"');
    expect(faults).not.toContain('"wide"');
  });

  it("measures a label letter by letter at the player's font size, with no slack", () => {
    const states = { title: box(160, 100, 1600, 160), card: box(560, 300, 800, 500), long: box(160, 860, 370, 88), short: box(900, 860, 370, 88) };
    const faults = designFaults(story([text('title', 'Nine days'), card, text('long', 'Weekend cleanup'), text('short', 'Food drive')], [{ states }])).join(' ');
    expect(faults).toContain('text cut off with "…": "long"');
    expect(faults).not.toContain('"short"');
  });

  it('names a label in a panel below 56 high as seen, and lets one 60 high stand', () => {
    const panel = { id: 'tile', content: { kind: 'group' } };
    const label = (id: string) => ({ id, parentId: 'tile', content: { kind: 'text', text: 'Rota', style: 'title' } });
    const tile = box(560, 300, 800, 600);
    const states = { title: box(160, 100, 1600, 160), tile, low: { ...box(0.05, 0.1, 0.4, 50 / 600), opacity: 1 }, high: { ...box(0.55, 0.1, 0.4, 60 / 600), opacity: 1 } };
    const faults = designFaults(story([text('title', 'Nine days'), panel, label('low'), label('high')], [{ states }]));
    expect(faults).toEqual(['Picture "P1": labels in panels too small to read: "low" (50). A text in a panel must be at least 56 high as seen. A panel\'s "width" and "height" are its units, not its size on screen: give it a larger cell (a larger area, fewer panels beside it, a closer camera), or give the text a taller box in the panel\'s units.']);
  });

  it('names a large empty band and a picture that is mostly empty', () => {
    const faults = designFaults(story([text('title', 'Alone')], [{ states: { title: box(760, 100, 400, 120) } }]));
    expect(faults.some((fault) => fault.includes('covers only'))).toBe(true);
    expect(faults.some((fault) => fault.includes('bottom'))).toBe(true);
  });

  it('names a card that changes its shape between neighbouring pictures', () => {
    const faults = designFaults(story([text('title', 'Nine days'), card], [
      { states: { title: box(160, 100, 1600, 160), card: box(560, 340, 800, 600) } },
      { states: { title: box(160, 100, 1600, 160), card: box(160, 340, 1600, 600) } },
    ]));
    expect(faults).toEqual([expect.stringContaining('the card "card" changes its shape')]);
  });

  it('has no count of words: a picture may show as many as it needs', () => {
    const page = text('page', 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty');
    expect(designFaults(story([page], [{ states: { page: box(60, 300, 1800, 480) } }])).join(' ')).not.toContain('at once');
  });

  it('names words in a drawing that are too small as seen', () => {
    const drawing = { id: 'scene', content: { kind: 'drawing', width: 1000, height: 500, parts: [{ tag: 'text', attrs: { x: 10, y: 400, fontSize: 40 }, text: 'Dock' }] } };
    const faults = designFaults(story([drawing], [{ states: { scene: box(160, 140, 800, 400) } }]));
    expect(faults.join(' ')).toContain('"scene: its words"');
  });
});

describe('designFaults: footer text (D13)', () => {
  const FOOTER = { x: 80, y: 900, width: 1760, height: 100 };
  const MAIN = { x: 80, y: 80, width: 1760, height: 780 };
  const note = { id: 'note', content: { kind: 'text', text: 'Source: survey 2026' } };

  /** One picture whose stored areas put `note` in the given leaf and the title and card in the other. */
  function withAreas(noteIn: 'footer' | 'main', height: number): Project {
    const project = story([text('title', 'Nine days'), card, note], [{ states: { title: box(160, 100, 1600, 160), card: box(560, 300, 800, 560), note: box(160, 920, 1200, height) } }]);
    const leaves = [
      { name: 'main', role: 'main' as const, level: 1 as const, box: MAIN, ids: noteIn === 'main' ? ['title', 'card', 'note'] : ['title', 'card'] },
      { name: 'footer', role: 'footer' as const, level: 1 as const, box: FOOTER, ids: noteIn === 'footer' ? ['note'] : [] },
    ];
    const snapshots = project.story.snapshots.map((snapshot) => ({ ...snapshot, areas: leaves }));
    return { ...project, story: { ...project.story, snapshots } };
  }

  it('lets a text 60 high stand in a footer', () => {
    expect(designFaults(withAreas('footer', 60))).toEqual([]);
  });

  it('names a footer text below 56 in its own line', () => {
    expect(designFaults(withAreas('footer', 50))).toEqual(['Picture "P1": footer text too small to read: "note" (50). A text box in a footer must be at least 56 high as seen.']);
  });

  it('keeps the usual message for a text 60 high in main', () => {
    expect(designFaults(withAreas('main', 60))).toEqual([expect.stringContaining('Picture "P1": text too small to read: "note" (60). A text box must be at least 80 high')]);
  });
});

describe('a body is not judged by its box height (TM P6.2b)', () => {
  const FOOTER = { x: 80, y: 900, width: 1760, height: 100 };
  const MAIN = { x: 80, y: 80, width: 1760, height: 780 };
  const weekly = (style: 'body' | 'title') => ({ id: 'weekly', content: { kind: 'text', text: 'Weekly numbers', style, align: 'left' } });
  const states = (y: number) => ({ title: box(160, 100, 1600, 160), card: box(560, 300, 800, 500), weekly: box(160, y, 560, 40.5) });

  it('lets a one-line body box of 40.5 stand', () => {
    const faults = designFaults(story([text('title', 'Nine days'), card, weekly('body')], [{ states: states(860) }])).join(' ');
    expect(faults).not.toContain('text too small to read');
  });

  it('still names a title in such a box', () => {
    const faults = designFaults(story([text('title', 'Nine days'), card, weekly('title')], [{ states: states(860) }])).join(' ');
    expect(faults).toContain('text too small to read: "weekly" (41)');
  });

  it('lets a one-line body box stand in a footer', () => {
    const project = story([text('title', 'Nine days'), card, weekly('body')], [{ states: states(930) }]);
    const leaves = [
      { name: 'main', role: 'main' as const, level: 1 as const, box: MAIN, ids: ['title', 'card'] },
      { name: 'footer', role: 'footer' as const, level: 1 as const, box: FOOTER, ids: ['weekly'] },
    ];
    const snapshots = project.story.snapshots.map((snapshot) => ({ ...snapshot, areas: leaves }));
    expect(designFaults({ ...project, story: { ...project.story, snapshots } }).join(' ')).not.toContain('too small to read');
  });
});

describe('a text with a line height is judged on its letters (TT P2.3)', () => {
  const twoLine = (lineHeight?: string) => ({ id: 'title', content: { kind: 'text', text: 'Nine days of hiring', style: 'title', lines: 2, ...(lineHeight ? { lineHeight } : {}) } });
  const faultsOf = (lineHeight?: string): string[] =>
    designFaults(story([twoLine(lineHeight), card], [{ states: { title: box(160, 100, 1600, 120), card: box(560, 340, 800, 600) } }]));

  it('has no fault with no keyword or none, and one naming the readable height with loose', () => {
    expect(faultsOf()).toEqual([]);
    expect(faultsOf('none')).toEqual([]);
    const loose = faultsOf('loose');
    expect(loose).toHaveLength(1);
    expect(loose[0]).toContain('text too small to read: "title" (69)');
  });
});
