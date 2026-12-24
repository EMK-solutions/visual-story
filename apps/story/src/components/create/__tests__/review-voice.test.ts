// @vitest-environment jsdom
import { act, cleanup, configure, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement, type ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_STORYBOARD_SETTINGS } from '@/lib/storyboard-doc';
import type { ReviewScript } from '../review-scenes';
import { ReviewStep } from '../ReviewStep';
import { resetReviewChoices } from '../use-review-choices';
import type { ReviewVoice } from '../use-voiced-version';
import { silentWords } from '../voice-notice-words';
import { DOC_ID, fakeApi, jsonResponse, type FakeRoute } from './fake-api';
import { PARCEL_ANSWER, PARCEL_PROJECT, PARCEL_SCENES, PARCEL_V1 } from './parcel-versions';
import { useNoteState } from './note-state';
import { noteField, openFrame } from './review-page';
import { BOTH_SCENES, FIRST_SCENE, SAID, SOUND_URL, noVoice, readyVoice, sound, soundAt, stubMedia, viewOf, wav, wordSaid } from './sound-host';

// The default of one second is too short when all test files run at once.
configure({ asyncUtilTimeout: 5_000 });
vi.setConfig({ testTimeout: 30_000 });

const VERSION = `GET /api/storyboards/${DOC_ID}/versions/v1`;
const SCRIPT: ReviewScript = { scenes: PARCEL_SCENES, format: DEFAULT_STORYBOARD_SETTINGS.format, onCreate: vi.fn(), onEdit: vi.fn(), onShow: vi.fn() };
const NEVER = () => new Promise<Response>(() => undefined);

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

/** Step 4 where notes can be written. */
const WithNotes = (props: ComponentProps<typeof ReviewStep>) => createElement(ReviewStep, { ...props, actions: useNoteState({}) });

/** The page itself is the caller here, so its `places` stay when the voice is another one. */
function show(voice: ReviewVoice | undefined, joined: FakeRoute = wav, step: typeof ReviewStep = ReviewStep) {
  const api = fakeApi({ [VERSION]: () => jsonResponse({ version: PARCEL_V1, answer: PARCEL_ANSWER, project: PARCEL_PROJECT }), [SOUND_URL]: joined });
  const page = (now: ReviewVoice | undefined) =>
    createElement(step, { storyboardId: DOC_ID, versions: [PARCEL_V1], currentVersionId: 'v1', versionId: 'v1', onView: vi.fn(), outcome: null, onHideOutcome: vi.fn(), head: null, script: SCRIPT, voice: now });
  // Reading the voice again brings the same one, unless the test sets another.
  const readAgain = (now: ReviewVoice | undefined): ReviewVoice | undefined => now && { ...now, reload: () => rerender(page(readAgain({ ...now, status: 'ready', view: now.settled.view && { ...now.settled.view } }))) };
  const { rerender } = render(page(readAgain(voice)));
  return { user: userEvent.setup(), asked: () => api.calls.filter(({ path }) => path.endsWith('/joined')), setVoice: (next: ReviewVoice) => rerender(page(readAgain(next))) };
}

const playAs = () => screen.findByRole('group', { name: 'Play as' }, { timeout: 5_000 });
const option = async (name: string) => within(await playAs()).queryByRole('button', { name });
const isOn = async (name: string) => (await option(name))?.getAttribute('aria-pressed') === 'true';
const button = (name: string) => screen.getByRole('button', { name });
const heading = () => screen.getByRole('heading', { level: 2 }).textContent;
/** Time for what is done only after a click or a key. */
const letGo = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));
const soundReady = () => waitFor(() => expect(sound().getAttribute('src')).toBe('blob:voice'));

