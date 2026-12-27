import { describe, expect, it } from 'vitest';
import { KEY_FRAMES_FIXTURES, type KeyFramesFixture } from '../fixtures/key-frames';
import { KEY_FRAMES_BLOCKS_FIXTURE } from '../fixtures/key-frames-blocks';
import { answerTextFields } from '../free/text-fields';
import { assembleKeyFrames } from '../key-frames/assemble';
import { ESTIMATE_MEASURING } from '../measure';
import { bodySize, carriedTextSteps, withTextSteps, withTextStepsInAnswer } from '../text-edits/apply';
import { letterSize, textFits } from '../text-edits/fit';
import { textReach, wordsAreShared } from '../text-edits/reach';
import { MAX_TEXT_STEPS, ONE_STEP_MS, withTextStep } from '../text-edits/steps';
import type { TextChange, TextStep } from '../text-edits/types';
import type { Element, ElementState, Project } from '../types';
import { elementSchema } from '../validate';

const { parcel } = KEY_FRAMES_FIXTURES;

interface Story {
  project: Project;
  answer: unknown;
}
function storyOf(fixture: KeyFramesFixture): Story {
  const { project } = assembleKeyFrames(fixture.answer, fixture.segments, 'edits');
  if (project === null) throw new Error('The answer did not assemble.');
  return { project, answer: fixture.answer };
}
const PARCEL = storyOf(parcel);
const BLOCKS = storyOf(KEY_FRAMES_BLOCKS_FIXTURE);
/** The parcel story whose title is a body. */
const BODY = storyOf({
  ...parcel,
  answer: { ...parcel.answer, elements: (parcel.answer.elements as { id: string }[]).map((one) => (one.id === 'title' ? { id: 'title', content: { kind: 'text', text: 'From shelf to door', style: 'body' } } : one)) },
});

let count = 0;
const step = (elementId: string, change: TextChange, frameId = 'p1'): TextStep => ({ id: `t${(count += 1)}`, at: '2026-12-27T10:00:00.000Z', elementId, frameId, change });
const lay = ({ project, answer }: Story, ...steps: TextStep[]) => withTextSteps(project, answer, steps);

function elementOf(project: Project, id: string): Element {
  const element = project.story.elements.find((one) => one.id === id);
  if (element === undefined) throw new Error(`No element ${id}.`);
  return element;
}
function stateOf(project: Project, frameId: string, id: string): ElementState {
  const state = project.story.snapshots.find((one) => one.id === frameId)?.states[id];
  if (state === undefined) throw new Error(`No ${id} in ${frameId}.`);
  return state;
}
const box = ({ x, y, width, height }: ElementState) => ({ x, y, width, height });
const middle = ({ y, height }: ElementState): number => y + height / 2;
const wordsIn = (project: Project, id: string): unknown => (elementOf(project, id).content as { text?: string }).text;

