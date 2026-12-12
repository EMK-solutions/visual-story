import { describe, expect, it } from 'vitest';
import { projectDuration, stateAt } from '../timeline';
import { openScene, returnTo, type StoryDraft } from '../verbs/builder';
import { linkId } from '../verbs/explain';
import type { PlacePicture } from '../verbs/place-types';
import type { ScriptElement } from '../verbs/cards';
import { applyVerb, type VerbStep } from '../verbs/script';
import { boxOf, cards, compile, draftOf, type Compiled } from './place-helpers';

const ELEMENTS: ScriptElement[] = [
  ...cards(['a', 'b', 'c', 'd', 'e']),
  { id: 't', content: { kind: 'text', text: 'A heading', style: 'title' } },
  { id: 'lane', content: { kind: 'plate' } },
];
const show = (picture: PlacePicture, count = 1, more: object = {}): VerbStep => ({ verb: 'place', picture, lines: Array<string>(count).fill('Line.'), ...more });
const row = (items: string[], count = items.length, more: object = {}): VerbStep => show({ body: { layout: 'row', items } }, count, more);
const ring = show({ body: { layout: 'ring', main: 'a', items: ['b', 'c'] } }, 2);
const RIGHT: VerbStep = { verb: 'travel', to: 'right', line: 'On.' };
const LEFT: VerbStep = { verb: 'travel', to: 'left', line: 'Back.' };

const drawn = (story: Compiled, index: number): string[] =>
  Object.entries(story.snapshots.at(index)!.states).filter(([id, state]) => id.includes('--') && (state.draw ?? 0) > 0).map(([id]) => id).sort();

describe('place: what is on screen', () => {
  const story = compile(ELEMENTS, [row(['a', 'b']), RIGHT, row(['a', 'c'])]);

  it('counts a listed element outside the view as new, with a line of its own', () => {
    expect(() => compile(ELEMENTS, [row(['a', 'b']), RIGHT, row(['a', 'c'], 1)])).toThrow('brings in 2 new body items and has 1 line');
    expect(story.visible(-1)).toEqual(expect.arrayContaining(['a', 'b', 'c']));
  });

  it('lets it enter at its place instead of flying in from afar', () => {
    const final = story.world(-1)['a']!;
    const view = story.snapshots.at(-1)!.camera!;
    const settled = story.snapshots.findIndex((still) => still.title.endsWith('settle'));
    expect(settled).toBeGreaterThan(0);
    expect(story.world(settled)['a']!.opacity).toBe(0);
    expect(story.world(settled)['a']!.x).toBeCloseTo(final.x);
    // While it shows, it is either where it was or at its new place: never between them.
    const before = story.world(settled - 1)['a']!;
    let shown = 0;
    for (let time = 0; time < projectDuration(story.project); time += 0.05) {
      const box = stateAt(story.project, time).elements.find(({ elementId }) => elementId === 'a');
      if (!box || box.opacity <= 0.01) continue;
      shown += 1;
      expect(Math.min(Math.abs(box.x - before.x), Math.abs(box.x - final.x)), `at ${time}`).toBeLessThan(view.width * 0.05);
    }
    expect(shown).toBeGreaterThan(0);
  });

  it('brings in a title from outside the view with the one beat, after a silent still', () => {
    const titled = show({ title: { items: ['t'] }, body: { layout: 'row', items: ['a', 'b'] } }, 2);
    const next = compile(ELEMENTS, [titled, RIGHT, show({ title: { items: ['t'] } })]);
    const { x, width } = next.world(-1)['t']!;
    const camera = next.snapshots.at(-1)!.camera!;
    expect(x).toBeGreaterThanOrEqual(camera.x);
    expect(x + width).toBeLessThanOrEqual(camera.x + camera.width);
    expect(next.snapshots.at(-2)!.kind).toBe('interim');
    expect(next.world(-2)['t']!.opacity).toBe(0);
  });

  it('takes a child out of a box that stays outside the view', () => {
    const boxed: ScriptElement[] = [
      { id: 'g', content: { kind: 'group', titleId: 'gt' } },
      { id: 'gt', parentId: 'g', content: { kind: 'text', text: 'Box', style: 'title' } },
      ...cards(['g1', 'g2']).map((card) => ({ ...card, parentId: 'g' })),
      ...cards(['a', 'b']),
    ];
    const next = compile(boxed, [row(['g', 'b']), RIGHT, row(['a', 'g1'])]);
    const camera = next.snapshots.at(-1)!.camera!;
    expect(next.world(-1)['g1']!.x).toBeGreaterThanOrEqual(camera.x);
    expect(next.world(-2)['g1']!.opacity).toBe(0);
    expect(next.world(-1)['g']!.x).toBeLessThan(camera.x);
  });
});

