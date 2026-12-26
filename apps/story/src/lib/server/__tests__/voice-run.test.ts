import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { hasSameWords, type SpokenWord } from '@visual-flow/story-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_RECORDINGS, partsInUse, withSceneChanges, type StoryVoice } from '@/lib/story-voice';
import { VOICE_SAMPLE_RATE, encodeSamples } from '@/lib/wav';
import { voiceRunSchema, type VoiceRunState } from '@/lib/voice-run';

const service = vi.hoisted(() => ({ speakText: vi.fn(), transcribeWav: vi.fn(), checkSound: vi.fn() }));
vi.mock('../speak', async () => ({ SpeakError: (await import('../speak/types')).SpeakError, speakText: service.speakText }));
// The sounds here are silent; the check has its own tests.
vi.mock('../speak/sound-check', () => ({ checkSpeechSound: service.checkSound }));
vi.mock('../transcribe', async () => ({ TranscribeError: (await import('../transcribe/types')).TranscribeError, transcribeWav: service.transcribeWav }));

import { LIMIT_WAIT_MS, MAX_LIMIT_WAITS } from '../request-gate';
import { SpeakError, type SpeakErrorKind } from '../speak/types';
import { createStoryboard } from '../storyboards';
import * as voices from '../story-voices';
import { quiet, sound, tone, word } from '../transcribe/__tests__/synthetic-sound';
import { TranscribeError, type TranscribeErrorKind } from '../transcribe/types';
import { FREE_METER, UsageError } from '../usage/usage-meter';
import { SCENES_AT_ONCE, startVoiceRun, stopVoiceRun, voiceRunOf, type VoiceRunScene } from '../voice-run';

const SECONDS = 0.5;
const wavOf = (seconds: number): Uint8Array => new Uint8Array(encodeSamples(new Int16Array(seconds * VOICE_SAMPLE_RATE).fill(7)));
const spoken = (seconds = SECONDS) => ({ wav: wavOf(seconds), durationSeconds: seconds });
const heard = (seconds = SECONDS) => ({ service: 'invented', transcript: { words: [word('Hello', 0, 0.2)], durationSeconds: seconds } });
const scene = (number: number, speech = `Words of scene ${number}.`): VoiceRunScene => ({ id: `scene-${number}`, name: `Name ${number}`, speech });
const scenes = (count: number): VoiceRunScene[] => Array.from({ length: count }, (_, index) => scene(index + 1));
const asked = (): string[] => service.speakText.mock.calls.map(([text]) => String(text));

let tmp = '';
let id = '';
const folder = (): string => path.join(tmp, 'storyboards', id, 'voice');
const filesNow = (): string[] => (existsSync(folder()) ? readdirSync(folder()).sort() : []);

async function voiceNow(of = id): Promise<StoryVoice> {
  const voice = await voices.readVoice(of);
  if (voice === null) throw new Error('No storyboard');
  return voice;
}
const generatedOf = (voice: StoryVoice, sceneId: string) => voice.scenes[sceneId]?.generated;

/** `vi.waitFor` moves the fake clock on by a few milliseconds per try, never near the wait of the gate. */
async function finished(of = id): Promise<VoiceRunState> {
  await vi.waitFor(() => expect(voiceRunOf(of)?.status).toBe('done'), { timeout: 5_000, interval: 5 });
  const state = voiceRunOf(of);
  if (state === null) throw new Error('No run');
  return state;
}
async function made(of: readonly VoiceRunScene[]): Promise<VoiceRunState> {
  expect(startVoiceRun(id, of, 'Charon', FREE_METER)).not.toBeNull();
  return finished();
}
const waits = () => vi.waitFor(() => expect(voiceRunOf(id)?.isWaiting).toBe(true), { timeout: 5_000, interval: 5 });

