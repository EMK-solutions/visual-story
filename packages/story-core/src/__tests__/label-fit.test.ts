import { describe, expect, it } from 'vitest';
import { fitGroup, isTextFit, labelFit, labelShare, shrunkLabels } from '../areas/overflow';
import { assembleFreeStory } from '../free/story';
import { ESTIMATE_MEASURING } from '../measure';
import { DEMO_FRAME, SCHEMA_VERSION, type Element, type ElementState, type Project, type TemplateLink, type TextFit } from '../types';
import { validateProject } from '../validate';

type Json = Record<string, unknown>;

const label = (id: string, words: string, more: { fit?: TextFit; template?: TemplateLink; parentId?: string } = {}): Element => {
  const { fit, ...rest } = more;
  return { id, content: { kind: 'text', text: words, style: 'title', align: 'center', ...(fit ? { fit } : {}) }, ...rest };
};

describe('labelFit and fitGroup (TT P3.3)', () => {
  const link: TemplateLink = { id: 'milestone', part: 'label' };

  it('reads the fit a text writes, else same for a copy and shrink for the rest', () => {
    for (const fit of ['shrink', 'same', 'none'] as const) {
      expect(labelFit(label('a', 'A', { fit }))).toBe(fit);
      expect(labelFit(label('a', 'A', { fit, template: link }))).toBe(fit);
    }
    expect(labelFit(label('a', 'A', { template: link }))).toBe('same');
    expect(labelFit(label('a', 'A'))).toBe('shrink');
    expect(labelFit(label('a', 'A', { fit: 'grow' as TextFit, template: link }))).toBe('same');
    expect(labelFit(label('a', 'A', { fit: 'grow' as TextFit }))).toBe('shrink');
  });

  it('knows the three fits only', () => {
    for (const fit of ['shrink', 'same', 'none']) expect(isTextFit(fit)).toBe(true);
    for (const value of ['Same', '', 1, undefined, 'toString']) expect(isTextFit(value)).toBe(false);
  });

  it('groups by template and part', () => {
    const keys = [{ id: 'milestone', part: 'label' }, { id: 'milestone', part: 'number' }, { id: 'milestone' }].map((template) => fitGroup(label('a', 'A', { template })));
    expect(new Set(keys).size).toBe(3);
    expect(fitGroup(label('a', 'A', { template: { id: 'a', part: 'b--c' } }))).not.toBe(fitGroup(label('a', 'A', { template: { id: 'a--b', part: 'c' } })));
    expect(fitGroup(label('a', 'A'))).toBeUndefined();
  });
});

/** Words whose own shares in a 440 × 90 box are 1, 0.95 and 0.85 with the estimate; and words that never fit. */
const FIT = 'Audience';
const NEAR = 'Regional team lead';
const SHORT = 'Regional teams leads';
const LONG = 'Team leads in every region we serve today';
const BOX = { width: 440, height: 90 };
const PLACE: ElementState = { x: 20 / 480, y: 55 / 200, width: 440 / 480, height: 90 / 200, opacity: 1 };

interface Copy {
  words: string;
  fit?: TextFit;
  template?: TemplateLink | null;
  /** Seen height of the label box (world units at scale 1); 90 by default. */
  seen?: number;
}

/** Panels `c<i>` placed side by side by world states, each with a label `c<i>--name` of `team`'s part `name`. */
function shrunk(copies: readonly Copy[], options: { ids?: (id: string) => boolean; compact?: ReadonlySet<string> } = {}) {
  const elements: Element[] = copies.flatMap((copy, index) => {
    const id = `c${index}`;
    const template = copy.template === null ? undefined : (copy.template ?? { id: 'team', part: 'name' });
    return [{ id, content: { kind: 'group' }, ...(template ? { template: { id: template.id } } : {}) }, label(`${id}--name`, copy.words, { parentId: id, ...(copy.fit ? { fit: copy.fit } : {}), ...(template ? { template } : {}) })];
  });
  const states: Record<string, ElementState> = Object.fromEntries(
    copies.flatMap((copy, index) => {
      const k = (copy.seen ?? 90) / 90;
      return [
        [`c${index}`, { x: 100 + index * 600, y: 100, width: 480 * k, height: 200 * k, opacity: 1 }],
        [`c${index}--name`, PLACE],
      ];
    }),
  );
  const ids = new Set(copies.map((_, index) => `c${index}--name`).filter((id) => options.ids?.(id) ?? true));
  const next = shrunkLabels(states, elements, ids, ESTIMATE_MEASURING, 1, options.compact);
  return { next, share: (index: number): number => (next[`c${index}--name`]?.height ?? NaN) / PLACE.height };
}

