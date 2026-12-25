// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoryboardNote, StoryboardVersion } from '@/lib/storyboard-doc';
import type { ReviewActions } from '../review-actions';
import { ReviewStep } from '../ReviewStep';
import { useUpdateTabs } from '../use-update-tabs';
import { DOC_ID, fakeApi, jsonResponse } from './fake-api';
import { openTab, openVersions } from './review-page';
import { PARCEL_ANSWER, PARCEL_NOTES, PARCEL_PROJECT, PARCEL_V1, UPDATE_ANSWER, UPDATE_PROJECT, UPDATE_REASON, updateVersion } from './parcel-versions';

const [FRAME_NOTE, VISUAL_NOTE] = PARCEL_NOTES as [StoryboardNote, StoryboardNote];
const GONE_NOTE: StoryboardNote = { ...FRAME_NOTE, id: 'n-gone', target: 'k9', text: 'Lost' };

/** v2 with a note not applied, one to check and one for a frame that is gone. */
const V2 = updateVersion({
  update: {
    notes: [FRAME_NOTE, VISUAL_NOTE, GONE_NOTE],
    fixed: { frames: ['p1', 'p2'], approved: ['p1', 'p2'], keyVisuals: ['warehouse'] },
    notApplied: [{ noteId: VISUAL_NOTE.id, partly: false, reason: UPDATE_REASON }],
    toCheck: [FRAME_NOTE.id],
  },
});

const actions: ReviewActions = {
  notes: [],
  approvals: [],
  setNote: vi.fn(),
  writeNote: vi.fn(),
  removeNote: vi.fn(),
  setApproved: vi.fn(),
  run: { state: { kind: 'idle' }, kept: 0, start: vi.fn(), startScenes: vi.fn(), update: vi.fn(), clear: vi.fn() },
  restore: vi.fn(),
  deleteAll: vi.fn(),
};

function Harness({ version, hasActions }: { version: StoryboardVersion; hasActions: boolean }) {
  const [versionId, setVersionId] = useState(version.id);
  const updateTabs = useUpdateTabs();
  return createElement(ReviewStep, {
    storyboardId: DOC_ID,
    versions: [PARCEL_V1, version],
    currentVersionId: version.id,
    versionId,
    onView: setVersionId,
    outcome: null,
    onHideOutcome: () => {},
    actions: hasActions ? actions : undefined,
    updateTabs,
    head: null,
  });
}

beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function show({ version = V2, hasActions = true } = {}) {
  fakeApi({
    [`GET /api/storyboards/${DOC_ID}/versions/v1`]: () => jsonResponse({ version: PARCEL_V1, answer: PARCEL_ANSWER, project: PARCEL_PROJECT }),
    [`GET /api/storyboards/${DOC_ID}/versions/v2`]: () => jsonResponse({ version, answer: UPDATE_ANSWER, project: UPDATE_PROJECT }),
  });
  render(createElement(Harness, { version, hasActions }));
  await screen.findByRole('navigation', { name: 'Frames' }, { timeout: 5_000 });
  return userEvent.setup();
}

const tabNames = () => screen.getAllByRole('tab').map((tab) => tab.textContent);
const selectedTab = () => screen.getByRole('tab', { selected: true }).textContent;
const panel = () => screen.getByRole('tabpanel');
const rows = () => within(screen.getByRole('list', { name: 'Notes of this update' })).getAllByRole('listitem');
const frameTitle = () => screen.getByRole('heading', { level: 2 }).textContent;

async function showUpdate(user: ReturnType<typeof userEvent.setup>) {
  await openVersions(user);
  await user.click(screen.getByRole('button', { name: 'Show this update' }));
}

