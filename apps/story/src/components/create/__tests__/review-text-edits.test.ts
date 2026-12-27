// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { Project, TextStep } from '@visual-flow/story-core';
import { createElement, useMemo, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoryboardApproval } from '@/lib/storyboard-doc';
import { editedVersion } from '../edited-version';
import type { LoadedBoard } from '../loaded-board';
import type { ReviewActions } from '../review-actions';
import { ReviewBoard } from '../ReviewBoard';
import { sheetOfVersion, storyboardView } from '../storyboard-view';
import { stubPage } from './board-host';
import { updateVersion } from './parcel-versions';
import { STEPS_ANSWER, STEPS_PROJECT } from './steps-parts';

/** Changing texts by hand on the page of step 4 (TE), with steps kept as the document keeps them. */

const VERSION = updateVersion();
const saved = vi.fn<(versionId: string, steps: readonly TextStep[]) => void>();

function boardOf(steps: readonly TextStep[]): LoadedBoard {
  const { project, answer, hand } = editedVersion(STEPS_PROJECT, STEPS_ANSWER, steps);
  const sheet = sheetOfVersion(project as Project, answer);
  return { version: VERSION, kind: 'storyboard', project: project as Project, answer, sheet, view: storyboardView(project as Project, sheet), hand };
}

interface HostProps {
  isLocked?: boolean;
  canEdit?: boolean;
  approvals?: StoryboardApproval[];
}

function Host({ isLocked = false, canEdit = true, approvals = [] }: HostProps) {
  const [steps, setSteps] = useState<readonly TextStep[]>([]);
  const board = useMemo(() => boardOf(steps), [steps]);
  const actions = useMemo<ReviewActions>(
    () => ({
      notes: [],
      approvals,
      setNote: vi.fn(),
      writeNote: vi.fn(),
      removeNote: vi.fn(),
      setApproved: vi.fn(),
      setTextSteps: (versionId, next) => {
        saved(versionId, next);
        setSteps(next);
      },
      run: { state: isLocked ? { kind: 'saving', mode: 'update' } : { kind: 'idle' }, kept: 0, start: vi.fn(), startScenes: vi.fn(), update: vi.fn(), clear: vi.fn() } as unknown as ReviewActions['run'],
      restore: vi.fn(),
      deleteAll: vi.fn(),
    }),
    [approvals, isLocked],
  );
  return createElement(ReviewBoard, { board, actions: canEdit ? actions : undefined });
}

const part = (name: string) => screen.getByRole('button', { name });
/** Opens the second frame and selects the label "Brief" of its first card. */
function selectBrief(props: HostProps = {}): void {
  render(createElement(Host, props));
  fireEvent.click(within(screen.getByRole('navigation', { name: 'Frames' })).getByRole('button', { name: /^Frame 1\.2 / }));
  fireEvent.click(screen.getByRole('tab', { name: 'Text' }));
  part('Brief').focus();
  // To its neighbour in the card and back: an arrow key selects.
  fireEvent.keyDown(part('Brief'), { key: 'ArrowUp' });
  fireEvent.keyDown(document.activeElement ?? document.body, { key: 'ArrowDown' });
}
const field = () => screen.queryByRole<HTMLTextAreaElement>('textbox', { name: 'Words of the text' });
const tools = () => within(screen.getByRole('group', { name: 'Text tools' }));
const history = () => within(screen.getByRole('region', { name: 'Text edits' }));
const listed = () => history().queryAllByRole('listitem').map((one) => one.textContent);
const typeWords = (words: string) => {
  const area = field();
  if (!area) throw new Error('No field.');
  fireEvent.change(area, { target: { value: words } });
  return area;
};

beforeEach(stubPage);
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  saved.mockReset();
});

describe('typing on the picture', () => {
  it('starts with F2, keeps the words with Enter and gives the focus back', () => {
    selectBrief();
    fireEvent.keyDown(part('Brief'), { key: 'F2' });
    expect(field()?.value).toBe('Brief');
    fireEvent.keyDown(typeWords('Role'), { key: 'Enter' });
    expect(field()).toBeNull();
    expect(document.activeElement).toBe(part('Role'));
    expect(saved).toHaveBeenCalledTimes(1);
    expect(saved.mock.calls[0]?.[0]).toBe(VERSION.id);
    expect(listed()).toEqual(['Words "Brief" → "Role"']);
  });

  it('drops the words with Esc, and keeps them when the field is left', () => {
    selectBrief();
    fireEvent.keyDown(part('Brief'), { key: 'F2' });
    fireEvent.keyDown(typeWords('Role'), { key: 'Escape' });
    expect(saved).not.toHaveBeenCalled();
    fireEvent.keyDown(part('Brief'), { key: 'F2' });
    fireEvent.blur(typeWords('Role'));
    expect(saved).toHaveBeenCalledTimes(1);
  });
});

