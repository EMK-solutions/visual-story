// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { CreateProgress } from '../CreateProgress';
import type { CreateOutcome } from '../create-outcome';

afterEach(cleanup);

const outcome: CreateOutcome = {
  mode: 'key-frames',
  attempts: [{ number: 1, faults: 0, seconds: 10 }],
  scenes: [
    { number: 1, title: '', frames: 2 },
    { number: 2, title: 'On the road', frames: 1 },
  ],
  versionId: 'v1',
  seconds: 10,
  costUsd: null,
  faultsLeft: { shown: [], count: 0 },
  problem: null,
  notApplied: 0,
  unapplied: [],
};

describe('CreateProgress', () => {
  it('names an untitled scene by its number alone', () => {
    render(createElement(CreateProgress, { state: { kind: 'done', mode: 'key-frames', outcome }, sceneTitles: [], estimateSeconds: null }));
    expect(screen.getByText('✓ Scene 1 · 2 key frames')).toBeTruthy();
    expect(screen.getByText('✓ Scene 2 · On the road · 1 key frame')).toBeTruthy();
  });

  it('sends to the Update tab for the notes a kept update did not apply', () => {
    const kept: CreateOutcome = { ...outcome, mode: 'update', notApplied: 2 };
    render(createElement(CreateProgress, { state: { kind: 'done', mode: 'update', outcome: kept }, sceneTitles: [], estimateSeconds: null }));
    expect(screen.getByText('2 notes not applied: see the Update tab.')).toBeTruthy();
  });
});
