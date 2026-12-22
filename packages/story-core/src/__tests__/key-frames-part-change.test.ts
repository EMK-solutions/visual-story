import { describe, expect, it } from 'vitest';
import { KEY_FRAMES_FIXTURES, type KeyFramesFixture } from '../fixtures/key-frames';
import { KEY_FRAMES_BLOCKS_FIXTURE } from '../fixtures/key-frames-blocks';
import { KEY_FRAMES_VARIANTS_FIXTURE } from '../fixtures/key-frames-variants';
import { assembleKeyFrames } from '../key-frames/assemble';
import { elementsAlike, matchedElementId, type KeyFramesSide } from '../key-frames/compare';
import { partIsSame } from '../key-frames/part-change';
import { frameParts, type FramePart, type FramePartRef } from '../key-frames/parts';
import type { Element, ElementState } from '../types';

type Json = Record<string, unknown>;

const { parcel, shops } = KEY_FRAMES_FIXTURES;
const blocks = KEY_FRAMES_BLOCKS_FIXTURE;
const variants = KEY_FRAMES_VARIANTS_FIXTURE;

/** The assembled fixture with another answer; fails the test when it does not assemble. */
function sideOf(fixture: KeyFramesFixture, answer: Json = fixture.answer as Json): KeyFramesSide {
  const { project, sheet } = assembleKeyFrames(answer, fixture.segments, 'part-change');
  if (project === null || sheet === null) throw new Error('The answer did not assemble.');
  return { project, sheet };
}

/** A fixture's answer with some fields of one snapshot changed. */
const withFrame = (answer: unknown, id: string, change: (snapshot: Json) => Json): Json => {
  const written = answer as Json;
  return { ...written, snapshots: (written.snapshots as Json[]).map((snapshot) => (snapshot.id === id ? { ...snapshot, ...change(snapshot) } : snapshot)) };
};
const withContents = (id: string, contents: Json): Json => withFrame(blocks.answer, id, (snapshot) => ({ contents: { ...(snapshot.contents as Json), ...contents } }));

const BLOCKS = sideOf(blocks);
const area = (id: string): FramePartRef => ({ kind: 'area', id });
const element = (id: string): FramePartRef => ({ kind: 'element', id });
const flat = (parts: readonly FramePart[]): FramePart[] => parts.flatMap((part) => [part, ...flat(part.children)]);
const slot = (x: number, width = 0.3): Json => ({ x, y: 0.1, width, height: 0.8 });
const CARDS = { brief: slot(0), call: slot(0.35), offer: slot(0.7) };

/** A side with one element changed. */
const withElement = (side: KeyFramesSide, id: string, change: Partial<Element>): KeyFramesSide => ({
  ...side,
  project: { ...side.project, story: { ...side.project.story, elements: side.project.story.elements.map((one) => (one.id === id ? { ...one, ...change } : one)) } },
});
/** A side with one more element, seen in one key frame. */
const withAdded = (side: KeyFramesSide, frameId: string, added: Element, state: ElementState): KeyFramesSide => ({
  ...side,
  project: {
    ...side.project,
    story: {
      ...side.project.story,
      elements: [...side.project.story.elements, added],
      snapshots: side.project.story.snapshots.map((one) => (one.id === frameId ? { ...one, states: { ...one.states, [added.id]: state } } : one)),
    },
  },
});
/** Which of the parts of `k2` are the same. */
const sameIn = (after: KeyFramesSide, ...parts: FramePartRef[]): boolean[] => parts.map((part) => partIsSame(BLOCKS, after, 'k2', part));

