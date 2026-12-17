import { describe, expect, it } from 'vitest';
import { APP_BOXES_SPEC, APP_CONTAINERS_SPEC, DEMO_FRAME, MEDIA_LIBRARY_SPEC, MEDIA_QUESTION_SPEC, PLATFORM_SPEC, applyVerb, commitStill, compileScript, compileStoryboardSpec, crowdedSnapshots, openScene, parseStoryboardSpec, pictureIssues, type VerbStep } from '../index';
import type { Element, ElementState, Project, Snapshot } from '../types';
import type { ScriptElement } from '../verbs/cards';
import type { PlacePicture, PlaceStep } from '../verbs/place-types';
import { cards, compile, draftOf } from './place-helpers';

const icon = (id: string, parentId?: string): Element => ({ id, content: { kind: 'icon', icon: 'lucide:box' }, ...(parentId ? { parentId } : {}) });
const box = (x: number, y: number, width = 100, height = 100, more: Partial<ElementState> = {}): ElementState => ({ x, y, width, height, opacity: 1, ...more });
const issues = (elements: Element[], states: Record<string, ElementState>, only?: string[], camera?: Snapshot['camera']) =>
  pictureIssues(elements, { states, ...(camera ? { camera } : {}) }, DEMO_FRAME, only && new Set(only));
const PAIR = [icon('a'), icon('b')];

describe('pictureIssues', () => {
  it('tolerates a 4% overlap and reports 6%', () => {
    expect(issues(PAIR, { a: box(100, 100), b: box(196, 100) })).toEqual([]);
    expect(issues(PAIR, { a: box(100, 100), b: box(194, 100) })).toEqual([{ kind: 'overlap', ids: ['a', 'b'], share: expect.closeTo(0.06) }]);
  });

  it('reports a group that only partly holds an element, or is not much larger', () => {
    const group: Element = { id: 'g', content: { kind: 'group' } };
    expect(issues([icon('a'), group], { a: box(380, 100), g: box(50, 50, 400, 400) })).toHaveLength(1);
    expect(issues([icon('a'), group], { a: box(100, 100), g: box(90, 90, 140, 140) })).toHaveLength(1);
  });

  it('measures the overlap against the smaller box', () => {
    expect(issues(PAIR, { a: box(100, 100, 1000, 800), b: box(1090, 100, 20, 20) })[0]).toMatchObject({ kind: 'overlap', share: expect.closeTo(0.5) });
  });

  it('tolerates a box 4% outside the view and reports 6%', () => {
    expect(issues(PAIR, { a: box(-4, 100) })).toEqual([]);
    expect(issues(PAIR, { a: box(-6, 100) })).toEqual([{ kind: 'cut-off', ids: ['a'], share: expect.closeTo(0.06) }]);
  });

  it.each<[string, Element[], Record<string, ElementState>]>([
    ['a detached part over its own card', [icon('a'), icon('part', 'a')], { a: box(100, 100), part: box(110, 110, 50, 50, { detached: true }) }],
    ['an attached part', [icon('a'), icon('part', 'a')], { a: box(100, 100), part: box(0.1, 0.1, 0.5, 0.5) }],
    ['a line', [...PAIR, { id: 'line', content: { kind: 'connector', fromId: 'a', toId: 'b' } }], { a: box(100, 100), b: box(400, 100), line: box(0, 0, 900, 900) }],
    ['a plate', [icon('a'), { id: 'p', content: { kind: 'plate' } }], { a: box(100, 100), p: box(50, 50, 400, 400) }],
    ['a lane', [icon('a'), { id: 'l', content: { kind: 'lane', title: 'Lane' } } as Element], { a: box(100, 100), l: box(0, 50, 1900, 200) }],
    ['a shape', [icon('a'), { id: 's', content: { kind: 'shape', shape: 'circle' } }], { a: box(100, 100), s: box(50, 50, 400, 400) }],
    ['an element wholly on a much larger group, its container', [icon('a'), { id: 'g', content: { kind: 'group' } }], { a: box(100, 100), g: box(50, 50, 400, 400) }],
    ['a hidden element', PAIR, { a: box(100, 100), b: box(100, 100, 100, 100, { opacity: 0 }) }],
    ['an element that covers the view', PAIR, { a: box(100, 100), b: box(-200, -200, 3000, 3000) }],
    ['elements outside the view', PAIR, { a: box(3000, 100), b: box(3000, 100) }],
  ])('leaves %s alone', (_name, elements, states) => {
    expect(issues(elements, states)).toEqual([]);
  });

  it('reports a detached part over another card', () => {
    expect(issues([...PAIR, icon('part', 'a')], { a: box(100, 100), b: box(400, 100), part: box(420, 120, 50, 50, { detached: true }) })).toMatchObject([{ ids: ['b', 'part'], share: 1 }]);
  });

  it('judges the view of the still, not the frame', () => {
    expect(issues(PAIR, { a: box(100, 100) }, undefined, { x: 150, y: 0, width: 960, height: 540 })).toMatchObject([{ kind: 'cut-off', share: expect.closeTo(0.5) }]);
  });

  it('reports only what involves the named ids', () => {
    const states = { a: box(100, 100), b: box(110, 100), c: box(900, 100) };
    expect(issues([...PAIR, icon('c')], states, ['c'])).toEqual([]);
    expect(issues([...PAIR, icon('c')], states, ['b'])).toHaveLength(1);
  });
});

