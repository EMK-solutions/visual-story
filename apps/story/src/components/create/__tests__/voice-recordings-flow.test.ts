// @vitest-environment jsdom
import { cleanup, configure, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { soundOfFile } from '@/components/voice/file-sound';
import { DEFAULT_STORY_FORMAT } from '@/lib/story-format';
import { withSceneChanges, type OwnRecording, type SceneVoiceChanges, type VoiceView } from '@/lib/story-voice';
import { ScenesStep } from '../ScenesStep';
import { useRecordings } from '../use-recordings';
import { useScriptPlace } from '../use-script-place';
import { useStoryVoice } from '../use-story-voice';
import { DOC_ID, fakeApi, jsonResponse } from './fake-api';
import { partOf, saidView, saying, SPEECHES, SPOKEN_SCENES } from './spoken-scenes';

// The default of one second is too short when all test files run at once.
configure({ asyncUtilTimeout: 5_000 });
vi.setConfig({ testTimeout: 30_000 });

vi.mock('@/components/voice/file-sound', () => ({ soundOfFile: vi.fn() }));

const VOICE = `/api/storyboards/${DOC_ID}/voice`;
/** What is said in the files. */
const FILES: Readonly<Record<string, string>> = { 'a.mp4': `${SPEECHES[0]} ${SPEECHES[1]}`, 'b.mp3': SPEECHES[2] };
const GENERATED = { generated: [partOf('r9', 0, 5)], use: 'generated' as const };

/** The script step with the real voice and recordings, against a small store. */
function Harness() {
  const place = useScriptPlace();
  const voice = useStoryVoice({ storyboardId: DOC_ID, flush: async () => undefined, hasUnsaved: () => false });
  const recordings = useRecordings({ storyboardId: DOC_ID, refresh: voice.refresh });
  return createElement(ScenesStep, { scenes: SPOKEN_SCENES, update: () => undefined, format: DEFAULT_STORY_FORMAT, name: 'Q3', rename: () => undefined, place, storyboardId: DOC_ID, voice, recordings });
}

function show() {
  const first = saidView({}, { 'scene-4': GENERATED });
  first.voice.recordings[0].spokenText = SPEECHES[3];
  const store = { view: first as VoiceView };
  const names: string[] = [];
  const transcribe = (id: string) => () => {
    const transcript = saying(FILES[names[Number(id.slice(1)) - 10]]);
    store.view = { ...store.view, transcripts: { ...store.view.transcripts, [id]: transcript } };
    return jsonResponse({ transcript });
  };
  const keep = (id: string, ending: string) => () => {
    const recordings = store.view.voice.recordings.map((one) => (one.id === id ? { ...one, originalFile: `${id}.original.${ending}` } : one));
    store.view = { ...store.view, voice: { ...store.view.voice, recordings } };
    return jsonResponse({ voice: store.view.voice });
  };
  const api = fakeApi({
    [`GET ${VOICE}`]: () => jsonResponse(store.view),
    [`GET ${VOICE}/generate`]: () => jsonResponse({ run: null }),
    [`POST ${VOICE}/recordings`]: (init) => {
      const recording = JSON.parse(String((init?.body as FormData).get('recording'))) as OwnRecording;
      const id = `r${10 + names.length}`;
      names.push(recording.name);
      const { voice } = store.view;
      store.view = { ...store.view, voice: { ...voice, recordingsMade: 10 + names.length, recordings: [...voice.recordings, { ...recording, id, durationSeconds: saying(FILES[recording.name]).durationSeconds }] } };
      return jsonResponse({ recordingId: id }, 201);
    },
    [`POST ${VOICE}/recordings/r10/transcribe`]: transcribe('r10'),
    [`POST ${VOICE}/recordings/r11/transcribe`]: transcribe('r11'),
    [`PUT ${VOICE}/recordings/r10/original`]: keep('r10', 'mp4'),
    [`PUT ${VOICE}/recordings/r11/original`]: keep('r11', 'mp3'),
    [`PATCH ${VOICE}`]: (init) => {
      const { scenes } = JSON.parse(String(init?.body)) as { scenes: SceneVoiceChanges };
      store.view = { ...store.view, voice: withSceneChanges(store.view.voice, scenes) };
      return jsonResponse({ voice: store.view.voice });
    },
  });
  render(createElement(Harness));
  return { store, changes: () => api.calls.filter(({ method }) => method === 'PATCH') };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('two files for five scenes', () => {
  it('voices the scenes that the author ticks, and nothing before that', async () => {
    vi.mocked(soundOfFile).mockImplementation(async (file) => ({
      wav: new Blob([file.name]),
      recording: { source: file.name.endsWith('mp4') ? 'video-file' : 'sound-file', name: file.name },
      original: { blob: file, extension: file.name.endsWith('mp4') ? 'mp4' : 'mp3' },
    }));
    const user = userEvent.setup();
    const { store, changes } = show();
    await user.click(await screen.findByRole('button', { name: 'Voice · 1 of 5 scenes' }));
    await user.upload(screen.getByLabelText('Sound or video files'), Object.keys(FILES).map((name) => new File([name], name)));

    const use = await screen.findByRole('button', { name: 'Use for 3 scenes' });
    const question = within(screen.getByRole('list', { name: 'Scenes this voices' })).getAllByRole('listitem');
    expect(question.map((item) => item.textContent)).toEqual(['▶Scene 1a.mp4, 0:00 to 0:02Fits', '▶Scene 2a.mp4, 0:02 to 0:04Fits', '▶Scene 3b.mp3, 0:00 to 0:02Fits']);
    expect(changes()).toEqual([]);
    expect(store.view.voice.scenes).toEqual({ 'scene-4': GENERATED });
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Add files' }).disabled).toBe(true);

    await user.click(use);
    expect(await screen.findByRole('button', { name: 'Voice · 4 of 5 scenes' })).toBeTruthy();
    expect(changes()).toHaveLength(1);
    expect(store.view.voice.scenes['scene-4']).toEqual(GENERATED);
    const states = within(screen.getByRole('list', { name: 'Voice of the scenes' })).getAllByRole('listitem').map((item) => item.textContent ?? '');
    expect(states.map((text) => /My voice|Generated voice|No voice yet/.exec(text)?.[0])).toEqual(['My voice', 'My voice', 'My voice', 'Generated voice', 'No voice yet']);
    const mine = within(screen.getByRole('list', { name: 'My recordings' })).getAllByRole('listitem').map((item) => item.textContent);
    expect(mine).toEqual(['▶1 a.mp4Scenes 1 and 24 s⋯', '▶2 b.mp3Scene 33 s⋯']);
    expect(screen.queryByRole('group', { name: 'Which scenes this voices' })).toBeNull();
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Add files' }).disabled).toBe(false);
  });
});
