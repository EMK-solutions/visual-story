// @vitest-environment jsdom
import { cleanup, fireEvent, render, within } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FixtureId } from '../demo-stories';
import type { StoryVersion } from '../story-sections';
import { StoryNav } from '../StoryNav';

afterEach(cleanup);

const TITLES = ['Patterns', 'Combined patterns', 'Maps', 'Storyboards from speech', 'Storyboards from scene descriptions', 'Static-slide presets'];

interface Options {
  current?: { id: FixtureId; version: StoryVersion };
  v2Ids?: string[];
  best?: Partial<Record<string, StoryVersion>>;
  onSelect?: (id: FixtureId, version?: StoryVersion) => void;
}

function renderNav({ current = { id: 'beyond-slides', version: 'v1' }, v2Ids = [], best = {}, onSelect = vi.fn() }: Options = {}) {
  return render(createElement(StoryNav, { current, v2Ids: new Set(v2Ids), best, onSelect }));
}

/** The text of a summary without its arrow. */
const summaryText = (details: HTMLDetailsElement): string => (details.querySelector('summary')?.textContent ?? '').replace('▶', '');

/** The heading button of the group with this title. */
function groupNamed(within_: HTMLElement, title: string): HTMLButtonElement {
  const found = [...within_.querySelectorAll<HTMLButtonElement>('h3 button')].find((button) => button.querySelector('span:nth-child(2)')?.textContent === title);
  if (!found) throw new Error(`no group ${title}`);
  return found;
}

const isExpanded = (button: HTMLButtonElement): boolean => button.getAttribute('aria-expanded') === 'true';

/** The `details` of the section with this title. */
function sectionNamed(container: HTMLElement, title: string): HTMLDetailsElement {
  const found = [...container.querySelectorAll('details')].find((details) => details.querySelector('summary span:nth-child(2)')?.textContent === title);
  if (!found) throw new Error(`no section ${title}`);
  return found;
}

/** The text beside a section's title. */
const metaOf = (details: HTMLDetailsElement): string | undefined => details.querySelector('summary span:nth-child(3)')?.textContent ?? undefined;

