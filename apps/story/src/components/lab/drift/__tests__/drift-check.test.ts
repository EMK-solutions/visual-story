// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SPEAKER_IDS } from '../../../speaker-demos';
import { DriftCheck } from '../DriftCheck';
import type { StoryDrift } from '../drift-report';
import { driftLabel, type DriftStoryId } from '../long-texts';

/** The story under way, which the test settles itself. */
const running = vi.hoisted(() => ({ id: '', done: null as ((story: unknown) => void) | null }));
vi.mock('../DriftStory', () => ({
  DriftStory: ({ id, onDone }: { id: string; onDone: (story: unknown) => void }) => {
    running.id = id;
    running.done = onDone;
    return null;
  },
}));

afterEach(cleanup);

describe('DriftCheck', () => {
  it('renders in node: twelve fonts, a Run button and the fixture button, not run yet and no report', () => {
    let html = '';
    expect(() => {
      html = renderToStaticMarkup(createElement(DriftCheck));
    }).not.toThrow();
    const select = html.match(/<select[\s\S]*?<\/select>/)?.[0] ?? '';
    expect((select.match(/<option/g) ?? []).length).toBe(12);
    expect(html).toMatch(/<button[^>]*>Run<\/button>/);
    expect(html).toMatch(/<button[^>]*>Run the long-text fixture<\/button>/);
    expect(html).toContain('Not run yet');
    expect(html).not.toContain('drift-report');
  });

  it('runs the five stories with a speaker from their own button', () => {
    render(createElement(DriftCheck));
    fireEvent.click(screen.getByRole('button', { name: 'Speaker stories' }));
    const ran: string[] = [];
    while (screen.getByTestId('drift-status').textContent !== 'Done' && ran.length < 10) {
      const id = running.id as DriftStoryId;
      ran.push(id);
      expect(screen.getByTestId('drift-status').textContent).toBe(`Checking ${driftLabel(id)}…`);
      const story: StoryDrift = { id, label: driftLabel(id), layout: 'none', ms: null, checks: 0, boxes: null, faults: [], stills: [] };
      act(() => running.done?.(story));
    }
    expect(ran).toEqual([...SPEAKER_IDS]);
    expect(screen.getByTestId('drift-report').textContent).toContain('Vertical, with a speaker');
  });
});
