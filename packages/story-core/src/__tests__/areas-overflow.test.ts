import { describe, expect, it } from 'vitest';
import { loneTextBox } from '../areas/leaf-fit';
import { contentNeeds } from '../areas/needs';
import { SHRINK_FLOOR, SHRINK_STEP, labelShare, leastShare, minTextHeight, shrunkLabels } from '../areas/overflow';
import { DESIGN_LIMITS } from '../free/design-faults';
import { assembleFreeStory } from '../free/story';
import { ESTIMATE_MEASURING, type Measuring } from '../measure';
import { labelFits } from '../text-lines';
import { holdStart, stateAt } from '../timeline';
import type { Element, ElementState } from '../types';
import { perCharMeasurer } from './measurer-helpers';

const real: Measuring = { measurer: perCharMeasurer(0.507), font: 'inter' };
const WAYS: ReadonlyArray<[string, Measuring]> = [
  ['the estimate', ESTIMATE_MEASURING],
  ['a per-character measurer', real],
];

/** D10's texts: a 73-letter title that shrinks and stays whole, a 98-letter one that reaches the floor. */
const FITS = 'Everything the regional teams delivered this quarter, and what comes next';
const CUT = 'Everything the regional teams delivered this quarter, and what each of them plans for the next one';
/** 84 characters on two lines: a third line until its box is 0.75 of 180 high at 1080 wide. */
const T2 = 'The change, the date, and what the team does next for every customer in every region';
const SOUTH = 'Regional team leads';
const EAST = 'Team leads in every region we serve today';

const title = (id: string, words: string, lines?: 2): Element => ({ id, content: { kind: 'text', text: words, style: 'title', align: 'center', ...(lines ? { lines } : {}) } });

describe('floors and steps (TM P6.4)', () => {
  it('shrinks a panel label to the share of the small text height', () => {
    expect(SHRINK_FLOOR).toBe(DESIGN_LIMITS.smallTextHeight / DESIGN_LIMITS.textHeight);
    expect(SHRINK_STEP).toBe(0.05);
  });

  it('keeps a lone text at least as high as its role allows', () => {
    expect(minTextHeight('header')).toBe(80);
    expect(minTextHeight('main')).toBe(80);
    expect(minTextHeight('footer')).toBe(56);
  });
});

describe('labelShare (TM P6.4)', () => {
  const BOX = { width: 440, height: 90 };

  it.each(WAYS)('keeps a label that fits, and every non-label, whole with %s', (_name, measuring) => {
    expect(labelShare(title('n', 'Audience'), BOX, measuring)).toBe(1);
    expect(labelShare({ id: 'b', content: { kind: 'text', text: EAST, style: 'body', align: 'left' } }, BOX, measuring)).toBe(1);
    expect(labelShare({ id: 'i', content: { kind: 'icon', icon: 'lucide:box' } }, BOX, measuring)).toBe(1);
  });

  it('shrinks in steps of 5% until the words fit', () => {
    expect(labelShare(title('n', SOUTH), BOX, ESTIMATE_MEASURING)).toBe(0.9);
    expect(labelShare(title('n', SOUTH), BOX, real)).toBe(0.95);
  });

  it.each(WAYS)('stops at 70%% with %s', (_name, measuring) => {
    expect(labelShare(title('n', EAST), BOX, measuring)).toBe(0.7);
  });

  it.each(WAYS)('shrinks a two-line label until two lines hold it with %s', (_name, measuring) => {
    expect(labelShare(title('q', T2, 2), { width: 1080, height: 180 }, measuring)).toBe(0.75);
  });
});

