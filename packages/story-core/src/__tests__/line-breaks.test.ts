import { describe, expect, it } from 'vitest';
import voiceScript from '../../../../apps/story/scripts/uc-voice-001.script.json';
import { speechReader } from '../speech';
import { resolveTimeline } from '../timeline';
import type { Beat, HoldSegment, Project } from '../types';
import { goTo, openScene } from '../verbs/builder';
import type { ScriptElement } from '../verbs/cards';
import { compileScript, type VerbStep } from '../verbs/script';
import { start } from '../verbs/start';
import { cards, compile, draftOf } from './place-helpers';

/** A line break in a line of a script starts a further speech segment: the picture stays while it is said. */

const beatsOf = ({ story }: Project): Beat[] => story.sceneIds.flatMap((id) => story.scenes[id]!.beats);
/** What is said on each beat, one text per segment. */
const saidIn = (project: Project): string[][] => beatsOf(project).map((beat) => speechReader(project.speech)(beat).map(({ text }) => text));
const spokenIn = (project: Project): string[][] => saidIn(project).filter(([first]) => first !== '');
const holdsOf = (project: Project): HoldSegment[] => resolveTimeline(project).segments.filter((segment): segment is HoldSegment => segment.kind === 'hold');

const ELEMENTS: ScriptElement[] = [
  { id: 'heading', content: { kind: 'text', text: 'Quarter review' } },
  { id: 'box', content: { kind: 'group', titleId: 'box-title', layout: 'column' } },
  { id: 'box-title', parentId: 'box', content: { kind: 'text', text: 'Beds' } },
  ...['ward', 'icu'].map((id): ScriptElement => ({ id, parentId: 'box', content: { kind: 'icon-label', icon: 'lucide:bed', label: id } })),
  ...cards(['a', 'b', 'c']),
];
const START = { show: ['a'], line: 'Start.\nIt goes on.' };
const row = (items: string[], lines: string[], more: object = {}): VerbStep => ({ verb: 'place', picture: { title: { items: ['heading'] }, body: { layout: 'row', items } }, lines, ...more });

