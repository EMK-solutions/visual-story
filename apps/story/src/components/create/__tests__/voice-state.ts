import { vi } from 'vitest';
import { EMPTY_VOICE, type Recording, type SceneVoice, type VoiceView } from '@/lib/story-voice';
import type { VoiceRunState } from '@/lib/voice-run';
import type { StoryVoiceState } from '../use-story-voice';

/** The voice of one scene in a test. */
export interface FakeSceneVoice {
  /** The words it was generated from; left out: the author's own recording, whose words are not known. */
  text?: string;
  reader?: string;
  seconds?: number;
  /** In how many recordings of the same length. */
  pieces?: number;
}

/** A voice with recordings r1, r2 … for these scenes, in this order. */
export function voiceViewOf(scenes: Readonly<Record<string, FakeSceneVoice>>): VoiceView {
  const recordings: Recording[] = [];
  const voices = Object.entries(scenes).map(([id, { text, reader = 'Sulafat', seconds = 21, pieces = 1 }]): [string, SceneVoice] => {
    const kind = text === undefined ? 'own' : 'generated';
    const parts = Array.from({ length: pieces }, () => {
      const recordingId = `r${recordings.length + 1}`;
      const common = { id: recordingId, name: id, durationSeconds: seconds };
      recordings.push(text === undefined ? { ...common, source: 'microphone' } : { ...common, source: 'generated', spokenText: pieces === 1 ? text : `${text} ${recordingId}`, voiceName: reader });
      return { recordingId, fromSeconds: 0, toSeconds: seconds };
    });
    return [id, { [kind]: parts, use: kind }];
  });
  return { voice: { ...EMPTY_VOICE, recordings, recordingsMade: recordings.length, scenes: Object.fromEntries(voices) }, transcripts: {} };
}

export const runOf = (over: Partial<VoiceRunState> = {}): VoiceRunState => ({ startedAt: Date.now(), total: 2, done: [], failed: [], status: 'running', isWaiting: false, message: null, ...over });

export function voiceStateOf(view: VoiceView | null, over: Partial<StoryVoiceState> = {}): StoryVoiceState {
  return {
    status: view === null ? 'failed' : 'ready',
    view,
    loadMessage: view === null ? 'No connection to the app.' : null,
    reload: vi.fn(),
    refresh: vi.fn(async () => undefined),
    changeScenes: vi.fn(async () => undefined),
    orderRecordings: vi.fn(async () => undefined),
    settled: { view, revision: 0 },
    run: null,
    isStarting: false,
    isOutdated: false,
    runMessage: null,
    generate: vi.fn(async () => undefined),
    stop: vi.fn(async () => undefined),
    copyScene: vi.fn(),
    ...over,
  };
}
