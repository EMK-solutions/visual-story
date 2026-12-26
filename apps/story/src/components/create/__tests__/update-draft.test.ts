// @vitest-environment jsdom
import { DRAFT_UPDATE, assembleFreeStory, mergeUpdateAnswer } from '@visual-flow/story-core';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoryboardNote, StoryboardVersion } from '@/lib/storyboard-doc';
import type { ReviewActions } from '../review-actions';
import { ReviewStep } from '../ReviewStep';
import { useUpdateTabs } from '../use-update-tabs';
import { DOC_ID, fakeApi, jsonResponse } from './fake-api';
import { openVersions } from './review-page';
import { PARCEL_NOTES, PARCEL_V1, asDraft, updateVersion } from './parcel-versions';

/** *Review* on an updated animated draft (DN3): only the move into frame 2.1 changed. */

const madeOf = (changes: unknown) => {
  const { answer } = mergeUpdateAnswer(DRAFT_UPDATE.answer, changes, { isDraft: true });
  const { project } = assembleFreeStory(answer, DRAFT_UPDATE.segments, 'v3-story', { requirePanelTypes: false });
  return { answer: JSON.stringify(answer), project };
};
const V1 = asDraft(PARCEL_V1);
const NOTE: StoryboardNote = { ...(PARCEL_NOTES[0] as StoryboardNote), text: 'Let it come in more slowly.' };
const V2: StoryboardVersion = { ...asDraft(updateVersion({ update: { notes: [NOTE], fixed: { frames: ['p1', 'p2', 'p4'], approved: [], keyVisuals: [] }, notApplied: [] } })), mode: 'update' };

const actions: ReviewActions = {
  notes: [],
  approvals: [],
  setNote: vi.fn(),
  writeNote: vi.fn(),
  removeNote: vi.fn(),
  setApproved: vi.fn(),
  run: { state: { kind: 'idle' }, kept: 0, start: vi.fn(), startScenes: vi.fn(), update: vi.fn(), clear: vi.fn() },
  restore: vi.fn(), deleteAll: vi.fn(),
};

function Harness() {
  const [versionId, setVersionId] = useState('v2');
  const updateTabs = useUpdateTabs();
  return createElement(ReviewStep, { storyboardId: DOC_ID, versions: [V1, V2], currentVersionId: 'v2', versionId, onView: setVersionId, outcome: null, onHideOutcome: () => {}, actions, updateTabs, head: null });
}

beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('an updated animated draft', () => {
  it('stays a draft in Review, and its Update tab names the frame whose move changed', async () => {
    fakeApi({
      [`GET /api/storyboards/${DOC_ID}/versions/v1`]: () => jsonResponse({ version: V1, ...madeOf({}) }),
      [`GET /api/storyboards/${DOC_ID}/versions/v2`]: () => jsonResponse({ version: V2, ...madeOf(DRAFT_UPDATE.goodChanges) }),
    });
    render(createElement(Harness));
    await screen.findByRole('navigation', { name: 'Frames' }, { timeout: 5_000 });
    const user = userEvent.setup();
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'With speech timing' }).title).not.toContain('Simulated');
    expect(screen.getByRole('button', { name: /^Version 2 of 2.*Animated draft · update/ })).toBeTruthy();
    await openVersions(user);
    await user.click(screen.getByRole('button', { name: 'Show this update' }));
    const panel = screen.getByRole('tabpanel');
    expect(await within(panel).findByText('Changed: frame 2.1.')).toBeTruthy();
    expect(panel.textContent).toContain('Let it come in more slowly.Applied');
    expect(panel.textContent).toContain('Stayed as they were: frames 1.1, 1.2 and 2.2.');
  });
});
