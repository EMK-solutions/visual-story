import { describe, expect, it } from 'vitest';
import { compactSnapshot, draftShapeIssues, normaliseDraft, revisionDraftJsonSchema, specDraftJsonSchema, specDraftSchema, toDraft, toSpec, type DraftSnapshot, type SpecDraft } from '../spec-draft';
import type { SpecItem, SpecKeySnapshot, StoryboardSpec } from '../storyboard-spec';

const item = (label: string, icon?: string): SpecItem => ({ label, ...(icon ? { icon: `lucide:${icon}` } : {}) });

/** Every field the JSON has; `pattern` and `arrange` have no property of their own. */
const EVERY: Required<Omit<SpecKeySnapshot, 'pattern' | 'arrange'>> = {
  name: 'everything',
  layout: 'grid',
  title: [{ ...item('Plan, build', 'hammer'), tone: 'accent' }, item('Run')],
  titleLayout: 'columns',
  main: item('Hub', 'box'),
  mainLook: 'icon-top',
  items: [{ ...item('Findings', 'search'), tone: 'warning', subItems: [item('Slow', 'clock'), item('Unclear')] }, item('1,500 seats')],
  columns: [[item('a')], [item('b'), item('c')]],
  rows: [[item('d'), item('e')], [item('f')]],
  gridColumns: 4,
  widths: [12.5, 87.5],
  heights: [40, 60],
  at: [{ label: 'Findings', cell: 'top-left' }],
  others: 'keep',
  look: 'container',
  size: 'hero',
  reveal: 'typing',
  lines: false,
  say: ['First.', 'Second.'],
};

const specOf = (...snapshots: SpecKeySnapshot[]): StoryboardSpec => ({ title: 'Test', style: 'calm', lengthSeconds: 40, scenes: [{ title: 'Scene', snapshots }] });
const EMPTY: DraftSnapshot = { name: 'one', layout: 'row', title: [], items: [], say: ['Go.'] };
const draftOf = (snapshot: Partial<DraftSnapshot>): SpecDraft => ({ title: 'Test', scenes: [{ title: 'Scene', snapshots: [{ ...EMPTY, ...snapshot }] }] });
const normalised = (snapshot: Partial<DraftSnapshot>): DraftSnapshot => normaliseDraft(draftOf(snapshot)).scenes[0]!.snapshots[0]!;
const bare = (...labels: string[]) => labels.map((label) => ({ label }));

describe('draft and spec', () => {
  it('turns a spec into a draft and back', () => {
    const spec = specOf(EVERY, { name: 'plain', layout: 'row', items: [item('a')], say: ['Go.'] });
    const draft = toDraft(spec);
    expect(specDraftSchema.safeParse(draft).success).toBe(true);
    expect(toSpec(draft)).toStrictEqual(spec);
  });

  it('maps the zoom patterns both ways', () => {
    for (const pattern of ['zoom-into', 'rail-detail']) {
      const spec = specOf({ name: 'closer', pattern, main: item('a'), items: [item('b')], say: ['Go.'] });
      expect(toDraft(spec).scenes[0]?.snapshots[0]?.layout).toBe(pattern);
      expect(toSpec(toDraft(spec))).toStrictEqual(spec);
    }
  });

  it('writes out the layout a spec leaves to its content', () => {
    const [row, title] = toDraft(specOf({ items: [item('a'), item('b')], say: [] }, { title: [item('T')], items: [], say: [] })).scenes[0]!.snapshots;
    expect(row?.layout).toBe('row');
    expect(title?.layout).toBe('center');
  });

  it('writes one line without what is not there', () => {
    expect(compactSnapshot({ name: 'pair', layout: 'row', items: [item('a', 'zap'), item('b')], lines: false, say: ['Go.'] })).toBe(
      '{"name":"pair","layout":"row","items":[{"label":"a","icon":"zap"},{"label":"b"}],"lines":false,"say":["Go."]}',
    );
  });
});