describe('StoryNav', () => {
  it('draws the six sections in order, all closed', () => {
    const { container } = renderNav();
    const sections = [...container.querySelectorAll('details')];
    expect(sections).toHaveLength(6);
    sections.forEach((details, index) => expect(summaryText(details).startsWith(TITLES[index] ?? '')).toBe(true));
    expect(sections.filter((details) => details.open)).toEqual([]);
  });

  it('draws the groups of a section closed', () => {
    const { container } = renderNav();
    const groups = [...sectionNamed(container, 'Patterns').querySelectorAll<HTMLButtonElement>('h3 button')];
    expect(groups.length).toBeGreaterThan(1);
    expect(groups.filter(isExpanded)).toEqual([]);
    groups.forEach((button) => expect((button.closest('h3')?.nextElementSibling as HTMLElement).hidden).toBe(true));
  });

  it('gives a section with one untitled group no heading, and shows its rows', () => {
    const { container } = renderNav();
    const combined = sectionNamed(container, 'Combined patterns');
    expect(combined.querySelector('h3')).toBeNull();
    expect(within(combined).getByRole('button', { name: 'Beyond slides', hidden: true }).closest('[hidden]')).toBeNull();
  });

  it('opens and closes a group on a click of its heading', () => {
    const { container } = renderNav();
    const camera = groupNamed(sectionNamed(container, 'Patterns'), 'Camera');
    const buildUp = groupNamed(sectionNamed(container, 'Patterns'), 'Build up');
    fireEvent.click(camera);
    expect(isExpanded(camera)).toBe(true);
    expect(isExpanded(buildUp)).toBe(false);
    fireEvent.click(camera);
    expect(isExpanded(camera)).toBe(false);
  });

  it('starts the group of the current story open, and names the story on it once closed', () => {
    const { container } = renderNav({ current: { id: 'kl5-02-timeline-history', version: 'v2' }, v2Ids: ['kl5-02-timeline-history'] });
    const steps = groupNamed(sectionNamed(container, 'Storyboards from speech'), 'Steps and time');
    expect(isExpanded(steps)).toBe(true);
    expect(isExpanded(groupNamed(sectionNamed(container, 'Storyboards from speech'), 'Structure'))).toBe(false);
    fireEvent.click(steps);
    expect(steps.textContent).toContain('Food bank history v2');
  });

  it('opens the group of a story that becomes current', () => {
    const props = { v2Ids: new Set<string>(), best: {}, onSelect: vi.fn() };
    const { container, rerender } = render(createElement(StoryNav, { ...props, current: { id: 'beyond-slides', version: 'v1' } }));
    rerender(createElement(StoryNav, { ...props, current: { id: 'pan-strip', version: 'v1' } }));
    expect(isExpanded(groupNamed(sectionNamed(container, 'Patterns'), 'Camera'))).toBe(true);
    expect(sectionNamed(container, 'Patterns').open).toBe(false);
  });

  it('says the parked section is parked', () => {
    const { container } = renderNav();
    const parked = sectionNamed(container, 'Static-slide presets');
    expect(metaOf(parked)).toBe('parked');
    expect(within(parked).getByText('Parked: kept to compare, gets no new work.')).toBeTruthy();
  });

  it('names the current story on the closed section that holds its version', () => {
    const { container } = renderNav({ current: { id: 'kl5-02-timeline-history', version: 'v2' }, v2Ids: ['kl5-02-timeline-history'] });
    expect(metaOf(sectionNamed(container, 'Storyboards from speech'))).toBe('Food bank history v2');
    expect(metaOf(sectionNamed(container, 'Static-slide presets'))).toBe('parked');
  });

  it("shows only the row's versions", () => {
    const { container } = renderNav({ v2Ids: ['c01-media-library'] });
    const fromScenes = within(sectionNamed(container, 'Storyboards from scene descriptions'));
    expect(fromScenes.getByRole('button', { name: 'AI Media Library v1', hidden: true })).toBeTruthy();
    expect(fromScenes.queryByRole('button', { name: 'AI Media Library v2', hidden: true })).toBeNull();
    const fromSpeech = within(sectionNamed(container, 'Storyboards from speech'));
    expect(fromSpeech.getByRole('button', { name: 'AI Media Library v2', hidden: true })).toBeTruthy();
  });

  it('hides v2-only rows until their v2 exists', () => {
    const { container } = renderNav();
    const nav = within(container);
    expect(nav.queryByRole('button', { name: 'Now, next, later v2', hidden: true })).toBeNull();
    expect(nav.getByRole('button', { name: 'Follow the voice v1', hidden: true })).toBeTruthy();
  });

  it('opens a plain demo as v1', () => {
    const onSelect = vi.fn();
    const { container } = renderNav({ onSelect });
    fireEvent.click(within(container).getByRole('button', { name: 'Beyond slides', hidden: true }));
    expect(onSelect).toHaveBeenCalledTimes(1);
    const [id, version] = onSelect.mock.calls[0] ?? [];
    expect(id).toBe('beyond-slides');
    expect(version === undefined || version === 'v1').toBe(true);
  });

  it('puts the star of the best version on its row only', () => {
    const { container } = renderNav({ best: { 'kl5-02-timeline-history': 'v1' }, v2Ids: ['kl5-02-timeline-history'] });
    const nav = within(container);
    const v1 = nav.getByRole('button', { name: 'Food bank history v1', hidden: true });
    expect(v1.textContent).toBe('v1 ★');
    expect(sectionNamed(container, 'Static-slide presets').contains(v1)).toBe(true);
    expect(nav.getByRole('button', { name: 'Food bank history v2', hidden: true }).textContent).toBe('v2');
  });
});
