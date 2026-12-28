// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { ESTIMATE_MEASURING, type Element, type Project, type TextStep } from '@visual-flow/story-core';
import { createElement, useMemo, useState } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { editedVersion } from '../edited-version';
import type { ReviewActions } from '../review-actions';
import { ReviewBoard } from '../ReviewBoard';
import { sheetOfVersion, storyboardView } from '../storyboard-view';
import { textRows } from '../text-editing';
import { stubPage } from './board-host';
import { updateVersion } from './parcel-versions';
import { STEPS_ANSWER, STEPS_PROJECT } from './steps-parts';

/** A number and its label are one element, but two texts to the author (TE): each is selected, typed and styled alone. */

const STAT = 'call--label';
const asStat = (element: Element): Element => (element.id === STAT ? { ...element, template: undefined, content: { kind: 'stat', value: 62, label: 'Tasks complete', suffix: '%', sizedBy: 'box' } } : element);
const PROJECT: Project = { ...STEPS_PROJECT, story: { ...STEPS_PROJECT.story, elements: STEPS_PROJECT.story.elements.map(asStat) } };
const VERSION = updateVersion();
const SIZE = { width: 1000, height: 562.5 };

const placeOf = (part: 'number' | 'label') => {
  const row = textRows(ESTIMATE_MEASURING, PROJECT, 'k2', STAT).find((one) => one.part === part);
  if (!row) throw new Error(`No ${part}.`);
  return row;
};
const at = (part: 'number' | 'label') => {
  const { box } = placeOf(part);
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

const stat = () => {
  const found = document.querySelector<HTMLElement>(`[data-part="element:${STAT}"]`);
  if (!found) throw new Error('No number.');
  return found;
};
const openText = () => fireEvent.click(screen.getByRole('tab', { name: 'Text' }));
const sizeField = () => tools().getByRole<HTMLInputElement>('textbox', { name: 'Text size' });
const size = () => Number(sizeField().value);
const setSize = (to: number) => {
  fireEvent.change(sizeField(), { target: { value: String(to) } });
  fireEvent.keyDown(sizeField(), { key: 'Enter' });
};
const pressed = (name: string) => tools().getByRole('button', { name }).getAttribute('aria-pressed');
const steps = () => within(screen.getByRole('list', { name: 'Steps, newest first' })).getAllByRole('listitem').map((one) => one.textContent);

it('has the label below the number', () => {
  const [number, label] = [placeOf('number'), placeOf('label')];
  expect(label.box.y).toBeGreaterThan(number.box.y + number.box.height);
  expect([number.name, label.name]).toEqual(['62%', 'Tasks complete']);
});

it('opens the label on a double click on the label, and the number on the number', () => {
  fireEvent.doubleClick(layer(), at('label'));
  expect(field().value).toBe('Tasks complete');
  fireEvent.change(field(), { target: { value: 'Tasks done' } });
  fireEvent.keyDown(field(), { key: 'Enter' });
  expect(stat().getAttribute('aria-label')).toBe('Tasks done');
  fireEvent.doubleClick(layer(), at('number'));
  expect(field().value).toBe('62');
});

it('marks and shows only the one that is clicked, with the tools of any other text', () => {
  openText();
  fireEvent.click(layer(), at('label'));
  expect(stat().getAttribute('aria-label')).toBe('Tasks complete');
  expect(stat().style.top).toBe(`${placeOf('label').box.y * 100}%`);
  expect(tools().getByRole<HTMLTextAreaElement>('textbox', { name: 'Label' }).value).toBe('Tasks complete');
  expect(tools().queryByRole('textbox', { name: 'Number' })).toBeNull();
  expect(tools().getAllByRole('button', { name: 'Bold' })).toHaveLength(1);
  expect(tools().queryByRole('group', { name: 'Alignment' })).toBeNull();
  fireEvent.click(layer(), at('number'));
  expect(stat().getAttribute('aria-label')).toBe('62%');
  expect(tools().getByRole<HTMLTextAreaElement>('textbox', { name: 'Number' }).value).toBe('62');
  expect(tools().queryByRole('textbox', { name: 'Label' })).toBeNull();
});

it('marks the other one under the pointer', () => {
  openText();
  fireEvent.click(layer(), at('number'));
  fireEvent.mouseMove(layer(), at('number'));
  expect(screen.queryByTestId('other-row')).toBeNull();
  fireEvent.mouseMove(layer(), at('label'));
  expect(screen.getByTestId('other-row').style.top).toBe(`${placeOf('label').box.y * 100}%`);
});

it('goes from one to the other with the arrow keys, and Enter opens the one it is on', () => {
  openText();
  fireEvent.click(layer(), at('number'));
  fireEvent.keyDown(stat(), { key: 'ArrowDown' });
  expect(stat().getAttribute('aria-label')).toBe('Tasks complete');
  fireEvent.keyDown(stat(), { key: 'F2' });
  expect(field().value).toBe('Tasks complete');
  fireEvent.keyDown(field(), { key: 'Escape' });
  fireEvent.keyDown(stat(), { key: 'ArrowUp' });
  expect(stat().getAttribute('aria-label')).toBe('62%');
});

it('keeps the one that was typed in selected, with its tools on the bar', () => {
  fireEvent.click(screen.getByRole('tab', { name: 'Notes' }));
  fireEvent.doubleClick(layer(), at('label'));
  fireEvent.keyDown(field(), { key: 'Escape' });
  expect(stat().getAttribute('aria-label')).toBe('Tasks complete');
  fireEvent.click(tools().getByRole('button', { name: 'Italic' }));
  openText();
  expect(steps()).toEqual(['Italic, "Tasks complete"']);
});

it('is selected after its card while the Text tab is closed', () => {
  fireEvent.click(screen.getByRole('tab', { name: 'Notes' }));
  fireEvent.click(layer(), at('label'));
  expect(screen.queryByRole('group', { name: 'Text tools' })).toBeNull();
});

it('gives each its own size, letters and reset', () => {
  openText();
  fireEvent.click(layer(), at('number'));
  const number = size();
  setSize(number + 6);
  expect(size()).toBe(number + 6);
  fireEvent.click(layer(), at('label'));
  const label = size();
  expect(label).toBeLessThan(number);
  setSize(label - 2);
  fireEvent.click(tools().getByRole('button', { name: 'Italic' }));
  fireEvent.click(tools().getByRole('button', { name: 'Warning' }));
  expect([size(), pressed('Italic'), pressed('Warning'), pressed('Bold')]).toEqual([label - 2, 'true', 'true', 'true']);
  expect(steps()).toEqual(['Colour: Warning, "Tasks complete"', 'Italic, "Tasks complete"', `Size ${label} → ${label - 2}, "Tasks complete"`, `Size ${number} → ${number + 6}, "62%"`]);
  fireEvent.click(tools().getByRole('button', { name: 'Reset text' }));
  expect([size(), pressed('Italic')]).toEqual([label, 'false']);
  fireEvent.click(layer(), at('number'));
  expect([size(), pressed('Italic')]).toEqual([number + 6, 'false']);
});

it('says when the words became wider than the box', () => {
  openText();
  fireEvent.click(layer(), at('number'));
  setSize(300);
  expect(tools().getByText(/Its words are wider than its box/)).toBeTruthy();
  expect(tools().getByRole('button', { name: /^Shrink text to / })).toBeTruthy();
});