/** `speakText` answers for a text only when the test says so. */
function heldSpeech() {
  const open = new Map<string, () => void>();
  service.speakText.mockImplementation((text: string) => new Promise((resolve) => open.set(text, () => resolve(spoken()))));
  const release = async (text: string): Promise<void> => {
    await vi.waitFor(() => expect(open.has(text)).toBe(true), { timeout: 5_000, interval: 5 });
    open.get(text)?.();
  };
  return { release };
}

const speakError = (kind: SpeakErrorKind) => new SpeakError(kind, `Why: ${kind}.`);
const transcribeError = (kind: TranscribeErrorKind) => new TranscribeError(kind, `Why: ${kind}.`);
/** The voice of one text is refused, always or once. */
function speechFails(text: string, error: Error, isOnce = false): void {
  let isRefused = false;
  service.speakText.mockImplementation(async (said: string) => {
    if (said !== text || (isOnce && isRefused)) return spoken();
    isRefused = true;
    throw error;
  });
}

beforeEach(async () => {
  tmp = mkdtempSync(path.join(os.tmpdir(), 'voice-run-'));
  vi.spyOn(process, 'cwd').mockReturnValue(tmp);
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  service.speakText.mockImplementation(async () => spoken());
  service.transcribeWav.mockImplementation(async () => heard());
  id = (await createStoryboard('Story')).id;
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.resetAllMocks();
  rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
});

