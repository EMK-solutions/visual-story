import { assembleKeyFrames, KEY_FRAMES_FIXTURES, KEY_FRAMES_UPDATE_FIXTURE, splitUpdateAnswer } from '@visual-flow/story-core';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement, useState } from 'react';
import { vi } from 'vitest';
import type { StoryboardVersion } from '@/lib/storyboard-doc';
import type { ReviewActions } from '../review-actions';
import { ReviewStep } from '../ReviewStep';
import { useUpdateTabs } from '../use-update-tabs';
import { DOC_ID, fakeApi, jsonResponse, type FakeRoute } from './fake-api';
import { PARCEL_ANSWER, PARCEL_PROJECT, PARCEL_V1, UPDATE_ANSWER, UPDATE_PROJECT, updateVersion } from './parcel-versions';

/** Step 4 on a version with the parcel v1 behind it, for the marks of the changes and *Hold to see before*. */

export const BASE_URL = `GET /api/storyboards/${DOC_ID}/versions/v1`;
export const baseRoute: FakeRoute = () => jsonResponse({ version: PARCEL_V1, answer: PARCEL_ANSWER, project: PARCEL_PROJECT });

export interface Shown {
  version: StoryboardVersion;
  answer: string;
  project: unknown;
}

/** The fixture's update: only frame 2.1 changed. */
export const UPDATED: Shown = { version: updateVersion(), answer: UPDATE_ANSWER, project: UPDATE_PROJECT };

/** An update whose answer has one frame more and one less than v1: the last frame has another id. */
function renamedUpdate(): Shown {
  const { request, answer } = KEY_FRAMES_UPDATE_FIXTURE;
  const text = JSON.stringify(splitUpdateAnswer(answer, request).answer).replaceAll('"p4"', '"p5"');
  const assembled = assembleKeyFrames(JSON.parse(text) as Record<string, unknown>, KEY_FRAMES_FIXTURES.parcel.segments, 'parcel');
  return { version: updateVersion(), answer: text, project: JSON.parse(JSON.stringify(assembled.project)) as unknown };
}

export const RENAMED = renamedUpdate();
export const PLAIN: Shown = { version: PARCEL_V1, answer: PARCEL_ANSWER, project: PARCEL_PROJECT };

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

function Host({ version }: { version: StoryboardVersion }) {
  const [versionId, setVersionId] = useState(version.id);
  const updateTabs = useUpdateTabs();
  const versions = version.id === 'v1' ? [version] : [PARCEL_V1, version];
  return createElement(ReviewStep, { storyboardId: DOC_ID, versions, currentVersionId: version.id, versionId, onView: setVersionId, outcome: null, onHideOutcome: () => {}, actions, updateTabs, head: null });
}

export async function showVersion({ version, answer, project }: Shown = UPDATED, base: FakeRoute = baseRoute) {
  fakeApi({
    [`GET /api/storyboards/${DOC_ID}/versions/${version.id}`]: () => jsonResponse({ version, answer, project }),
    ...(version.id === 'v1' ? {} : { [BASE_URL]: base }),
  });
  render(createElement(Host, { version }));
  await screen.findByRole('navigation', { name: 'Frames' }, { timeout: 5_000 });
  return userEvent.setup();
}
