import { describe, expect, it } from 'vitest';
import { resolveWorldStates } from '../nesting';
import { resolveTimeline, stateAt } from '../timeline';
import type { ElementState, Project } from '../types';
import type { ScriptElement } from '../verbs/cards';
import type { VerbStep } from '../verbs/script';
import { moveInto } from './camera-helpers';
import { cards, compile, type Compiled } from './place-helpers';

/** A number that counts after a zoom or travel, and the stills before it: they keep the number they showed, whatever comes after `back`. */

const stat = (id: string, value: number, parentId?: string): ScriptElement => ({ id, ...(parentId ? { parentId } : {}), content: { kind: 'stat', value, label: 'Margin' } });
const ELEMENTS: ScriptElement[] = [
  stat('n1', 41),
  stat('n2', 90),
  { id: 'box', content: { kind: 'group', titleId: 'box-title', layout: 'column' } },
  { id: 'box-title', parentId: 'box', content: { kind: 'text', text: 'Numbers' } },
  stat('inner', 70, 'box'),
  ...cards(['a', 'b', 'c']),
];
const story = (steps: readonly VerbStep[], show: string[] = ['n2']): Compiled => compile(ELEMENTS, steps, { show, line: 'Here we are.' });

const travel: VerbStep = { verb: 'travel', to: 'right', keep: ['n2'], line: 'We move on.' };
const back: VerbStep = { verb: 'back', line: 'And back.' };
const countTo = (values: Record<string, number>): VerbStep => ({ verb: 'count', values, line: 'It changes.' });
const grow = (...group: string[]): VerbStep => ({ verb: 'grow', group, lines: group.map((id) => `Here is ${id}.`) });

/** World states of what shows on a still, with the numbers. */
const shownOn = (project: Project, id: string): Record<string, ElementState> => {
  const states = project.story.snapshots.find((each) => each.id === id)!.states;
  return Object.fromEntries(Object.entries(resolveWorldStates(project.story.elements, states)).filter(([, { opacity, draw }]) => opacity > 0.01 && draw !== 0));
};

const TO_12 = countTo({ n2: 12 });
const AGAIN = countTo({ n2: 5 });
const zoom: VerbStep = { verb: 'zoom', into: 'n2', line: 'A closer look.' };

const CHAINS: Record<string, { steps: VerbStep[]; show?: string[] }> = {
  'a travel and a count': { steps: [travel, TO_12, back, grow('a')] },
  'a zoom and a count': { steps: [zoom, TO_12, back, grow('a')] },
  'two counts before the step back': { steps: [travel, TO_12, AGAIN, back, grow('a')] },
  'counts on both sides': { steps: [countTo({ n2: 50 }), travel, TO_12, back, grow('a'), AGAIN, grow('b')] },
  'two steps back': { steps: [travel, TO_12, { verb: 'travel', to: 'below', keep: ['n2'], line: 'And on.' }, AGAIN, back, grow('a'), back, grow('b')] },
  'two chains': { steps: [travel, TO_12, back, grow('a'), zoom, AGAIN, back, grow('b')] },
  'a copy of the picture': { steps: [travel, TO_12, { ...back, copy: true }, grow('a')] },
  'a new number': { steps: [travel, TO_12, back, grow('n1'), countTo({ n1: 1, n2: 2 }), grow('a')] },
  'a travel after the step back': { steps: [travel, TO_12, back, { verb: 'travel', to: 'below', enter: ['a'], line: 'Elsewhere.' }] },
  'a number inside a box': { show: ['box'], steps: [{ ...travel, keep: ['box'] }, countTo({ inner: 12 }), back, grow('a')] },
};

describe('a count before a step back', () => {
  it.each(Object.entries(CHAINS))('leaves what earlier stills show as it was: %s', (_, { steps, show }) => {
    for (let length = 1; length <= steps.length; length += 1) {
      const [before, after] = [story(steps.slice(0, length - 1), show).project, story(steps.slice(0, length), show).project];
      for (const { id } of before.story.snapshots) expect(shownOn(after, id), `step ${length}, still ${id}`).toEqual(shownOn(before, id));
    }
  });

  it('still counts from the first number to the new one', () => {
    const { project, snapshots } = story([travel, TO_12, back, grow('a')]);
    expect(snapshots.map(({ states }) => states.n2!.value)).toEqual([90, 90, 12, 12]);
    const at = (seconds: number): number | undefined => stateAt(project, seconds).elements.find(({ elementId }) => elementId === 'n2')?.value;
    const move = moveInto(project, snapshots[2]!.id);
    expect(at(0)).toBe(90);
    expect(at(move.startSeconds)).toBe(90);
    expect(at(move.startSeconds + move.durationSeconds / 2)).toBeLessThan(90);
    expect(at(move.startSeconds + move.durationSeconds / 2)).toBeGreaterThan(12);
    expect(resolveTimeline(project).segments.at(-1)).toMatchObject({ snapshotId: snapshots[3]!.id });
  });

  it('lets a new number come in with its own value', () => {
    const { snapshots } = story([travel, TO_12, back, grow('n1')]);
    expect(snapshots[0]!.states.n1).toMatchObject({ value: 41, opacity: 0 });
    expect(snapshots[0]!.states.n2!.value).toBe(90);
  });
});
