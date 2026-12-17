import { describe, expect, it } from 'vitest';
import { FADED_OPACITY, fadedStates } from '../areas/fade';
import { expandFreeScene } from '../free/helpers';
import type { ElementState } from '../types';

type Json = Record<string, unknown>;
type State = { x: number; y: number; width: number; height: number; opacity: number; draw?: number };

const segments = ['One.', 'Two.', 'Three.', 'Four.', 'Five.', 'Six.'].map((text, index) => ({ id: `s${index + 1}`, text }));

const ICONS = ['star', 'users', 'rocket', 'flag', 'leaf', 'truck'];
const icon = (id: string, index: number) => ({ id, content: { kind: 'icon', icon: `lucide:${ICONS[index % ICONS.length]}`, shape: 'circle' } });
const title = { id: 'title', content: { kind: 'text', text: 'The plan', style: 'title', align: 'left' } };
const elements = [title, ...['a', 'b', 'c', 'd', 'e'].map(icon)];

const transition = (id: string, from: string, to: string) => ({ id, fromSnapshotId: from, toSnapshotId: to, durationSeconds: 1, ease: 'settle' });

/** A free scene of the given pictures, one beat each (the last speaks what is left). */
function scene(snapshots: Json[], spoken = segments): Json {
  const ids = snapshots.map((snapshot) => String(snapshot.id));
  const beats = ids.map((snapshotId, index) => ({ id: `b${index + 1}`, snapshotId, speechSegmentId: `s${index + 1}` }));
  const more = spoken.slice(ids.length).map((segment) => segment.id);
  const last = beats[beats.length - 1];
  if (last && more.length > 0) Object.assign(last, { moreSegmentIds: more });
  return {
    title: 'Fade',
    mode: 'free',
    elements,
    snapshots: snapshots.map((snapshot) => ({ title: String(snapshot.id), kind: 'key', states: {}, ...snapshot })),
    beats,
    transitions: ids.slice(1).map((id, index) => transition(`t${index + 1}`, ids[index] as string, id)),
  };
}

function expanded(snapshots: Json[], spoken = segments) {
  const result = expandFreeScene(scene(snapshots, spoken));
  const pictures = (result.scene.snapshots as Json[]) ?? [];
  const states = (id: string) => (pictures.find((snapshot) => snapshot.id === id)?.states ?? {}) as Record<string, State>;
  const opacities = (id: string, ids: readonly string[]) => ids.map((each) => states(id)[each]?.opacity);
  return { ...result, pictures, states, opacities };
}

const headerMain = (id: string, main: Json, extra: Json = {}): Json => ({ id, areas: { template: 'header-main' }, contents: { header: { ids: ['title'] }, main }, ...extra });
const box = (x: number): State => ({ x, y: 300, width: 200, height: 200, opacity: 1 });

