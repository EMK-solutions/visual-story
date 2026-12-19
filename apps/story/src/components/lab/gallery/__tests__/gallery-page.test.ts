// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GalleryPage } from '../GalleryPage';
import { PARKED_NOTE } from '@/lib/sections';
import { COUNTS, LIST, jsonResponse, pattern } from './fixtures';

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

/** The group headings of a section, without their arrows. */
const groupsOf = (section: Element | undefined): HTMLButtonElement[] => [...(section?.querySelectorAll<HTMLButtonElement>('h3 button') ?? [])];
const titlesOf = (section: Element | undefined): string[] => groupsOf(section).map((button) => button.querySelector('span:nth-child(2)')?.textContent ?? '');
const expandedOf = (section: Element | undefined): boolean[] => groupsOf(section).map((button) => button.getAttribute('aria-expanded') === 'true');

/** A list whose Patterns section has two groups. */
const TWO_GROUPS = { ...LIST, patterns: [...LIST.patterns, pattern('GAL-GGG-01', 'Lists', ['a'])] };

describe('GalleryPage', () => {
  it('lists patterns by section, closed at first, and shows the first pattern by default', async () => {
    render(createElement(GalleryPage, { patternId: null }));
    await screen.findByText('Title GAL-BBB-01');
    const sections = [...document.querySelectorAll('nav details')];
    expect(sections.map((section) => section.querySelector('summary')?.textContent)).toEqual([expect.stringContaining('Patterns'), expect.stringContaining('Maps')]);
    expect(sections.every((section) => !(section as HTMLDetailsElement).open)).toBe(true);
    expect(sections[0]?.querySelector('summary')?.textContent).toContain('Title GAL-AAA-01');
    expect(titlesOf(sections[0])).toEqual(['Counting']);
    expect(screen.getAllByTestId('version').map((node) => node.textContent)).toEqual(['GAL-AAA-01/a', 'GAL-AAA-01/b']);
    expect(screen.getByTestId('gallery-words').textContent).toContain('Line two.');
  });

  it('orders the sections as the player does, the parked one last and labelled', async () => {
    const wide = {
      ...LIST,
      patterns: [
        ...LIST.patterns,
        pattern('GAL-DDD-01', 'Frames', ['a'], 'static-presets'),
        pattern('GAL-EEE-01', 'Business', ['a'], 'from-speech'),
        pattern('GAL-FFF-01', 'Cinematic', ['a'], 'combined'),
        pattern('GAL-GGG-01', 'Lists', ['a']),
      ],
    };
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(wide)));
    render(createElement(GalleryPage, { patternId: null }));
    await screen.findByText('Title GAL-GGG-01');
    const sections = [...document.querySelectorAll('nav details')];
    const summaries = sections.map((section) => section.querySelector('summary')?.textContent ?? '');
    expect(summaries).toHaveLength(5);
    ['Patterns', 'Combined patterns', 'Maps', 'Storyboards from speech', 'Static-slide presets'].forEach((title, index) => expect(summaries[index]).toContain(title));
    expect(summaries[4]).toContain('parked');
    expect(sections[4]?.textContent).toContain(PARKED_NOTE);
    expect(sections.slice(0, 4).some((section) => section.textContent?.includes(PARKED_NOTE))).toBe(false);
    expect(titlesOf(sections[0])).toEqual(['Counting', 'Lists']);
  });

  it('starts the only group of a section open', async () => {
    render(createElement(GalleryPage, { patternId: null }));
    await screen.findByText('Title GAL-BBB-01');
    expect(expandedOf([...document.querySelectorAll('nav details')][1])).toEqual([true]);
  });

  it('starts the groups of a section closed, but for the one with the chosen pattern', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(TWO_GROUPS)));
    render(createElement(GalleryPage, { patternId: 'GAL-GGG-01' }));
    await screen.findByText('Title GAL-AAA-01');
    const patterns = document.querySelector('nav details') ?? undefined;
    expect(expandedOf(patterns)).toEqual([false, true]);
  });

  it('opens and closes a group on a click, and names the chosen pattern on its closed group', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(TWO_GROUPS)));
    render(createElement(GalleryPage, { patternId: 'GAL-GGG-01' }));
    await screen.findByText('Title GAL-AAA-01');
    const [counting, lists] = groupsOf(document.querySelector('nav details') ?? undefined);
    fireEvent.click(counting as HTMLButtonElement);
    expect(counting?.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(counting as HTMLButtonElement);
    expect(counting?.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(lists as HTMLButtonElement);
    expect(lists?.getAttribute('aria-expanded')).toBe('false');
    expect(lists?.textContent).toContain('Title GAL-GGG-01');
  });

  it('names the chosen pattern on its closed section', async () => {
    render(createElement(GalleryPage, { patternId: 'GAL-CCC-01' }));
    await screen.findByText('Title GAL-BBB-01');
    const summaries = [...document.querySelectorAll('nav details summary')].map((summary) => summary.textContent ?? '');
    expect(summaries.find((text) => text.includes('Maps'))).toContain('Title GAL-CCC-01');
    expect(summaries.find((text) => text.includes('Patterns'))).not.toContain('Title GAL-CCC-01');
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