describe('words', () => {
  it('writes them on the picture and in the answer, and leaves the original alone', () => {
    const before = (JSON.parse(JSON.stringify(PARCEL)) as typeof PARCEL);
    const edited = lay(PARCEL, step('title', { kind: 'words', field: 'text', from: 'From shelf to door', to: 'Shelf to door' }));
    expect(wordsIn(edited.project, 'title')).toBe('Shelf to door');
    expect(answerTextFields(edited.answer).map(({ value }) => value)).toContain('Shelf to door');
    expect(edited.stale).toEqual([]);
    expect(edited.inAnswer).toHaveLength(1);
    expect(PARCEL).toEqual(before);
  });

  it('gives the same words as assembling the edited answer', () => {
    const edited = lay(BLOCKS, step('brief--label', { kind: 'words', field: 'text', from: 'Brief', to: 'Role' }));
    const again = storyOf({ ...KEY_FRAMES_BLOCKS_FIXTURE, answer: edited.answer as KeyFramesFixture['answer'] });
    expect(wordsIn(edited.project, 'brief--label')).toBe('Role');
    expect(wordsIn(again.project, 'brief--label')).toBe('Role');
    expect(wordsIn(again.project, 'call--label')).toBe('Call');
  });

  it('finds the words of a copy in a story stored before its elements named their template', () => {
    const { story } = BLOCKS.project;
    const elements = story.elements.map((element) => ({ ...element, template: undefined }));
    const old = { project: { ...BLOCKS.project, story: { ...story, elements } }, answer: BLOCKS.answer };
    const edited = lay(old, step('brief--label', { kind: 'words', field: 'text', from: 'Brief', to: 'Role' }));
    expect(edited.inAnswer).toHaveLength(1);
    const again = storyOf({ ...KEY_FRAMES_BLOCKS_FIXTURE, answer: edited.answer as KeyFramesFixture['answer'] });
    expect(['brief--label', 'call--label'].map((id) => wordsIn(again.project, id))).toEqual(['Role', 'Call']);
  });

  it('changes every copy when the template itself holds the words', () => {
    const answer = (JSON.parse(JSON.stringify(KEY_FRAMES_BLOCKS_FIXTURE.answer)) as typeof KEY_FRAMES_BLOCKS_FIXTURE.answer) as { templates: { step: { content: { children: { content: { text: string } }[] } } } };
    const [number] = answer.templates.step.content.children;
    if (number === undefined) throw new Error('no child');
    number.content.text = 'Step';
    const story = storyOf({ ...KEY_FRAMES_BLOCKS_FIXTURE, answer: answer as unknown as KeyFramesFixture['answer'] });
    const edited = lay(story, step('brief--number', { kind: 'words', field: 'text', from: 'Step', to: 'Part' }));
    expect(['brief', 'call', 'offer'].map((id) => wordsIn(edited.project, `${id}--number`))).toEqual(['Part', 'Part', 'Part']);
    expect(wordsAreShared(story.project, edited.project, 'brief--number')).toBe(true);
  });

  it('changes a number, also where the picture counts to it', () => {
    const edited = lay(PARCEL, step('on-time', { kind: 'words', field: 'value', from: 98, to: 97 }, 'p4'));
    expect(elementOf(edited.project, 'on-time').content).toMatchObject({ value: 97 });
    expect(JSON.stringify(edited.project)).not.toContain('"value":98');
  });

  it('skips a step made on other words, or on a text that is gone', () => {
    const wrong = step('title', { kind: 'words', field: 'text', from: 'Something else', to: 'New' });
    const gone = step('nobody', { kind: 'weight', to: 'bold' });
    const edited = lay(PARCEL, wrong, gone);
    expect(edited.stale).toEqual([wrong.id, gone.id]);
    expect(edited.project).toBe(PARCEL.project);
  });
});

