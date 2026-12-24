import { act, screen } from '@testing-library/react';
import { vi } from 'vitest';
import type { RecordingPart, Transcript } from '@visual-flow/story-core';
import { EMPTY_VOICE, type VoiceView } from '@/lib/story-voice';
import type { ReviewVoice } from '../use-voiced-version';
import { DOC_ID } from './fake-api';
import { PARCEL_SCENES, PARCEL_SEGMENTS } from './parcel-versions';
import { transcriptOf } from './voiced-parcel';

/** The voice of the parcel storyboard for the tests of step 4, and an audio element that plays without a sound. */

export const SOUND_URL = `POST /api/storyboards/${DOC_ID}/voice/joined`;
export const wav = (): Response => new Response('wav', { headers: { 'content-type': 'audio/wav' } });

const [WAREHOUSE = '', ROAD = ''] = PARCEL_SCENES.map(({ id }) => id);
/** What the recordings of the two scenes say. */
export const SAID: Readonly<Record<string, Transcript>> = { r1: transcriptOf(PARCEL_SEGMENTS.slice(0, 2)), r2: transcriptOf(PARCEL_SEGMENTS.slice(2)) };

/** The voice of a storyboard: a recording for each of these scenes. */
export function viewOf(recordings: Readonly<Record<string, string>>, transcripts: Readonly<Record<string, Transcript>> = SAID): VoiceView {
  const part = (id: string): RecordingPart => ({ recordingId: id, fromSeconds: 0, toSeconds: transcripts[id]?.durationSeconds ?? 0 });
  const scenes = Object.fromEntries(Object.entries(recordings).map(([sceneId, id]) => [sceneId, { generated: [part(id)], use: 'generated' as const }]));
  return { voice: { ...EMPTY_VOICE, scenes }, transcripts: { ...transcripts } };
}
export const BOTH_SCENES = viewOf({ [WAREHOUSE]: 'r1', [ROAD]: 'r2' });
export const FIRST_SCENE = viewOf({ [WAREHOUSE]: 'r1' });

export const readyVoice = (view: VoiceView, revision = 0): ReviewVoice => ({ status: 'ready', view, settled: { view, revision }, reload: vi.fn() });
/** Before the first read has ended, and after it failed. */
export const noVoice = (status: 'loading' | 'failed'): ReviewVoice => ({ status, view: null, settled: { view: null, revision: 0 }, reload: vi.fn() });

/** For `beforeEach`, undone by `vi.restoreAllMocks`: elements play and pause, and only `soundAt` moves their time. */
export function stubMedia(): void {
  const playing = new WeakSet<HTMLMediaElement>();
  vi.spyOn(HTMLMediaElement.prototype, 'paused', 'get').mockImplementation(function (this: HTMLMediaElement) {
    return !playing.has(this);
  });
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (this: HTMLMediaElement) {
    playing.add(this);
    return Promise.resolve();
  });
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function (this: HTMLMediaElement) {
    playing.delete(this);
  });
  URL.createObjectURL = () => 'blob:voice';
  URL.revokeObjectURL = () => undefined;
}

export const sound = (): HTMLAudioElement => screen.getByTestId<HTMLAudioElement>('story-sound');

/** The sound has come to this time. */
export function soundAt(seconds: number): void {
  sound().currentTime = seconds;
  act(() => void sound().dispatchEvent(new Event('timeupdate')));
}

/** The word that is marked in the caption. */
export const wordSaid = (): string | null => screen.getByTestId('speech').querySelector('[data-current]')?.textContent ?? null;
