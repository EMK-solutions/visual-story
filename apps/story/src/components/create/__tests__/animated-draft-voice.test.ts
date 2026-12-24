// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { act, cleanup, configure, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { projectDuration, segmentIdsOf, storylineOutline, type Project } from '@visual-flow/story-core';
import { DEFAULT_STORYBOARD_SETTINGS, type StoryboardVersion } from '@/lib/storyboard-doc';
import { voicedVersion } from '@/lib/voiced-version';
import { AnimatedDraftView } from '../AnimatedDraftView';
import type { ReviewScript } from '../review-scenes';
import { ReviewStep } from '../ReviewStep';
import type { ReviewVoice } from '../use-voiced-version';
import { DOC_ID, fakeApi, jsonResponse, type FakeRoute } from './fake-api';
import { PARCEL_ANSWER, PARCEL_PROJECT, PARCEL_SCENES, PARCEL_V1 } from './parcel-versions';
import { BOTH_SCENES, FIRST_SCENE, SAID, SOUND_URL, noVoice, readyVoice, sound, soundAt, stubMedia, viewOf, wav, wordSaid } from './sound-host';
import { transcriptOf } from './voiced-parcel';

// The default of one second is too short when all test files run at once.
configure({ asyncUtilTimeout: 5_000 });
vi.setConfig({ testTimeout: 30_000 });

/** What the player was given, last first. */
const given = vi.hoisted(() => ({ props: [] as { project: unknown; soundUrl?: string | null }[] }));
vi.mock('../../StoryViewer', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../StoryViewer')>();
  return {
    ...real,
    StoryViewer: (props: Parameters<typeof real.StoryViewer>[0]) => {
      given.props.unshift(props);
      return createElement(real.StoryViewer, props);
    },
  };
});

const DRAFT: StoryboardVersion = { ...PARCEL_V1, mode: 'animated' };
const SCRIPT: ReviewScript = { scenes: PARCEL_SCENES, format: DEFAULT_STORYBOARD_SETTINGS.format, onCreate: vi.fn(), onEdit: vi.fn(), onShow: vi.fn() };

