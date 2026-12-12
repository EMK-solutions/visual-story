import { describe, expect, it } from 'vitest';
import type { ScriptElement } from '../verbs/cards';
import type { VerbStep } from '../verbs/script';
import { agentScriptSchema } from '../verbs/script';
import { moveInto, onFrame, silenceFrom, standsStill } from './camera-helpers';
import { boxOf, cards, compile } from './place-helpers';

const TEXT: ScriptElement = { id: 'goal', content: { kind: 'text', text: 'Our goal' } };
const ICON_CARD: ScriptElement = { id: 'logo', content: { kind: 'card', icon: 'lucide:rocket', title: 'Acme' } };
const BOX: ScriptElement[] = [
  { id: 'box', content: { kind: 'group', titleId: 'box-title', layout: 'column' } },
  { id: 'box-title', parentId: 'box', content: { kind: 'text', text: 'Beds' } },
  ...['ward', 'icu'].map((id): ScriptElement => ({ id, parentId: 'box', content: { kind: 'icon-label', icon: 'lucide:bed', label: id } })),
];
const ELEMENTS = [TEXT, ICON_CARD, ...BOX, ...cards(['a', 'b', 'c', 'd'])];

const overview = (items: string[], title?: string): VerbStep => ({
  verb: 'place',
  picture: { ...(title ? { title: { items: [title] } } : {}), body: { layout: 'row', items } },
  reveal: 'together',
  lines: ['The overview.'],
});
const zoomTo = (into: string, more: Partial<Extract<VerbStep, { verb: 'zoom' }>> = {}): VerbStep => ({ verb: 'zoom', into, fill: 0.5, fadeFirst: true, line: 'Closer.', ...more });

describe('zoom: fill', () => {
  it('closes in until the element is half the view wide, in its middle', () => {
    const { snapshots, world } = compile(ELEMENTS, [overview(['a', 'b', 'c'], 'goal'), zoomTo('b')]);
    const at = onFrame(world(-1).b!, snapshots.at(-1)!.camera!);
    expect(at.width).toBeCloseTo(0.5);
    expect(at.x).toBeCloseTo(0.25);
    expect(at.y + at.height / 2).toBeCloseTo(0.5);
  });

  it('lets a tall element fill half the height', () => {
    const tall: ScriptElement = { id: 'tall', content: { kind: 'shape', shape: 'rect' } };
    const { snapshots, world } = compile([tall], [{ verb: 'zoom', into: 'tall', fill: 0.5, line: 'Closer.' }], { show: ['tall'], size: { width: 200, height: 400 }, line: 'It stands there.' });
    const at = onFrame(world(-1).tall!, snapshots.at(-1)!.camera!);
    expect(at.height).toBeCloseTo(0.5);
  });

  it('never widens the view for a wide element, and stops at 4×', () => {
    const shape = (width: number, height: number) =>
      compile([{ id: 's', content: { kind: 'shape', shape: 'rect' } }], [{ verb: 'zoom', into: 's', fill: 0.5, line: 'Closer.' }], { show: ['s'], size: { width, height }, line: 'It stands there.' });
    const width = (index: number, of: ReturnType<typeof shape>) => of.snapshots.at(index)!.camera!.width;
    const wide = shape(1400, 300);
    expect(width(-1, wide)).toBeCloseTo(width(0, wide));
    const small = shape(60, 40);
    expect(width(-1, small)).toBeCloseTo(width(0, small) / 4);
  });

  it('fades the others within the move, with no still of their own', () => {
    const { snapshots, visible, project } = compile(ELEMENTS, [overview(['a', 'b', 'c'], 'goal'), zoomTo('b')]);
    expect(snapshots).toHaveLength(2);
    expect(visible(-1).filter((id) => !id.includes('-'))).toEqual(['b']);
    expect(moveInto(project, snapshots[1]!.id).timing?.a).toEqual({ start: 0, end: 0.4 });
  });

  it('refuses what cannot work', () => {
    const run = (more: object) => () => compile(ELEMENTS, [overview(['a', 'b']), zoomTo('b', more)]);
    expect(run({ reveal: ['c'] })).toThrow('"reveal" does not go with "fill"');
    expect(run({ carry: ['c'] })).toThrow('"c" in "carry" is not on screen');
    expect(run({ carry: ['b'] })).toThrow('cannot be in "carry"');
    expect(run({ into: 'd' })).toThrow('"d" is not on screen');
  });
});

