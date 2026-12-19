// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnswerTextField } from '@visual-flow/story-core';
import type { StaleEdit } from '@/lib/text-edits/edit-store';
import { StaleEditList } from '../StaleEditList';
import { TextEditPart, type TextEditView } from '../TextEditPart';
import type { TextEditsState } from '../use-text-edits';

const TITLE = 'elements/#title/content/text';
const NAME = 'elements/#audience/with/name';
const FIGURE = 'elements/#kpi/content/value';
const OTHER = 'elements/#other/content/text';

const FIELDS: AnswerTextField[] = [
  { key: TITLE, value: 'Launch review', scope: 'element', elementIds: ['title'], label: 'text' },
  { key: NAME, value: 'Audience', scope: 'element', elementIds: ['audience'], label: 'name' },
  { key: FIGURE, value: 24, scope: 'element', elementIds: ['kpi'], label: 'value' },
  { key: OTHER, value: 'Not in this frame', scope: 'element', elementIds: ['other'], label: 'text' },
];

function state(extra: Partial<TextEditsState> = {}): TextEditsState {
  return {
    isEnabled: true,
    fields: FIELDS,
    answer: {},
    live: {},
    stale: [],
    count: 0,
    revision: 0,
    appliedAt: null,
    notice: null,
    setText: vi.fn(),
    reset: vi.fn(),
    discardAll: vi.fn(),
    discardStale: vi.fn(),
    ...extra,
  };
}

const view = (edits: TextEditsState, extra: Partial<TextEditView & { shownIds: string[] }> = {}): TextEditView & { shownIds: string[]; snapshotId: string } => ({
  edits,
  faults: [],
  isMeasuredShown: true,
  measured: { status: 'none' },
  isRefreshing: false,
  shownIds: ['title', 'audience', 'audience--name', 'kpi'],
  snapshotId: 'p1',
  ...extra,
});

const html = (props: ReturnType<typeof view>) => renderToStaticMarkup(createElement(TextEditPart, props));
const field = (key: string) => document.querySelector<HTMLTextAreaElement | HTMLInputElement>(`[data-field="${key}"]`) as HTMLTextAreaElement;

afterEach(cleanup);

describe('TextEditPart: markup', () => {
  it('lists the fields of the frame, one fieldset per element, with the stored words', () => {
    const markup = html(view(state()));
    expect(markup).toContain('0 local edits');
    expect(markup).not.toContain('Discard all edits');
    expect(markup).toContain('Edits stay in this browser and are drawn in Measured here; the story&#x27;s files do not change.');
    expect((markup.match(/<fieldset/g) ?? []).length).toBe(3);
    expect(markup).toContain(`data-field="${TITLE}"`);
    expect(markup).toContain('>Launch review</textarea>');
    expect(markup).toMatch(/<input type="number"[^>]*value="24"/);
    expect(markup).not.toContain(OTHER);
    expect(markup).not.toContain('Stored words');
  });

  it('marks an edited field, and only that one, and counts the edits', () => {
    const markup = html(view(state({ live: { [TITLE]: 'Launch' }, count: 1 })));
    expect(markup).toContain('1 local edit<');
    expect(markup).toContain('Discard all edits');
    expect(markup).toContain('>Launch</textarea>');
    expect((markup.match(/Stored words/g) ?? []).length).toBe(1);
    expect((markup.match(/>edited</g) ?? []).length).toBe(1);
  });

  it('says that the stored layout holds no edits', () => {
    const edits = state({ live: { [TITLE]: 'Launch' }, count: 1 });
    expect(html(view(edits, { isMeasuredShown: false }))).toContain('The stored layout is shown: your edits are not in it.');
    expect(html(view(edits))).not.toContain('The stored layout is shown');
  });

  it('shows a notice as a status', () => {
    expect(html(view(state({ notice: 'A text cannot be empty; the stored words stay.' })))).toContain('role="status"');
  });

  it('lists a fault under the element it names, not under the others', () => {
    const fault = 'Picture "One": text cut off with "…": "audience--name" is wider than its box';
    const markup = html(view(state(), { faults: [fault] }));
    const audience = /<fieldset data-group="audience"[\s\S]*?<\/fieldset>/.exec(markup)?.[0] ?? '';
    const title = /<fieldset data-group="title"[\s\S]*?<\/fieldset>/.exec(markup)?.[0] ?? '';
    expect(audience).toContain('text cut off');
    expect(title).not.toContain('text cut off');
  });

  it('says so when no field of the frame can be edited', () => {
    expect(html(view(state(), { shownIds: ['nothing'] }))).toContain('No text of this frame can be edited here.');
  });

  it('shows every text of the story when asked', () => {
    render(createElement(TextEditPart, view(state())));
    expect(field(OTHER)).toBeNull();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Every text of the story' }));
    expect(field(OTHER)).not.toBeNull();
  });

  it('shows no timing before an edit', () => {
    expect(html(view(state()))).not.toContain('edit-timing');
  });
});