describe('shrunkLabels (TM P6.4)', () => {
  const panel: Element = { id: 'p', content: { kind: 'group' } };
  const child: Element = { ...title('n', SOUTH), parentId: 'p' };
  const place: ElementState = { x: 20 / 480, y: 55 / 200, width: 440 / 480, height: 90 / 200, opacity: 1 };
  const statesAt = (width: number, height: number): Record<string, ElementState> => ({ p: { x: 100, y: 100, width, height, opacity: 1 }, n: place });

  it('lowers a label that does not fit about its middle, in fractions of its panel', () => {
    const shrunk = shrunkLabels(statesAt(480, 200), [panel, child], new Set(['n']), ESTIMATE_MEASURING).n;
    expect(shrunk?.height).toBeCloseTo(0.9 * (90 / 200), 12);
    expect(shrunk?.y).toBeCloseTo(55 / 200 + (90 / 200) * 0.05, 12);
    expect(shrunk?.width).toBe(place.width);
  });

  it('gives the same fractions to a panel twice as large', () => {
    const shrunk = shrunkLabels(statesAt(960, 400), [panel, child], new Set(['n']), ESTIMATE_MEASURING).n;
    expect(shrunk?.height).toBeCloseTo(0.9 * (90 / 200), 12);
  });

  it('leaves an id it was not given', () => {
    expect(shrunkLabels(statesAt(480, 200), [panel, child], new Set(), ESTIMATE_MEASURING).n).toEqual(place);
  });
});

describe('a text alone in a leaf keeps its floor (TM P6.4)', () => {
  const HEADER = { x: 80, y: 80, width: 1760, height: 300 };
  const heightIn = (words: string, area: typeof HEADER, role: 'header' | 'footer', unit: number, measuring: Measuring): number =>
    loneTextBox(title('t', words), area, role, unit, 1, false, measuring)?.height ?? NaN;

  it.each(WAYS)('shrinks a long title as before while it stays above the floor, with %s', (_name, measuring) => {
    // As before TM P6.4: 81.26 (estimate), 89.6 (per character).
    const height = heightIn(FITS, HEADER, 'header', 1, measuring);
    expect(height).toBeGreaterThan(80);
    expect(height).toBeLessThan(110);
  });

  it.each(WAYS)('keeps a longer title at the floor, with %s', (_name, measuring) => {
    // Before TM P6.4: 60.82 (estimate), 67.1 (per character).
    expect(heightIn(CUT, HEADER, 'header', 1, measuring)).toBe(80);
    // Before: 34.56 (estimate), in a footer 1000 wide.
    expect(heightIn(CUT, { x: 0, y: 0, width: 1000, height: 300 }, 'footer', 1, measuring)).toBe(56);
    // Before: 30.41 (estimate), in a header 880 wide at unit 0.5.
    expect(heightIn(CUT, { x: 0, y: 0, width: 880, height: 300 }, 'header', 0.5, measuring)).toBe(40);
  });

  it('gives a body its wrapped height, not the floor', () => {
    const weekly: Element = { id: 'b', content: { kind: 'text', text: 'Weekly numbers', style: 'body', align: 'left' } };
    expect(loneTextBox(weekly, { x: 0, y: 0, width: 1000, height: 300 }, 'footer', 1)?.height).toBe(40.5);
  });

  it('needs the floor in an auto row', () => {
    const need = contentNeeds({ contents: { header: { ids: ['t'] } }, roles: new Map([['header', 'header']]), elements: [title('t', CUT)], sizes: new Map(), unit: 1 });
    // Before TM P6.4: 60.80.
    expect(need('header', 'height', 1760)).toBeGreaterThanOrEqual(80);
  });
});

const TEAM = {
  tone: 'primary',
  content: { kind: 'panel', type: 'card', width: 480, height: 200, paper: 'dark', children: [{ id: 'name', content: { kind: 'text', text: '{{name}}', style: 'title', align: 'center' }, box: { x: 20, y: 55, width: 440, height: 90 } }] },
};
/** `TEAM` whose label fits on its own (`fit: "shrink"`). */
const SHRINKING_TEAM = { ...TEAM, content: { ...TEAM.content, children: TEAM.content.children.map((child) => ({ ...child, content: { ...child.content, fit: 'shrink' } })) } };
const picture = (id: string, kind: 'key' | 'interim', team: string) => ({ id, title: id, kind, states: {}, areas: { template: 'header-main' }, contents: { header: { ids: ['title'] }, main: { ids: [team] } } });

