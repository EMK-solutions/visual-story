import { describe, expect, it } from 'vitest';
import type { SnapshotArea } from '../areas/types';
import type { DrawingNode } from '../drawing';
import { KEY_FRAMES_FIXTURES, type KeyFramesFixture } from '../fixtures/key-frames';
import { KEY_FRAMES_BLOCKS_FIXTURE } from '../fixtures/key-frames-blocks';
import { KEY_FRAMES_VARIANTS_FIXTURE } from '../fixtures/key-frames-variants';
import { assembleKeyFrames } from '../key-frames/assemble';
import { clickedPart, frameParts, isSamePart, outerPart, partInAnswer, partPath, partsAt, type FramePart, type FramePartRef, type FramePartsSide } from '../key-frames/parts';
import { SEEN_OPACITY } from '../key-frames/types';
import { isStrokeContent } from '../kinds';
import { resolveWorldStates } from '../nesting';
import { DEMO_FRAME, SCHEMA_VERSION, type Element, type ElementState, type Project, type Snapshot } from '../types';

const { parcel, shops } = KEY_FRAMES_FIXTURES;

function sideOf(fixture: KeyFramesFixture): FramePartsSide {
  const { project, sheet } = assembleKeyFrames(fixture.answer, fixture.segments, 'parts');
  if (project === null || sheet === null) throw new Error('The answer did not assemble.');
  return { project, sheet };
}

const BLOCKS = sideOf(KEY_FRAMES_BLOCKS_FIXTURE);
const SHOPS = sideOf(shops);

type Json = Record<string, unknown>;
/** The blocks fixture with other templates; `change` gets the children of the card template `step`. */
function blocksWith(change: (children: Json[]) => Json[], more: Json = {}): FramePartsSide {
  const answer = KEY_FRAMES_BLOCKS_FIXTURE.answer as Json;
  const templates = answer.templates as Record<string, Json>;
  const step = templates.step as Json;
  const content = step.content as Json;
  const changed = { ...step, content: { ...content, children: change(content.children as Json[]) } };
  return sideOf({ ...KEY_FRAMES_BLOCKS_FIXTURE, answer: { ...answer, templates: { ...templates, ...more, step: changed } } as KeyFramesFixture['answer'] });
}
/** Cards whose children the model called as the engine calls new words of a text. */
const NUMBERED = blocksWith((children) => children.map((child, index) => ({ ...child, id: `text-${index + 1}` })));
/** Cards that hold a copy of another template. */
const NESTED = blocksWith(([number, label]) => [number as Json, { id: 'tag', use: 'badge', with: { word: '{{label}}' }, box: label?.box }], {
  badge: { content: { kind: 'panel', type: 'card', width: 100, height: 60, paper: 'dark', children: [{ id: 'word', content: { kind: 'text', text: '{{word}}', style: 'title' }, box: { x: 5, y: 5, width: 90, height: 50 } }] } },
});

const area = (id: string): FramePartRef => ({ kind: 'area', id });
const element = (id: string): FramePartRef => ({ kind: 'element', id });
const flat = (parts: readonly FramePart[]): FramePart[] => parts.flatMap((part) => [part, ...flat(part.children)]);
const idsOf = (parts: readonly FramePart[]): string[] => parts.map(({ id }) => id);
/** The tree as nested ids; a part without children is its id alone. */
type Outline = string | [string, Outline[]];
const outline = (parts: readonly FramePart[]): Outline[] => parts.map(({ id, children }) => (children.length === 0 ? id : [id, outline(children)]));
function found(parts: readonly FramePart[], ref: FramePartRef): FramePart {
  const part = partPath(parts, ref).at(-1);
  if (part === undefined) throw new Error(`No part ${ref.kind} "${ref.id}".`);
  return part;
}
const middle = ({ box }: FramePart): { x: number; y: number } => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });

