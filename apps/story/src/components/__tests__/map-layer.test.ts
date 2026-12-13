import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { compileScript, levelsOver, parseScript, resolveWorldStates, type Element, type ElementState, type Project, type Snapshot } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { mapLayer } from '../map-layer';

const SCRIPTS = path.resolve(__dirname, '../../../scripts');
const compiled = (name: string): Project => compileScript(parseScript(JSON.parse(readFileSync(path.join(SCRIPTS, name), 'utf8'))));
/** Demos with a map: every one that names a built-in map. */
const DEMOS = readdirSync(SCRIPTS).filter((name) => name.endsWith('.script.json') && readFileSync(path.join(SCRIPTS, name), 'utf8').includes('"kind": "map"'));

/** The layers of one still. `looks`: other looks of some elements. */
function layers({ story }: Project, { states }: Snapshot, looks: Readonly<Record<string, Partial<ElementState>>> = {}): Record<string, number | undefined> {
  const world = resolveWorldStates(story.elements, states);
  const boxes = Object.fromEntries(Object.entries(world).map(([id, state]) => [id, { ...state, ...looks[id] }]));
  return Object.fromEntries(story.elements.filter(({ id }) => world[id]).map((element) => [element.id, mapLayer(story.elements, element, boxes, [{ states, world }])]));
}

const opened = compiled('uc-map-007.script.json');
const last = opened.story.snapshots.at(-1)!;

describe('maps that lie on each other', () => {
  const map = (id: string, name: string, parentId?: string): Element => ({ id, content: { kind: 'map', map: name }, ...(parentId ? { parentId } : {}) }) as Element;
  const bases = (...elements: Element[]): Array<number | undefined> => elements.map((element) => mapLayer(elements, element, {}, []));

  it('have a base for each level, the lowest for the map under all others', () => {
    expect(bases(map('europe', 'western-europe'))).toEqual([-10000]);
    expect(bases(map('cantons', 'ch/cantons'))).toEqual([-10000]);
    expect(bases(map('europe', 'western-europe'), map('cantons', 'ch/cantons'))).toEqual([-20000, -10000]);
    expect(bases(map('cantons', 'ch/cantons'), map('europe', 'western-europe'), map('second', 'western-europe'))).toEqual([-10000, -20000, -20000]);
    expect(bases(map('europe', 'western-europe'), map('cantons', 'ch/cantons', 'europe'))).toEqual([-10000, undefined]);
  });

  it('lie wholly over each other, and all of them under every other element', () => {
    const at = layers(opened, last);
    const idsOf = (mapId: string): string[] => opened.story.elements.filter(({ id, parentId }) => id === mapId || parentId === mapId || opened.story.elements.some((each) => each.id === parentId && each.parentId === mapId)).map(({ id }) => id).filter((id) => at[id] !== undefined);
    const [below, above] = [idsOf('europe'), idsOf('cantons')].map((ids) => ids.map((id) => at[id]!));
    expect(below!.length).toBeGreaterThan(13);
    expect(Math.max(...below!)).toBeLessThan(Math.min(...above!));
    expect(Math.max(...above!)).toBeLessThan(0);
  });

  it('show a lit canton over its neighbours and over Switzerland, and its name over all cantons', () => {
    const at = layers(opened, last, { 'europe-ch': { highlight: 1 } });
    const others = opened.story.elements.filter(({ id, parentId, content }) => parentId === 'cantons' && content.kind === 'region' && last.states[id]!.highlight === 0);
    expect(others).toHaveLength(23);
    for (const { id } of others) expect(at['cantons-zh']!).toBeGreaterThan(at[id]!);
    expect(at['cantons-ai']!).toBeGreaterThan(at['europe-ch']!);
    expect(at['cantons-zh-name']!).toBeGreaterThan(Math.max(at['cantons-zh']!, at['cantons-be']!));
  });
});

describe('the layers of one map', () => {
  it.each(DEMOS)('are the same as ever: %s', (name) => {
    const { elements } = compiled(name).story;
    const maps = elements.flatMap(({ content, parentId }) => (content.kind === 'map' && parentId == null ? [content.map] : []));
    const tops = maps.filter((each) => levelsOver(elements, each) === 0);
    expect(tops.length).toBeGreaterThan(0);
    if (maps.length === 1) expect(mapLayer(elements, elements.find(({ content }) => content.kind === 'map')!, {}, [])).toBe(-10000);
  });
});