/** One picture (and an interim one) with a header title and a team panel in main. */
function story(words: string, name: string, withInterim = false) {
  const snapshots = [picture('p1', 'key', 'team'), ...(withInterim ? [picture('p2', 'interim', 'team')] : [])];
  const answer = {
    templates: { team: TEAM },
    elements: [title('title', words), { id: 'team', use: 'team', with: { name } }],
    snapshots,
    scenes: [{ id: 'one', title: 'One', beats: snapshots.map((snapshot, index) => ({ id: `b${index}`, snapshotId: snapshot.id, speechSegmentId: 's1' })) }],
    transitions: withInterim ? [{ id: 't1', fromSnapshotId: 'p1', toSnapshotId: 'p2', durationSeconds: 1, ease: 'settle', path: 'straight' }] : [],
  };
  return assembleFreeStory(answer, [{ id: 's1', text: 'The teams.' }], 'story', {});
}

const heightOf = (result: ReturnType<typeof story>, snapshot: string, id: string): number | undefined =>
  result.project?.story.snapshots.find((each) => each.id === snapshot)?.states[id]?.height;

describe('the policy, assembled with the estimate (TM P6.4)', () => {
  it('cuts and faults a header title at its floor and a panel label at 70%', () => {
    const result = story(CUT, EAST);
    expect(result.project).not.toBeNull();
    const faults = result.faults.join('\n');
    expect(faults).toContain('text cut off with "…": "title"');
    expect(faults).toContain('"team--name"');
    expect(faults).not.toMatch(/text too small to read[^\n]*"title"/);
    expect(heightOf(result, 'p1', 'team--name')).toBeCloseTo(0.7 * 0.45, 12);
  });

  it('shrinks a panel label that then fits, with no fault', () => {
    const result = story('Plan', SOUTH);
    expect(result.faults.join('\n')).not.toContain('"team--name"');
    expect(heightOf(result, 'p1', 'team--name')).toBeCloseTo(0.9 * 0.45, 12);
  });

  it('shrinks a label in an interim picture alike', () => {
    const result = story('Plan', SOUTH, true);
    expect(heightOf(result, 'p2', 'team--name')).toBeCloseTo(0.9 * 0.45, 12);
  });
});

/** Three team panels placed by `states`, their label box (90 units) seen at `seen` px, through `camera` if given. */
function teams(words: readonly string[], seen: number, camera?: { x: number; y: number; width: number; height: number }, template: Record<string, unknown> = TEAM) {
  const scale = camera === undefined ? 1 : 1920 / camera.width;
  const world = seen / 90 / scale;
  const states = Object.fromEntries(words.map((_, index) => [`t${index}`, { x: 200 + index * 520 / scale, y: 400, width: 480 * world, height: 200 * world, opacity: 1 }]));
  const answer = {
    title: 'Panels',
    templates: { team: template },
    elements: [title('head', 'Teams'), ...words.map((name, index) => ({ id: `t${index}`, use: 'team', with: { name } }))],
    snapshots: [{ id: 'p1', title: 'One', kind: 'key', states: { head: { x: 80, y: 80, width: 1760 / scale, height: 110 / scale, opacity: 1 }, ...states }, ...(camera ? { camera } : {}) }],
    scenes: [{ id: 'main', title: 'S', beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }] }],
    transitions: [],
  };
  const result = assembleFreeStory(answer, [{ id: 's1', text: 'Teams.' }], 'panels', {});
  const share = (index: number): number => (heightOf(result, 'p1', `t${index}--name`) ?? NaN) / 0.45;
  return { result, share };
}

