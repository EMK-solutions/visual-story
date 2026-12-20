import { describe, expect, it } from 'vitest';
import { expandFreeScene } from '../free/helpers';

type Json = Record<string, unknown>;
type State = { x: number; y: number; width: number; height: number; opacity: number };
type Window = { start: number; end: number };

const segments = ['One.', 'Two.', 'Three.', 'Four.', 'Five.'].map((text, index) => ({ id: `s${index + 1}`, text }));

const ICONS = ['star', 'users', 'rocket', 'flag'];
const icon = (id: string, index: number) => ({ id, content: { kind: 'icon', icon: `lucide:${ICONS[index % ICONS.length]}`, shape: 'circle' } });
const title = { id: 'title', content: { kind: 'text', text: 'Team board · October', style: 'title', align: 'left' } };
const elements = [title, ...['a', 'b', 'c', 'd'].map(icon)];

const transition = (id: string, from: string, to: string) => ({ id, fromSnapshotId: from, toSnapshotId: to, durationSeconds: 1, ease: 'settle' });

function scene(snapshots: Json[]): Json {
  const ids = snapshots.map((snapshot) => String(snapshot.id));
  const beats = ids.map((snapshotId, index) => ({ id: `b${index + 1}`, snapshotId, speechSegmentId: `s${index + 1}` }));
  const more = segments.slice(ids.length).map((segment) => segment.id);
  const last = beats[beats.length - 1];
  if (last && more.length > 0) Object.assign(last, { moreSegmentIds: more });
  return {
    title: 'Texts',
    mode: 'free',
    elements,
    snapshots: snapshots.map((snapshot) => ({ title: String(snapshot.id), kind: 'key', states: {}, ...snapshot })),
    beats,
    transitions: ids.slice(1).map((id, index) => transition(`t${index + 1}`, ids[index] as string, id)),
  };
}

function expanded(snapshots: Json[]) {
  const result = expandFreeScene(scene(snapshots));
  const pictures = (result.scene.snapshots as Json[]) ?? [];
  const states = (id: string) => (pictures.find((snapshot) => snapshot.id === id)?.states ?? {}) as Record<string, State>;
  const timing = (id: string) => (((result.scene.transitions as Json[]) ?? []).find((each) => each.id === id)?.timing ?? {}) as Record<string, Window>;
  const header = (id: string) => ((pictures.find((snapshot) => snapshot.id === id)?.areas ?? []) as Array<{ name: string; ids?: string[] }>).find((area) => area.name === 'header')?.ids;
  const element = (id: string) => ((result.scene.elements as Json[]) ?? []).find((each) => each.id === id);
  return { ...result, states, timing, header, element };
}

const box = (state: State | undefined) => (state === undefined ? undefined : { x: state.x, y: state.y, width: state.width, height: state.height });

const p1 = { id: 'p1', areas: { template: 'header-main' }, contents: { header: { ids: ['title'] }, main: { ids: ['a'] } } };
const next = (id: string, main: string, extra: Json = {}): Json => ({ id, areas: { template: 'header-main' }, contents: { main: { ids: [main] } }, ...extra });
const NOVEMBER = { texts: { title: 'Team board · November' } };

describe('texts: the title morph (F10)', () => {
  it('puts a version of the title in the header where the title was, there and in the next picture (D8)', () => {
    const { faults, states, header, element } = expanded([p1, next('p2', 'b', NOVEMBER), next('p3', 'c')]);
    expect(faults).toEqual([]);
    expect(element('title--text-2')?.content).toEqual({ ...title.content, text: 'Team board · November' });
    expect(header('p1')).toEqual(['title']);
    expect(header('p2')).toEqual(['title--text-2']);
    expect(header('p3')).toEqual(['title--text-2']);
    expect(box(states('p2')['title--text-2'])).toEqual(box(states('p1').title));
    expect(states('p2').title).toBeUndefined();
  });

  it('crossfades the two in the move', () => {
    const { faults, timing } = expanded([p1, next('p2', 'b', NOVEMBER)]);
    expect(faults).toEqual([]);
    expect(timing('t1').title).toEqual({ start: 0, end: 0.5 });
    expect(timing('t1')['title--text-2']).toEqual({ start: 0.3, end: 0.8 });
  });

  it('uses the title again for its own words, and the same version for the same new words', () => {
    const { faults, header, element } = expanded([p1, next('p2', 'b', NOVEMBER), next('p3', 'c', { texts: { title: 'Team board · October' } }), next('p4', 'd', NOVEMBER)]);
    expect(faults).toEqual([]);
    expect([header('p2'), header('p3'), header('p4')]).toEqual([['title--text-2'], ['title'], ['title--text-2']]);
    expect(element('title--text-3')).toBeUndefined();
  });

  it('gives its faults', () => {
    const at = 'Snapshot "p2"';
    const inMain = { id: 'p2', areas: { template: 'header-main' }, contents: { header: { ids: ['a'] }, main: { ids: ['title'] } }, ...NOVEMBER };
    expect(expanded([p1, inMain]).faults).toEqual([`${at}: texts names "title", which no header area of the picture holds.`]);
    expect(expanded([p1, next('p2', 'b', { texts: { heading: 'New' } })]).faults).toEqual([`${at}: texts names elements that do not exist: heading.`]);
    expect(expanded([p1, next('p2', 'b', { texts: { a: 'New' } })]).faults).toEqual([`${at}: texts "a" is a icon; only a text's words change.`]);
    expect(expanded([p1, next('p2', 'b', { texts: { title: 3 } })]).faults).toEqual([`${at}: "texts" is { "<text id>": "<words>" }.`]);
  });

  it('gives the reserved-name fault when an element of the answer has the id of a version (review of P5, nit 6)', () => {
    const own = { id: 'title--text-2', content: { kind: 'text', text: 'Something else', style: 'title' } };
    const written = scene([p1, next('p2', 'b', NOVEMBER)]);
    const { faults } = expandFreeScene({ ...written, elements: [...elements, own] });
    expect(faults).toEqual(['"title--text-2" is a name the engine uses for the new words of "title" (texts); rename the element.']);
  });

  it('changes nothing in pictures without texts', () => {
    const plain = expanded([p1, next('p2', 'b')]);
    expect(plain.faults).toEqual([]);
    expect(plain.element('title--text-2')).toBeUndefined();
    expect(plain.header('p2')).toEqual(['title']);
    expect(plain.timing('t1').title).toBeUndefined();
  });
});

describe('texts: versions of a copy of a template (TT P3.fix)', () => {
  it('gives a version no link of its own, while the copy keeps its link', () => {
    const written = { ...scene([p1, next('p2', 'b', NOVEMBER)]), templates: { heading: { content: { ...title.content, text: '{{words}}' } } }, elements: [{ id: 'title', use: 'heading', with: { words: 'Team board · October' } }, ...elements.slice(1)] };
    const result = expandFreeScene(written);
    expect(result.faults).toEqual([]);
    const element = (id: string) => ((result.scene.elements as Json[]) ?? []).find((each) => each.id === id);
    expect(element('title')?.template).toEqual({ id: 'heading' });
    expect(element('title--text-2')).toBeDefined();
    expect(element('title--text-2')).not.toHaveProperty('template');
  });
});