describe('shrunkLabels with fit (TT P3.3)', () => {
  const own = (words: string): number => labelShare(label('n', words), BOX, ESTIMATE_MEASURING);

  it('uses words whose own shares are 1, 0.95 and 0.85', () => {
    expect([FIT, NEAR, SHORT].map(own)).toEqual([1, 0.95, 0.85]);
  });

  it('gives every same copy the smallest share among them', () => {
    const { share } = shrunk([{ words: FIT }, { words: NEAR }, { words: SHORT }]);
    [0, 1, 2].forEach((index) => expect(share(index)).toBeCloseTo(0.85, 12));
  });

  it('keeps a shrink copy on its own', () => {
    const { share } = shrunk([{ words: FIT }, { words: NEAR }, { words: SHORT, fit: 'shrink' }]);
    expect(share(0)).toBeCloseTo(0.95, 12);
    expect(share(1)).toBeCloseTo(0.95, 12);
    expect(share(2)).toBeCloseTo(0.85, 12);
  });

  it('never lowers a none copy, which does not lower the others', () => {
    const { next, share } = shrunk([{ words: FIT }, { words: NEAR }, { words: SHORT, fit: 'none' }]);
    expect(next['c2--name']).toEqual(PLACE);
    expect(share(0)).toBeCloseTo(0.95, 12);
    expect(share(1)).toBeCloseTo(0.95, 12);
  });

  it('takes one size as seen for every copy, never below 56 (TT round: same size, not same share)', () => {
    const { share } = shrunk([{ words: LONG }, { words: LONG }, { words: LONG, seen: 64 }]);
    expect(share(0)).toBeCloseTo(56 / 90, 12);
    expect(share(1)).toBeCloseTo(56 / 90, 12);
    expect(share(2)).toBeCloseTo(56 / 64, 12);
  });

  it('lowers the label of a copy drawn larger to the size of the smaller copy, though its words fit', () => {
    const { share } = shrunk([{ words: FIT }, { words: FIT, seen: 75 }]);
    expect(share(0)).toBeCloseTo(75 / 90, 12);
    expect(share(1)).toBe(1);
    const alone = shrunk([{ words: FIT, fit: 'shrink' }, { words: FIT, seen: 75, fit: 'shrink' }]);
    expect(alone.share(0)).toBe(1);
  });

  it('groups the copies drawn compact apart', () => {
    const { share } = shrunk([{ words: FIT }, { words: NEAR }, { words: SHORT }], { compact: new Set(['c2--name']) });
    expect(share(0)).toBeCloseTo(0.95, 12);
    expect(share(1)).toBeCloseTo(0.95, 12);
    expect(share(2)).toBeCloseTo(0.85, 12);
  });

  it('lets a same label without a template act alone', () => {
    const { share } = shrunk([{ words: NEAR, fit: 'same', template: null }, { words: SHORT, fit: 'same', template: null }]);
    expect(share(0)).toBeCloseTo(0.95, 12);
    expect(share(1)).toBeCloseTo(0.85, 12);
  });

  it('groups the labels of two templates apart, even with one part name', () => {
    const { share } = shrunk([{ words: NEAR, template: { id: 'a', part: 'name' } }, { words: SHORT, template: { id: 'b', part: 'name' } }]);
    expect(share(0)).toBeCloseTo(0.95, 12);
    expect(share(1)).toBeCloseTo(0.85, 12);
  });

  it('neither moves nor counts a label that is not in ids', () => {
    const { next, share } = shrunk([{ words: NEAR }, { words: SHORT }], { ids: (id) => id !== 'c1--name' });
    expect(next['c1--name']).toEqual(PLACE);
    expect(share(0)).toBeCloseTo(0.95, 12);
  });
});

const STEPS = [
  ['brief', '01', 'Role brief'],
  ['recruiting', '02', 'Recruiting'],
  ['call', '03', 'Manager call'],
  ['team', '04', 'Team session'],
  ['offer', '05', 'Offer'],
] as const;