describe('a panel label never shrinks below readable (TM P6.fix, product owner)', () => {
  const WORDS = ['Regional team leads', 'Regional team leads today', 'Regional team leads in the north'];

  it('keeps at least 70% of its box, and at least 56 as seen', () => {
    expect(leastShare(90, 1)).toBe(SHRINK_FLOOR);
    expect(leastShare(90, 64 / 90)).toBeCloseTo(56 / 64, 12);
    expect(leastShare(90, 56 / 90)).toBe(1);
    expect(leastShare(90, 50 / 90)).toBe(1);
    expect(labelShare(title('n', 'Regional team leads today'), { width: 440, height: 90 }, ESTIMATE_MEASURING, 64 / 90)).toBeCloseTo(56 / 64, 12);
  });

  it.each([
    ['placed by states', undefined],
    ['seen through a camera', { x: 0, y: 0, width: 2700, height: 1518.75 }],
  ])('stops a label seen at 64 at 56, cut with only the cut fault, when %s', (_name, camera) => {
    // TT P3: fit "shrink" keeps each copy on its own.
    const { result, share } = teams(WORDS, 64, camera, SHRINKING_TEAM);
    expect(share(0)).toBeCloseTo(0.9, 12);
    // Before P6.fix: 0.7 (45 seen), with "too small to read" beside the cut fault.
    expect(share(1)).toBeCloseTo(0.875, 12);
    expect(share(2)).toBeCloseTo(0.875, 12);
    const named = (id: string) => result.faults.filter((fault) => fault.includes(`"${id}"`));
    expect(named('t0--name')).toEqual([]);
    expect(named('t1--name')).toHaveLength(1);
    expect(named('t1--name')[0]).toContain('text cut off with "…"');
    expect(named('t2--name')).toHaveLength(1);
    expect(result.faults.join('\n')).not.toContain('too small');
  });

  it('gives the copies of one template the smallest share among them by default (TT P3)', () => {
    const { result, share } = teams(WORDS, 64);
    expect(share(0)).toBeCloseTo(0.875, 12);
    expect(share(1)).toBeCloseTo(0.875, 12);
    expect(share(2)).toBeCloseTo(0.875, 12);
    const named = (id: string) => result.faults.filter((fault) => fault.includes(`"${id}"`));
    expect(named('t0--name')).toEqual([]);
    expect(named('t1--name')).toHaveLength(1);
    expect(named('t1--name')[0]).toContain('text cut off with "…"');
    expect(named('t2--name')).toHaveLength(1);
    expect(result.faults.join('\n')).not.toContain('too small');
  });

  it('does not shrink a label already seen below 56, and keeps its "too small" fault', () => {
    const { result, share } = teams(['Regional team leads'], 50);
    expect(share(0)).toBeCloseTo(1, 12);
    expect(result.faults.join('\n')).toMatch(/labels in panels too small to read: "t0--name" \(50\)/);
  });
});

const WIDE = { x: -390, y: -219.375, width: 2700, height: 1518.75 };
type Camera = typeof WIDE;

/** A heading and one team panel that keeps its shape in every snapshot; each snapshot is `[id, kind, camera?]`. */
function zoomStory(name: string, pictures: ReadonlyArray<readonly [string, 'key' | 'interim', Camera?]>) {
  const states = { head: { x: 80, y: 80, width: 1760, height: 110, opacity: 1 }, t: { x: 700, y: 400, width: 480, height: 200, opacity: 1 } };
  const answer = {
    title: 'Zoom',
    templates: { team: TEAM },
    elements: [title('head', 'Teams'), { id: 't', use: 'team', with: { name } }],
    snapshots: pictures.map(([id, kind, camera]) => ({ id, title: id, kind, states, ...(camera ? { camera } : {}) })),
    scenes: [{ id: 'main', title: 'S', beats: pictures.map(([id], index) => ({ id: `b${index}`, snapshotId: id, speechSegmentId: 's1' })) }],
    transitions: pictures.slice(1).map(([id], index) => ({ id: `x${index}`, fromSnapshotId: pictures[index][0], toSnapshotId: id, durationSeconds: 1, ease: 'settle', path: 'straight' })),
  };
  const result = assembleFreeStory(answer, [{ id: 's1', text: 'Teams.' }], 'zoom', {});
  const share = (snapshot: string): number => (heightOf(result, snapshot, 't--name') ?? NaN) / 0.45;
  return { result, share };
}

describe('key frames decide a panel label\'s size (TM P6.fix2, product owner)', () => {
  const NAME = 'Regional team leads today';

  it('gives an interim snapshot its key\'s share: it fits, with no cut', () => {
    // Before P6.fix2 the interim zoom-out computed its own floor from its camera: 56 / 64 = 0.875, and cut the label.
    const { result, share } = zoomStory(NAME, [['p1', 'key'], ['p2', 'interim', WIDE], ['p3', 'key']]);
    expect(share('p1')).toBeCloseTo(SHRINK_FLOOR, 12);
    expect(share('p2')).toBeCloseTo(SHRINK_FLOOR, 12);
    expect(share('p3')).toBeCloseTo(SHRINK_FLOOR, 12);
    expect(result.faults.join('\n')).not.toContain('"t--name"');
  });

  it('keeps its own share in each key, and the timeline moves the label from one height to the other', () => {
    const { result, share } = zoomStory(NAME, [['p1', 'key'], ['p2', 'key', WIDE]]);
    expect(share('p1')).toBeCloseTo(SHRINK_FLOOR, 12);
    expect(share('p2')).toBeCloseTo(56 / 64, 12);
    const project = result.project;
    if (!project) throw new Error('no project');
    const arrival = holdStart(project, 'p2') ?? NaN;
    const height = (time: number): number => stateAt(project, time).elements.find((each) => each.elementId === 't--name')?.height ?? NaN;
    const [from, mid, to] = [height(0), height(arrival - 0.5), height(arrival)];
    expect(to / from).toBeCloseTo(56 / 64 / SHRINK_FLOOR, 9);
    expect(mid).toBeGreaterThan(from);
    expect(mid).toBeLessThan(to);
  });
});

