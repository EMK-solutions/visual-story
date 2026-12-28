import { ESTIMATE_MEASURING, type Project, type TextChange, type TextStep } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { editedVersion } from '../edited-version';
import { boxChange, cutElsewhere, editableText, editReach, placeWarnings, quoted, roomOf, steppedSize, textFit, withoutTextSteps, type EditableText } from '../text-editing';
import { changeWords, stepWords } from '../text-step-words';
import { wordsTyped } from '../use-text-editing';
import { PARCEL_ANSWER, PARCEL_PROJECT } from './parcel-versions';
import { STEPS_ANSWER, STEPS_PROJECT } from './steps-parts';

const PARCEL = PARCEL_PROJECT as Project;
let count = 0;
const step = (elementId: string, change: TextChange, frameId: string): TextStep => ({ id: `t${(count += 1)}`, at: '2026-12-27T10:00:00.000Z', elementId, frameId, change });
const edit = (project: Project, answer: string, ...steps: TextStep[]): Project => editedVersion(project, answer, steps).project as Project;
function textOf(project: Project, frameId: string, id: string): EditableText {
  const text = editableText(project, frameId, id);
  if (!text) throw new Error(`No text ${id}.`);
  return text;
}
const styleOf = (project: Project, frameId: string, id: string) => {
  const { style } = textOf(project, frameId, id);
  if (!style) throw new Error(`${id} has no style.`);
  return style;
};
const LONG = 'From the highest shelf in the oldest warehouse all the way to the blue front door of the customer';

describe('editableText', () => {
  it('knows the look of a title, and follows an edit', () => {
    const before = styleOf(PARCEL, 'p1', 'title');
    expect(before).toMatchObject({ isItalic: false, tone: null, isBody: false });
    const after = styleOf(edit(PARCEL, PARCEL_ANSWER, step('title', { kind: 'size', from: before.size, to: before.size * 2 }, 'p1'), step('title', { kind: 'italic', to: true }, 'p1'), step('title', { kind: 'align', to: 'right' }, 'p1')), 'p1', 'title');
    expect(after).toMatchObject({ isItalic: true, align: 'right' });
    expect(Math.abs(after.size - before.size * 2)).toBeLessThanOrEqual(1);
  });

  it('is nothing for an element without words', () => {
    expect(editableText(PARCEL, 'p1', 'parcel')).toBeNull();
    expect(editableText(PARCEL, 'p1', 'nobody')).toBeNull();
  });
});

describe('sizes and boxes', () => {
  it('steps finer for small letters and stays in range', () => {
    expect([steppedSize(12, 1), steppedSize(30, -1), steppedSize(80, 1), steppedSize(8, -1), steppedSize(400, 1)]).toEqual([13, 28, 84, 8, 400]);
  });

  it('puts a text into a box of the view, also inside a card', () => {
    for (const [project, answer, frameId, id] of [[PARCEL, PARCEL_ANSWER, 'p1', 'title'], [STEPS_PROJECT, STEPS_ANSWER, 'k2', 'brief--label']] as const) {
      const style = styleOf(project, frameId, id);
      const { view } = style.place;
      const to = { ...view, x: view.x + 0.02, width: view.width * 0.9 };
      const change = boxChange(style, to);
      if (!change) throw new Error('No change.');
      const now = styleOf(edit(project, answer, step(id, change, frameId)), frameId, id).place.view;
      expect(now.x).toBeCloseTo(to.x, 5);
      expect(now.width).toBeCloseTo(to.width, 5);
    }
  });

  it('is no change to put it where it is', () => {
    const style = styleOf(PARCEL, 'p1', 'title');
    expect(boxChange(style, style.place.view)).toBeNull();
  });

  it('gives a text in a card the room of the card', () => {
    const room = roomOf(STEPS_PROJECT, textOf(STEPS_PROJECT, 'k2', 'brief--label'));
    expect(room.width).toBeLessThan(0.6);
    expect(roomOf(PARCEL, textOf(PARCEL, 'p1', 'title')).width).toBeCloseTo(0.94);
  });
});