describe('a run', () => {
  it('makes each scene its voice and saves the words', async () => {
    const started = startVoiceRun(id, scenes(2), 'Charon', FREE_METER);
    expect(started).toEqual({ startedAt: expect.any(Number), total: 2, done: [], failed: [], status: 'running', isWaiting: false, message: null });
    const state = await finished();
    expect(state).toMatchObject({ total: 2, failed: [], message: null, isWaiting: false });
    expect([...state.done].sort()).toEqual(['scene-1', 'scene-2']);
    expect(voiceRunSchema.parse(state)).toEqual(state);
    const voice = await voiceNow();
    for (const { id: sceneId, name, speech } of scenes(2)) {
      const parts = partsInUse(voice, sceneId);
      expect(parts).toEqual([{ recordingId: expect.any(String), fromSeconds: 0, toSeconds: SECONDS }]);
      const { recordingId } = parts[0];
      expect(voice.recordings.find((recording) => recording.id === recordingId)).toEqual({ id: recordingId, source: 'generated', name, spokenText: speech, voiceName: 'Charon', durationSeconds: SECONDS });
      expect(await voices.readRecordingWords(id, recordingId)).toEqual(heard());
    }
    expect(service.speakText).toHaveBeenCalledWith('Words of scene 1.', 'Charon', FREE_METER);
    expect(service.transcribeWav).toHaveBeenCalledWith(expect.any(Uint8Array), FREE_METER, 900);
  });

  it('reads a long scene in pieces, as parts in order', async () => {
    const speech = Array.from({ length: 100 }, (_, index) => `Sentence ${index} has exactly seven words here.`).join(' ');
    service.speakText.mockImplementation(async (text: string) => spoken(text.startsWith('Sentence 0 ') ? 1 : 2));
    expect(await made([scene(1, speech)])).toMatchObject({ done: ['scene-1'], total: 1 });
    const voice = await voiceNow();
    expect(voice.recordings).toHaveLength(2);
    expect(generatedOf(voice, 'scene-1')).toEqual([
      { recordingId: 'r1', fromSeconds: 0, toSeconds: 1 },
      { recordingId: 'r2', fromSeconds: 0, toSeconds: 2 },
    ]);
    expect(hasSameWords(voice.recordings.map(({ spokenText }) => spokenText).join(' '), speech)).toBe(true);
  });

  it('ends the part with the script when the last sentence is said twice, and keeps the recording whole', async () => {
    const speech = 'We open the shop. Then customers come back.';
    const last = 'Then customers come back.';
    const voiced = (text: string) => text.split(' ').flatMap(() => [tone(0.3), quiet(0.1)]);
    const said = (text: string, from: number): SpokenWord[] => text.split(' ').map((one, index) => word(one, from + index * 0.4, from + index * 0.4 + 0.3));
    const whole = sound([...voiced(speech), quiet(0.9), ...voiced(last), quiet(0.3)]);
    const scriptEnd = 8 * 0.4 - 0.1;
    service.speakText.mockResolvedValue({ wav: new Uint8Array(encodeSamples(whole.samples)), durationSeconds: whole.durationSeconds });
    const transcript = { words: [...said(speech, 0), ...said(last, 8 * 0.4 + 0.9)], durationSeconds: whole.durationSeconds };
    service.transcribeWav.mockResolvedValue({ service: 'invented', transcript });
    await made([scene(1, speech)]);
    const voice = await voiceNow();
    expect(generatedOf(voice, 'scene-1')?.[0].toSeconds).toBeCloseTo(scriptEnd + 0.3, 1);
    expect(voice.recordings[0].durationSeconds).toBeCloseTo(whole.durationSeconds, 5);
    expect((await voices.readRecordingWords(id, 'r1'))?.transcript).toEqual(transcript);
  });

  it('makes three scenes at a time, and each is saved while others still run', async () => {
    const all = scenes(8);
    const { release } = heldSpeech();
    startVoiceRun(id, all, 'Sulafat', FREE_METER);
    expect(asked()).toEqual(all.slice(0, SCENES_AT_ONCE).map(({ speech }) => speech));
    await release(all[1].speech);
    await vi.waitFor(() => expect(voiceRunOf(id)?.done).toEqual(['scene-2']), { timeout: 5_000, interval: 5 });
    expect(Object.keys((await voiceNow()).scenes)).toEqual(['scene-2']);
    expect(asked()).toEqual(all.slice(0, SCENES_AT_ONCE + 1).map(({ speech }) => speech));
    for (const { speech } of all.filter((_, index) => index !== 1)) await release(speech);
    expect((await finished()).done).toHaveLength(8);
    expect(asked()).toEqual(all.map(({ speech }) => speech));
  });

  it('replaces the old recording of a scene, and keeps one that a copy still uses', async () => {
    await made(scenes(2));
    const before = await voiceNow();
    const [first, second] = ['scene-1', 'scene-2'].map((sceneId) => partsInUse(before, sceneId)[0].recordingId);
    await voices.changeVoice(id, (voice) => withSceneChanges(voice, { 'scene-9': { generated: generatedOf(voice, 'scene-2') } }));
    await made(scenes(2));
    const after = await voiceNow();
    expect(after.recordings.map((recording) => recording.id)).toEqual([second, 'r3', 'r4']);
    expect(filesNow()).not.toContain(`${first}.wav`);
    expect(filesNow()).not.toContain(`${first}.words.json`);
    expect(filesNow()).toContain(`${second}.wav`);
  });

  it('keeps what it replaces until it ends, also after a scene was copied meanwhile', async () => {
    await made(scenes(3));
    const { release } = heldSpeech();
    startVoiceRun(id, scenes(3), 'Charon', FREE_METER);
    await release('Words of scene 1.');
    await release('Words of scene 2.');
    await vi.waitFor(() => expect(voiceRunOf(id)?.done).toHaveLength(2), { timeout: 5_000, interval: 5 });
    const during = await voiceNow();
    expect(during.recordings.map((recording) => recording.id)).toEqual(['r1', 'r2', 'r3', 'r4', 'r5']);
    expect(filesNow()).toEqual(expect.arrayContaining(['r1.wav', 'r1.words.json', 'r2.wav', 'r2.words.json']));
    await voices.changeVoice(id, (voice) => withSceneChanges(voice, { 'scene-9': { generated: [{ recordingId: 'r1', fromSeconds: 0, toSeconds: SECONDS }] } }));
    await release('Words of scene 3.');
    await finished();
    expect((await voiceNow()).recordings.map((recording) => recording.id)).toEqual(['r1', 'r4', 'r5', 'r6']);
    expect(filesNow().filter((name) => name.endsWith('.wav'))).toEqual(['r1.wav', 'r4.wav', 'r5.wav', 'r6.wav']);
  });

  it('first deletes generated recordings that a crash left, and no own ones', async () => {
    await voices.addRecording(id, { source: 'microphone', name: 'Take' }, wavOf(1));
    await voices.addRecording(id, { source: 'generated', name: 'Left', spokenText: 'Left.', voiceName: 'Charon' }, wavOf(1));
    const { release } = heldSpeech();
    startVoiceRun(id, scenes(1), 'Charon', FREE_METER);
    await vi.waitFor(async () => expect((await voiceNow()).recordings.map((recording) => recording.id)).toEqual(['r1']), { timeout: 5_000, interval: 5 });
    expect(voiceRunOf(id)?.status).toBe('running');
    await release('Words of scene 1.');
    await finished();
    expect(filesNow()).toEqual(['r1.wav', 'r3.wav', 'r3.words.json', 'voice.json']);
  });

  it('leaves the own voice of a scene in use', async () => {
    await voices.addRecording(id, { source: 'microphone', name: 'Take' }, wavOf(1));
    const own = [{ recordingId: 'r1', fromSeconds: 0, toSeconds: 1 }];
    await voices.changeVoice(id, (voice) => withSceneChanges(voice, { 'scene-1': { own } }));
    await made(scenes(1));
    expect((await voiceNow()).scenes['scene-1']).toEqual({ own, generated: [{ recordingId: 'r2', fromSeconds: 0, toSeconds: SECONDS }], use: 'own' });
  });
});