/** A state in shares of the 1920 × 1080 frame. */
const at = (x: number, y: number, width: number, height: number, more: Partial<ElementState> = {}): ElementState => ({
  x: x * DEMO_FRAME.designWidth,
  y: y * DEMO_FRAME.designHeight,
  width: width * DEMO_FRAME.designWidth,
  height: height * DEMO_FRAME.designHeight,
  opacity: 1,
  ...more,
});
/** The box of a child, in shares of its parent. */
const within = (x: number, y: number, width: number, height: number, more: Partial<ElementState> = {}): ElementState => ({ x, y, width, height, opacity: 1, ...more });
const areaAt = (name: string, box: ElementState, more: Partial<SnapshotArea> = {}): SnapshotArea => ({
  name,
  role: 'main',
  level: 1,
  box: { x: box.x, y: box.y, width: box.width, height: box.height },
  ...more,
});
const words = (id: string, text: string, parentId?: string, style: 'title' | 'caption' = 'caption'): Element => ({ id, content: { kind: 'text', text, style }, ...(parentId ? { parentId } : {}) });
const plate = (id: string, parentId?: string): Element => ({ id, content: { kind: 'plate' }, ...(parentId ? { parentId } : {}) });
const group = (id: string): Element => ({ id, content: { kind: 'group' } });

/** A project with one key frame, `k`. */
function sideWith(elements: Element[], snapshot: Omit<Snapshot, 'id' | 'title'>, keyVisuals: FramePartsSide['sheet']['keyVisuals'] = []): FramePartsSide {
  const project: Project = {
    schemaVersion: SCHEMA_VERSION,
    frame: DEMO_FRAME,
    speech: { segments: [{ id: 's1', text: 'One.', durationSeconds: 2 }] },
    story: {
      id: 'story',
      elements,
      snapshots: [{ id: 'k', title: 'K', ...snapshot }],
      sceneIds: ['one'],
      scenes: { one: { id: 'one', beats: [{ id: 'b1', snapshotId: 'k', speechSegmentId: 's1' }] } },
      transitions: [],
    },
  };
  return { project, sheet: { keyVisuals } };
}

describe('frameParts: assembled storyboards', () => {
  it('gives the areas of a frame with the elements in them, and names for people', () => {
    const parts = frameParts(BLOCKS, 'k2');
    expect(outline(parts)).toEqual([
      ['header', ['heading']],
      ['main', ['pen']],
      [
        'rail',
        [
          ['brief', ['brief--number', 'brief--label']],
          ['call', ['call--number', 'call--label']],
          ['offer', ['offer--number', 'offer--label']],
          'brief-ring',
        ],
      ],
    ]);
    expect(parts.map(({ name }) => name)).toEqual(['Header', 'Main', 'Rail']);
    const nameOf = (id: string): string => found(parts, element(id)).name;
    expect(['brief', 'call', 'brief-ring', 'pen', 'heading', 'brief--number'].map(nameOf)).toEqual(['The brief step', 'Call', 'Brief ring', 'Pen', 'Three steps to a hire', '01']);
  });

  it('gives the elements a close camera shows directly under a frame without areas, with boxes in the view', () => {
    const parts = frameParts(SHOPS, 'p2');
    expect(outline(parts)).toEqual(['shop-old', 'old-label', 'old-detail']);
    const { box } = found(parts, element('shop-old'));
    expect(box.x).toBeCloseTo(0.3958, 4);
    expect(box.y).toBeCloseTo(0.2037, 4);
    expect(box.width).toBeCloseTo(0.2083, 4);
    expect(box.height).toBeCloseTo(0.3704, 4);
  });

  it.each([
    ['parcel', sideOf(parcel)],
    ['shops', SHOPS],
    ['blocks', BLOCKS],
    ['variants', sideOf(KEY_FRAMES_VARIANTS_FIXTURE)],
  ])('holds every seen element of %s exactly once, in every frame', (_name, side) => {
    const { elements, snapshots } = side.project.story;
    expect(snapshots.length).toBeGreaterThan(0);
    for (const snapshot of snapshots) {
      const world = resolveWorldStates(elements, snapshot.states);
      const camera = snapshot.camera ?? { x: 0, y: 0, width: DEMO_FRAME.designWidth, height: DEMO_FRAME.designHeight };
      const seen = elements.filter(({ id, content }) => {
        const state = world[id];
        if (state === undefined || state.opacity <= SEEN_OPACITY || isStrokeContent(content) || /--(area|divider|slot)(-\d+)?$/.test(id)) return false;
        return state.x < camera.x + camera.width && state.x + state.width > camera.x && state.y < camera.y + camera.height && state.y + state.height > camera.y;
      });
      const inTree = flat(frameParts(side, snapshot.id)).filter(({ kind }) => kind === 'element');
      expect(idsOf(inTree).sort()).toEqual(seen.map(({ id }) => id).sort());
    }
  });

  it('gives nothing for a frame the project does not have', () => {
    expect(frameParts(BLOCKS, 'k9')).toEqual([]);
  });
});

