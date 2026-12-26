import { describe, expect, it } from 'vitest';
import { assembleFreeStory } from '../free/story';
import { assembleKeyFrames } from '../key-frames/assemble';

/**
 * Contents the layout can not measure are faults with the element's id and what to write (RS P5.fix). The layout runs
 * before the project is validated, so a figure without a label threw "text is not iterable" there.
 */

type Json = Record<string, unknown>;

const SEGMENTS = [{ id: 's1', text: 'One line of it.' }];
const title = { id: 'title', content: { kind: 'text', text: 'The title', style: 'title' } };
const FIGURE = { kind: 'figure', value: 4, label: 'hours', suffix: ' h' };

const box = (x: number, y: number, width: number, height: number) => ({ x, y, width, height, opacity: 1 });
const area = (template: string, contents: Json): Json => ({ areas: { template }, contents });
/** The element `x` where a picture can hold it. */
const PLACES: Record<string, Json> = {
  'a main area': area('header-main', { header: { ids: ['title'] }, main: { arrange: 'row', ids: ['x'] } }),
  'a header': area('header-main', { header: { ids: ['x'] }, main: { ids: ['title'] } }),
  'a free picture': { states: { title: box(60, 60, 900, 110), x: box(200, 300, 600, 400) } },
};

function answerWith(element: Json, place: string, templates?: Json): Json {
  return {
    title: 'T',
    elements: [title, { id: 'x', ...element }],
    ...(templates ? { templates } : {}),
    snapshots: [{ id: 'p1', title: 'P', kind: 'key', ...PLACES[place] }],
    scenes: [{ id: 's', title: 'S', beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }] }],
  };
}

const ASSEMBLERS = {
  story: (answer: Json) => assembleFreeStory({ ...answer, transitions: [] }, SEGMENTS, 'x', {}),
  'key frames': (answer: Json) => assembleKeyFrames({ ...answer, keyVisuals: [] }, SEGMENTS, 'x', {}),
};
type Assembler = keyof typeof ASSEMBLERS;
const EVERYWHERE = (Object.keys(ASSEMBLERS) as Assembler[]).flatMap((assembler) => Object.keys(PLACES).map((place) => [assembler, place] as const));

const faultsOf = (content: unknown, place = 'a main area', assembler: Assembler = 'story'): string[] => {
  const result = ASSEMBLERS[assembler](answerWith({ content }, place));
  expect(result.project).toBeNull();
  return result.faults;
};

const panelWith = (content: unknown, type = 'card'): Json => ({
  kind: 'panel', type, width: 480, height: 200, ...(type === 'bar' ? { sizing: { height: 'hug' } } : {}),
  children: [{ id: 'child', content, box: { x: 20, y: 20, width: 440, height: 160 } }],
});

