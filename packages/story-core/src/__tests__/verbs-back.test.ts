import { describe, expect, it } from 'vitest';
import { keySnapshotGroups, storylineOutline } from '../outline';
import { resolveWorldStates } from '../nesting';
import { resolveTimeline, stateAt } from '../timeline';
import type { ScriptElement } from '../verbs/cards';
import { linkId } from '../verbs/explain';
import { compileScript, type VerbStep } from '../verbs/script';
import { during, moveInto, onFrame } from './camera-helpers';
import { boxOf, cards, compile } from './place-helpers';

const ELEMENTS: ScriptElement[] = [
  { id: 'goal', content: { kind: 'text', text: 'Our goal' } },
  { id: 'logo', content: { kind: 'card', icon: 'lucide:rocket', title: 'Acme' } },
  { id: 'box', content: { kind: 'group', titleId: 'box-title', layout: 'column' } },
  { id: 'box-title', parentId: 'box', content: { kind: 'text', text: 'Beds' } },
  ...['ward', 'icu'].map((id): ScriptElement => ({ id, parentId: 'box', content: { kind: 'icon-label', icon: 'lucide:bed', label: id } })),
  ...cards(['a', 'b', 'c', 'd', 'e']),
];
const row = (items: string[], more: object = {}): VerbStep => ({ verb: 'place', picture: { title: { items: ['goal'] }, body: { layout: 'row', items } }, reveal: 'together', lines: ['A picture.'], ...more });
const zoomTo = (into: string, carry: string[] = []): VerbStep => ({ verb: 'zoom', into, fill: 0.5, fadeFirst: true, ...(carry.length > 0 ? { carry } : {}), interim: true });
const inside = (title: string, items: string[]): VerbStep => ({
  verb: 'place',
  picture: { title: { items: [title] }, body: { layout: 'column', items }, titleSize: 'new' },
  pace: 'quick',
  lines: items.map((id) => `About ${id}.`),
});
const BACK: VerbStep = { verb: 'back', line: 'And back.' };

describe('back', () => {
  const steps = [row(['a', 'b', 'box']), zoomTo('b'), inside('b', ['c', 'd']), BACK];

  it('shows the overview still again, with its camera, in a second beat', () => {
    const { project, snapshots } = compile(ELEMENTS, steps);
    const beats = Object.values(project.story.scenes)[0]!.beats.map(({ snapshotId }) => snapshotId);
    expect(beats.at(-1)).toBe(beats[0]);
    const { segments, durationSeconds } = resolveTimeline(project);
    expect(segments.at(-1)).toMatchObject({ kind: 'hold', snapshotId: snapshots[0]!.id });
    expect(stateAt(project, durationSeconds).camera).toEqual(snapshots[0]!.camera);
    expect(storylineOutline(project).scenes.flatMap(keySnapshotGroups)).toHaveLength(3);
  });

  it('gives every element of either still a state in both, and changes no visible box', () => {
    const { snapshots, visible } = compile(ELEMENTS, steps);
    const alone = compile(ELEMENTS, steps.slice(0, 1));
    expect(Object.keys(snapshots[0]!.states).sort()).toEqual(Object.keys(snapshots.at(-1)!.states).sort());
    expect(visible(0)).toEqual(alone.visible(0));
    for (const id of visible(0)) expect(snapshots[0]!.states[id]).toEqual(alone.snapshots[0]!.states[id]);
  });

  it('fades an element that only one of the pictures has where it stands', () => {
    const { project, snapshots, world } = compile(ELEMENTS, steps);
    const move = moveInto(project, snapshots[0]!.id);
    for (const share of [0, 0.3, 0.6, 1]) {
      expect(boxOf(during(project, move, share).box('a'))).toEqual(boxOf(world(0).a));
      expect(boxOf(during(project, move, share).box('c'))).toEqual(boxOf(world(-1).c));
    }
  });

  it('fades the card of a carried icon in at its place in the overview', () => {
    const { project, snapshots, world } = compile(ELEMENTS, [
      row(['a', 'logo']),
      zoomTo('a', ['logo']),
      { verb: 'place', picture: { title: { items: ['a'] }, body: { layout: 'row', items: ['logo'] }, as: { logo: 'icon' }, titleSize: 'new' }, lines: ['Its icon.'] },
      BACK,
    ]);
    const move = moveInto(project, snapshots[0]!.id);
    for (const share of [0, 0.5, 1]) expect(boxOf(during(project, move, share).box('logo'))).toEqual(boxOf(world(0).logo));
  });

  it('goes back one view at a time, also from a later scene', () => {
    const project = compileScript({
      id: 'nested',
      elements: ELEMENTS,
      scenes: [
        { title: 'In', steps: [row(['a', 'b']), zoomTo('b'), inside('b', ['c', 'd']), zoomTo('d'), inside('d', ['e'])] },
        { title: 'Out', steps: [BACK, { verb: 'back', line: 'All of it.' }] },
      ],
    });
    const [first, second] = project.story.sceneIds.map((id) => project.story.scenes[id]!.beats.map(({ snapshotId }) => snapshotId));
    const keys = first!.filter((id) => project.story.snapshots.find((each) => each.id === id)!.kind !== 'interim');
    expect(second).toEqual([keys.at(-2), keys[0]]);
  });

  it('comes back from a travel', () => {
    const { project, snapshots } = compile(ELEMENTS, [row(['a']), { verb: 'travel', to: 'right', interim: true }, inside('b', ['c']), BACK]);
    expect(resolveTimeline(project).segments.at(-1)).toMatchObject({ snapshotId: snapshots[0]!.id });
  });

  it('needs a view to go back to', () => {
    expect(() => compile(ELEMENTS, [row(['a']), BACK])).toThrow('"back" needs an earlier "zoom" or "travel"');
    expect(() => compile(ELEMENTS, [...steps, BACK])).toThrow('"back" needs an earlier');
  });

  it('rests on the earlier picture for a moment when it has no line', () => {
    const { project, snapshots } = compile(ELEMENTS, [...steps.slice(0, 3), { verb: 'back' }]);
    const last = resolveTimeline(project).segments.at(-1)!;
    expect(last).toMatchObject({ kind: 'hold', snapshotId: snapshots[0]!.id, durationSeconds: 1.5 });
    expect(project.speech.segments.at(-1)?.text).toBe('');
  });

  it('does not type a text in again', () => {
    const { project } = compile(ELEMENTS, [{ verb: 'place', picture: { body: { layout: 'center', items: ['goal'] } }, typing: true, lines: ['What is our goal?'] }, { verb: 'travel', to: 'right' }, inside('a', ['b']), BACK]);
    const { segments } = resolveTimeline(project);
    const last = segments.at(-1)!;
    const typed = stateAt(project, last.startSeconds + 0.1).elements.find(({ elementId }) => elementId === 'goal');
    expect(typed?.letters).toBeUndefined();
    expect(stateAt(project, 0.1).elements.find(({ elementId }) => elementId === 'goal')?.letters).toBeLessThan(1);
  });
});