describe('frameParts: what is a part, and where it hangs', () => {
  it('puts an area inside its parent before the elements, and keeps an empty one', () => {
    const areas = [
      areaAt('main', at(0, 0, 1, 1), { ids: ['b', 'a'] }),
      areaAt('aside-l', at(0, 0, 0.3, 1), { level: 2, parent: 'main', ids: ['c'] }),
      areaAt('empty', at(0.7, 0, 0.3, 1), { level: 2, parent: 'main', ids: [] }),
    ];
    const states = { a: at(0.4, 0.1, 0.1, 0.1), b: at(0.5, 0.1, 0.1, 0.1), c: at(0.1, 0.1, 0.1, 0.1) };
    const parts = frameParts(sideWith([plate('a'), plate('b'), plate('c')], { states, areas }), 'k');
    expect(outline(parts)).toEqual([['main', [['aside-l', ['c']], 'empty', 'b', 'a']]]);
    expect(found(parts, area('aside-l')).name).toBe('Aside l');
  });

  it('leaves out what the engine drew, and lines', () => {
    const drawn = ['main--area', 'main--area-2', 'view--divider-1', 'steps--slot-1'];
    const line: Element = { id: 'line', content: { kind: 'connector', fromId: 'a', toId: 'main--area' } };
    const box = at(0.1, 0.1, 0.5, 0.5);
    const states = Object.fromEntries(['a', 'line', ...drawn].map((id) => [id, box]));
    const parts = frameParts(sideWith([plate('a'), line, ...drawn.map((id) => plate(id))], { states }), 'k');
    expect(idsOf(flat(parts))).toEqual(['a']);
  });

  it('keeps a child and a part of a template copy that the model named "area"', () => {
    const elements: Element[] = [group('card'), plate('card--area', 'card'), { ...plate('step--area'), template: { id: 'step', part: 'area' } }, plate('main--area')];
    const states = { card: at(0, 0, 0.4, 0.4), 'card--area': within(0, 0, 0.5, 0.5), 'step--area': at(0.5, 0.5, 0.2, 0.2), 'main--area': at(0, 0, 1, 1) };
    expect(outline(frameParts(sideWith(elements, { states }), 'k'))).toEqual([['card', ['card--area']], 'step--area']);
  });

  it('cuts a box at the edge of the view, and leaves out one beside it', () => {
    const states = { half: at(0.4, 0.4, 0.2, 0.2), beside: at(0.8, 0.8, 0.1, 0.1) };
    const camera = { x: 960, y: 0, width: 480, height: 540 };
    const parts = frameParts(sideWith([plate('half'), plate('beside')], { states, camera }), 'k');
    expect(idsOf(parts)).toEqual(['half']);
    const { box } = found(parts, element('half'));
    expect([box.x, box.y, box.width, box.height].map((value) => Number(value.toFixed(6)))).toEqual([0, 0.8, 0.4, 0.2]);
  });

  it('hides the children of an unseen group, but not one that is seen on its own: that hangs in the group\'s area', () => {
    const elements = [group('set'), plate('inside', 'set'), plate('out', 'set')];
    const states = { set: at(0.1, 0.1, 0.4, 0.4, { opacity: 0 }), inside: within(0, 0, 0.5, 0.5), out: at(0.6, 0.6, 0.1, 0.1, { detached: true }) };
    const parts = frameParts(sideWith(elements, { states, areas: [areaAt('main', at(0, 0, 1, 1), { ids: ['set'] })] }), 'k');
    expect(outline(parts)).toEqual([['main', ['out']]]);
  });

  it('takes a tilted map as one part, and a flat one with what is on it', () => {
    const elements: Element[] = [
      { id: 'map', content: { kind: 'map', map: 'western-europe' } },
      { id: 'swiss', content: { kind: 'map-region', region: 'western-europe/CH' }, parentId: 'map' },
      words('swiss-name', 'Switzerland', 'swiss'),
      { id: 'bern', content: { kind: 'marker', lon: 7.4, lat: 46.9 }, parentId: 'map' },
    ];
    const statesAt = (tilt: number): Record<string, ElementState> => ({
      map: at(0, 0, 1, 1, { tilt }),
      swiss: within(0.4, 0.4, 0.2, 0.2),
      'swiss-name': within(0.2, 0.2, 0.5, 0.5),
      bern: within(0.45, 0.45, 0.02, 0.02),
    });
    expect(outline(frameParts(sideWith(elements, { states: statesAt(30) }), 'k'))).toEqual(['map']);
    expect(outline(frameParts(sideWith(elements, { states: statesAt(0) }), 'k'))).toEqual([['map', [['swiss', ['swiss-name']], 'bern']]]);
  });
});

