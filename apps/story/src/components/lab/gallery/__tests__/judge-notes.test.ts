// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import type { GalleryJudgement } from '@/lib/gallery-types';
import { JudgeNotes } from '../JudgeNotes';

const judgement: GalleryJudgement = {
  verdict: 'fix',
  summary: 'Readable but crowded.',
  issues: [{ still: 'key 1', point: 2, severity: 'major', note: 'Make 900+ the lead.' }],
  model: 'gpt-6.2-sol',
  at: '2026-12-15T13:28:32.557Z',
};
afterEach(cleanup);

describe('JudgeNotes', () => {
  it('shows verdict and summary, with the issues collapsed', () => {
    render(createElement(JudgeNotes, { judgement }));
    expect(screen.getByTestId('judge-verdict').textContent).toBe('fix');
    expect(screen.getByText('Readable but crowded.')).toBeTruthy();
    expect(screen.queryByTestId('judge-issues')).toBeNull();
  });

  it('shows the issues after the toggle', () => {
    render(createElement(JudgeNotes, { judgement }));
    fireEvent.click(screen.getByRole('button', { name: 'Show 1 issue' }));
    expect(screen.getByTestId('judge-issues').textContent).toContain('Make 900+ the lead.');
    fireEvent.click(screen.getByRole('button', { name: 'Hide issues' }));
    expect(screen.queryByTestId('judge-issues')).toBeNull();
  });

  it('shows the scores with their reasons when the answer has them, and none otherwise', () => {
    expect(render(createElement(JudgeNotes, { judgement })).queryByTestId('judge-scores')).toBeNull();
    cleanup();
    const scores = { meaning: { score: 4, reason: 'Shows the idea.' }, style: { score: 2, reason: 'Cartoon people.' } };
    render(createElement(JudgeNotes, { judgement: { ...judgement, scores } }));
    expect(screen.getByTestId('judge-scores').textContent).toBe('meaning 4style 2');
    expect(screen.getByTitle('Cartoon people.').textContent).toBe('style 2');
  });
});