describe('looks', () => {
  it('makes the letters of a title larger about its middle in every snapshot', () => {
    const { project } = lay(PARCEL, step('title', { kind: 'size', from: 50, to: 75 }));
    for (const { id } of PARCEL.project.story.snapshots) {
      const [was, is] = [stateOf(PARCEL.project, id, 'title'), stateOf(project, id, 'title')];
      expect(is.height).toBeCloseTo(was.height * 1.5);
      expect(middle(is)).toBeCloseTo(middle(was));
      expect(is.width).toBe(was.width);
    }
    const title = elementOf(project, 'title');
    expect(letterSize(title, stateOf(project, 'p1', 'title'))).toBeCloseTo((letterSize(title, stateOf(PARCEL.project, 'p1', 'title')) ?? 0) * 1.5);
  });

  it('gives a body a size of its own and keeps its top', () => {
    const { project } = lay(BODY, step('title', { kind: 'size', from: 30, to: 45 }));
    expect(bodySize(elementOf(project, 'title'))).toBe(45);
    expect(stateOf(project, 'p1', 'title').y).toBe(stateOf(BODY.project, 'p1', 'title').y);
    expect(stateOf(project, 'p1', 'title').height).toBeCloseTo(stateOf(BODY.project, 'p1', 'title').height * 1.5);
  });

  it('lays weight, slant, alignment and colour on every copy of a template', () => {
    const on = (change: TextChange) => step('brief--label', change, 'k1');
    const { project } = lay(BLOCKS, on({ kind: 'weight', to: 'regular' }), on({ kind: 'italic', to: true }), on({ kind: 'align', to: 'left' }), on({ kind: 'tone', to: 'accent' }));
    for (const id of ['brief', 'call', 'offer']) expect(elementOf(project, `${id}--label`).look?.text).toEqual({ weight: 'regular', italic: true, align: 'left', tone: 'accent' });
    expect(elementOf(project, 'brief--number').look?.text).toBeUndefined();
  });

  it('gives a text two lines with letters as large as before, and one line again', () => {
    const two = step('title', { kind: 'lines', to: 2 });
    const { project } = lay(PARCEL, two);
    const [was, is] = [stateOf(PARCEL.project, 'p1', 'title'), stateOf(project, 'p1', 'title')];
    expect(letterSize(elementOf(project, 'title'), is)).toBeCloseTo(letterSize(elementOf(PARCEL.project, 'title'), was) ?? 0);
    const back = lay(PARCEL, two, step('title', { kind: 'lines', to: 1 })).project;
    expect(stateOf(back, 'p1', 'title').height).toBeCloseTo(was.height);
  });

  it('changes only the words of an element that is no text', () => {
    const bold = step('on-time', { kind: 'weight', to: 'bold' }, 'p4');
    expect(lay(PARCEL, bold).stale).toEqual([bold.id]);
  });

  it('is nothing a model may write', () => {
    expect(elementSchema.safeParse({ id: 'a', content: { kind: 'text', text: 'A' }, look: { text: { weight: 'bold' } } }).success).toBe(false);
  });
});

describe('boxes', () => {
  const from = box(stateOf(PARCEL.project, 'p1', 'title'));

  it('moves a header in every picture where it stands in the same place', () => {
    const to = { ...from, x: from.x + 40, width: from.width - 100 };
    const { project } = lay(PARCEL, step('title', { kind: 'box', from, to }));
    for (const { id } of project.story.snapshots) expect(stateOf(project, id, 'title')).toMatchObject(to);
  });

  it('keeps the place it has elsewhere, and gives it the new width there', () => {
    const elsewhere: Project = {
      ...PARCEL.project,
      story: { ...PARCEL.project.story, snapshots: PARCEL.project.story.snapshots.map((one) => (one.id === 'p3' ? { ...one, states: { ...one.states, title: { ...stateOf(PARCEL.project, 'p3', 'title'), y: 900 } } } : one)) },
    };
    const to = { ...from, y: from.y + 10, width: from.width / 2 };
    const { project } = withTextSteps(elsewhere, null, [step('title', { kind: 'box', from, to })]);
    expect(stateOf(project, 'p3', 'title')).toMatchObject({ x: from.x, y: 900, width: from.width / 2 });
  });

  it('no longer fits a text that has moved', () => {
    const moved = step('title', { kind: 'box', from: { ...from, x: from.x + 300 }, to: from });
    expect(lay(PARCEL, moved).stale).toEqual([moved.id]);
  });
});

describe('fit', () => {
  it('knows when words are cut off', () => {
    const title = elementOf(PARCEL.project, 'title');
    const at = stateOf(PARCEL.project, 'p1', 'title');
    expect(textFits(ESTIMATE_MEASURING, title, at)).toBe(true);
    expect(textFits(ESTIMATE_MEASURING, title, { ...at, width: 60 })).toBe(false);
  });

  it('measures a body at the size the author gave it', () => {
    const body = elementOf(BODY.project, 'title');
    const at = { width: 400, height: 45 };
    expect(textFits(ESTIMATE_MEASURING, body, at)).toBe(true);
    expect(textFits(ESTIMATE_MEASURING, { ...body, look: { text: { size: 60 } } }, at)).toBe(false);
  });
});