describe('dim (F6)', () => {
  it('fades the named ids to 0.55', () => {
    const { faults, opacities } = expanded([headerMain('p1', { ids: ['a', 'b', 'c'] }, { dim: { ids: ['a', 'c'] } })]);
    expect(faults).toEqual([]);
    expect(opacities('p1', ['a', 'b', 'c', 'title'])).toEqual([FADED_OPACITY, 1, FADED_OPACITY, 1]);
  });

  it('leaves an element at 0.3 at 0.3, and an opacity written in states wins', () => {
    const states: Record<string, ElementState> = { a: { ...box(0), opacity: 0.3 }, b: box(300) };
    const faded = fadedStates(states, { dim: { ids: ['a', 'b'] }, lit: null, written: {}, picture: null, where: 'Snapshot "p1"' });
    expect([faded.states.a?.opacity, faded.states.b?.opacity]).toEqual([0.3, FADED_OPACITY]);
    const { opacities } = expanded([headerMain('p1', { ids: ['a', 'b'] }, { dim: { ids: ['a', 'b'] }, states: { a: { opacity: 0.8 } } })]);
    expect(opacities('p1', ['a', 'b'])).toEqual([0.8, FADED_OPACITY]);
  });

  it('keep: fades the other elements of main and section leaves, not the header, an aside or the kept ones', () => {
    const picture = {
      id: 'p1',
      areas: { template: ['header header header', 'aside left main'], columns: ['25%', '1fr', '1fr'] },
      contents: { header: { ids: ['title'] }, aside: { ids: ['e'] }, left: { ids: ['d'] }, main: { ids: ['a', 'b', 'c'] } },
      dim: { keep: ['b'] },
    };
    const { faults, opacities } = expanded([picture]);
    expect(faults).toEqual([]);
    expect(opacities('p1', ['a', 'b', 'c', 'd', 'e', 'title'])).toEqual([FADED_OPACITY, 1, FADED_OPACITY, FADED_OPACITY, 1, 1]);
  });

  it('gives its faults', () => {
    const at = 'Snapshot "p1"';
    const shape = `${at}: "dim" is { "ids": [ … ] } or { "keep": [ … ] }.`;
    const free = { id: 'p1', states: { a: box(0) } };
    expect(expanded([{ ...free, dim: { keep: ['a'] } }]).faults).toEqual([`${at}: dim "keep" needs areas; name the elements to fade with "ids".`]);
    expect(expanded([headerMain('p1', { ids: ['a'] }, { dim: { ids: ['a', 'zz', 'yy'] } })]).faults).toEqual([`${at}: dim names elements that do not exist: zz, yy.`]);
    expect(expanded([headerMain('p1', { ids: ['a'] }, { dim: { ids: ['a'], keep: ['b'] } })]).faults).toEqual([shape]);
    expect(expanded([headerMain('p1', { ids: ['a'] }, { dim: { ids: [] } })]).faults).toEqual([shape]);
    expect(expanded([headerMain('p1', { ids: ['a'] }, { dim: ['a'] })]).faults).toEqual([shape]);
  });

  it('fades a diagram line whose two ends are faded, not one to a kept item', () => {
    const { faults, opacities } = expanded([headerMain('p1', { diagram: 'flow', ids: ['a', 'b', 'c'] }, { dim: { ids: ['a', 'b'] } })]);
    expect(faults).toEqual([]);
    expect(opacities('p1', ['a--b', 'b--c'])).toEqual([FADED_OPACITY, 1]);
  });

  it('works in a picture without areas, where every state is written in full', () => {
    const { faults, opacities } = expanded([{ id: 'p1', states: { a: box(0), b: box(300) }, dim: { ids: ['b'] } }]);
    expect(faults).toEqual([]);
    expect(opacities('p1', ['a', 'b'])).toEqual([1, FADED_OPACITY]);
  });

  it('fades a full state written without its opacity as if it were 1, never to NaN', () => {
    const { x, y, width, height } = box(300);
    const { opacities } = expanded([{ id: 'p1', states: { a: box(0), b: { x, y, width, height } }, dim: { ids: ['b'] } }]);
    expect(opacities('p1', ['b'])).toEqual([FADED_OPACITY]);
  });

  it('holds in every step picture of a reveal, and a waiting element stays at 0', () => {
    const { faults, opacities } = expanded([headerMain('p1', { ids: ['a', 'b', 'c'] }, { dim: { ids: ['a', 'c'] }, reveal: 'one by one' })], segments.slice(0, 3));
    expect(faults).toEqual([]);
    expect(opacities('p1--step-1', ['a', 'b', 'c'])).toEqual([FADED_OPACITY, 0, 0]);
    expect(opacities('p1--step-2', ['a', 'b', 'c'])).toEqual([FADED_OPACITY, 1, 0]);
    expect(opacities('p1', ['a', 'b', 'c'])).toEqual([FADED_OPACITY, 1, FADED_OPACITY]);
  });

  it('does not carry to the next picture', () => {
    const { faults, opacities } = expanded([headerMain('p1', { ids: ['a', 'b'] }, { dim: { ids: ['a'] }, lit: undefined }), headerMain('p2', { ids: ['a', 'b'] })]);
    expect(faults).toEqual([]);
    expect(opacities('p2', ['a', 'b'])).toEqual([1, 1]);
  });
});

describe('lit (F6)', () => {
  const navMain = (id: string, contents: Json, extra: Json = {}): Json => ({ id, areas: { template: 'nav-main' }, contents, ...extra });

  it('fades the other entries of the nav that holds it', () => {
    const { faults, opacities } = expanded([navMain('p1', { nav: { ids: ['a', 'b', 'c'] }, main: { ids: ['d'] } }, { lit: 'b' })]);
    expect(faults).toEqual([]);
    expect(opacities('p1', ['a', 'b', 'c', 'd'])).toEqual([FADED_OPACITY, 1, FADED_OPACITY, 1]);
  });

  it('works in an aside kept from the picture before (D8), and does not carry', () => {
    const asideMain = (id: string, contents: Json, extra: Json = {}): Json => ({ id, areas: { template: 'aside-main' }, contents, ...extra });
    const { faults, opacities } = expanded([
      asideMain('p1', { aside: { ids: ['a', 'b', 'c'] }, main: { ids: ['d'] } }),
      asideMain('p2', { main: { ids: ['e'] } }, { lit: 'a' }),
      asideMain('p3', { main: { ids: ['d'] } }),
    ]);
    expect(faults).toEqual([]);
    expect(opacities('p1', ['a', 'b', 'c'])).toEqual([1, 1, 1]);
    expect(opacities('p2', ['a', 'b', 'c'])).toEqual([1, FADED_OPACITY, FADED_OPACITY]);
    expect(opacities('p3', ['a', 'b', 'c'])).toEqual([1, 1, 1]);
  });

  it('gives its faults', () => {
    const at = 'Snapshot "p1"';
    const notThere = (id: string) => `${at}: lit "${id}" is not in a nav or aside area of this picture.`;
    expect(expanded([navMain('p1', { nav: { ids: ['a', 'b'] }, main: { ids: ['d'] } }, { lit: 'd' })]).faults).toEqual([notThere('d')]);
    expect(expanded([navMain('p1', { nav: { ids: ['a', 'b'] }, main: { ids: ['d'] } }, { lit: 'zz' })]).faults).toEqual([notThere('zz')]);
    expect(expanded([{ id: 'p1', states: { a: box(0) }, lit: 'a' }]).faults).toEqual([notThere('a')]);
    expect(expanded([navMain('p1', { nav: { ids: ['a', 'b'] }, main: { ids: ['d'] } }, { lit: ['a'] })]).faults).toEqual([`${at}: "lit" names one element.`]);
  });
});
