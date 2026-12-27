// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { ESTIMATE_MEASURING, type Element, type Project, type TextStep } from '@visual-flow/story-core';
import { createElement, useMemo, useState } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { editedVersion } from '../edited-version';
import type { ReviewActions } from '../review-actions';
import { ReviewBoard } from '../ReviewBoard';
import { sheetOfVersion, storyboardView } from '../storyboard-view';
import { editableText, wordPlaces } from '../text-editing';
import { stubPage } from './board-host';
import { updateVersion } from './parcel-versions';
import { STEPS_ANSWER, STEPS_PROJECT } from './steps-parts';

/** A number and its label are one element with two texts (TE): a press on one of them opens that one. */

const STAT = 'call--label';
const asStat = (element: Element): Element => (element.id === STAT ? { ...element, template: undefined, content: { kind: 'stat', value: 62, label: 'Tasks complete', suffix: '%', sizedBy: 'box' } } : element);
const PROJECT: Project = { ...STEPS_PROJECT, story: { ...STEPS_PROJECT.story, elements: STEPS_PROJECT.story.elements.map(asStat) } };
const VERSION = updateVersion();
const SIZE = { width: 1000, height: 562.5 };

const placeOf = (field: string) => {
  const text = editableText(PROJECT, 'k2', STAT);
  const place = text && wordPlaces(ESTIMATE_MEASURING, PROJECT, text).find((one) => one.field === field);
  if (!place) throw new Error(`No ${field}.`);
  return place;
};
const at = (field: string) => {
  const { box } = placeOf(field);
  return { clientX: (box.x + box.width / 2) * SIZE.width, clientY: (box.y + box.height / 2) * SIZE.height };
};

function Host() {
  const [steps, setSteps] = useState<readonly TextStep[]>([]);
  const board = useMemo(() => {
    const { project, answer, hand } = editedVersion(PROJECT, STEPS_ANSWER, steps);
    const sheet = sheetOfVersion(project as Project, answer);
    return { version: VERSION, kind: 'storyboard' as const, project: project as Project, answer, sheet, view: storyboardView(project as Project, sheet), hand };
  }, [steps]);
  const actions = useMemo(() => ({ notes: [], approvals: [], setTextSteps: (_id: string, next: readonly TextStep[]) => setSteps(next), run: { state: { kind: 'idle' }, kept: 0 } }) as unknown as ReviewActions, []);
  return createElement(ReviewBoard, { board, actions });
}

const layer = () => screen.getByRole('group', { name: /^Parts of frame / });
const field = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Words of the text' });
const tools = () => within(screen.getByRole('group', { name: 'Text tools' }));

beforeEach(() => {
  stubPage();
  render(createElement(Host));
  fireEvent.click(within(screen.getByRole('navigation', { name: 'Frames' })).getByRole('button', { name: /^Frame 1\.2 / }));
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, SIZE.width, SIZE.height));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('has the label below the number, both inside its box', () => {
  const [number, label] = [placeOf('value'), placeOf('label')];
  expect(label.box.y).toBeGreaterThan(number.box.y + number.box.height);
  expect(number.size ?? 0).toBeGreaterThan(label.size ?? 0);
});

it('opens the label on a double click on the label, and the number on the number', () => {
  fireEvent.doubleClick(layer(), at('label'));
  expect(field().value).toBe('Tasks complete');
  fireEvent.change(field(), { target: { value: 'Tasks done' } });
  fireEvent.keyDown(field(), { key: 'Enter' });
  expect(screen.getAllByRole('button', { name: 'Tasks done' }).length).toBeGreaterThan(0);
  fireEvent.doubleClick(layer(), at('value'));
  expect(field().value).toBe('62');
});

it('has a button for each of the two', () => {
  fireEvent.click(screen.getByRole('tab', { name: 'Notes' }));
  fireEvent.doubleClick(layer(), at('value'));
  fireEvent.keyDown(field(), { key: 'Escape' });
  fireEvent.click(tools().getByRole('button', { name: 'Edit label' }));
  expect(field().value).toBe('Tasks complete');
});

it('is selected by one click while the Text tab is open, else after its card', () => {
  fireEvent.click(screen.getByRole('tab', { name: 'Notes' }));
  fireEvent.click(layer(), at('label'));
  expect(screen.queryByRole('group', { name: 'Text tools' })).toBeNull();
  fireEvent.click(screen.getByRole('tab', { name: 'Text' }));
  fireEvent.click(layer(), at('label'));
  expect(tools().getByRole<HTMLTextAreaElement>('textbox', { name: 'Label' }).value).toBe('Tasks complete');
});

it('has one size, and bold, italic and colour for the number and the label apart', () => {
  fireEvent.click(screen.getByRole('tab', { name: 'Text' }));
  fireEvent.click(layer(), at('label'));
  const row = (name: string) => within(tools().getByRole('group', { name }));
  const pressed = (name: string, button: string) => row(name).getByRole('button', { name: button }).getAttribute('aria-pressed');
  fireEvent.click(row('Label').getByRole('button', { name: 'Italic' }));
  fireEvent.click(row('Label').getByRole('button', { name: 'Warning' }));
  fireEvent.click(row('Number').getByRole('button', { name: 'Bold' }));
  expect([pressed('Label', 'Italic'), pressed('Label', 'Warning'), pressed('Label', 'Bold')]).toEqual(['true', 'true', 'true']);
  expect([pressed('Number', 'Italic'), pressed('Number', 'Warning'), pressed('Number', 'Bold')]).toEqual(['false', 'false', 'false']);
  const size = () => Number(tools().getByRole<HTMLInputElement>('textbox', { name: 'Text size' }).value);
  fireEvent.change(tools().getByRole('textbox', { name: 'Text size' }), { target: { value: '20' } });
  fireEvent.keyDown(tools().getByRole('textbox', { name: 'Text size' }), { key: 'Enter' });
  expect(size()).toBe(20);
  expect(tools().queryByRole('group', { name: 'Alignment' })).toBeNull();
  const steps = within(screen.getByRole('list', { name: 'Steps, newest first' })).getAllByRole('listitem').map((one) => one.textContent);
  expect(steps.slice(1)).toEqual(['Not bold, "62%"', 'Colour: Warning, "Tasks complete"', 'Italic, "Tasks complete"']);
  fireEvent.click(tools().getByRole('button', { name: 'Reset text' }));
  expect([pressed('Label', 'Italic'), pressed('Number', 'Bold')]).toEqual(['false', 'true']);
});