describe('a line break in a line of a script', () => {
  it('gives one beat and one hold with several segments, and ids that never repeat', () => {
    const { project } = compile(ELEMENTS, [row(['a', 'b'], ['One.\nStill one.\r\n\nAnd still.', 'Two.'], { opening: '' }), { verb: 'travel', to: 'right', enter: ['c'], line: 'Three.\nStill three.' }]);
    expect(beatsOf(project)).toEqual([
      { id: 'test-beat-1', snapshotId: 'test-s1', speechSegmentId: 'test-seg-1' },
      { id: 'test-beat-2', snapshotId: 'test-s2', speechSegmentId: 'test-seg-2', moreSegmentIds: ['test-seg-3', 'test-seg-4'] },
      { id: 'test-beat-5', snapshotId: 'test-s3', speechSegmentId: 'test-seg-5' },
      { id: 'test-beat-6', snapshotId: 'test-s4', speechSegmentId: 'test-seg-6', moreSegmentIds: ['test-seg-7'] },
    ]);
    expect(project.speech.segments).toEqual([
      { id: 'test-seg-1', text: '' },
      { id: 'test-seg-2', text: 'One.' },
      { id: 'test-seg-3', text: 'Still one.' },
      { id: 'test-seg-4', text: 'And still.' },
      { id: 'test-seg-5', text: 'Two.' },
      { id: 'test-seg-6', text: 'Three.' },
      { id: 'test-seg-7', text: 'Still three.' },
    ]);
    expect(holdsOf(project).map(({ beatId }) => beatId)).toEqual(['test-beat-1', 'test-beat-2', 'test-beat-5', 'test-beat-6']);
  });

  it('leaves the pictures as they are without it', () => {
    const steps = (end: string): VerbStep[] => [row(['a', 'b'], [`One.${end}`, 'Two.'])];
    expect(compile(ELEMENTS, steps('\nMore.')).project.story.snapshots).toEqual(compile(ELEMENTS, steps('')).project.story.snapshots);
  });

  it('does not change how many lines a verb asks for', () => {
    expect(() => compile(ELEMENTS, [row(['a', 'b'], ['One.\nTwo.', 'Three.\nFour.'])])).not.toThrow();
    expect(() => compile(ELEMENTS, [row(['a', 'b', 'c'], ['One.\nTwo.', 'Three.'])])).toThrow('brings in 3 new body items and has 2 lines');
  });

  it('is nothing to say when the line has only breaks', () => {
    const { project } = compile(ELEMENTS, [row(['a'], ['One.'], { opening: ' \n ' })]);
    expect(saidIn(project)).toEqual([[''], ['One.']]);
  });

  it('works in the opening of a picture and in the line of the start', () => {
    expect(spokenIn(compile(ELEMENTS, [row(['a'], ['Three.'], { opening: 'One.\nTwo.' })]).project)).toEqual([['One.', 'Two.'], ['Three.']]);
    expect(spokenIn(compile(ELEMENTS, [row(['b'], ['Next.'])], START).project)).toEqual([['Start.', 'It goes on.'], ['Next.']]);
  });

  it.each<[string, VerbStep[], string[][]]>([
    ['zoom', [{ verb: 'zoom', into: 'a', line: 'In.\nCloser.' }], [['In.', 'Closer.']]],
    ['zoom with a way back', [{ verb: 'zoom', into: 'a', reveal: ['b'], line: 'In.\nCloser.', return: { line: 'Out.\nAll of it.' } }], [['In.', 'Closer.'], ['Out.', 'All of it.']]],
    ['travel', [{ verb: 'travel', to: 'right', enter: ['b'], line: 'On.\nAnd on.' }], [['On.', 'And on.']]],
    ['back', [{ verb: 'zoom', into: 'a', line: 'In.' }, { verb: 'back', line: 'Out.\nAll of it.' }], [['In.'], ['Out.', 'All of it.']]],
    ['explain', [{ verb: 'explain', main: 'a', children: ['b', 'c'], layout: 'below', lines: ['B.\nMore on b.', 'C.'] }], [['B.', 'More on b.'], ['C.']]],
    ['boxes', [{ verb: 'boxes', boxes: ['box'], fill: 'box', add: ['ward', 'icu'], lines: ['The ward.', 'The ICU.\nIt is full.'] }], [['The ward.'], ['The ICU.', 'It is full.']]],
    ['grow', [{ verb: 'grow', group: ['b', 'c'], arrange: 'column', lines: ['B.\nMore on b.', 'C.\nMore on c.'] }], [['B.', 'More on b.'], ['C.', 'More on c.']]],
  ])('works in %s', (_name, steps, said) => {
    const { project } = compile(ELEMENTS, steps, START);
    expect(spokenIn(project)).toEqual([['Start.', 'It goes on.'], ...said]);
    const ids = project.speech.segments.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('a given length', () => {
  it('stays with a silent picture after a line with several segments', () => {
    const { project } = compile(ELEMENTS, [row(['a'], ['One.\nTwo.']), row(['a'], [], { picture: { body: { layout: 'center', items: ['a'] } }, rest: 2.5 })]);
    expect(project.speech.segments.at(-1)).toMatchObject({ text: '', durationSeconds: 2.5 });
    expect(beatsOf(project).at(-1)).not.toHaveProperty('moreSegmentIds');
  });

  it('is the length of the first segment', () => {
    const opened = start(openScene(draftOf(ELEMENTS), 'Scene'), START);
    const again = goTo(opened, opened.snapshots[0]!, { line: 'One.\nTwo.', hold: 4, move: { seconds: 1, ease: 'glide', path: 'straight' } });
    expect(again.segments.slice(-2)).toEqual([{ id: 'test-seg-3', text: 'One.', durationSeconds: 4 }, { id: 'test-seg-4', text: 'Two.' }]);
  });
});

describe('a script without line breaks', () => {
  it('gives the beats and segments it gave before', () => {
    const project = compileScript(voiceScript);
    expect(beatsOf(project).slice(0, 3)).toEqual([
      { id: 'uc-voice-001-beat-1', snapshotId: 'uc-voice-001-s1', speechSegmentId: 'uc-voice-001-seg-1' },
      { id: 'uc-voice-001-beat-2', snapshotId: 'uc-voice-001-s2', speechSegmentId: 'uc-voice-001-seg-2' },
      { id: 'uc-voice-001-beat-3', snapshotId: 'uc-voice-001-s3', speechSegmentId: 'uc-voice-001-seg-3' },
    ]);
    expect(project.speech.segments.slice(0, 3)).toEqual([
      { id: 'uc-voice-001-seg-1', text: '' },
      { id: 'uc-voice-001-seg-2', text: 'Can local AI power your photo and video library?' },
      { id: 'uc-voice-001-seg-3', text: 'Can your PC do what Google Photos and Apple Photos do, while keeping your data fully private?' },
    ]);
    expect(project.speech.segments).toHaveLength(beatsOf(project).length);
  });
});
