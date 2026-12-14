import { describe, expect, it } from 'vitest';
import mapZoom from '../../../../apps/story/scripts/uc-map-003.script.json';
import mapOffices from '../../../../apps/story/scripts/uc-map-012.script.json';
import library from '../../../../apps/story/scripts/uc-voice-001.script.json';
import type { Project } from '../types';
import { compileScript } from '../verbs/script';
import { arrivingItems } from '../voice/arrivals';
import { HEADING, PAYMENTS, headingStep, movesInto, rowStep, scriptStory, type TestElement, type TestStep } from './voice-helpers';

/** The new items of every move of a story, in order. */
const arrivals = (project: Project): string[][] => movesInto(project).map(({ move, lastSnapshotId }) => arrivingItems(project, move, lastSnapshotId).map(({ id }) => id));
const text = (id: string, parentId?: string): TestElement => ({ id, content: { kind: 'text', text: id }, ...(parentId ? { parentId } : {}) });
const row = (items: string[], more: Partial<Extract<TestStep, { verb: 'place' }>> = {}): TestStep => ({
  verb: 'place', reveal: 'together', picture: { body: { layout: 'row', items } }, lines: ['A line.'], ...more,
});

describe('the new items of a move', () => {
  it('are the four cards, each without its parts, in story order', () => {
    const story = scriptStory(PAYMENTS, [headingStep(), rowStep('Four cards.', ['fraud', 'checkout', 'invoices', 'refunds']), rowStep('The same again.')]);
    expect(arrivals(story)[0]).toEqual(['checkout', 'refunds', 'fraud', 'invoices']);
    expect(story.story.elements.map(({ id }) => id)).toContain('checkout-title');
    expect(arrivals(story).flat()).toHaveLength(4);
  });

  it('are a box without its children, and later a new child of the box that stays', () => {
    const box: TestElement[] = [{ id: 'box', content: { kind: 'group', layout: 'column' } }, text('one', 'box'), text('two', 'box'), text('three', 'box')];
    const withInside = (inside: string[]): TestStep => ({ verb: 'place', reveal: 'together', picture: { body: { layout: 'center', items: ['box'], inside: { box: inside } } }, lines: ['A line.'] });
    const story = scriptStory([HEADING, ...box], [headingStep(), withInside(['one']), withInside(['two', 'three'])]);
    expect(arrivals(story).filter((ids) => ids.length > 0)).toEqual([['box'], ['two', 'three']]);
  });

  it('are found when they slide in from outside the window, where they wait at full opacity', () => {
    const story = scriptStory([HEADING, text('one'), text('two')], [headingStep(), row(['one', 'two'], { enterFrom: 'left' })]);
    const { move, lastSnapshotId } = movesInto(story).at(-1)!;
    expect(story.story.snapshots.find(({ id }) => id === move.fromSnapshotId)?.states.one).toMatchObject({ opacity: 1 });
    expect(arrivingItems(story, move, lastSnapshotId).map(({ id }) => id)).toEqual(['one', 'two']);
  });

  it('leave out the lines between them', () => {
    const story = scriptStory([text('hub'), text('one'), text('two')], [row(['hub']), { verb: 'place', reveal: 'together', picture: { body: { layout: 'ring', main: 'hub', items: ['one', 'two'], connect: true } }, lines: ['A line.'] }]);
    expect(story.story.elements.filter(({ content }) => content.kind === 'connector')).toHaveLength(2);
    expect(arrivals(story).at(-1)).toEqual(['one', 'two']);
  });

  it('do not count what was there in the picture before, also when it fades out and in on the way', () => {
    const story = compileScript(library);
    const kindOf = new Map(story.story.elements.map(({ id, content }) => [id, content.kind]));
    const all = arrivals(story);
    expect(all.length).toBeGreaterThanOrEqual(12);
    for (const ids of all) {
      const kinds = ids.map((id) => kindOf.get(id));
      expect(new Set(kinds).size, ids.join(', ')).toBe(kinds.length);
    }
  });
});