describe('place: lines it takes away', () => {
  it('lets a later explain draw them again', () => {
    const story = compile(ELEMENTS, [
      ring,
      show({ body: { layout: 'center', items: ['a'] } }),
      { verb: 'explain', main: 'a', children: ['b', 'c'], layout: 'below', lines: ['One.', 'Two.'] },
    ]);
    expect(drawn(story, -1)).toEqual([linkId('a', 'b'), linkId('a', 'c')]);
  });

  it('leaves a ring outside the view alone', () => {
    const story = compile(ELEMENTS, [ring, RIGHT, show({ body: { layout: 'center', items: ['d'] } }), LEFT]);
    expect(drawn(story, -1)).toEqual([linkId('a', 'b'), linkId('a', 'c')]);
    expect(story.snapshots.at(-1)!.camera).toEqual(story.snapshots[1]!.camera);
  });

  const lines = [linkId('a', 'b'), linkId('a', 'c')];
  const run = (draft: StoryDraft, ...steps: VerbStep[]): StoryDraft => steps.reduce(applyVerb, draft);
  const lastLines = (draft: StoryDraft): string[] =>
    Object.entries(draft.snapshots.at(-1)!.states).filter(([id, state]) => lines.includes(id) && (state.draw ?? 0) > 0).map(([id]) => id);

  it.each<[string, VerbStep]>([
    ['a picture that keeps the others', show({ title: { items: ['t'] } }, 1, { others: 'keep' })],
    ['another verb', { verb: 'connect', links: ['own'], line: 'One more.' }],
  ])('keeps the lines of a recalled ring through %s', (_name, step) => {
    const own: ScriptElement = { id: 'own', content: { kind: 'connector', fromId: 'b', toId: 'c' } };
    const start = draftOf([...ELEMENTS, own]);
    const story = run(openScene({ ...start, held: new Set(['own']) }, 'Scene'), ring);
    const overview = story.current!.snapshotId;
    const away = run(story, show({ body: { layout: 'center', items: ['d'] } }));
    expect(lastLines(away)).toEqual([]);
    const back = returnTo(away, overview, 'Back.', { seconds: 1, ease: 'settle', path: 'straight' });
    expect(lastLines(run(back, step))).toEqual(lines);
  });

  it('retracts a dimmed line as dim as it was', () => {
    const title = show({ title: { items: ['t'] } }, 1, { others: 'dim' });
    const story = compile(ELEMENTS, [ring, title, show({ title: { items: ['t'] }, body: { layout: 'center', items: ['d'] } })]);
    const settled = story.snapshots.find((still) => still.title.endsWith('settle'))!;
    expect(settled.states[linkId('a', 'b')]).toMatchObject({ draw: 0, opacity: 0.55 });
  });
});

describe('place: refusals and room', () => {
  const boxed: ScriptElement[] = [
    { id: 'g', content: { kind: 'group', titleId: 'gt' } },
    { id: 'gt', parentId: 'g', content: { kind: 'text', text: 'Box', style: 'title' } },
    { id: 'g1', parentId: 'g', content: { kind: 'icon-label', icon: 'lucide:box', label: 'One' } },
    { id: 'g2', parentId: 'g', content: { kind: 'icon-label', icon: 'lucide:box', label: 'Two' } },
  ];

  it('refuses an element listed next to its own child', () => {
    expect(() => compile(boxed, [show({ body: { layout: 'sidebar', main: 'g', items: ['g1', 'g2'] } }, 2)])).toThrow(
      '"g1" is part of "g", and the picture lists both; list only one of them (the items of a box go in "inside")',
    );
  });

  it('lays the body over a backdrop that stays', () => {
    const backdrop = { show: ['lane'], size: { width: 1800, height: 1000 }, line: 'Plate.' };
    const alone = compile(ELEMENTS, [row(['a', 'b'])]);
    const over = compile(ELEMENTS, [row(['a', 'b'], 2, { others: 'keep' })], backdrop);
    expect(over.visible(-1)).toContain('lane');
    expect(boxOf(over.world(-1)['a'])).toEqual(boxOf(alone.world(-1)['a']));
  });

  it('lets a card become the title of a view that grew too wide for it', () => {
    const many = cards(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l']);
    const grow: VerbStep = { verb: 'grow', group: many.slice(1).map(({ id }) => id), from: 'a', lines: many.slice(1).map(() => 'Next.') };
    const story = compile(many, [grow, show({ title: { items: ['a'] } })], { show: ['a'], size: { width: 260, height: 82 }, line: 'A.' });
    const before = story.world(-2)['a']!;
    expect(story.world(-1)['a']!.width).toBeGreaterThan(before.width);
  });
});