describe('back with a copy', () => {
  const more = [row(['a', 'b']), zoomTo('b'), inside('b', ['c']), { verb: 'back', copy: true } as VerbStep, row(['a', 'b', 'd'])];

  it('leaves the overview as it was and adds the change to a copy', () => {
    const { project, snapshots, world, visible } = compile(ELEMENTS, more);
    const copy = snapshots.find(({ title }) => title?.endsWith('· back'))!;
    expect(copy.kind).toBe('interim');
    expect(copy.camera).toEqual(snapshots[0]!.camera);
    const boxes = resolveWorldStates(project.story.elements, copy.states);
    for (const id of visible(0)) expect(boxOf(boxes[id])).toEqual(boxOf(world(0)[id]));
    expect(visible(0)).not.toContain('d');
    expect(visible(-1)).toEqual(expect.arrayContaining(['a', 'b', 'd']));
    expect(visible(-1)).not.toContain('c');
  });

  it('has the rooms and shapes of the overview again', () => {
    const boxed = (children: string[]): VerbStep => ({ verb: 'place', picture: { body: { layout: 'row', items: ['a', 'box'], ...(children.length > 0 ? { inside: { box: children } } : {}) }, shapes: { box: { layout: 'column', width: 500 } } }, reveal: 'together', lines: ['Boxes.'] });
    const { world } = compile(ELEMENTS, [
      boxed(['ward', 'icu']),
      zoomTo('box'),
      { verb: 'place', picture: { body: { layout: 'center', items: ['box'] }, shapes: { box: { layout: 'row', width: 1200 } } }, lines: ['Wide.'] },
      { verb: 'back', copy: true },
      { verb: 'place', picture: { body: { layout: 'row', items: ['a', 'box'] } }, lines: ['Again.'] },
    ]);
    const shape = (index: number) => world(index).box!.width / world(index).box!.height;
    expect(shape(-1)).toBeCloseTo(shape(0));
    expect(world(-1).icu!.y).toBeGreaterThan(world(-1).ward!.y);
  });

  it('does not show a line that was drawn in between', () => {
    const { world, snapshots } = compile(ELEMENTS, [
      row(['a', 'b']),
      zoomTo('b', ['a']),
      { verb: 'place', picture: { body: { layout: 'ring', main: 'b', items: ['a', 'c', 'd'] } }, reveal: 'together', lines: ['A ring.'] },
      { verb: 'back', copy: true },
      row(['a', 'b', 'e']),
    ]);
    expect(snapshots.some(({ states }) => (states[linkId('b', 'a')]?.draw ?? 0) > 0)).toBe(true);
    expect(world(-1)[linkId('b', 'a')]?.draw ?? 0).toBe(0);
  });
});

describe('deep zooms', () => {
  it('keeps its boxes exact three levels down', () => {
    const { snapshots, world } = compile(ELEMENTS, [row(['a', 'b']), zoomTo('b'), inside('b', ['c']), zoomTo('c'), inside('c', ['d']), zoomTo('d'), inside('d', ['e']), BACK, { verb: 'back', line: 'Two.' }, { verb: 'back', line: 'Three.' }]);
    const title = onFrame(world(-1).d!, snapshots.at(-1)!.camera!);
    expect(title.x + title.width / 2).toBeCloseTo(0.5, 3);
  });
});