describe('a move that cannot wait for single items', () => {
  const steps: TestStep[] = [headingStep(), rowStep('Four cards.')];
  const story = scriptStory(PAYMENTS, steps);
  const [{ move, lastSnapshotId }] = movesInto(story);
  const still = (id: string, change: (states: Project['story']['snapshots'][number]) => Partial<Project['story']['snapshots'][number]>): Project => ({
    ...story,
    story: { ...story.story, snapshots: story.story.snapshots.map((each) => (each.id === id ? { ...each, ...change(each) } : each)) },
  });
  const ids = (project: Project, changed = move): string[] => arrivingItems(project, changed, lastSnapshotId).map(({ id }) => id);

  it('is one with a camera that moves, but not by a rounding error', () => {
    expect(ids(still(move.toSnapshotId, () => ({ camera: { x: 100, y: 0, width: 1820, height: 1023.75 } })))).toEqual([]);
    expect(ids(still(move.toSnapshotId, () => ({ camera: { x: 1e-9, y: 0, width: 1920, height: 1080 } })))).toHaveLength(4);
  });

  it.each(['typing', 'counting'] as const)('is one into a still where something starts %s', (field) => {
    expect(ids(still(move.toSnapshotId, ({ states }) => ({ states: { ...states, heading: { ...states.heading, [field]: true } } })))).toEqual([]);
  });

  it('is one with a window for the opacity alone', () => {
    expect(ids(story, { ...move, timing: { ...move.timing, heading: { start: 0, end: 1, only: 'opacity' } } })).toEqual([]);
  });

  it('is one in which a map tips back', () => {
    const script = { id: 'tipping', elements: [{ id: 'europe', content: { kind: 'map', map: 'western-europe' } }, text('title')], start: { show: ['europe'], line: 'Here is Europe.' }, scenes: [{ title: 'Only', steps: [{ verb: 'tilt', map: 'europe', line: 'A closer look.' }] }] };
    const { story: compiled, ...rest } = compileScript(script);
    const comes = (europe: object[]): string[][] =>
      arrivals({ ...rest, story: { ...compiled, snapshots: compiled.snapshots.map((each, index) => ({ ...each, states: { ...each.states, europe: { ...compiled.snapshots[0]!.states.europe!, ...europe[index] }, title: { x: 60, y: 60, width: 400, height: 80, opacity: index } } })) } });
    expect(comes([{}, {}])).toEqual([['title']]);
    expect(comes([{ tilt: 45 }, { tilt: 45 }])).toEqual([['title']]);
    expect(comes([{}, { tilt: 45 }])).toEqual([[]]);
    // A map that goes keeps its tilt on the way.
    expect(comes([{ tilt: 45 }, { opacity: 0 }])).toEqual([['title']]);
  });

  it('is one in which a country rises', () => {
    const script = { id: 'rising', elements: [{ id: 'europe', content: { kind: 'map', map: 'western-europe', regions: ['FR'] } }, text('title')], start: { show: ['europe'], line: 'Here is Europe.' }, scenes: [{ title: 'Only', steps: [{ verb: 'highlight', on: ['europe-fr'], label: 'none', line: 'France.' }] }] };
    const { story: compiled, ...rest } = compileScript(script);
    const comes = (raise: number[], opacity = 1): string[][] =>
      arrivals({ ...rest, story: { ...compiled, snapshots: compiled.snapshots.map((each, index) => ({ ...each, states: { ...each.states, europe: { ...each.states.europe!, tilt: 45, ...(index === 1 ? { opacity } : {}) }, 'europe-fr': { ...each.states['europe-fr']!, highlight: 1, raise: raise[index] }, title: { x: 60, y: 60, width: 400, height: 80, opacity: index } } })) } });
    expect(comes([36, 36])).toEqual([['title']]);
    expect(comes([0, 36])).toEqual([[]]);
    // On a map that goes it stays as high as it was.
    expect(comes([36, 0], 0)).toEqual([['title']]);
  });

  it('is one with an unknown still', () => {
    expect(arrivingItems(story, move, 'nope')).toEqual([]);
    expect(ids(story, { ...move, fromSnapshotId: 'nope' })).toEqual([]);
    expect(ids(story, { ...move, toSnapshotId: 'nope' })).toEqual([]);
  });

  it.each([['with offices', mapOffices], ['with a zoom into a country', mapZoom]])('is every one of a map %s', (_, script) => {
    const all = arrivals(compileScript(script));
    expect(all.length).toBeGreaterThan(1);
    expect(all.flat()).toEqual([]);
  });
});
