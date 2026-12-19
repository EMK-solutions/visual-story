// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DriftCheck } from '../DriftCheck';

/** The stories are not drawn here: a story that never settles keeps its name in the status line. */
vi.mock('../DriftStory', () => ({ DriftStory: () => null }));

afterEach(cleanup);

describe('DriftCheck and the panel-size fixture (TM P8.12)', () => {
  it('runs the panel-size fixture alone from its own button', () => {
    render(createElement(DriftCheck));
    fireEvent.click(screen.getByRole('button', { name: 'Run the panel-size fixture' }));
    expect(screen.getByTestId('drift-status').textContent).toBe('Checking Panel sizes (fixture)…');
  });
});