describe('the Update tab', () => {
  it('is not open on a stored update version, and comes from the version menu (AC-SR-001-2)', async () => {
    const user = await show();
    expect(tabNames()).toEqual(['Notes', 'Script', 'Motion', 'Blocks']);
    expect(selectedTab()).toBe('Notes');
    await openVersions(user);
    expect(screen.getByText('3 notes sent: 1 applied, 1 not applied, 1 to check')).toBeTruthy();
    await showUpdate(user);
    expect(screen.queryByRole('button', { name: 'Show this update' })).toBeNull();
    expect(tabNames()).toEqual(['Notes', 'Script', 'Motion', 'Blocks', 'Update']);
    expect(selectedTab()).toBe('Update');
  });

  it('lists the notes with their outcome, the line about Check and what stayed', async () => {
    const user = await show();
    await showUpdate(user);
    expect(within(panel()).getByRole('heading', { name: 'Update of v1' })).toBeTruthy();
    expect(rows().map((row) => row.textContent)).toEqual([
      `Key visual The parcelMake the parcel green.Not applied: ${UPDATE_REASON}`,
      'Frame 2.1Show a truck instead of the house.Check: this part looks the same',
      'Frame "k9" (not in this version)LostApplied',
    ]);
    expect(panel().textContent).toContain('Check means that the part came back exactly as it was.');
    expect(panel().textContent).toContain('Stayed as they were: frames 1.1 and 1.2.');
  });

  it('opens the frame of a note and stays; a note without a frame is no button', async () => {
    const user = await show();
    await showUpdate(user);
    expect(within(rows()[2]!).queryByRole('button')).toBeNull();
    await user.click(screen.getByRole('button', { name: /Check: this part looks the same$/ }));
    expect(frameTitle()).toBe('2.1 To the door');
    expect(selectedTab()).toBe('Update');
    expect(within(screen.getByRole('group', { name: 'Parts of frame 2.1' })).queryAllByRole('button', { pressed: true })).toEqual([]);
  });

  it('closes on Got it, with the focus on Notes; the menu still has the counts', async () => {
    const user = await show();
    await showUpdate(user);
    await user.click(screen.getByRole('button', { name: 'Got it' }));
    expect(tabNames()).toEqual(['Notes', 'Script', 'Motion', 'Blocks']);
    expect(selectedTab()).toBe('Notes');
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Notes' }));
    await openVersions(user);
    expect(screen.getByText('3 notes sent: 1 applied, 1 not applied, 1 to check')).toBeTruthy();
  });

  it('opens from All and from Compare, and Compare and back keeps it', async () => {
    const user = await show();
    await user.click(screen.getByRole('button', { name: 'All' }));
    await showUpdate(user);
    expect(selectedTab()).toBe('Update');
    await user.click(screen.getByRole('button', { name: 'Compare' }));
    await user.click(screen.getByRole('button', { name: 'Compare' }));
    expect(selectedTab()).toBe('Update');
    await openTab(user, 'Script');
    await user.click(screen.getByRole('button', { name: 'Compare' }));
    await showUpdate(user);
    expect(screen.queryByRole('region', { name: 'Compare' })).toBeNull();
    expect(selectedTab()).toBe('Update');
  });

  it('is hidden while the story plays', async () => {
    const user = await show();
    await showUpdate(user);
    await user.click(within(screen.getByRole('region', { name: 'Frame' })).getByRole('button', { name: 'Play' }));
    expect(panel().textContent).toBe('Pause to read what the update did.');
  });

  it('has the arrow keys go through five tabs, then four', async () => {
    const user = await show();
    await showUpdate(user);
    screen.getByRole('tab', { name: 'Update' }).focus();
    await user.keyboard('{ArrowRight}');
    expect(selectedTab()).toBe('Notes');
    await user.keyboard('{ArrowLeft}');
    expect(selectedTab()).toBe('Update');
    await user.click(screen.getByRole('button', { name: 'Got it' }));
    await user.keyboard('{ArrowLeft}');
    expect(selectedTab()).toBe('Blocks');
  });

  it('says when there is no record of the notes', async () => {
    const user = await show({ version: updateVersion({ update: undefined }) });
    await openVersions(user);
    expect(screen.getByText('No record of the notes of this update.')).toBeTruthy();
    await showUpdate(user);
    expect(panel().textContent).toContain('No record of the notes of this update.');
    expect(screen.getByRole('button', { name: 'Got it' })).toBeTruthy();
  });

  it('is there in a view-only page too', async () => {
    const user = await show({ hasActions: false });
    await showUpdate(user);
    expect(selectedTab()).toBe('Update');
  });
});
