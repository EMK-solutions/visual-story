import { describe, expect, it } from 'vitest';
import { compactSnapshot, draftShapeIssues, normaliseDraft, revisionDraftJsonSchema, specDraftJsonSchema, specDraftSchema, toDraft, toSpec, type DraftSnapshot, type SpecDraft } from '../spec-draft';
import { isReleasedField } from '../layouts/released';
import { SPEC_LAYOUTS } from '../layouts/catalogue';
import { FEATURES } from '../verbs/features';
import { checkSpecDraft } from '../verbs/generate-spec';
import type { SpecItem, SpecKeySnapshot, StoryboardSpec } from '../storyboard-spec';

const item = (label: string, icon?: string): SpecItem => ({ label, ...(icon ? { icon: `lucide:${icon}` } : {}) });

/** Every field the JSON has; `pattern` has none. */
const EVERY: Required<Omit<SpecKeySnapshot, 'pattern'>> = {
  name: 'everything',
  via: { move: 'zoom', into: 'Sales' },
  layout: 'grid',
  title: [{ ...item('Plan, build', 'hammer'), tone: 'accent', status: 'done', caption: 'May, June' }, item('Run')],
  titleLayout: 'columns',
  main: { ...item('Hub', 'box'), caption: 'In the middle' },
  mainLook: 'icon-top',
  items: [{ ...item('Findings', 'search'), tone: 'warning', status: 'blocked', caption: 'Two', subItems: [{ ...item('Slow', 'clock'), status: 'in-progress', caption: 'Since May' }, item('Unclear')] }, item('1,500 seats')],
  columns: [[item('a')], [item('b'), item('c')]],
  rows: [[item('d'), item('e')], [item('f')]],
  headers: [item('Now'), item('Later', 'clock')],
  gridColumns: 4,
  widths: [12.5, 87.5],
  heights: [40, 60],
  at: [{ label: 'Findings', cell: 'top-left' }],
  direction: 'down',
  numbers: true,
  others: 'keep',
  look: 'container',
  size: 'hero',
  bigger: 'Reports',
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

  it.each<[string, Partial<SpecKeySnapshot>]>([
    ['headers', { headers: [item('Now'), item('Next')] }],
    ['numbers', { numbers: false }],
    ['direction', { direction: 'across' }],
    ['a caption', { items: [{ ...item('a'), caption: 'One' }] }],
    ['a status', { items: [{ ...item('a'), status: 'todo' }] }],
    ['a look', { look: 'stat', mainLook: 'stat' }],
    ['others', { others: 'dim' }],
    ['a layout', { layout: 'sequence' }],
  ])('reads %s from a reply and writes it back', (_name, fields) => {
    const spec = specOf({ name: 'one', layout: 'row', items: [item('a')], ...fields, say: ['Go.'] });
    const reply = specDraftSchema.safeParse(JSON.parse(JSON.stringify(toDraft(spec))));
    expect(reply.success && toSpec(reply.data)).toStrictEqual(spec);
  });

  it('shows a draft without the fields a model has not seen yet', () => {
    const [draft] = toDraft(specOf({ name: 'plain', layout: 'row', items: [item('a')], say: ['Go.'] })).scenes[0]!.snapshots;
    for (const field of ['headers', 'numbers', 'direction'] as const) expect(field in draft!).toBe(isReleasedField(field));
    for (const field of ['caption', 'status'] as const) expect(field in draft!.items[0]!).toBe(isReleasedField(field));
  });

  it('answers a reply with a word that is not built yet, and never throws', () => {
    const reply = (fields: Partial<DraftSnapshot>): string[] => checkSpecDraft(JSON.stringify(draftOf({ layout: 'columns', main: { label: 'M' }, columns: [bare('a', 'b'), bare('c')], at: [{ label: 'a', cell: 'top' }], bigger: 'a', say: ['Go.', 'On.'], ...fields }))).issues;
    for (const { name, arrivesIn } of SPEC_LAYOUTS.filter((entry) => entry.arrivesIn)) expect(reply({ layout: name })).toEqual([`1.1 (${name}): "${name}" arrives in ${arrivesIn}`]);
    for (const { name, arrivesIn } of FEATURES.filter((feature) => feature.arrivesIn && ['others: dim', 'look: stat', 'headers'].includes(feature.name))) {
      expect(reply({ others: 'dim', look: 'stat', mainLook: 'stat', headers: bare('Now', 'Later') })).toContain(`1.1 (columns): "${name}" arrives in ${arrivesIn}`);
    }
  });

  const opening: SpecKeySnapshot = { name: 'open', layout: 'row', items: [item('Sales'), item('b')], say: ['Go.', 'On.'] };

  it.each<[string, SpecKeySnapshot, Partial<DraftSnapshot>]>([
    ['a zoom', { via: { move: 'zoom', into: 'Sales' }, layout: 'row', items: [item('c')], say: ['In.'] }, { via: 'zoom-into', zoomInto: 'Sales', layout: 'row' }],
    ['a zoom alone', { via: { move: 'zoom', into: 'Sales' }, items: [], say: ['In.'] }, { via: 'zoom-into', zoomInto: 'Sales' }],
    ['move on', { via: { move: 'move-on' }, layout: 'center', items: [item('c')], say: ['On.'] }, { via: 'move-on', zoomInto: null, layout: 'center' }],
    ['back', { via: { move: 'back' }, items: [], say: ['Back.'] }, { via: 'back', zoomInto: null }],
  ])('maps via both ways: %s', (_name, fields, written) => {
    const spec = specOf(opening, { name: 'next', ...fields });
    expect(toDraft(spec).scenes[0]!.snapshots[1]).toMatchObject(written);
    expect(toSpec(toDraft(spec))).toStrictEqual(spec);
  });

  it('reads zoomInto without via as a zoom, and asks for a missing zoomInto', () => {
    const second = (fields: Partial<DraftSnapshot>): SpecDraft => ({ title: 'T', scenes: [{ title: 'S', snapshots: [{ ...EMPTY, items: bare('a') }, { ...EMPTY, items: bare('b'), ...fields }] }] });
    expect(toSpec(second({ zoomInto: ' a ' })).scenes[0]!.snapshots[1]!.via).toEqual({ move: 'zoom', into: 'a' });
    expect(toSpec(second({ via: 'in-place', zoomInto: 'a' })).scenes[0]!.snapshots[1]).not.toHaveProperty('via');
    const result = specDraftSchema.safeParse(second({ via: 'zoom-into' }));
    expect(result.success ? [] : draftShapeIssues(result.error)).toEqual(['1.2 zoomInto: name the element on screen that the camera zooms into']);
  });

  it('drops a move on at the start of the story, and only there', () => {
    const start: SpecDraft = { title: 'T', scenes: ['S', 'R'].map((title) => ({ title, snapshots: [{ ...EMPTY, via: 'move-on', items: bare(title) }] })) };
    expect(toSpec(start).scenes.map((scene) => scene.snapshots[0]!.via)).toEqual([undefined, { move: 'move-on' }]);
  });

  it('ignores the layout and its fields when a zoom or back lists nothing', () => {
    for (const via of ['zoom-into', 'back'] as const) {
      const snapshot = toSpec(draftOf({ via, zoomInto: via === 'back' ? null : 'a', layout: 'grid', gridColumns: 2, widths: [50, 50], lines: false })).scenes[0]!.snapshots[0]!;
      expect(Object.keys(snapshot).sort()).toEqual(['items', 'name', 'say', 'via']);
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

/** The fields of `EVERY` that no model has seen yet. */
const LATER_FIELDS: readonly string[] = (['headers', 'numbers', 'direction', 'caption', 'status'] as const).filter((field) => !isReleasedField(field));

describe('JSON Schema', () => {
  type Schema = { properties?: Record<string, Schema>; required?: string[]; items?: Schema; anyOf?: Schema[]; enum?: string[]; type?: string };
  const schema = specDraftJsonSchema() as Schema;
  const snapshot = schema.properties!.scenes!.items!.properties!.snapshots!.items!;

  it('asks for the camera, then the layout, then the rest', () => {
    expect(Object.keys(snapshot.properties!)).toEqual(Object.keys(toDraft(specOf(EVERY)).scenes[0]!.snapshots[0]!).filter((key) => !LATER_FIELDS.includes(key)));
    expect(Object.keys(snapshot.properties!).slice(0, 4)).toEqual(['name', 'via', 'zoomInto', 'layout']);
    expect(snapshot.properties!.layout!.enum).toEqual(['center', 'row', 'column', 'columns', 'grid', 'sidebar', 'ring', 'sequence']);
    expect(JSON.stringify(snapshot.properties!.via)).toContain('["in-place","zoom-into","move-on","back"]');
  });

  it('names no word that is not released', () => {
    for (const text of [JSON.stringify(specDraftJsonSchema()), JSON.stringify(revisionDraftJsonSchema())]) {
      for (const field of LATER_FIELDS) expect(text).not.toContain(`"${field}"`);
    }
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
    const none = { tone: null, status: null, caption: null };
    expect(snapshot.items).toEqual([{ label: 'a', icon: 'lucide:zap', ...none, subItems: [{ label: 'b', icon: 'lucide:bug', ...none }] }]);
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