describe('carry', () => {
  it.each(['zoom', 'travel'] as const)('%s: a title and a box with children keep their place on the frame', (verb) => {
    const steps: VerbStep[] = [
      { verb: 'place', picture: { title: { items: ['goal'] }, body: { layout: 'row', items: ['a', 'box'], inside: { box: ['ward', 'icu'] } } }, reveal: 'together', lines: ['The overview.'] },
      verb === 'zoom' ? zoomTo('a', { carry: ['goal', 'box'] }) : { verb: 'travel', to: 'right', carry: ['goal', 'box'], line: 'Next.' },
    ];
    const { project, snapshots } = compile(ELEMENTS, steps);
    const move = moveInto(project, snapshots.at(-1)!.id);
    for (const id of ['goal', 'box', 'box-title', 'ward', 'icu']) standsStill(project, move, id);
  });

  it('does not widen the camera of a travel, and leaves the rest behind', () => {
    const { snapshots, world } = compile(ELEMENTS, [overview(['a', 'b'], 'goal'), { verb: 'travel', to: 'right', carry: ['goal'], line: 'Next.' }]);
    const [before, after] = snapshots.map(({ camera }) => camera!);
    expect(after!.width).toBeCloseTo(before!.width);
    expect(boxOf(world(-1).a)).toEqual(boxOf(world(0).a));
  });

  it('takes the hidden card of an icon along', () => {
    const { project, snapshots, world, visible } = compile(ELEMENTS, [
      overview(['a', 'logo']),
      { verb: 'place', picture: { body: { layout: 'row', items: ['a', 'logo'] }, as: { logo: 'icon' } }, lines: ['Only its icon.'] },
      zoomTo('a', { carry: ['logo'] }),
    ]);
    expect(visible(-1)).toEqual(expect.arrayContaining(['logo-icon', 'a']));
    expect(visible(-1)).not.toContain('logo');
    standsStill(project, moveInto(project, snapshots.at(-1)!.id), 'logo-icon');
    const before = world(-2);
    const after = world(-1);
    const by = snapshots.at(-1)!.camera!.width / snapshots.at(-2)!.camera!.width;
    if (before.logo) expect(after.logo!.width).toBeCloseTo(before.logo.width * by);
  });

  it('lets children of the box it zooms into keep their place while the box grows', () => {
    const { project, snapshots } = compile(ELEMENTS, [
      { verb: 'place', picture: { body: { layout: 'row', items: ['a', 'box'], inside: { box: ['ward', 'icu'] } } }, reveal: 'together', lines: ['The overview.'] },
      zoomTo('box', { carry: ['ward'] }),
    ]);
    standsStill(project, moveInto(project, snapshots.at(-1)!.id), 'ward');
  });
});