describe('the tools beside the text', () => {
  it('change size, style, alignment and colour, one step each, and take them back', () => {
    selectBrief();
    const size = Number(tools().getByRole<HTMLInputElement>('textbox', { name: 'Text size' }).value);
    for (const name of ['Larger text', 'Italic', 'Align right', 'Warning']) fireEvent.click(tools().getByRole('button', { name }));
    expect(listed()).toHaveLength(4);
    expect(Number(tools().getByRole<HTMLInputElement>('textbox', { name: 'Text size' }).value)).toBeGreaterThan(size);
    for (const name of ['Italic', 'Align right', 'Warning']) expect(tools().getByRole('button', { name }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(tools().getByRole('button', { name: 'Reset text' }));
    expect(listed()).toEqual([]);
    expect(tools().getByRole('button', { name: 'Italic' }).getAttribute('aria-pressed')).toBe('false');
  });

  it('take a typed size', () => {
    selectBrief();
    const input = tools().getByRole('textbox', { name: 'Text size' });
    fireEvent.change(input, { target: { value: '31' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(saved.mock.calls[0]?.[1][0]?.change).toMatchObject({ kind: 'size', to: 31 });
  });

  it('say before the first change how far it reaches, and name an approved frame', () => {
    const approvals: StoryboardApproval[] = [{ versionId: VERSION.id, frameId: 'k3', at: '2026-12-27T10:00:00.000Z' }];
    selectBrief({ approvals });
    expect(saved).not.toHaveBeenCalled();
    const warning = tools().getByRole('button', { name: /copies made from this template/ });
    fireEvent.click(warning);
    expect(tools().getByText(/approved, stays approved/)).toBeTruthy();
  });

  it('warn of words that are cut off, with fixes that help', () => {
    selectBrief();
    fireEvent.keyDown(part('Brief'), { key: 'F2' });
    fireEvent.keyDown(typeWords('A role brief that is far too long for its card'), { key: 'Enter' });
    expect(tools().getByText(/Words are cut off/)).toBeTruthy();
    const fixes = tools().queryAllByRole('button', { name: /^(Widen box|Wrap to two lines|Shrink text)/ });
    fixes[0]?.click();
    if (fixes.length === 0) expect(tools().getByText(/Use fewer words/)).toBeTruthy();
  });
});

describe('undo', () => {
  it('goes back and forth with the keys and the buttons, and to the original', () => {
    selectBrief();
    fireEvent.click(tools().getByRole('button', { name: 'Italic' }));
    fireEvent.click(tools().getByRole('button', { name: 'Align right' }));
    const both = listed();
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    expect(listed()).toHaveLength(1);
    fireEvent.click(history().getByRole('button', { name: /Redo/ }));
    expect(listed()).toEqual(both);
    fireEvent.click(history().getByRole('button', { name: 'Back to the original' }));
    expect(listed()).toEqual([]);
    fireEvent.click(history().getByRole('button', { name: /Undo/ }));
    expect(listed()).toEqual(both);
  });

  it('moves the text with Alt and an arrow', () => {
    selectBrief();
    fireEvent.keyDown(part('Brief'), { key: 'ArrowDown', altKey: true });
    expect(listed()).toEqual(['Moved, "Brief"']);
  });
});

describe('when nothing can be changed', () => {
  it('locks the tools during a run', () => {
    selectBrief({ isLocked: true });
    expect(screen.getByText('Texts cannot be changed while a run is on.')).toBeTruthy();
    fireEvent.keyDown(part('Brief'), { key: 'F2' });
    expect(field()).toBeNull();
    expect(tools().getByRole<HTMLButtonElement>('button', { name: 'Italic' }).disabled).toBe(true);
  });

  it('has no text tools for people who may only read', () => {
    render(createElement(Host, { canEdit: false }));
    expect(screen.queryByRole('tab', { name: 'Text' })).toBeNull();
    expect(screen.queryByRole('group', { name: 'Text tools' })).toBeNull();
  });
});