beforeEach(() => {
  given.props = [];
  stubMedia();
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function show(voice: ReviewVoice | undefined, joined: FakeRoute = wav) {
  const api = fakeApi({ [`GET /api/storyboards/${DOC_ID}/versions/v1`]: () => jsonResponse({ version: DRAFT, answer: PARCEL_ANSWER, project: PARCEL_PROJECT }), [SOUND_URL]: joined });
  const page = (now: ReviewVoice | undefined) =>
    createElement(ReviewStep, { storyboardId: DOC_ID, versions: [DRAFT], currentVersionId: 'v1', versionId: 'v1', onView: vi.fn(), outcome: null, onHideOutcome: vi.fn(), head: null, script: SCRIPT, voice: now });
  // Reading the voice again brings the same one, unless the test sets another.
  const readAgain = (now: ReviewVoice | undefined): ReviewVoice | undefined => now && { ...now, reload: () => rerender(page(readAgain({ ...now, status: 'ready', view: now.settled.view && { ...now.settled.view } }))) };
  const { rerender } = render(page(readAgain(voice)));
  return { user: userEvent.setup(), asked: () => api.calls.filter(({ path: url }) => url.endsWith('/joined')), setVoice: (next: ReviewVoice) => rerender(page(readAgain(next))) };
}

const player = () => screen.findByRole('region', { name: 'Animated draft' }, { timeout: 5_000 });
const button = (name: string) => screen.getByRole('button', { name });
const soundReady = () => waitFor(() => expect(sound().getAttribute('src')).toBe('blob:voice'));

describe('an animated draft with a voice', () => {
  it('opens on With voice and plays the sound, with its words as captions', async () => {
    const { user, asked } = show(readyVoice(BOTH_SCENES));
    await player();
    await soundReady();
    expect(within(screen.getByRole('group', { name: 'Timing' })).getByRole('button', { name: 'With voice' }).getAttribute('aria-pressed')).toBe('true');
    expect(sound().paused).toBe(true);
    await user.click(button('Play'));
    expect(sound().paused).toBe(false);
    const second = SAID.r1?.words[1];
    soundAt((second?.startSeconds ?? 0) + 0.1);
    expect(wordSaid()).toBe(second?.text);
    expect(asked()).toHaveLength(1);
    expect(screen.queryByText(/silently|Loading the voice/)).toBeNull();
  });

  it('still plays as Motion only', async () => {
    const { user } = show(readyVoice(BOTH_SCENES));
    await player();
    await soundReady();
    const motion = () => screen.getByRole('checkbox', { name: 'Motion only' });
    await user.click(motion());
    expect(screen.queryByRole('group', { name: 'Timing' })).toBeNull();
    await user.click(button('Play'));
    expect(button('Pause')).toBeTruthy();
    expect(sound().paused).toBe(true);
    await user.click(motion());
    expect(button('With voice').getAttribute('aria-pressed')).toBe('true');
  });

  it('names a silent scene', async () => {
    show(readyVoice(FIRST_SCENE));
    expect(within(await player()).getByText(/Loading the voice|silently/)).toBeTruthy();
    expect(await screen.findByText('Scene 2 has no voice and plays silently.')).toBeTruthy();
  });

  it('says when the sound did not come, and asks again', async () => {
    const answers = [() => jsonResponse({ error: 'This recording is gone.' }, 404), wav];
    const { user } = show(readyVoice(BOTH_SCENES), () => (answers.shift() ?? wav)());
    await player();
    expect((await screen.findByRole('alert')).textContent).toContain('This recording is gone. It plays without sound.');
    expect(button('Voice (no sound)')).toBeTruthy();
    await user.click(button('Try again'));
    await soundReady();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('opens the player only once the sound has come', async () => {
    let answer: (response: Response) => void = () => undefined;
    show(readyVoice(BOTH_SCENES), () => new Promise<Response>((resolve) => (answer = resolve)));
    expect(within(await player()).getByRole('status').textContent).toBe('Loading the voice…');
    expect(given.props).toEqual([]);
    await act(async () => answer(wav()));
    await soundReady();
    expect(given.props.at(-1)).toMatchObject({ soundUrl: 'blob:voice' });
  });

  it.each<[string, () => Promise<void>]>([
    ['its element cannot read it', async () => act(() => void sound().dispatchEvent(new Event('error')))],
    ['the browser refuses to play it', async () => {
      vi.mocked(HTMLMediaElement.prototype.play).mockRejectedValueOnce(new DOMException('No', 'NotAllowedError'));
      await userEvent.click(button('Play'));
    }],
  ])('plays without sound when %s', async (_why, fault) => {
    show(readyVoice(BOTH_SCENES));
    await player();
    await soundReady();
    await fault();
    expect((await screen.findByRole('alert')).textContent).toContain('The sound of the voice could not be played. It plays without sound.');
    expect(screen.queryByTestId('story-sound')).toBeNull();
    expect(button('Play')).toBeTruthy();
  });

  it('opens the same frame again, paused, with another voice', async () => {
    const { user, setVoice } = show(readyVoice(FIRST_SCENE));
    await player();
    await soundReady();
    const tiles = () => within(screen.getByRole('navigation', { name: 'Frames' })).getAllByRole('button', { name: /^Frame / });
    await user.click(tiles()[2] as HTMLElement);
    setVoice(readyVoice(BOTH_SCENES, 1));
    await soundReady();
    expect(tiles()[2]?.getAttribute('aria-current')).toBe('true');
    expect(button('Play')).toBeTruthy();
  });

  it('takes another voice only when it rests', async () => {
    const { user, asked, setVoice } = show(readyVoice(FIRST_SCENE));
    await player();
    await soundReady();
    await user.click(button('Play'));
    const before = sound();
    setVoice(readyVoice(BOTH_SCENES, 1));
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));
    expect(sound()).toBe(before);
    expect(before.paused).toBe(false);
    expect(asked()).toHaveLength(1);
    await user.click(button('Pause'));
    await waitFor(() => expect(asked()).toHaveLength(2));
    await soundReady();
    expect(button('Play')).toBeTruthy();
  });

  it('waits until the voice is known', async () => {
    const { setVoice } = show(noVoice('loading'));
    await screen.findByText('Version 1 of 1', undefined, { timeout: 5_000 });
    expect(screen.getByText('Loading the version…')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Animated draft' })).toBeNull();
    setVoice(readyVoice(BOTH_SCENES));
    expect(await player()).toBeTruthy();
  });
});

describe('an animated draft without a voice', () => {
  it.each<[string, ReviewVoice | undefined]>([
    ['no scene has one', readyVoice(viewOf({}))],
    ['it could not be read', noVoice('failed')],
    ['the page is given none', undefined],
  ])('plays as before when %s', async (_why, voice) => {
    const { asked } = show(voice);
    await player();
    expect(screen.queryByRole('group', { name: 'Timing' })).toBeNull();
    expect(screen.queryByTestId('story-sound')).toBeNull();
    expect(given.props[0]).toMatchObject({ soundUrl: null });
    expect(asked()).toEqual([]);
  });

  it('gives the player the project itself', () => {
    const project = PARCEL_PROJECT as Project;
    const places = { placeOf: () => undefined, keep: vi.fn(), askedSceneId: () => null, ask: vi.fn() };
    render(createElement(AnimatedDraftView, { version: DRAFT, project, places, voiced: null }));
    expect(given.props.every((props) => props.project === project)).toBe(true);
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