/** A title too long for any header or footer, at its floor through a camera (TM P6.fix, B2). */
describe('a text at its floor seen through a camera (TM P6.fix)', () => {
  const BIG = `${CUT}, region by region and month by month, with every number we have`;
  const floorStory = (width: number, area: 'header' | 'footer') => {
    const camera = { x: 0, y: 0, width, height: (width * 1080) / 1920 };
    const answer = {
      title: 'Floor',
      elements: [title('big', BIG), { id: 'icon', content: { kind: 'icon', icon: 'lucide:star', shape: 'circle' } }],
      snapshots: [{ id: 'p1', title: 'One', kind: 'key', states: {}, camera, areas: { template: area === 'header' ? 'header-main' : 'header-main-footer' }, contents: { [area]: { ids: ['big'] }, main: { ids: ['icon'] } } }],
      scenes: [{ id: 'main', title: 'Floor', beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }] }],
      transitions: [],
    };
    return assembleFreeStory(answer, [{ id: 's1', text: 'A long title.' }], 'floor', {});
  };

  it.each([
    // Footer 640: seen 55.99999999999999, which the "too small" check must not count as below 56.
    [640, 'footer'],
    [1760, 'header'],
    [1280, 'footer'],
    [1760, 'footer'],
  ] as const)('is cut, not called too small, through a camera %i wide in a %s', (width, area) => {
    const result = floorStory(width, area);
    const seen = (result.project?.story.snapshots[0]?.states.big?.height ?? NaN) * (1920 / width);
    expect(seen).toBeCloseTo(area === 'header' ? 80 : 56, 9);
    const named = result.faults.filter((fault) => fault.includes('"big"'));
    expect(named).toHaveLength(1);
    expect(named[0]).toContain('text cut off with "…"');
  });
});

describe('a line height moves the floor and the steps of a two-line label (TT P2.3)', () => {
  const WORDS = 'Usually within a week of the first call';
  const labelOf = (words: string, lineHeight?: 'none' | 'loose'): Element => ({
    id: 'q',
    content: { kind: 'text', text: words, style: 'title', lines: 2, ...(lineHeight ? { lineHeight } : {}) },
  });
  const widest = (): number => {
    let width = 100;
    while (!labelFits(ESTIMATE_MEASURING, labelOf(WORDS), { width, height: 120 })) width += 1;
    return width;
  };

  it('judges the least share on the letters: 56 of the 69 the letters stand for with loose', () => {
    const never = Array.from({ length: 40 }, () => 'words').join(' ');
    const box = { width: 1000, height: 120 };
    expect(labelShare(labelOf(never), box, ESTIMATE_MEASURING)).toBe(0.7);
    expect(labelShare(labelOf(never, 'loose'), box, ESTIMATE_MEASURING)).toBeCloseTo(56 / 69, 6);
  });

  it('fits with loose what needs a shrink without a keyword, and shrinks more with none', () => {
    const narrow = { width: 0.8 * widest(), height: 120 };
    const plain = labelShare(labelOf(WORDS), narrow, ESTIMATE_MEASURING);
    expect(plain).toBeLessThan(1);
    expect(labelShare(labelOf(WORDS, 'loose'), narrow, ESTIMATE_MEASURING)).toBe(1);
    expect(labelShare(labelOf(WORDS, 'none'), narrow, ESTIMATE_MEASURING)).toBeLessThan(plain);
  });
});