describe('reach', () => {
  it('names the frames that show a header', () => {
    expect(textReach(PARCEL.project, 'title')).toEqual({ frameIds: ['p1', 'p2', 'p3', 'p4'], copies: 1 });
  });

  it('counts the copies of a template, or only its own frames for words of its own', () => {
    expect(textReach(BLOCKS.project, 'brief--label')).toMatchObject({ copies: 3, template: 'step' });
    expect(textReach(BLOCKS.project, 'brief--label', true)).toMatchObject({ copies: 1 });
  });
});

describe('steps', () => {
  const late = (one: TextStep, ms: number): TextStep => ({ ...one, at: new Date(Date.parse(one.at) + ms).toISOString() });

  it('takes quick presses on one control as one step', () => {
    const [a, b] = [step('title', { kind: 'size', from: 50, to: 52 }), late(step('title', { kind: 'size', from: 52, to: 54 }), 300)];
    expect(withTextStep([a], b)).toEqual([{ ...b, change: { kind: 'size', from: 50, to: 54 } }]);
    expect(withTextStep([a], late(b, ONE_STEP_MS))).toHaveLength(2);
    expect(withTextStep([a], late(step('title', { kind: 'weight', to: 'bold' }), 10))).toHaveLength(2);
  });

  it('makes room at the limit without changing the result, and refuses when it cannot', () => {
    const weights = Array.from({ length: MAX_TEXT_STEPS }, (_, index) => step('title', { kind: 'weight', to: index % 2 === 0 ? 'bold' : 'regular' }));
    expect(withTextStep(weights, step('title', { kind: 'italic', to: true }))).toHaveLength(MAX_TEXT_STEPS);
    const sizes = Array.from({ length: MAX_TEXT_STEPS }, () => step('title', { kind: 'size', from: 50, to: 50 }));
    expect(withTextStep(sizes, step('title', { kind: 'italic', to: true }))).toBeNull();
  });
});

describe('what a run works with', () => {
  it('has the new words, without looks and without words the answer cannot hold', () => {
    const words = step('title', { kind: 'words', field: 'text', from: 'From shelf to door', to: 'Shelf to door' });
    const { project, answer } = withTextStepsInAnswer(PARCEL.project, PARCEL.answer, [step('title', { kind: 'weight', to: 'bold' }), words]);
    expect(wordsIn(project, 'title')).toBe('Shelf to door');
    expect(elementOf(project, 'title').look?.text).toBeUndefined();
    expect(answer).not.toEqual(PARCEL.answer);
    expect(withTextStepsInAnswer(PARCEL.project, { elements: [] }, [words]).project).toBe(PARCEL.project);
  });
});

describe('a new version', () => {
  it('takes along the looks, not the words that its answer had already', () => {
    const [words, bold] = [step('title', { kind: 'words', field: 'text', from: 'From shelf to door', to: 'Shelf to door' }), step('title', { kind: 'weight', to: 'regular' })];
    const next = storyOf({ ...parcel, answer: lay(PARCEL, words).answer as KeyFramesFixture['answer'] });
    expect(carriedTextSteps(next, [words, bold])).toEqual([bold]);
  });

  it('leaves behind the place of a text that the update moved', () => {
    const from = box(stateOf(PARCEL.project, 'p1', 'title'));
    const placed = step('title', { kind: 'box', from, to: { ...from, x: from.x + 40 } });
    const moved = lay(PARCEL, step('title', { kind: 'size', from: 50, to: 80 })).project;
    expect(carriedTextSteps({ project: moved, answer: PARCEL.answer }, [placed])).toEqual([]);
  });
});

