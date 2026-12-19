// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DriftCheck } from '../DriftCheck';

/** The stories are not drawn here: a story that never settles keeps its name in the status line. */
vi.mock('../DriftStory', () => ({ DriftStory: () => null }));

afterEach(cleanup);

describe('DriftCheck buttons', () => {
  it('runs the long-text fixture alone from its own button (TM P6.8)', () => {
    render(createElement(DriftCheck));
    fireEvent.click(screen.getByRole('button', { name: 'Run the long-text fixture' }));
    expect(screen.getByTestId('drift-status').textContent).toBe('Checking Long texts (fixture)…');
  });

  it('runs the twelve stories from Run, starting with the first', () => {
    render(createElement(DriftCheck));
    fireEvent.click(screen.getByRole('button', { name: 'Run' }));
    expect(screen.getByTestId('drift-status').textContent).toBe('Checking Agenda…');
  });
});