describe('TextEditPart: typing', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('shows the typed words at once and applies the last ones after 200 ms', () => {
    const edits = state();
    render(createElement(TextEditPart, view(edits)));
    fireEvent.change(field(TITLE), { target: { value: 'Launch' } });
    fireEvent.change(field(TITLE), { target: { value: 'Launch plan' } });
    expect(field(TITLE).value).toBe('Launch plan');
    expect(edits.setText).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(200));
    expect(edits.setText).toHaveBeenCalledTimes(1);
    expect(edits.setText).toHaveBeenCalledWith(TITLE, 'Launch plan');
  });

  it('applies at once on Enter, without a new line, and on leaving the field', () => {
    const edits = state();
    render(createElement(TextEditPart, view(edits)));
    fireEvent.change(field(TITLE), { target: { value: 'Plan' } });
    const enter = fireEvent.keyDown(field(TITLE), { key: 'Enter' });
    expect(enter).toBe(false);
    expect(edits.setText).toHaveBeenCalledWith(TITLE, 'Plan');
    fireEvent.change(field(NAME), { target: { value: 'Readers' } });
    fireEvent.blur(field(NAME));
    expect(edits.setText).toHaveBeenCalledWith(NAME, 'Readers');
  });

  it('applies a number at once on Enter, but not while a word is being composed', () => {
    const edits = state();
    render(createElement(TextEditPart, view(edits)));
    fireEvent.change(field(FIGURE), { target: { value: '30' } });
    fireEvent.keyDown(field(FIGURE), { key: 'Enter', isComposing: true });
    expect(edits.setText).not.toHaveBeenCalled();
    fireEvent.keyDown(field(FIGURE), { key: 'Enter' });
    expect(edits.setText).toHaveBeenCalledWith(FIGURE, '30');
  });

  it('sets a field back to the stored words', () => {
    const edits = state({ live: { [TITLE]: 'Launch' }, count: 1 });
    render(createElement(TextEditPart, view(edits)));
    fireEvent.click(screen.getByRole('button', { name: 'Stored words' }));
    expect(edits.reset).toHaveBeenCalledWith(TITLE);
  });

  it('asks before discarding all edits', () => {
    const edits = state({ live: { [TITLE]: 'Launch' }, count: 3 });
    render(createElement(TextEditPart, view(edits)));
    fireEvent.click(screen.getByRole('button', { name: 'Discard all edits' }));
    expect(screen.getByText('Discard 3 edits?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'No' }));
    expect(screen.getByRole('button', { name: 'Discard all edits' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Discard all edits' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes' }));
    expect(edits.discardAll).toHaveBeenCalled();
  });

  it('says "1 edit" in the question for one edit', () => {
    render(createElement(TextEditPart, view(state({ live: { [TITLE]: 'Launch' }, count: 1 }))));
    fireEvent.click(screen.getByRole('button', { name: 'Discard all edits' }));
    expect(screen.getByText('Discard 1 edit?')).toBeTruthy();
  });
});

describe('StaleEditList', () => {
  const stale = (now: string | null): StaleEdit => ({ key: NAME, edit: { from: 'Audience', to: 'Audience and partners' }, now, label: 'name' });

  it('lists what no longer matches and discards one or all', () => {
    const discardStale = vi.fn();
    render(createElement(StaleEditList, { edits: { stale: [stale('Readers')], discardStale } }));
    expect(screen.getByText('1 saved edit no longer matches the stored story')).toBeTruthy();
    expect(screen.getByText('name: the stored words were "Audience", now "Readers"; yours: "Audience and partners"', { exact: false })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(discardStale).toHaveBeenCalledWith(NAME);
    fireEvent.click(screen.getByRole('button', { name: 'Discard all of them' }));
    expect(discardStale).toHaveBeenLastCalledWith();
  });

  it('says gone when the field is gone', () => {
    render(createElement(StaleEditList, { edits: { stale: [stale(null)], discardStale: vi.fn() } }));
    expect(screen.getByText('now gone', { exact: false })).toBeTruthy();
  });

  it('shows nothing without stale edits', () => {
    expect(renderToStaticMarkup(createElement(StaleEditList, { edits: { stale: [], discardStale: vi.fn() } }))).toBe('');
  });
});