describe('Review of a storyboard with a voice', () => {
  it('opens on With voice, paused, and asks once for the sound of the version', async () => {
    const { asked } = show(readyVoice(BOTH_SCENES));
    expect(await isOn('With voice')).toBe(true);
    await soundReady();
    expect(button('Play')).toBeTruthy();
    expect(sound().paused).toBe(true);
    expect(asked()).toHaveLength(1);
    expect(asked()[0]?.body).toMatchObject({ runs: [{ recordingId: 'r1' }, { recordingId: 'r2' }] });
    expect(screen.queryByText(/silently|Loading the voice/)).toBeNull();
  });

  it('says that the voice is on its way, and does not play before', async () => {
    show(readyVoice(BOTH_SCENES), NEVER);
    expect((await screen.findByText('Loading the voice…', undefined, { timeout: 5_000 })).getAttribute('role')).toBe('status');
    expect((button('Play') as HTMLButtonElement).disabled).toBe(true);
  });

  it('plays the sound, with the word that is said marked, and mutes it', async () => {
    const { user } = show(readyVoice(BOTH_SCENES));
    await playAs();
    await soundReady();
    await user.click(button('Play'));
    expect(sound().paused).toBe(false);
    expect(button('Pause')).toBeTruthy();
    const third = SAID.r1?.words[2];
    soundAt((third?.startSeconds ?? 0) + 0.1);
    expect(wordSaid()).toBe(third?.text);
    expect(sound().muted).toBe(false);
    await user.click(button('Sound'));
    expect(sound().muted).toBe(true);
    expect(sound().paused).toBe(false);
    await user.click(button('Sound'));
    expect(sound().muted).toBe(false);
  });

  it('names the scenes without a voice', async () => {
    show(readyVoice(FIRST_SCENE));
    expect(await screen.findByText('Scene 2 has no voice and plays silently.', undefined, { timeout: 5_000 })).toBeTruthy();
    expect(silentWords([])).toBeNull();
    expect(silentWords([3, 4])).toBe('Scenes 3 and 4 have no voice and play silently.');
    expect(silentWords([1, 3, 4])).toBe('Scenes 1, 3 and 4 have no voice and play silently.');
  });

  it('plays without sound when that did not come, and asks for it again', async () => {
    const answers = [() => jsonResponse({ error: 'This recording is gone.' }, 404), wav];
    const { user, asked } = show(readyVoice(BOTH_SCENES), () => (answers.shift() ?? wav)());
    await playAs();
    expect((await screen.findByRole('alert')).textContent).toContain('This recording is gone. It plays without sound.');
    expect(screen.queryByTestId('story-sound')).toBeNull();
    await user.click(button('Play'));
    expect(button('Pause')).toBeTruthy();
    await user.click(button('Try again'));
    await soundReady();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(button('Play')).toBeTruthy();
    expect(asked()).toHaveLength(2);
    // The button is gone: its place has the focus, not the page.
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement?.getAttribute('tabindex')).toBe('-1');
  });

  it('keeps the page while the voice is read again, and with the last good voice when that failed', async () => {
    const { asked, setVoice } = show(readyVoice(BOTH_SCENES));
    await playAs();
    await soundReady();
    const before = sound();
    const { settled } = readyVoice(BOTH_SCENES);
    setVoice({ ...noVoice('loading'), settled });
    expect(sound()).toBe(before);
    setVoice({ ...noVoice('failed'), settled });
    expect(sound()).toBe(before);
    expect(await isOn('With voice')).toBe(true);
    expect(asked()).toHaveLength(1);
  });

  it.each<[string, () => Promise<void>]>([
    ['its element cannot read it', async () => act(() => void sound().dispatchEvent(new Event('error')))],
    ['the browser refuses to play it', async () => {
      vi.mocked(HTMLMediaElement.prototype.play).mockRejectedValueOnce(new DOMException('No', 'NotAllowedError'));
      await userEvent.click(button('Play'));
    }],
  ])('plays without sound when %s', async (_why, fault) => {
    const { user } = show(readyVoice(BOTH_SCENES));
    await playAs();
    await soundReady();
    await fault();
    expect((await screen.findByRole('alert')).textContent).toContain('The sound of the voice could not be played. It plays without sound.');
    expect(screen.queryByTestId('story-sound')).toBeNull();
    await user.click(button('Play'));
    expect(button('Pause')).toBeTruthy();
    await user.click(button('Try again'));
    await soundReady();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows the words of a silent scene, which nobody hears', async () => {
    const { user } = show(readyVoice(FIRST_SCENE));
    await openFrame(user, '2.1');
    expect(screen.getByTestId('speech').textContent).not.toBe('');
    expect(wordSaid()).toBeNull();
  });

  it('waits with another voice until the author has typed', async () => {
    const field = document.body.appendChild(document.createElement('textarea'));
    try {
      const { user, asked, setVoice } = show(readyVoice(FIRST_SCENE));
      await openFrame(user, '1.2');
      await soundReady();
      const before = sound();
      await user.click(field);
      await user.keyboard('One ');
      setVoice(readyVoice(BOTH_SCENES, 1));
      await user.keyboard('n b two');
      expect(field.value).toBe('One n b two');
      expect(document.activeElement).toBe(field);
      expect(sound()).toBe(before);
      expect(before.paused).toBe(true);
      expect(asked()).toHaveLength(1);
      // The click that ends the typing still does what it says.
      await user.click(screen.getByRole('checkbox', { name: 'Captions' }));
      await waitFor(() => expect(asked()).toHaveLength(2));
      await soundReady();
      expect(screen.queryByTestId('speech')).toBeNull();
      expect(heading()).toMatch(/^1\.2 /);
      expect(button('Play')).toBeTruthy();
    } finally {
      field.remove();
    }
  });

  it('waits with another voice while the focus is on a button of the note', async () => {
    const { user, asked, setVoice } = show(readyVoice(FIRST_SCENE), wav, WithNotes);
    await openFrame(user, '1.2');
    await soundReady();
    await user.click(noteField());
    await user.keyboard('Later');
    setVoice(readyVoice(BOTH_SCENES, 1));
    await user.tab();
    const reach = button('This frame');
    await letGo();
    expect(document.activeElement).toBe(reach);
    await user.tab();
    await user.keyboard(' ');
    await letGo();
    expect(within(screen.getByRole('group', { name: 'Applies to' })).getByRole('button', { name: 'This scene' }).getAttribute('aria-pressed')).toBe('true');
    expect(button('Play')).toBeTruthy();
    expect(asked()).toHaveLength(1);
    await user.click(screen.getByRole('checkbox', { name: 'Captions' }));
    await waitFor(() => expect(asked()).toHaveLength(2));
    expect(heading()).toMatch(/^1\.2 /);
  });

  it('plays with the click that ends the typing, and takes the other voice at the pause', async () => {
    const { user, asked, setVoice } = show(readyVoice(FIRST_SCENE), wav, WithNotes);
    await openFrame(user, '1.2');
    await soundReady();
    const before = sound();
    await user.click(noteField());
    setVoice(readyVoice(BOTH_SCENES, 1));
    await user.click(button('Play'));
    await letGo();
    expect(sound()).toBe(before);
    expect(before.paused).toBe(false);
    expect(asked()).toHaveLength(1);
    await user.click(button('Pause'));
    await waitFor(() => expect(asked()).toHaveLength(2));
    await soundReady();
    expect(heading()).toMatch(/^1\.2 /);
    expect(button('Play')).toBeTruthy();
  });

  it('takes another voice at the end of the words of one frame, on that frame', async () => {
    const { user, asked, setVoice } = show(readyVoice(FIRST_SCENE));
    await openFrame(user, '1.1');
    await soundReady();
    await user.click(screen.getByRole('switch', { name: 'Play all' }));
    await user.click(button('Play'));
    setVoice(readyVoice(BOTH_SCENES, 1));
    await letGo();
    expect(button('Pause')).toBeTruthy();
    expect(asked()).toHaveLength(1);
    // Past the words of the first frame, in those of the second.
    soundAt((SAID.r1?.durationSeconds ?? 0) - 0.1);
    await waitFor(() => expect(asked()).toHaveLength(2));
    await soundReady();
    expect(heading()).toMatch(/^1\.1 /);
    // The place is kept: *Play* says the words of this frame, now with the other voice.
    await user.click(button('Play'));
    expect(button('Pause')).toBeTruthy();
    expect(heading()).toMatch(/^1\.1 /);
  });

  it('keeps the sound under All', async () => {
    const { user, asked } = show(readyVoice(BOTH_SCENES));
    await playAs();
    await soundReady();
    const before = sound();
    await user.click(button('All'));
    expect(screen.getByRole('region', { name: 'All key frames' })).toBeTruthy();
    expect(sound()).toBe(before);
    await user.click(button('One frame'));
    expect(await isOn('With voice')).toBe(true);
    expect(sound()).toBe(before);
    expect(asked()).toHaveLength(1);
  });

  it('shows neither Sound nor the line while it plays another way', async () => {
    const { user } = show(readyVoice(FIRST_SCENE));
    await playAs();
    await user.click(button('Stills'));
    expect(screen.queryByRole('button', { name: 'Sound' })).toBeNull();
    expect(screen.queryByText(/plays silently/)).toBeNull();
    await user.click(button('With voice'));
    expect(button('Sound')).toBeTruthy();
    expect(screen.getByText(/plays silently/)).toBeTruthy();
  });

  it('opens the same frame again, paused, with another voice', async () => {
    const { user, asked, setVoice } = show(readyVoice(FIRST_SCENE));
    await openFrame(user, '1.2');
    await soundReady();
    await user.click(button('Play'));
    await user.click(button('Pause'));
    setVoice(readyVoice(BOTH_SCENES, 1));
    await soundReady();
    expect(heading()).toMatch(/^1\.2 /);
    expect(button('Play')).toBeTruthy();
    expect(asked()).toHaveLength(2);
  });

  it('opens again when only the words of a recording came', async () => {
    const [scene = ''] = PARCEL_SCENES.map(({ id }) => id);
    const known = viewOf({ [scene]: 'r1' });
    const more = { ...known, transcripts: { ...known.transcripts, r3: SAID.r2 ?? { words: [], durationSeconds: 0 } } };
    const { user, asked, setVoice } = show(readyVoice(known));
    await openFrame(user, '2.1');
    await soundReady();
    setVoice(readyVoice(more));
    await soundReady();
    expect(heading()).toMatch(/^2\.1 /);
    expect(asked()).toHaveLength(2);
  });

  it('waits until the voice is known', async () => {
    const { setVoice } = show(noVoice('loading'));
    expect(await screen.findByText('Version 1 of 1', undefined, { timeout: 5_000 })).toBeTruthy();
    expect(screen.getByText('Loading the version…')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Frame' })).toBeNull();
    setVoice(readyVoice(BOTH_SCENES));
    expect(await isOn('With voice')).toBe(true);
  });
});

describe('Review of a storyboard without a voice', () => {
  it.each<[string, ReviewVoice | undefined]>([
    ['no scene has one', readyVoice(viewOf({}))],
    ['it could not be read', noVoice('failed')],
    ['the page is given none', undefined],
  ])('is as before when %s', async (_why, voice) => {
    const { asked } = show(voice);
    expect(await option('With voice')).toBeNull();
    expect(await isOn('Stills')).toBe(true);
    expect(screen.queryByRole('button', { name: 'Sound' })).toBeNull();
    expect(screen.queryByTestId('story-sound')).toBeNull();
    expect(asked()).toEqual([]);
  });
});
