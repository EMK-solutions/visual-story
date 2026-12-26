// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { cleanup, configure, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { projectDuration, segmentIdsOf, storylineOutline, type Project } from '@visual-flow/story-core';
import { DEFAULT_STORYBOARD_SETTINGS, type StoryboardVersion } from '@/lib/storyboard-doc';
import { voicedVersion } from '@/lib/voiced-version';
import type { ReviewScript } from '../review-scenes';
import { ReviewStep } from '../ReviewStep';
import { resetReviewChoices } from '../use-review-choices';
import type { ReviewVoice } from '../use-voiced-version';
import { DOC_ID, fakeApi, jsonResponse } from './fake-api';
import { PARCEL_ANSWER, PARCEL_PROJECT, PARCEL_SCENES, PARCEL_V1, asDraft } from './parcel-versions';
import { BOTH_SCENES, SOUND_URL, readyVoice, sound, stubMedia, viewOf, wav } from './sound-host';
import { transcriptOf } from './voiced-parcel';

// The default of one second is too short when all test files run at once.
configure({ asyncUtilTimeout: 5_000 });
vi.setConfig({ testTimeout: 30_000 });

const DRAFT: StoryboardVersion = asDraft(PARCEL_V1);
const SCRIPT: ReviewScript = { scenes: PARCEL_SCENES, format: DEFAULT_STORYBOARD_SETTINGS.format, onCreate: vi.fn(), onEdit: vi.fn(), onShow: vi.fn() };

beforeEach(() => {
  resetReviewChoices();
  stubMedia();
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function show(voice: ReviewVoice | undefined) {
  fakeApi({ [`GET /api/storyboards/${DOC_ID}/versions/v1`]: () => jsonResponse({ version: DRAFT, answer: PARCEL_ANSWER, project: PARCEL_PROJECT }), [SOUND_URL]: wav });
  render(createElement(ReviewStep, { storyboardId: DOC_ID, versions: [DRAFT], currentVersionId: 'v1', versionId: 'v1', onView: vi.fn(), outcome: null, onHideOutcome: vi.fn(), head: null, script: SCRIPT, voice }));
  return userEvent.setup();
}

const playAs = () => screen.findByRole('group', { name: 'Play as' }, { timeout: 5_000 });
const isOn = async (name: string) => within(await playAs()).getByRole('button', { name }).getAttribute('aria-pressed') === 'true';

describe('an animated draft in Review', () => {
  it('opens on With voice, paused, and plays the sound', async () => {
    const user = show(readyVoice(BOTH_SCENES));
    expect(await isOn('With voice')).toBe(true);
    await waitFor(() => expect(sound().getAttribute('src')).toBe('blob:voice'));
    expect(sound().paused).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Play' }));
    expect(sound().paused).toBe(false);
  });

  it('plays its own moves without a voice: Play does not turn to Motion only', async () => {
    const user = show(undefined);
    expect(await isOn('With speech timing')).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Play' }));
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy();
    expect(await isOn('With speech timing')).toBe(true);
  });
});

/** A story with interim pictures, and one whose pictures stay for several speech segments. */
describe.each(['fa-genetics', 'fa-launch-review'])('the voice of a draft like %s', (name) => {
  const project = JSON.parse(readFileSync(path.join(process.cwd(), 'frame-areas', `${name}.project.json`), 'utf8')) as Project;
  const segments = project.speech.segments;
  /** The lines of each scene, by their position in the script. */
  const linesOf = project.story.sceneIds.map((id) => (project.story.scenes[id]?.beats ?? []).flatMap(segmentIdsOf).map((segment) => segments.findIndex((one) => one.id === segment)));
  const sceneId = (index: number) => `scene-aaaa000${index}`;
  const version: StoryboardVersion = {
    ...DRAFT,
    input: { ...DRAFT.input, script: { segments: segments.map(({ text }) => text) } },
    scenes: linesOf.map((lines, index) => ({ sceneId: sceneId(index), title: `Scene ${index + 1}`, shows: '', first: Math.min(...lines) + 1, last: Math.max(...lines) + 1, answerSceneId: project.story.sceneIds[index] ?? '' })),
  };
  const said = Object.fromEntries(linesOf.map((lines, index) => [`r${index + 1}`, transcriptOf(lines.map((line) => segments[line]?.text ?? ''))]));
  const view = viewOf(Object.fromEntries(linesOf.map((_, index) => [sceneId(index), `r${index + 1}`])), said);

  it('starts every picture on its words, and keeps the key frames', () => {
    const voiced = voicedVersion(version, project, [], view);
    if (!voiced) throw new Error('The draft has no voice');
    const words = voiced.joined.transcript.words;
    let next = 0;
    const starts = project.story.sceneIds.flatMap((id) =>
      (project.story.scenes[id]?.beats ?? []).map((beat) => {
        const first = words[next]?.startSeconds;
        next += segmentIdsOf(beat).flatMap((segment) => (segments.find((one) => one.id === segment)?.text ?? '').split(/\s+/)).length;
        return first;
      }),
    );
    expect(voiced.silentScenes).toEqual([]);
    expect(voiced.project.voice?.beats.map((beat) => beat.words?.[0]?.startSeconds)).toEqual(starts);
    expect(projectDuration(voiced.project)).toBeCloseTo(voiced.joined.transcript.durationSeconds, 6);
    const stops = (one: Project) => storylineOutline(one).stops.map(({ snapshotId }) => snapshotId);
    expect(stops(voiced.project)).toEqual(stops(project));
  });
});