describe('when something goes wrong', () => {
  it.each<TranscribeErrorKind>(['timeout', 'bad-reply'])('asks once more for the words after %s, not for the voice', async (kind) => {
    service.transcribeWav.mockRejectedValueOnce(transcribeError(kind));
    expect(await made(scenes(1))).toMatchObject({ done: ['scene-1'], failed: [] });
    expect([asked().length, service.transcribeWav.mock.calls.length]).toEqual([1, 2]);
  });

  it('gives up after the second slow answer', async () => {
    service.transcribeWav.mockRejectedValue(transcribeError('timeout'));
    expect(await made(scenes(1))).toMatchObject({ done: [], failed: [{ sceneId: 'scene-1', message: 'Why: timeout.' }], message: null });
    expect(service.transcribeWav).toHaveBeenCalledTimes(2);
  });

  it.each<TranscribeErrorKind>(['no-key', 'unreachable', 'no-speech'])('asks for the words only once after %s', async (kind) => {
    service.transcribeWav.mockRejectedValue(transcribeError(kind));
    await made(scenes(1));
    expect(service.transcribeWav).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['timeout', () => speechFails('Words of scene 2.', speakError('timeout'))],
    ['no-speech', () => service.transcribeWav.mockRejectedValueOnce(transcribeError('no-speech'))],
  ])('%s fails one scene, which keeps the voice it had', async (kind, breakIt) => {
    await made([scene(2)]);
    const old = generatedOf(await voiceNow(), 'scene-2');
    breakIt();
    const order = [scene(2), scene(1), scene(3), scene(4)];
    const state = await made(order);
    expect(state).toMatchObject({ failed: [{ sceneId: 'scene-2', message: `Why: ${kind}.` }], message: null });
    expect([...state.done].sort()).toEqual(['scene-1', 'scene-3', 'scene-4']);
    expect(generatedOf(await voiceNow(), 'scene-2')).toEqual(old);
  });

  it.each<SpeakErrorKind>(['no-key', 'unreachable'])('%s ends the run and starts no further scene', async (kind) => {
    service.speakText.mockRejectedValue(speakError(kind));
    expect(await made(scenes(8))).toMatchObject({ done: [], failed: [], message: `Why: ${kind}.` });
    expect(asked()).toHaveLength(SCENES_AT_ONCE);
  });

  it('ends at the limit of the credits, and the finished scenes keep their voice', async () => {
    const limit = 'This can take up to 135 credits, and you have 12 left. New credits come on 1 January.';
    const { release } = heldSpeech();
    startVoiceRun(id, scenes(8), 'Sulafat', FREE_METER);
    await release('Words of scene 1.');
    await vi.waitFor(() => expect(voiceRunOf(id)?.done).toEqual(['scene-1']), { timeout: 5_000, interval: 5 });
    // The words of the second scene are refused; the third one still fits.
    service.transcribeWav.mockRejectedValueOnce(new UsageError('limit', limit));
    await release('Words of scene 2.');
    await vi.waitFor(() => expect(voiceRunOf(id)).toMatchObject({ status: 'stopping', message: limit }), { timeout: 5_000, interval: 5 });
    await release('Words of scene 3.');
    await release('Words of scene 4.');
    const state = await finished();
    expect(state).toMatchObject({ failed: [], message: limit });
    expect([...state.done].sort()).toEqual(['scene-1', 'scene-3', 'scene-4']);
    expect(asked()).toHaveLength(SCENES_AT_ONCE + 1);
    const voice = await voiceNow();
    expect(partsInUse(voice, 'scene-1')).toHaveLength(1);
    expect(partsInUse(voice, 'scene-2')).toHaveLength(0);
  });

  it.each(['not-checked', 'no-price'] as const)('ends when the credits say %s, and asks only the scenes under way', async (kind) => {
    service.speakText.mockRejectedValue(new UsageError(kind, 'Why.'));
    expect(await made(scenes(8))).toMatchObject({ done: [], failed: [], message: 'Why.' });
    expect(asked()).toHaveLength(SCENES_AT_ONCE);
  });

  it('finishes the scenes under way when the run ends', async () => {
    const { release } = heldSpeech();
    service.transcribeWav.mockRejectedValueOnce(transcribeError('no-key'));
    startVoiceRun(id, scenes(8), 'Sulafat', FREE_METER);
    await release('Words of scene 1.');
    await vi.waitFor(() => expect(voiceRunOf(id)).toMatchObject({ status: 'stopping', message: 'Why: no-key.' }), { timeout: 5_000, interval: 5 });
    await release('Words of scene 2.');
    await release('Words of scene 3.');
    const state = await finished();
    expect([...state.done].sort()).toEqual(['scene-2', 'scene-3']);
    expect(asked()).toHaveLength(SCENES_AT_ONCE);
  });

  it('waits for the limit of the voice and goes on by itself', async () => {
    speechFails('Words of scene 1.', speakError('rate-limit'), true);
    startVoiceRun(id, scenes(1), 'Sulafat', FREE_METER);
    await waits();
    expect(voiceRunOf(id)?.status).toBe('running');
    await vi.advanceTimersByTimeAsync(LIMIT_WAIT_MS);
    expect(await finished()).toMatchObject({ done: ['scene-1'], isWaiting: false, message: null });
    expect(asked()).toHaveLength(2);
  });

  it('waits for the limit of the transcription without asking for the voice again', async () => {
    service.transcribeWav.mockRejectedValueOnce(transcribeError('rate-limit'));
    startVoiceRun(id, scenes(1), 'Sulafat', FREE_METER);
    await waits();
    await vi.advanceTimersByTimeAsync(LIMIT_WAIT_MS);
    expect((await finished()).done).toEqual(['scene-1']);
    expect(asked()).toHaveLength(1);
    expect(service.transcribeWav).toHaveBeenCalledTimes(2);
  });

  it('ends after three waits in vain', async () => {
    service.speakText.mockRejectedValue(speakError('rate-limit'));
    startVoiceRun(id, scenes(8), 'Sulafat', FREE_METER);
    for (let wait = 0; wait < MAX_LIMIT_WAITS; wait += 1) {
      await waits();
      await vi.advanceTimersByTimeAsync(LIMIT_WAIT_MS);
    }
    expect(await finished()).toMatchObject({ done: [], failed: [], isWaiting: false, message: 'Why: rate-limit.' });
    expect(new Set(asked()).size).toBe(SCENES_AT_ONCE);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('ends when the storyboard is gone', async () => {
    const { release } = heldSpeech();
    startVoiceRun(id, scenes(4), 'Sulafat', FREE_METER);
    rmSync(path.join(tmp, 'storyboards', id), { recursive: true });
    for (const number of [1, 2, 3]) await release(`Words of scene ${number}.`);
    expect(await finished()).toMatchObject({ done: [], failed: [], message: 'The storyboard is no longer there.' });
    expect(filesNow()).toEqual([]);
  });

  it('that ends early deletes what it replaced', async () => {
    await made(scenes(2));
    service.speakText.mockImplementation(async (text: string) => {
      if (text !== 'Words of scene 1.') throw speakError('no-key');
      return spoken();
    });
    expect(await made(scenes(2))).toMatchObject({ done: ['scene-1'], message: 'Why: no-key.' });
    const { recordings } = await voiceNow();
    expect(recordings).toHaveLength(2);
    expect(filesNow().filter((name) => name.endsWith('.wav'))).toEqual(recordings.map((recording) => `${recording.id}.wav`).sort());
  });

  it('makes room with what it has replaced so far when the storyboard is full', async () => {
    await made(scenes(2));
    const own = Array.from({ length: MAX_RECORDINGS - 3 }, (_, index) => ({ id: `r${index + 3}`, source: 'microphone' as const, name: 'Take', durationSeconds: 1 }));
    await voices.changeVoice(id, (voice) => ({ ...voice, recordings: [...voice.recordings, ...own], recordingsMade: MAX_RECORDINGS - 1 }));
    const { release } = heldSpeech();
    startVoiceRun(id, scenes(2), 'Charon', FREE_METER);
    await release('Words of scene 1.');
    await vi.waitFor(() => expect(voiceRunOf(id)?.done).toEqual(['scene-1']), { timeout: 5_000, interval: 5 });
    expect((await voiceNow()).recordings).toHaveLength(MAX_RECORDINGS);
    await release('Words of scene 2.');
    expect(await finished()).toMatchObject({ done: ['scene-1', 'scene-2'], message: null });
    const after = await voiceNow();
    expect(after.recordings).toHaveLength(MAX_RECORDINGS - 1);
    expect(['scene-1', 'scene-2'].map((sceneId) => partsInUse(after, sceneId)[0].recordingId)).toEqual(['r200', 'r201']);
  });

  it('ends when there is no room, and takes the pieces out that were added', async () => {
    const recordings = Array.from({ length: MAX_RECORDINGS - 1 }, (_, index) => ({ id: `r${index + 1}`, source: 'microphone' as const, name: 'Take', durationSeconds: 1 }));
    await voices.changeVoice(id, (voice) => ({ ...voice, recordings, recordingsMade: recordings.length }));
    const speech = Array.from({ length: 100 }, () => 'This sentence has exactly seven words here.').join(' ');
    expect(await made([scene(1, speech)])).toMatchObject({ done: [], failed: [], message: 'This storyboard has 200 recordings, and there is no room for more.' });
    expect((await voiceNow()).recordings).toEqual(recordings);
    expect(filesNow()).toEqual(['voice.json']);
  });

  it.each([
    ['not saved', () => vi.spyOn(voices, 'saveRecordingWords').mockResolvedValueOnce(false)],
    ['cannot be written', () => vi.spyOn(voices, 'saveRecordingWords').mockRejectedValueOnce(new Error('C:\\secret'))],
  ])('takes the recording out again when its words are %s', async (_what, breakIt) => {
    breakIt();
    expect(await made([scene(1)])).toMatchObject({ failed: [{ sceneId: 'scene-1', message: 'The voice could not be saved.' }], message: null });
    expect(await voiceNow()).toMatchObject({ recordings: [], scenes: {} });
    expect(filesNow()).toEqual(['voice.json']);
  });
});

describe('a sound that cannot be used', () => {
  const silent = () => {
    throw new SpeakError('bad-reply', 'Silent.');
  };

  it('is asked for once more', async () => {
    service.checkSound.mockImplementationOnce(silent);
    expect(await made([scene(1)])).toMatchObject({ done: ['scene-1'], failed: [] });
    expect(service.speakText).toHaveBeenCalledTimes(2);
    expect((await voiceNow()).recordings).toHaveLength(1);
  });

  it('fails the scene the second time, and saves nothing', async () => {
    service.checkSound.mockImplementation(silent);
    expect(await made([scene(1)])).toMatchObject({ done: [], failed: [{ sceneId: 'scene-1', message: 'Silent.' }] });
    expect(service.speakText).toHaveBeenCalledTimes(2);
    expect((await voiceNow()).recordings).toEqual([]);
  });
});

describe('stopping and starting', () => {
  it('starts no new scene and keeps those under way', async () => {
    const { release } = heldSpeech();
    startVoiceRun(id, scenes(8), 'Sulafat', FREE_METER);
    expect(stopVoiceRun(id)?.status).toBe('stopping');
    for (const number of [1, 2, 3]) await release(`Words of scene ${number}.`);
    const state = await finished();
    expect([...state.done].sort()).toEqual(['scene-1', 'scene-2', 'scene-3']);
    expect(state).toMatchObject({ failed: [], message: null });
    expect(asked()).toHaveLength(SCENES_AT_ONCE);
    expect(stopVoiceRun(id)).toEqual(state);
  });

  it('deletes what the scenes under way have replaced', async () => {
    await made(scenes(4));
    const { release } = heldSpeech();
    startVoiceRun(id, scenes(4), 'Charon', FREE_METER);
    stopVoiceRun(id);
    for (const number of [1, 2, 3]) await release(`Words of scene ${number}.`);
    expect((await finished()).done).toHaveLength(3);
    // Scene 4 was not made again and keeps the voice it had.
    const kept = ['r4', 'r5', 'r6', 'r7'];
    expect((await voiceNow()).recordings.map((recording) => recording.id)).toEqual(kept);
    expect(filesNow()).toEqual([...kept.flatMap((name) => [`${name}.wav`, `${name}.words.json`]), 'voice.json']);
  });

  it('ends a wait: the scene is neither done nor failed', async () => {
    speechFails('Words of scene 1.', speakError('rate-limit'));
    startVoiceRun(id, scenes(1), 'Sulafat', FREE_METER);
    await waits();
    expect(stopVoiceRun(id)).toMatchObject({ status: 'stopping', isWaiting: false });
    expect(await finished()).toMatchObject({ done: [], failed: [], message: null });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('knows no run that was never started', () => {
    expect(voiceRunOf(id)).toBeNull();
    expect(stopVoiceRun(id)).toBeNull();
  });

  it('runs once per storyboard at a time, and again after the end', async () => {
    const other = (await createStoryboard('Other')).id;
    const { release } = heldSpeech();
    expect(startVoiceRun(id, [scene(1)], 'Sulafat', FREE_METER)).not.toBeNull();
    expect(startVoiceRun(id, [scene(2)], 'Sulafat', FREE_METER)).toBeNull();
    expect(startVoiceRun(other, [scene(3)], 'Sulafat', FREE_METER)).not.toBeNull();
    await release('Words of scene 1.');
    await release('Words of scene 3.');
    expect((await finished()).done).toEqual(['scene-1']);
    expect((await finished(other)).done).toEqual(['scene-3']);
    expect(Object.keys((await voiceNow(other)).scenes)).toEqual(['scene-3']);
    expect(startVoiceRun(id, [scene(2)], 'Sulafat', FREE_METER)).toMatchObject({ status: 'running', done: [] });
    await release('Words of scene 2.');
    expect((await finished()).done).toEqual(['scene-2']);
  });
});
