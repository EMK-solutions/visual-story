// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { compileScript, type StoryScript } from '@visual-flow/story-core';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_REVIEW, type StoryReview } from '../review';
import { Storyboard } from '../Storyboard';

vi.mock('../../Stage', () => ({ Stage: () => null }));

/** One scene: two cards come one by one, so the first is a step on the way to the key snapshot. */
const scriptOf = (first: string, second: string): StoryScript => ({
  id: 'stays',
  title: 'Stays',
  elements: ['Checkout', 'Support'].map((text) => ({ id: text.toLowerCase(), content: { kind: 'text', text } })),
  scenes: [{ title: 'Only', steps: [{ verb: 'place', keys: 'last', picture: { body: { layout: 'row', items: ['checkout', 'support'] } }, lines: [first, second] }] }],
});
const CONTINUED = scriptOf('Checkout came first.\nIt sells more.', 'Support came second.\nIt answers faster.\nPeople like it.');

const board = (script: StoryScript, onReview?: (next: StoryReview) => void) =>
  render(createElement(Storyboard, { project: compileScript(script), script, review: EMPTY_REVIEW, ...(onReview ? { onReview } : {}) }));
const listed = () => within(screen.getByRole('list', { name: 'Speech segments' })).getAllByRole('listitem').map((item) => [...item.children].map((part) => part.textContent));

afterEach(cleanup);

describe('the speech segments of a storyboard frame', () => {
  it.each([['with', () => undefined], ['without', undefined]])('are listed with their numbers, %s a review', (_case, onReview) => {
    board(CONTINUED, onReview);
    expect(listed()).toEqual([['3', 'Support came second.'], ['4', 'It answers faster.'], ['5', 'People like it.']]);
  });

  it('are those of the step chosen in the strip', () => {
    board(CONTINUED);
    fireEvent.click(screen.getByRole('tab', { name: 'Interim snapshot 1.1a' }));
    expect(listed()).toEqual([['1', 'Checkout came first.'], ['2', 'It sells more.']]);
  });

  it('are not listed in a story without continued lines', () => {
    board(scriptOf('Checkout came first.', 'Support came second.'));
    expect(screen.queryByRole('list', { name: 'Speech segments' })).toBeNull();
    expect(screen.getByText('Support came second.', { selector: 'p' })).not.toBeNull();
  });

  it('go into a review entry as one line', () => {
    const onReview = vi.fn<(next: StoryReview) => void>();
    board(CONTINUED, onReview);
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    expect(Object.values(onReview.mock.calls[0]![0].frames).map((entry) => entry.line)).toEqual(['Support came second. It answers faster. People like it.']);
  });
});