describe('frameParts: names', () => {
  const cardStates = { 'role-card': at(0.1, 0.1, 0.4, 0.4), one: within(0, 0, 1, 0.3), two: within(0, 0.3, 1, 0.3), three: within(0, 0.6, 1, 0.3) };
  const nameOfCard = (...texts: Element[]): string => found(frameParts(sideWith([group('role-card'), ...texts], { states: cardStates }), 'k'), element('role-card')).name;

  it('calls a card by its title, else its first words with a letter, else its id', () => {
    expect(nameOfCard(words('one', '01', 'role-card'), words('two', 'By Monday', 'role-card'), words('three', 'Brief', 'role-card', 'title'))).toBe('Brief');
    expect(nameOfCard(words('one', '01', 'role-card'), words('two', 'By Monday', 'role-card'))).toBe('By Monday');
    expect(nameOfCard(words('one', '01', 'role-card'))).toBe('Role card');
  });

  const drawn = (id: string, ...parts: DrawingNode[]): Element => ({ id, content: { kind: 'drawing', width: 200, height: 100, parts }, parentId: 'role-card' });
  const letters = (text: string): DrawingNode => ({ tag: 'text', attrs: { x: 0, y: 40, fontSize: 40 }, text });
  const line: DrawingNode = { tag: 'line', attrs: { x1: 0, y1: 0, x2: 9, y2: 9, stroke: 'tone:ink' } };

  it('calls a drawing by the words in it, in drawn order and in its groups too, and the card that holds it as well', () => {
    const label = drawn('one', letters('Customer'), line, { tag: 'g', children: [letters('portal')] });
    const parts = frameParts(sideWith([group('role-card'), label], { states: cardStates }), 'k');
    expect(found(parts, element('one')).name).toBe('Customer portal');
    expect(found(parts, element('role-card')).name).toBe('Customer portal');
    expect(nameOfCard(label, words('two', 'Brief', 'role-card', 'title'))).toBe('Brief');
  });

  it('keeps the words of the id for a drawing without a letter in it', () => {
    const parts = frameParts(sideWith([group('role-card'), drawn('one', line, letters('01')), drawn('two', line)], { states: cardStates }), 'k');
    expect(['one', 'two', 'role-card'].map((id) => found(parts, element(id)).name)).toEqual(['One', 'Two', 'Role card']);
  });

  it('puts a name on one line and cuts it at 60 characters', () => {
    const elements = [words('long', 'x'.repeat(61)), words('lines', 'Two\nlines')];
    const parts = frameParts(sideWith(elements, { states: { long: at(0, 0, 1, 0.2), lines: at(0, 0.3, 1, 0.2) } }), 'k');
    expect(parts.map(({ name }) => name)).toEqual([`${'x'.repeat(59)}…`, 'Two lines']);
  });

  it('keeps the names of the texts in a key visual that is a card, also when their ids look numbered', () => {
    const parts = frameParts(NUMBERED, 'k2');
    expect(['brief', 'brief--text-1', 'brief--text-2'].map((id) => found(parts, element(id)).name)).toEqual(['The brief step', '01', 'Brief']);
  });

  it('gives a numbered text the name of its key visual, and an icon the words of its id', () => {
    const elements: Element[] = [words('claim', 'Old words'), words('claim--text-2', 'New words'), { id: 'old_shop', content: { kind: 'icon', icon: 'lucide:store' } }];
    const visual = { id: 'claim', name: 'The claim', role: 'Said twice.', elementId: 'claim', frames: ['k'] };
    const parts = frameParts(sideWith(elements, { states: { 'claim--text-2': at(0, 0, 1, 0.2), old_shop: at(0, 0.3, 0.2, 0.2) } }, [visual]), 'k');
    expect(parts.map(({ name }) => name)).toEqual(['The claim', 'Old shop']);
  });
});