describe('a silent camera move', () => {
  it('holds no time, and the picture after it speaks within 2.5 s', () => {
    const { project, snapshots, segments } = compile(ELEMENTS, [
      overview(['a', 'b'], 'goal'),
      zoomTo('b', { line: undefined, seconds: 1.1 }),
      { verb: 'place', picture: { title: { items: ['b'] }, body: { layout: 'column', items: ['c', 'd'] }, as: { b: 'whole' }, titleSize: 'new' }, pace: 'quick', lines: ['One.', 'Two.'] },
    ]);
    expect(segments[1]).toMatchObject({ text: '', durationSeconds: 0 });
    expect(silenceFrom(project, snapshots[1]!.id)).toBeLessThanOrEqual(2.5);
  });

  it('travels silently too', () => {
    const { segments } = compile(ELEMENTS, [overview(['a']), { verb: 'travel', to: 'right' }]);
    expect(segments.at(-1)).toMatchObject({ text: '', durationSeconds: 0 });
  });

  it('is not offered to a script-writing model', () => {
    const script = (step: object) => ({ id: 's', elements: cards(['a']), start: { show: ['a'], line: 'A.' }, scenes: [{ title: 'S', steps: [step] }] });
    expect(agentScriptSchema.safeParse(script({ verb: 'zoom', into: 'a', line: 'Closer.' })).success).toBe(true);
    expect(agentScriptSchema.safeParse(script({ verb: 'zoom', into: 'a' })).success).toBe(false);
    expect(agentScriptSchema.safeParse(script({ verb: 'back', line: 'Back.' })).success).toBe(false);
  });
});

describe('place after a camera move', () => {
  it('sizes a title with titleSize "new" as if it were new', () => {
    const picture = { title: { items: ['goal'] }, body: { layout: 'row' as const, items: ['c'] } };
    const run = (titleSize?: 'new') => compile(ELEMENTS, [overview(['goal', 'a']), zoomTo('goal'), { verb: 'place', picture: { ...picture, ...(titleSize ? { titleSize } : {}) }, lines: ['New.'] }]);
    const share = ({ snapshots, world }: ReturnType<typeof run>) => onFrame(world(-1).goal!, snapshots.at(-1)!.camera!).height;
    const fresh = compile(ELEMENTS, [{ verb: 'place', picture, lines: ['New.'] }]);
    expect(share(run('new'))).toBeCloseTo(onFrame(fresh.world(-1).goal!, fresh.snapshots.at(-1)!.camera!).height);
    expect(share(run())).toBeGreaterThan(share(run('new')));
  });

  it('keeps what "stay" names while the others leave', () => {
    const { visible, world } = compile(ELEMENTS, [
      { verb: 'place', picture: { body: { layout: 'grid', items: ['logo'], at: { logo: 'top-right' } } }, lines: ['Our logo.'] },
      { verb: 'place', picture: { body: { layout: 'center', items: ['a'] } }, others: 'keep', lines: ['One.'] },
      { verb: 'place', picture: { body: { layout: 'center', items: ['b'] } }, stay: ['logo'], lines: ['Two.'] },
    ]);
    expect(visible(-1)).toContain('logo');
    expect(visible(-1)).not.toContain('a');
    expect(boxOf(world(-1).logo)).toEqual(boxOf(world(0).logo));
  });

  it('refuses "stay" for what is listed or absent', () => {
    const run = (stay: string) => () => compile(ELEMENTS, [overview(['a']), { verb: 'place', picture: { body: { layout: 'center', items: ['a'] } }, stay: [stay], lines: ['Two.'] }]);
    expect(run('a')).toThrow('"a" in "stay" is not on screen, or the picture lists it');
    expect(run('c')).toThrow('"c" in "stay" is not on screen');
  });

  it('shows a box as its label with two of its children below', () => {
    const { visible } = compile(ELEMENTS, [
      { verb: 'place', picture: { body: { layout: 'row', items: ['a', 'box'], inside: { box: ['ward', 'icu'] } } }, reveal: 'together', lines: ['The overview.'] },
      zoomTo('box', { carry: ['ward', 'icu'] }),
      { verb: 'place', picture: { title: { items: ['box'] }, body: { layout: 'row', items: ['ward', 'icu'] }, as: { box: 'title' }, titleSize: 'new' }, lines: ['Inside.'] },
    ]);
    expect(visible(-1)).toEqual(expect.arrayContaining(['box-title', 'icu', 'ward']));
    expect(visible(-1)).not.toContain('box');
  });
});