describe('crowdedSnapshots', () => {
  const elements = [...compile(cards(['sales', 'manager']), [{ verb: 'place', picture: { body: { layout: 'row', items: ['sales', 'manager'] } }, reveal: 'together', lines: ['x'] }]).project.story.elements];
  const project = (snapshots: Snapshot[]): Project => ({
    schemaVersion: 2,
    frame: DEMO_FRAME,
    speech: { segments: [] },
    story: { id: 's', elements, snapshots, sceneIds: [], scenes: {}, transitions: [] },
  } as Project);
  const crowded: Snapshot = { id: 's1', title: 'Roles', states: { sales: box(600, 400, 440, 140), manager: box(740, 400, 440, 140) } };

  it('names both elements of an overlap in a key snapshot, and skips interim ones', () => {
    expect(crowdedSnapshots(project([{ ...crowded, id: 's0', kind: 'interim' }, crowded]))).toEqual(['snapshot "s1" (Roles): "sales" and "manager" overlap by 68%']);
  });

  it('reports a cut element, but not a neighbour mostly out of view', () => {
    const at = (x: number): Snapshot => ({ id: 's1', title: 'Cut', states: { sales: box(x, 400, 440, 140) } });
    expect(crowdedSnapshots(project([at(-100)]))).toEqual(['snapshot "s1" (Cut): "sales" is 23% outside the view']);
    expect(crowdedSnapshots(project([at(-300)]))).toEqual([]);
  });
});

describe('place refuses a crowded picture', () => {
  const place = (picture: PlacePicture, more: Partial<PlaceStep> = {}): VerbStep => ({ verb: 'place', picture, reveal: 'together', lines: ['Look.'], ...more });
  const ELEMENTS: ScriptElement[] = [...cards(['a', 'b', 'c', 'd']), icon('logo')];
  const column = (...items: string[]): VerbStep => place({ body: { layout: 'column', items } }, { others: 'keep' });

  /** A draft whose still has `a` and `b` where an older verb might have left them. */
  const draftWith = (a: ElementState, b: ElementState) =>
    commitStill(openScene(draftOf(ELEMENTS), 'Scene'), {
      title: 'Before',
      line: 'Before.',
      states: { a, b },
      camera: { x: 0, y: 0, width: 1920, height: 1080 },
      move: { seconds: 1, ease: 'settle', path: 'straight' },
    });

  it.each(['keep', 'dim'] as const)('refuses two elements that overlap and both stay (%s)', (others) => {
    const draft = draftWith(box(100, 100, 440, 140), box(320, 100, 440, 140));
    const step = place({ body: { layout: 'center', items: ['c'] } }, { others });
    expect(() => applyVerb(draft, step)).toThrow('"place": "a" and "b" overlap by 50% and both stay on screen; list one of them in the picture, or let the others leave');
    expect(() => applyVerb(draft, { ...step, others: 'leave' } as VerbStep)).not.toThrow();
  });

  it('lets a neighbour that stays reach out of the view', () => {
    const draft = draftWith(box(-100, 100, 440, 140), box(100, 600, 440, 140));
    expect(() => applyVerb(draft, place({ body: { layout: 'center', items: ['c'] } }, { others: 'keep' }))).not.toThrow();
  });

  it('names the elements that stay when they leave too little room', () => {
    const large = place({ body: { layout: 'center', items: ['b'], scale: 2.6 } });
    expect(() => compile(ELEMENTS, [large, column('a', 'c')])).not.toThrow();
    expect(() => compile(ELEMENTS, [large, column('a', 'c', 'd')])).toThrow(
      /"place": 3 items do not fit in a column: "a" would be \d+% of its size, the smallest readable is 60%\. Use a grid or columns, or fewer items\. "b" stays on screen and leaves too little room: list it in the picture, or let the others leave$/,
    );
  });

  it('names two of them when they take all the room', () => {
    const draft = draftWith(box(96, 76, 1700, 400), box(96, 600, 1700, 400));
    expect(() => applyVerb(draft, column('c'))).toThrow('"place": no room beside "a" and "b"; list them in the picture, or let the others leave');
  });

  it('does not blame them when the items would not fit anyway', () => {
    const many: ScriptElement[] = [...cards(['a', 'b', 'c', 'd', 'e', 'f', 'g']), icon('logo')];
    const row = place({ body: { layout: 'row', items: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] } }, { others: 'keep' });
    expect(() => compile(many, [place({ title: { items: ['logo'] } }), row])).toThrow(/Use a grid or a column, or fewer items$/);
  });
});

describe('committed scripts and specs', () => {
  const scripts = import.meta.glob('../../../../apps/story/scripts/*.script.json', { eager: true, import: 'default' });

  it('are all here', () => {
    expect(Object.keys(scripts).length).toBeGreaterThan(10);
  });

  // One test per script: together they come near the time limit on a slow computer.
  it.each(Object.keys(scripts))('%s still compiles, without a crowded key snapshot', (path) => {
    expect(crowdedSnapshots(compileScript(scripts[path]))).toEqual([]);
  });

  it('still compile as specs', () => {
    for (const text of [APP_BOXES_SPEC, APP_CONTAINERS_SPEC, MEDIA_LIBRARY_SPEC, MEDIA_QUESTION_SPEC, PLATFORM_SPEC]) {
      const parsed = parseStoryboardSpec(text);
      expect(parsed.ok && compileStoryboardSpec(parsed.spec).ok).toBe(true);
    }
  });
});
