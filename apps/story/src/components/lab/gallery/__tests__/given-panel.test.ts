// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GalleryVersionSummary } from '@/lib/gallery-types';
import { GivenPanel } from '../GivenPanel';
import { jsonResponse } from './fixtures';

const version: GalleryVersionSummary = {
  id: 'v3-sol',
  label: 'v3, GPT-6.2 Sol',
  style: 'guided',
  ok: true,
  issues: [],
  hasPrompt: true,
  input: {
    schema: 1,
    made: 'model',
    format: 'v3',
    script: { segments: ['One.', 'Two.'] },
    guide: { core: 'mixed/v3/core.md', version: '38c366e2', params: [{ name: 'pace', preset: 'by-content' }], notes: [{ scope: 'scene', target: 'October', segments: [1, 2], text: 'The board as it was' }] },
    model: { provider: 'openai', id: 'gpt-6.2-sol', label: 'GPT-6.2 Sol' },
    run: { at: '2026-12-17T17:44:11.411Z', attempts: 3, faults: 0, costUsd: 0.4508, seconds: 381.5 },
  },
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('GivenPanel', () => {
  it('shows the chips, what the variant changes, the guide, the notes and the run', () => {
    render(createElement(GivenPanel, { patternId: 'GAL-AAA-01', version, words: 'One.\n\nTwo.', differences: ['made by'] }));
    const panel = screen.getByTestId('given-panel');
    expect(panel.textContent).toContain('What the model was given');
    expect(panel.textContent).toContain('pace: by-content');
    expect(panel.textContent).toContain('1 scene note');
    expect(panel.textContent).toContain('differs from the other versions in: made by');
    expect(panel.textContent).toContain('2 segments, the words above');
    expect(panel.textContent).toContain('scene "October" (s1–s2): The board as it was');
    expect(panel.textContent).toContain('3 attempts');
  });

  it('loads the prompt on request', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ guideVersion: '38c366e2', system: 'The guide.', user: 'The script.' }));
    vi.stubGlobal('fetch', fetchMock);
    render(createElement(GivenPanel, { patternId: 'GAL-AAA-01', version, words: 'One. Two.', differences: [] }));
    fireEvent.click(screen.getByRole('button', { name: 'Show the prompt' }));
    await waitFor(() => expect(screen.getByTestId('given-prompt').textContent).toContain('The script.'));
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('/api/gallery/prompt?pattern=GAL-AAA-01&version=v3-sol');
  });

  it('says when a version has no record', () => {
    render(createElement(GivenPanel, { patternId: 'GAL-AAA-01', version: { ...version, input: undefined }, words: '', differences: [] }));
    expect(screen.getByTestId('given-panel').textContent).toContain('no record');
  });
});