describe('contents the layout can not measure', () => {
  it.each(EVERYWHERE)('%s: faults a figure without a label in %s', (assembler, place) => {
    const { label: _label, ...content } = FIGURE;
    expect(faultsOf(content, place, assembler)).toContain('Element "x": a figure needs a "label", the words beside its number: write "label": "…" in its "content".');
  });

  it.each(EVERYWHERE)('%s: builds the same figure with a label in %s', (assembler, place) => {
    expect(ASSEMBLERS[assembler](answerWith({ content: FIGURE }, place)).project).not.toBeNull();
  });

  it.each([
    ['text', { kind: 'text', style: 'title' }, 'a text needs a "text"'],
    ['body', { kind: 'text', text: 7, style: 'body' }, 'the "text" of a text is 7; write words in quotes'],
    ['caption', { kind: 'text', text: null, style: 'caption' }, 'the "text" of a text is null'],
    ['stat', { kind: 'stat', value: 4 }, 'a stat needs a "label"'],
    ['figure with a list', { ...FIGURE, label: [] }, 'the "label" of a figure is a list'],
    ['suffix', { ...FIGURE, suffix: 3 }, 'the "suffix" of a figure is 3'],
    ['value', { ...FIGURE, value: '4' }, 'the "value" of a figure is "4"; write a number without quotes'],
    ['no value', { kind: 'figure', label: 'hours' }, 'the "value" of a figure is missing'],
    ['decimals', { ...FIGURE, decimals: 'one' }, '"decimals" is "one"; write a whole number from 0 to 6'],
    ['preset decimals', { kind: 'panel', type: 'tile', preset: 'figure', value: 4, decimals: {} }, '"decimals" is an object'],
    ['chip', { kind: 'chip' }, 'a chip needs a "text"'],
    ['shape', { kind: 'shape', shape: 'pill', label: 3 }, 'the "label" of a shape is 3'],
    ['icon-label', { kind: 'icon-label', icon: 'lucide:user' }, 'an icon-label needs a "label"'],
    ['detail', { kind: 'detail', icon: 'lucide:user', title: 'People', body: 3 }, 'the "body" of a detail is 3'],
    ['copy', { kind: 'copy', title: 'People' }, 'a copy needs a "body"'],
    ['lane', { kind: 'lane' }, 'a lane needs a "title"'],
    ['card title', { kind: 'card', title: 5 }, 'the "title" of a card is 5'],
    ['card caption', { kind: 'card', title: 'People', caption: null }, 'the "caption" of a card is null'],
    ['card flag', { kind: 'card', title: 'People', flag: { text: 5 } }, 'the "flag" of a card is an object'],
    ['card variant', { kind: 'card', title: 'People', variant: 'wide' }, 'the "variant" of a card is "wide"; write one of icon-left'],
    ['list items', { kind: 'list', items: 'One' }, 'the "items" of a list are "One"'],
    ['list item', { kind: 'list', items: ['One', 2] }, 'Element "x", item 2 is 2'],
    ['list row', { kind: 'list', items: [{ icon: 'lucide:user' }] }, 'Element "x", item 1: an item needs a "title"'],
    ['kind', { kind: 'title', text: 'Hi' }, 'the "kind" of its content is "title", which does not exist; write one of text, figure, panel'],
    ['panel type as kind', { kind: 'bar' }, 'write "kind": "panel" with "type": "bar"'],
    ['no kind', { text: 'Hi' }, 'the "kind" of its content is missing'],
    ['no content', 'Hi', 'it needs a "content"'],
  ])('faults a wrong %s', (_name, content, words) => {
    const faults = faultsOf(content);
    expect(faults[0]).toMatch(/^Element "x"/);
    expect(faults[0]).toContain(words);
  });

  it.each(['card', 'bar'])('names the child of a %s panel', (type) => {
    for (const place of ['a main area', 'a free picture']) {
      expect(faultsOf(panelWith({ kind: 'text', style: 'body' }, type), place)[0]).toMatch(/^Element "child": a text needs a "text"/);
      expect(faultsOf(panelWith({ kind: 'figure', value: 4 }, type), place)[0]).toMatch(/^Element "child": a figure needs a "label"/);
    }
  });

  it('names the copy of a template with a number, null or nothing for its words', () => {
    const templates = { number: { content: { kind: 'figure', value: '{{value}}', label: '{{label}}' } }, bare: { content: { kind: 'figure', value: 4 } } };
    const built = (words: Json) => ASSEMBLERS.story(answerWith({ use: 'number', with: { value: 4, ...words } }, 'a main area', templates));
    expect(built({ label: 'hours' }).project).not.toBeNull();
    expect(built({ label: 12 }).faults[0]).toContain('Element "x": the "label" of a figure is 12');
    expect(built({ label: null }).faults[0]).toContain('the "label" of a figure is null');
    expect(ASSEMBLERS.story(answerWith({ use: 'bare' }, 'a main area', templates)).faults[0]).toMatch(/^Element "x": a figure needs a "label"/);
  });

  const LEGEND = { id: 'x', content: { kind: 'legend', mapId: 'map' } };
  const withMap = (...maps: Json[]): Json => {
    const answer = answerWith(LEGEND, 'a main area');
    return { ...answer, elements: [...(answer.elements as Json[]), ...maps] };
  };

  it.each([
    ['no map', [], 'the "mapId" of a legend is "map", which is no map; write the id of the map it explains'],
    ['an element that is no map', [{ id: 'map', content: { kind: 'text', text: 'Map', style: 'body' } }], 'is "map", which is no map'],
    ['a map without a scale', [{ id: 'map', content: { kind: 'map', map: 'western-europe' } }], 'the map "map" has no colour scale to explain; give the map "scale"'],
    ['a scale without its steps', [{ id: 'map', content: { kind: 'map', map: 'western-europe', scale: { min: 0, max: 9 } } }], 'the map "map" has no colour scale to explain'],
  ])('names a legend with %s', (_name, maps, fault) => {
    for (const assemble of Object.values(ASSEMBLERS)) {
      const { project, faults } = assemble(withMap(...maps));
      expect(project).toBeNull();
      expect(faults.filter((each) => each.startsWith('Element "x"')).join()).toContain(fault);
    }
  });

  it('measures the legend of a map with a colour scale', () => {
    const map = { id: 'map', content: { kind: 'map', map: 'western-europe', scale: { min: 0, max: 9, breaks: [3, 6] } } };
    expect(ASSEMBLERS.story(withMap(map)).faults.filter((fault) => fault.includes('legend') || fault.includes('scale'))).toEqual([]);
  });

  it('lists every element at once', () => {
    const faults = faultsOf({ ...panelWith({ kind: 'text' }), children: [{ id: 'a', content: { kind: 'text' } }, { id: 'b', content: { kind: 'figure', value: 1 } }] });
    expect(faults.map((fault) => fault.split(':')[0])).toEqual(['Element "a"', 'Element "b"']);
  });

  it.each([
    ['an empty label', { ...FIGURE, label: '' }],
    ['a detail without a body', { kind: 'detail', icon: 'lucide:user', title: 'People' }],
    ['a preset without its words', { kind: 'panel', type: 'tile', preset: 'figure', value: 4 }],
    ['a card with a null body', { kind: 'card', title: 'People', body: null }],
  ])('still builds %s', (_name, content) => {
    expect(ASSEMBLERS.story(answerWith({ content }, 'a main area')).project).not.toBeNull();
  });
});