describe('partPath, outerPart, isSamePart', () => {
  const parts = frameParts(BLOCKS, 'k2');

  it('goes from the area to the text and back out', () => {
    expect(idsOf(partPath(parts, element('brief--label')))).toEqual(['rail', 'brief', 'brief--label']);
    expect(outerPart(parts, element('brief--label'))?.id).toBe('brief');
    expect(outerPart(parts, element('brief'))).toMatchObject(area('rail'));
    expect(outerPart(parts, area('rail'))).toBeNull();
  });

  it('finds nothing for a part that is not there', () => {
    expect(partPath(parts, element('star'))).toEqual([]);
    expect(partPath(parts, area('brief'))).toEqual([]);
    expect(outerPart(parts, element('star'))).toBeNull();
  });

  it('compares kind and id', () => {
    expect(isSamePart(area('main'), area('main'))).toBe(true);
    expect(isSamePart(area('main'), element('main'))).toBe(false);
    expect(isSamePart(area('main'), null)).toBe(false);
    expect(isSamePart(null, null)).toBe(true);
  });
});

describe('partsAt, clickedPart', () => {
  const parts = frameParts(BLOCKS, 'k2');
  const onLabel = middle(found(parts, element('brief--label')));

  it('selects the card, then its text, then what lies under the card, and stays there', () => {
    expect(idsOf(partsAt(parts, onLabel))).toEqual(['brief', 'brief--label', 'brief-ring']);
    expect(clickedPart(parts, onLabel, null)?.id).toBe('brief');
    expect(clickedPart(parts, onLabel, element('brief'))?.id).toBe('brief--label');
    expect(clickedPart(parts, onLabel, element('brief--label'))?.id).toBe('brief-ring');
    expect(clickedPart(parts, onLabel, element('brief-ring'))?.id).toBe('brief-ring');
  });

  it('starts at the first again when another part is selected', () => {
    expect(clickedPart(parts, onLabel, element('call'))?.id).toBe('brief');
    expect(clickedPart(parts, onLabel, area('rail'))?.id).toBe('brief');
  });

  it('gives the area on an empty place of it, and nothing in the margin', () => {
    const [brief, call] = [found(parts, element('brief')).box, found(parts, element('call')).box];
    const between = { x: (brief.x + brief.width + call.x) / 2, y: brief.y + brief.height / 2 };
    expect(clickedPart(parts, between, null)).toMatchObject(area('rail'));
    expect(clickedPart(parts, between, area('rail'))).toMatchObject(area('rail'));
    expect(partsAt(parts, { x: 0.001, y: 0.001 })).toEqual([]);
    expect(clickedPart(parts, { x: 0.001, y: 0.001 }, null)).toBeNull();
  });

  it('gives the innermost of areas in areas', () => {
    const areas = [areaAt('main', at(0, 0, 1, 1)), areaAt('side', at(0, 0, 0.3, 1), { level: 2, parent: 'main' })];
    const nested = frameParts(sideWith([], { states: {}, areas }), 'k');
    expect(idsOf(partsAt(nested, { x: 0.1, y: 0.5 }))).toEqual(['side']);
    expect(idsOf(partsAt(nested, { x: 0.6, y: 0.5 }))).toEqual(['main']);
  });

  it('reaches a small element before the large one it lies on, whichever comes first in the story, and counts the edge', () => {
    const states = { small: at(0.25, 0.25, 0.125, 0.125), large: at(0, 0, 0.5, 0.5) };
    const laid = frameParts(sideWith([plate('small'), plate('large')], { states }), 'k');
    expect(idsOf(partsAt(laid, { x: 0.3, y: 0.3 }))).toEqual(['small', 'large']);
    expect(idsOf(partsAt(laid, { x: 0.5, y: 0.5 }))).toEqual(['large']);
  });

  it('reaches the later of two equal boxes first', () => {
    const states = { first: at(0, 0, 0.5, 0.5), second: at(0, 0, 0.5, 0.5) };
    const laid = frameParts(sideWith([plate('first'), plate('second')], { states }), 'k');
    expect(idsOf(partsAt(laid, { x: 0.3, y: 0.3 }))).toEqual(['second', 'first']);
  });

  it('reaches a child that stands beside its parent', () => {
    const states = { set: at(0, 0, 0.2, 0.2), out: at(0.6, 0.6, 0.2, 0.2, { detached: true }) };
    const laid = frameParts(sideWith([group('set'), plate('out', 'set')], { states, areas: [areaAt('main', at(0, 0, 1, 1), { ids: ['set'] })] }), 'k');
    expect(idsOf(partsAt(laid, { x: 0.7, y: 0.7 }))).toEqual(['out']);
  });
});