describe('textFit', () => {
  const longer = edit(PARCEL, PARCEL_ANSWER, step('title', { kind: 'words', field: 'text', from: 'From shelf to door', to: LONG }, 'p1'));

  it('says nothing while the words show', () => {
    expect(textFit(ESTIMATE_MEASURING, PARCEL, textOf(PARCEL, 'p1', 'title'))).toEqual({ isCut: false, fixes: [] });
  });

  it('offers only what makes all words show', () => {
    const { isCut, fixes } = textFit(ESTIMATE_MEASURING, longer, textOf(longer, 'p1', 'title'));
    expect(isCut).toBe(true);
    expect(fixes.length).toBeGreaterThan(0);
    for (const { change } of fixes) {
      const fixed = edit(longer, PARCEL_ANSWER, step('title', change, 'p1'));
      expect(textFit(ESTIMATE_MEASURING, fixed, textOf(fixed, 'p1', 'title')).isCut).toBe(false);
    }
  });

  it('names the other frames that an edit cut off', () => {
    const text = textOf(longer, 'p1', 'title');
    expect(cutElsewhere(ESTIMATE_MEASURING, PARCEL, PARCEL, text)).toEqual([]);
    expect(cutElsewhere(ESTIMATE_MEASURING, PARCEL, longer, text)).toEqual(editReach(longer, null, text).otherFrames);
  });
});

describe('what an edit reaches', () => {
  it('counts the copies of a template, and knows their words are their own', () => {
    const reach = editReach(STEPS_PROJECT, STEPS_ANSWER, textOf(STEPS_PROJECT, 'k2', 'brief--label'));
    expect(reach.copies).toBe(3);
    expect(reach.hasOwnWords).toBe(true);
    expect(reach.otherFrames).not.toContain('k2');
  });

  it('warns of a box that now leaves the frame, not of an untouched one', () => {
    const style = styleOf(PARCEL, 'p1', 'title');
    const change = boxChange(style, { ...style.place.view, x: 0.9 });
    const moved = edit(PARCEL, PARCEL_ANSWER, ...(change ? [step('title', change, 'p1')] : []));
    expect(placeWarnings(ESTIMATE_MEASURING, PARCEL, moved, textOf(moved, 'p1', 'title'))).toContain('Part of its box is outside the frame.');
    expect(placeWarnings(ESTIMATE_MEASURING, PARCEL, PARCEL, textOf(PARCEL, 'p1', 'title'))).toEqual([]);
  });
});

describe('withoutTextSteps', () => {
  const original = { project: STEPS_PROJECT, answer: STEPS_ANSWER };
  const brief = textOf(STEPS_PROJECT, 'k2', 'brief--label');
  it('takes back the look of all copies and the words of this one only', () => {
    const own = step('brief--label', { kind: 'words', field: 'text', from: 'Brief', to: 'Role' }, 'k2');
    const other = step('call--label', { kind: 'words', field: 'text', from: 'Call', to: 'Talk' }, 'k2');
    const look = step('call--label', { kind: 'italic', to: true }, 'k2');
    expect(withoutTextSteps(original, [own, other, look], brief)).toEqual([other]);
    expect(withoutTextSteps(original, [other], brief)).toEqual([other]);
  });
});

describe('words for the author', () => {
  it('names changes', () => {
    const box = { x: 0, y: 0, width: 100, height: 10 };
    expect(changeWords({ kind: 'box', from: box, to: { ...box, x: 5 } })).toBe('Moved');
    expect(changeWords({ kind: 'box', from: box, to: { ...box, width: 120 } })).toBe('Another width');
    expect(stepWords({ change: { kind: 'size', from: 48, to: 56 } }, 'Role brief')).toBe('Size 48 → 56, "Role brief"');
    expect(stepWords({ change: { kind: 'words', field: 'text', from: 'A', to: 'B' } }, 'B')).toBe('Words "A" → "B"');
    expect(quoted('x'.repeat(40))).toHaveLength(30);
  });

  it('takes typed words, and a number only for a number', () => {
    expect(wordsTyped('Brief', ' Role ')).toBe('Role');
    expect(wordsTyped('Brief', '  ')).toBeNull();
    expect(wordsTyped('Brief', 'Brief')).toBeNull();
    expect(wordsTyped(12, "1'200")).toBe(1200);
    expect(wordsTyped(12, 'many')).toBeNull();
  });
});