describe('a change of one copy alone', () => {
  const own = (elementId: string, change: TextChange): TextStep => ({ ...step(elementId, change, 'k2'), isOwn: true });
  const heightOf = (project: Project, id: string) => stateOf(project, 'k2', id).height / stateOf(BLOCKS.project, 'k2', id).height;

  it('leaves the others alone and keeps the copy a copy', () => {
    const { project } = lay(BLOCKS, own('call--label', { kind: 'size', from: 40, to: 20 }), own('call--label', { kind: 'italic', to: true }));
    expect(heightOf(project, 'call--label')).toBeCloseTo(0.5);
    expect(heightOf(project, 'brief--label')).toBe(1);
    expect(elementOf(project, 'brief--label').look?.text).toBeUndefined();
    expect(elementOf(project, 'call--label').template).toEqual(elementOf(BLOCKS.project, 'call--label').template);
  });

  it('is kept when all copies change the same thing, and takes over any other change', () => {
    const { project } = lay(BLOCKS, own('call--label', { kind: 'size', from: 40, to: 20 }), step('brief--label', { kind: 'size', from: 40, to: 60 }, 'k2'), step('brief--label', { kind: 'weight', to: 'bold' }, 'k2'));
    expect(heightOf(project, 'brief--label')).toBeCloseTo(1.5);
    expect(heightOf(project, 'call--label')).toBeCloseTo(0.5);
    expect(elementOf(project, 'call--label').look?.text?.weight).toBe('bold');
  });

  it('moves with the others though its letters have a size of their own', () => {
    const from = box(stateOf(BLOCKS.project, 'k2', 'brief--label'));
    const to = { ...from, y: from.y + 0.1 };
    const { project } = lay(BLOCKS, own('call--label', { kind: 'size', from: 40, to: 20 }), step('brief--label', { kind: 'box', from, to }, 'k2'));
    expect(middle(stateOf(project, 'k2', 'call--label')) - middle(stateOf(BLOCKS.project, 'k2', 'call--label'))).toBeCloseTo(0.1);
    expect(heightOf(project, 'call--label')).toBeCloseTo(0.5);
  });

  it('keeps words that a template holds out of the answer when one copy changes them', () => {
    const answer = JSON.parse(JSON.stringify(KEY_FRAMES_BLOCKS_FIXTURE.answer)) as { templates: { step: { content: { children: { content: { text: string } }[] } } } };
    const [number] = answer.templates.step.content.children;
    if (number === undefined) throw new Error('no child');
    number.content.text = 'Step';
    const story = storyOf({ ...KEY_FRAMES_BLOCKS_FIXTURE, answer: answer as unknown as KeyFramesFixture['answer'] });
    const copies = story.project.story.elements.filter(({ content }) => (content as { text?: string }).text === 'Step').map(({ id }) => id);
    const [first = '', ...others] = copies;
    const edited = lay(story, own(first, { kind: 'words', field: 'text', from: 'Step', to: 'Start' }));
    expect(wordsIn(edited.project, first)).toBe('Start');
    expect(others.map((id) => wordsIn(edited.project, id))).toEqual(others.map(() => 'Step'));
    expect(edited.inAnswer).toEqual([]);
    expect(edited.answer).toBe(story.answer);
  });

  it('is never one step with a change of all', () => {
    const all = step('call--label', { kind: 'size', from: 40, to: 42 }, 'k2');
    expect(withTextStep([all], own('call--label', { kind: 'size', from: 42, to: 44 }))).toHaveLength(2);
  });
});

describe('a story stored before its elements named their template', () => {
  it('gets the names from its answer, and changes all copies', () => {
    const { story } = BLOCKS.project;
    const old = { project: { ...BLOCKS.project, story: { ...story, elements: story.elements.map(({ template: _template, ...element }) => element) } }, answer: BLOCKS.answer };
    const { project } = lay(old, step('brief--label', { kind: 'italic', to: true }, 'k2'));
    expect(['brief--label', 'call--label'].map((id) => elementOf(project, id).look?.text?.italic)).toEqual([true, true]);
    expect(project.story.elements.map(({ template }) => template)).toEqual(story.elements.map(({ template }) => template));
  });
});