describe('partInAnswer', () => {
  const { project } = sideWith([group('head'), words('head--title', 'Title', 'head'), group('card'), words('note', 'Note', 'card'), words('claim', 'Old words'), words('claim--text-2', 'New words')], { states: {} });

  it.each([
    ['an area', BLOCKS.project, area('rail'), 'area "rail"'],
    ['a part of a template copy', BLOCKS.project, element('brief--label'), 'part "label" of element "brief" (template "step")'],
    ['a template copy', BLOCKS.project, element('brief'), 'element "brief" (a copy of the template "step")'],
    ['a part of a template copy whose id looks numbered', NUMBERED.project, element('call--text-2'), 'part "text-2" of element "call" (template "step")'],
    ['a copy inside a copy', NESTED.project, element('brief--tag'), 'part "tag" of element "brief"'],
    ['a child of a group whose id looks numbered', sideWith([group('card'), words('card--text-2', 'Two', 'card')], { states: {} }).project, element('card--text-2'), 'part "text-2" of element "card"'],
    ['a child a panel preset made', project, element('head--title'), 'part "title" of element "head"'],
    ['another child', project, element('note'), 'element "note" inside element "card"'],
    ['any other element', project, element('card'), 'element "card"'],
    ['an id the project does not have', project, element('gone'), 'element "gone"'],
    ['a numbered text, by the id the model wrote', project, element('claim--text-2'), 'element "claim"'],
  ])('names %s', (_what, inProject, part, expected) => {
    expect(partInAnswer(inProject, part)).toBe(expected);
  });
});
