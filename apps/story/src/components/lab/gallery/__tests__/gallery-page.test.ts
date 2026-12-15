// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GalleryPage } from '../GalleryPage';
import { COUNTS, LIST, jsonResponse } from './fixtures';

vi.mock('../VersionBlock', () => ({
  VersionBlock: ({ patternId, version }: { patternId: string; version: { id: string } }) => createElement('div', { 'data-testid': 'version' }, `${patternId}/${version.id}`),
}));

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(LIST)));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('GalleryPage', () => {
  it('lists patterns grouped and shows the first by default', async () => {
    render(createElement(GalleryPage, { patternId: null }));
    await screen.findByText('Title GAL-BBB-01');
    expect(screen.getByRole('heading', { name: 'Counting' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Maps' })).toBeTruthy();
    expect(screen.getAllByTestId('version').map((node) => node.textContent)).toEqual(['GAL-AAA-01/a', 'GAL-AAA-01/b']);
    expect(screen.getByTestId('gallery-words').textContent).toContain('Line two.');
  });

  it('switches pattern and updates the URL', async () => {
    render(createElement(GalleryPage, { patternId: null }));
    fireEvent.click(await screen.findByText('Title GAL-CCC-01'));
    await waitFor(() => expect(screen.getAllByTestId('version').map((node) => node.textContent)).toEqual(['GAL-CCC-01/a']));
    expect(window.location.search).toBe('?pattern=GAL-CCC-01');
  });

  it('opens the pattern named in the URL', async () => {
    render(createElement(GalleryPage, { patternId: 'GAL-BBB-01' }));
    await waitFor(() => expect(screen.getAllByTestId('version')[0]?.textContent).toBe('GAL-BBB-01/a'));
    expect(COUNTS.keyStills).toBe(3);
  });
});