describe('JSON Schema', () => {
  type Schema = { properties?: Record<string, Schema>; required?: string[]; items?: Schema; anyOf?: Schema[]; enum?: string[]; type?: string };
  const schema = specDraftJsonSchema() as Schema;
  const snapshot = schema.properties!.scenes!.items!.properties!.snapshots!.items!;

  it('asks for the layout second, as one choice of nine', () => {
    expect(Object.keys(snapshot.properties!)).toEqual(Object.keys(toDraft(specOf(EVERY)).scenes[0]!.snapshots[0]!));
    expect(Object.keys(snapshot.properties!)[1]).toBe('layout');
    expect(snapshot.properties!.layout!.enum).toEqual(['center', 'row', 'column', 'columns', 'grid', 'sidebar', 'ring', 'zoom-into', 'rail-detail']);
  });

  it('requires every property of every object', () => {
    const visit = (node: unknown): void => {
      if (!node || typeof node !== 'object') return;
      const { properties, required } = node as Schema;
      if (properties && !Array.isArray(node)) expect(required).toEqual(Object.keys(properties));
      Object.values(node).forEach(visit);
    };
    visit(schema);
    visit(revisionDraftJsonSchema());
    expect((revisionDraftJsonSchema() as Schema).required).toContain('notApplied');
  });
});

describe('normaliseDraft', () => {
  it('trims, and completes an icon name', () => {
    const snapshot = normalised({ name: ' one ', title: [{ label: ' Plan ' }], items: [{ label: ' a ', icon: ' Zap ', subItems: [{ label: ' b ', icon: 'lucide:bug' }] }], at: [{ label: ' a ', cell: 'top' }], say: [' Go. ', ' '] });
    expect(snapshot).toMatchObject({ name: 'one', title: [{ label: 'Plan' }], at: [{ label: 'a', cell: 'top' }], say: ['Go.'] });
    expect(snapshot.items).toEqual([{ label: 'a', icon: 'lucide:zap', tone: null, subItems: [{ label: 'b', icon: 'lucide:bug', tone: null }] }]);
  });

  it('drops empty columns and rows', () => {
    const snapshot = normalised({ layout: 'columns', columns: [bare('a'), [], bare('b')], rows: [[], []] });
    expect(snapshot.columns).toHaveLength(2);
    expect(snapshot.rows).toBeNull();
  });

  it('drops a list that only repeats the one the layout reads', () => {
    const groups = [bare('a', 'b'), bare('c')];
    const columns = normalised({ layout: 'columns', items: bare('A', 'b', 'c'), columns: groups });
    expect(columns.items).toEqual([]);
    expect(columns.columns).toHaveLength(2);
    expect(normalised({ layout: 'grid', items: bare('a', 'b', 'c'), rows: groups }).items).toEqual([]);
    const row = normalised({ layout: 'row', items: bare('a', 'b', 'c'), columns: groups });
    expect(row.columns).toBeNull();
    expect(row.items).toHaveLength(3);
  });

  it('keeps both lists when they differ, for the checker to answer', () => {
    const snapshot = normalised({ layout: 'columns', items: bare('a', 'd'), columns: [bare('a'), bare('b')] });
    expect(snapshot.items).toHaveLength(2);
    expect(snapshot.columns).toHaveLength(2);
  });

  it('turns shares into percentages, and nothing else', () => {
    expect(normalised({ widths: [0.2, 0.8], heights: [0.33, 0.67] })).toMatchObject({ widths: [20, 80], heights: [33, 67] });
    expect(normalised({ widths: [0.333, 0.333, 0.333] }).widths).toEqual([33.3, 33.3, 33.3]);
    expect(normalised({ widths: [20, 70] }).widths).toEqual([20, 70]);
    expect(normalised({ widths: [] }).widths).toBeNull();
  });
});

describe('draftShapeIssues', () => {
  it('names the key snapshot and the field', () => {
    const good = { ...EMPTY, items: bare('a') };
    const bad = { ...good, widths: 'wide', items: [{ label: 'a' }, { label: '' }] };
    const result = specDraftSchema.safeParse({ title: '', scenes: [{ title: '', snapshots: [good, bad] }] });
    const issues = result.success ? [] : draftShapeIssues(result.error);
    expect(issues).toEqual([
      expect.stringMatching(/^title: /),
      expect.stringMatching(/^scene 1 title: /),
      expect.stringMatching(/^1\.2 items 2 label: /),
      expect.stringMatching(/^1\.2 widths: /),
    ]);
  });

  it('names a reply that is no object at all', () => {
    const result = specDraftSchema.safeParse('text');
    expect(result.success ? [] : draftShapeIssues(result.error)).toEqual([expect.stringMatching(/^spec: /)]);
  });
});