/** The hiring-steps card of the round-1 storyboard: five copies of `milestone` in main, under a header title. */
function hiring(label: Json = {}, options: { box?: number; panel?: number; names?: Partial<Record<string, string>> } = {}) {
  const milestone = {
    tone: 'primary',
    content: {
      kind: 'panel',
      type: 'card',
      width: 320,
      height: options.panel ?? 210,
      paper: 'dark',
      children: [
        { id: 'number', content: { kind: 'text', text: '{{number}}', style: 'caption', align: 'center' }, box: { x: 20, y: 23, width: 280, height: 60 } },
        { id: 'label', content: { kind: 'text', text: '{{name}}', style: 'title', align: 'center', ...label }, box: { x: 20, y: 87, width: 280, height: options.box ?? 90 } },
      ],
    },
  };
  const answer = {
    title: 'Hiring',
    templates: { milestone },
    elements: [{ id: 'title', content: { kind: 'text', text: 'How we hire', style: 'title', align: 'left' } }, ...STEPS.map(([id, number, name]) => ({ id, use: 'milestone', with: { number, name: options.names?.[id] ?? name } }))],
    snapshots: [{ id: 'p1', title: 'Steps', kind: 'key', states: {}, areas: { template: 'header-main' }, contents: { header: { ids: ['title'] }, main: { arrange: 'row', ids: STEPS.map(([id]) => id) } } }],
    scenes: [{ id: 'main', title: 'Hiring', beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }] }],
    transitions: [],
  };
  const result = assembleFreeStory(answer, [{ id: 's1', text: 'Five steps.' }], 'hiring');
  const states = result.project?.story.snapshots[0]?.states ?? {};
  const heights = (part: string): number[] => STEPS.map(([id]) => states[`${id}--${part}`]?.height ?? NaN);
  const cut = (id: string): boolean => result.faults.some((fault) => fault.includes('cut off') && fault.includes(`"${id}"`));
  return { result, heights, cut };
}

describe('labels of copies, assembled (TT P3.3)', () => {
  const shrink = hiring({ fit: 'shrink' });
  const [brief, , , team] = shrink.heights('label');

  it('shrinks each label on its own with shrink', () => {
    expect(new Set(shrink.heights('label')).size).toBeGreaterThan(1);
    expect(team).toBeLessThan(brief ?? 0);
  });

  it.each([
    ['the default', {}],
    ['same', { fit: 'same' }],
  ])('gives every label the smallest size with %s', (_name, fit) => {
    const { heights, result } = hiring(fit);
    const smallest = Math.min(...shrink.heights('label'));
    heights('label').forEach((height) => expect(height).toBeCloseTo(smallest, 12));
    expect(heights('number')).toEqual(shrink.heights('number'));
    expect(result.faults).toEqual(shrink.result.faults);
  });

  it('keeps every label whole with none, and cuts the ones that do not fit', () => {
    const { heights, cut } = hiring({ fit: 'none' });
    heights('label').forEach((height) => expect(height).toBeCloseTo(brief ?? NaN, 12));
    expect(cut('team--label')).toBe(true);
    expect(cut('call--label')).toBe(true);
  });

  it('fits every name at full size on two lines in a taller box', () => {
    const { heights, result } = hiring({ lines: 2, lineHeight: 'tight' }, { box: 130, panel: 250 });
    const full = heights('label')[4];
    heights('label').forEach((height) => expect(height).toBeCloseTo(full ?? NaN, 12));
    expect(result.faults.filter((fault) => fault.includes('--label'))).toEqual([]);
  });

  it('takes every label to the floor when one name never fits, and cuts that one only', () => {
    const { heights, cut } = hiring({}, { names: { call: 'Regional hiring committee of the north' } });
    const [first] = heights('label');
    heights('label').forEach((height) => expect(height).toBeCloseTo(first ?? NaN, 12));
    expect(cut('call--label')).toBe(true);
    for (const id of ['brief', 'recruiting', 'team', 'offer']) expect(cut(`${id}--label`)).toBe(false);
  });
});

/** A project of one text element with `fit`. */
function withFit(fit: unknown): unknown {
  const element = { id: 'name', content: { kind: 'text', text: 'Name', style: 'title', fit } };
  const project: Project = {
    schemaVersion: SCHEMA_VERSION,
    frame: DEMO_FRAME,
    speech: { segments: [{ id: 's1', text: 'One.' }] },
    story: {
      id: 'one',
      elements: [element as unknown as Element],
      snapshots: [{ id: 'a', title: 'A', states: { name: { x: 0, y: 0, width: 100, height: 40, opacity: 1 } } }],
      sceneIds: ['s1'],
      scenes: { s1: { id: 's1', title: 'Only', beats: [{ id: 'b1', snapshotId: 'a', speechSegmentId: 's1' }] } },
      transitions: [],
    },
  };
  return project;
}

describe('a stored text fit (TT P3.3)', () => {
  it.each(['shrink', 'same', 'none'])('keeps %s', (fit) => {
    const result = validateProject(withFit(fit));
    expect(result.ok && result.project.story.elements[0]?.content).toMatchObject({ fit });
  });

  it.each(['grow', 'Same', 1])('refuses %j', (fit) => {
    const result = validateProject(withFit(fit));
    expect(result.ok).toBe(false);
    expect(!result.ok && result.issues.some((issue) => issue.split(':')[0]?.endsWith('content.fit'))).toBe(true);
  });
});