describe('partIsSame', () => {
  it.each([
    ['blocks', blocks],
    ['variants', variants],
    ['parcel', parcel],
    ['shops', shops],
  ])('finds every part of an unchanged storyboard the same: %s', (_name, fixture) => {
    const [before, after] = [sideOf(fixture), sideOf(fixture)];
    for (const { id } of before.project.story.snapshots) {
      const parts = flat(frameParts(before, id));
      expect(parts.length).toBeGreaterThan(0);
      expect(parts.filter((part) => !partIsSame(before, after, id, part)).map((part) => part.id)).toEqual([]);
    }
  });

  it('sees a smaller element, in it and in its area only', () => {
    const after = sideOf(blocks, withContents('k2', { main: { arrange: 'center', ids: ['pen'], size: 0.5 } }));
    expect(sameIn(after, element('pen'), area('main'))).toEqual([false, false]);
    expect(sameIn(after, element('brief--label'), area('rail'))).toEqual([true, true]);
  });

  it('keeps a card the same when its neighbour moved', () => {
    const after = sideOf(blocks, withContents('k2', { rail: { free: { ...CARDS, call: slot(0.38), 'brief-ring': slot(0) } } }));
    expect(sameIn(after, element('brief'), element('brief--label'))).toEqual([true, true]);
    expect(sameIn(after, element('call'), area('rail'))).toEqual([false, false]);
  });

  it('finds a part that is gone not the same, nor its area', () => {
    const after = sideOf(blocks, withContents('k2', { rail: { free: CARDS } }));
    expect(sameIn(after, element('brief-ring'), area('rail'), element('brief'))).toEqual([false, false, true]);
  });

  it('finds an area that is gone not the same, nor a part or a frame that was never there', () => {
    const after = sideOf(blocks, withFrame(blocks.answer, 'k2', () => ({ areas: { template: 'header-main' }, contents: { header: { ids: ['heading'] }, main: { free: { ...CARDS, 'brief-ring': slot(0) } } } })));
    expect(sameIn(after, area('rail'))).toEqual([false]);
    expect(sameIn(BLOCKS, area('nope'), element('nope'), element('star'))).toEqual([false, false, false]);
    expect(partIsSame(BLOCKS, BLOCKS, 'k9', area('rail'))).toBe(false);
  });

  it('sees another tone, a variant picked and a new child in a card', () => {
    expect(sameIn(withElement(BLOCKS, 'brief', { tone: 'warning' }), element('brief'), element('call'))).toEqual([false, true]);
    const child: Element = { id: 'brief--mark', parentId: 'brief', tone: 'accent', content: { kind: 'plate' } };
    const added = withAdded(BLOCKS, 'k2', child, { x: 0.1, y: 0.1, width: 0.1, height: 0.1, opacity: 1 });
    expect(sameIn(added, element('brief'), area('rail'), element('call'))).toEqual([false, false, true]);
    const plain = sideOf(variants, withFrame(variants.answer, 'k2', () => ({ variants: {} })));
    expect([element('packed'), element('shipped')].map((part) => partIsSame(plain, sideOf(variants), 'k2', part))).toEqual([false, true]);
  });

  it('keeps a card the same under a ring laid over it', () => {
    const plain = sideOf(blocks, withContents('k2', { rail: { free: CARDS } }));
    expect(partIsSame(plain, BLOCKS, 'k2', element('brief'))).toBe(true);
    expect(partIsSame(plain, BLOCKS, 'k2', area('rail'))).toBe(false);
  });

  it('sees a text that grew with its card, though its share of the card is the same', () => {
    const { snapshots } = BLOCKS.project.story;
    const grown = snapshots.map((one) => {
      const card = one.states.brief;
      return one.id === 'k2' && card !== undefined ? { ...one, states: { ...one.states, brief: { ...card, width: card.width * 1.2 } } } : one;
    });
    const after: KeyFramesSide = { ...BLOCKS, project: { ...BLOCKS.project, story: { ...BLOCKS.project.story, snapshots: grown } } };
    const ids = ['brief--label'];
    expect(elementsAlike(BLOCKS, after, 'k2', { was: ids, is: ids })).toBe(true);
    expect(sameIn(after, element('brief--label'), element('call--label'))).toEqual([false, true]);
  });

  it('sees a card that is no longer dimmed, in it, in its texts and in its area', () => {
    const dimmed = sideOf(blocks, withFrame(blocks.answer, 'k2', () => ({ dim: { keep: ['brief', 'pen', 'heading', 'brief-ring'] } })));
    const same = (...parts: FramePartRef[]): boolean[] => parts.map((part) => partIsSame(dimmed, BLOCKS, 'k2', part));
    expect(same(element('call'), element('call--label'), area('rail'))).toEqual([false, false, false]);
    expect(same(element('brief'), element('brief--label'), area('main'))).toEqual([true, true, true]);
  });

  it('sees in an area that the group around its elements is no longer dimmed', () => {
    const wrap: Element = { id: 'wrap', content: { kind: 'group' } };
    const wrapped = (opacity: number): KeyFramesSide => withElement(withAdded(BLOCKS, 'k2', wrap, { x: 0, y: 0, width: 1, height: 1, opacity }), 'pen', { parentId: 'wrap' });
    expect(partIsSame(wrapped(0.5), wrapped(0.5), 'k2', area('main'))).toBe(true);
    expect(partIsSame(wrapped(0.5), wrapped(1), 'k2', area('main'))).toBe(false);
  });

  it('sees a camera that moved', () => {
    const after = sideOf(shops, withFrame(shops.answer, 'p2', ({ camera }) => ({ camera: { ...(camera as Json), x: ((camera as Json).x as number) + 40 } })));
    expect(partIsSame(sideOf(shops), after, 'p2', element('shop-old'))).toBe(false);
  });

  it('sees another fill of a backdrop, in its area only', () => {
    const shown = (fill: string): KeyFramesSide => sideOf(parcel, withFrame(parcel.answer, 'p2', () => ({ areas: { template: 'header-main', show: { main: { fill } } } })));
    const [before, after] = [shown('primary'), shown('warning')];
    expect(partIsSame(before, after, 'p2', area('main'))).toBe(false);
    expect(partIsSame(before, shown('primary'), 'p2', area('main'))).toBe(true);
    expect([area('header'), element('parcel')].map((part) => partIsSame(before, after, 'p2', part))).toEqual([true, true]);
  });

  it('sees other lines of a diagram, in its area only', () => {
    const flow = (lines: string): KeyFramesSide => sideOf(parcel, withFrame(parcel.answer, 'p2', () => ({ contents: { header: { ids: ['title'] }, main: { diagram: 'flow', ids: ['warehouse', 'parcel'], lines } } })));
    const [before, after] = [flow('arrows'), flow('line')];
    expect(partIsSame(before, flow('arrows'), 'p2', area('main'))).toBe(true);
    expect([area('main'), element('warehouse'), element('parcel')].map((part) => partIsSame(before, after, 'p2', part))).toEqual([false, true, true]);
  });

  it('sees a divider that went, in the area it divides and the one around', () => {
    const split = (divider: boolean): KeyFramesSide =>
      sideOf(blocks, withFrame(blocks.answer, 'k2', () => ({
        areas: { template: 'header-main', split: { main: { template: 'left right', ...(divider ? { divider: true } : {}) } } },
        contents: { header: { ids: ['heading'] }, left: { ids: ['brief'] }, right: { ids: ['pen'] } },
      })));
    const [before, after] = [split(true), split(false)];
    expect(before.project.story.elements.some(({ id }) => id === 'main--divider-1')).toBe(true);
    expect([area('main'), area('left'), area('header')].map((part) => partIsSame(before, after, 'k2', part))).toEqual([false, true, true]);
    expect(partIsSame(after, before, 'k2', area('main'))).toBe(false);
  });

  it('sees a divider between two areas of the view that went, in both, and not in the one above', () => {
    const grid = (divider: boolean): KeyFramesSide =>
      sideOf(blocks, withFrame(blocks.answer, 'k2', () => ({
        areas: { template: ['header header header', 'planned progress done'], rows: ['auto', '1fr'], ...(divider ? { divider: true } : {}) },
        contents: { header: { ids: ['heading'] }, planned: { ids: ['brief'] }, progress: { ids: ['pen'] }, done: { ids: ['call'] } },
      })));
    const drop = (side: KeyFramesSide, id: string): KeyFramesSide => ({
      ...side,
      project: { ...side.project, story: { ...side.project.story, snapshots: side.project.story.snapshots.map((one) => ({ ...one, states: Object.fromEntries(Object.entries(one.states).filter(([key]) => key !== id)) })) } },
    });
    const parts = ['planned', 'progress', 'done', 'header'].map(area);
    const before = grid(true);
    expect(before.project.story.snapshots.find(({ id }) => id === 'k2')?.states).toHaveProperty('view--divider-1');
    expect(parts.map((part) => partIsSame(before, grid(false), 'k2', part))).toEqual([false, false, false, true]);
    expect(parts.map((part) => partIsSame(before, drop(before, 'view--divider-1'), 'k2', part))).toEqual([false, false, true, true]);
  });

  it('keeps an area the same when its backdrop gets another number', () => {
    const shown = (first: number): KeyFramesSide => {
      const show = (strength: number): (() => Json) => () => ({ areas: { template: 'header-main', show: { main: { fill: 'primary', strength } } } });
      return sideOf(parcel, withFrame(withFrame(parcel.answer, 'p1', show(first)), 'p2', show(0.3)));
    };
    const [before, after] = [shown(0.1), shown(0.3)];
    const backdropIn = (side: KeyFramesSide): string[] => Object.keys(side.project.story.snapshots.find(({ id }) => id === 'p2')?.states ?? {}).filter((id) => id.startsWith('main--area'));
    expect([backdropIn(before), backdropIn(after)]).toEqual([['main--area-2'], ['main--area']]);
    expect(partIsSame(before, after, 'p2', area('main'))).toBe(true);
    expect(partIsSame(after, before, 'p2', area('main'))).toBe(true);
  });

  it('sees placeholders that went, in their area only', () => {
    const slots = (placeholders: boolean): KeyFramesSide =>
      sideOf(blocks, withFrame(blocks.answer, 'k2', () => ({ areas: { template: 'header-main' }, contents: { header: { ids: ['heading'] }, main: { arrange: 'slots', ids: ['brief', 'call'], count: 5, placeholders } } })));
    const [before, after] = [slots(true), slots(false)];
    expect([area('main'), area('header'), element('brief')].map((part) => partIsSame(before, after, 'k2', part))).toEqual([false, true, true]);
  });

  it('sees a connector to another area that went, in both areas and in neither element', () => {
    const link: Element = { id: 'link', content: { kind: 'connector', fromId: 'brief', toId: 'pen', arrow: 'end' } };
    const before = withAdded(BLOCKS, 'k2', link, { x: 0, y: 0, width: 0, height: 0, opacity: 1, draw: 1 });
    expect([area('rail'), area('main'), area('header'), element('brief'), element('pen')].map((part) => partIsSame(before, BLOCKS, 'k2', part))).toEqual([false, false, true, true, true]);
  });

  it('sees a path with another tone, in the area its centre is in', () => {
    const curve = (tone: 'primary' | 'warning'): KeyFramesSide =>
      withAdded(BLOCKS, 'k2', { id: 'curve', tone, content: { kind: 'path', points: [{ x: 0, y: 0 }, { x: 1, y: 1 }] } }, { x: 300, y: 300, width: 400, height: 200, opacity: 1, draw: 1 });
    expect([area('main'), area('rail'), area('header')].map((part) => partIsSame(curve('primary'), curve('warning'), 'k2', part))).toEqual([false, true, true]);
    expect(partIsSame(curve('primary'), curve('primary'), 'k2', area('main'))).toBe(true);
  });

  it('knows a text the engine gave another number', () => {
    const titled = (answer: Json, id: string, title?: string): Json =>
      withFrame(answer, id, (snapshot) => ({ contents: { header: { ids: ['title'] }, ...(snapshot.contents as Json) }, ...(title === undefined ? {} : { texts: { title } }) }));
    const answerWith = (p3?: string): Json => titled(titled(parcel.answer as Json, 'p3', p3), 'p4', 'The next day');
    const [before, after] = [sideOf(parcel, answerWith('At the door')), sideOf(parcel, answerWith())];
    expect(matchedElementId(before, after, 'p4', 'title--text-3')).toBe('title--text-2');
    expect(partIsSame(before, after, 'p4', element('title--text-3'))).toBe(true);
    expect(partIsSame(before, after, 'p4', area('header'))).toBe(true);
    expect(matchedElementId(before, after, 'p3', 'title--text-2')).toBeNull();
    expect(partIsSame(before, after, 'p3', element('title--text-2'))).toBe(false);
  });
});
