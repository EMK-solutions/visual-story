import { vi } from 'vitest';
import type { Recording, SceneVoice, StoryVoice, VoiceView } from '@/lib/story-voice';
import { EMPTY_VOICE } from '@/lib/story-voice';
import { waitingItem, type AddItem } from '../adding';
import type { RecordingsState } from '../use-recordings';

/** The author's recordings of an open storyboard, with nothing under way; every function is a mock. */
export function recordingsStateOf(over: Partial<RecordingsState> = {}): RecordingsState {
  return {
    items: [],
    batch: null,
    addFiles: vi.fn(),
    findWords: vi.fn(),
    chooseScenes: vi.fn(),
    retry: vi.fn(),
    hide: vi.fn(),
    endBatch: vi.fn(),
    recorder: { state: { kind: 'idle' }, problem: null, stop: vi.fn(), clearProblem: vi.fn() },
    recordedScenes: [],
    record: vi.fn(),
    recordAgain: vi.fn(),
    take: null,
    otherTake: null,
    showOtherTake: vi.fn(),
    takeNotice: null,
    unprepared: [],
    savedFiles: [],
    noteFileSaved: vi.fn(),
    prepareAgain: vi.fn(),
    dropUnprepared: vi.fn(),
    useTake: vi.fn(),
    dropTake: vi.fn(),
    originals: {},
    retryOriginal: vi.fn(),
    remove: vi.fn(async () => undefined),
    message: null,
    hasUnsaved: false,
    ...over,
  };
}

export const itemOf = (over: Partial<AddItem> = {}): AddItem => ({ ...waitingItem({ key: 1, name: 'intro.mp4', isTake: over.sceneIds != null }), ...over });

export const recordingOf = (id: string, over: Partial<Recording> = {}): Recording => ({ id, source: 'video-file', name: `${id}.mp4`, durationSeconds: 48, ...over });
export const generatedOf = (id: string): Recording => ({ id, source: 'generated', name: 'Scene', spokenText: 'Hello.', voiceName: 'Charon', durationSeconds: 5 });

/** Whole recordings as the parts of a scene. */
export const wholes = (...ids: string[]) => ids.map((recordingId) => ({ recordingId, fromSeconds: 0, toSeconds: 5 }));

/** A voice with these recordings and scenes; `known`: the recordings whose words are known. */
export function ownViewOf(recordings: readonly Recording[], scenes: Record<string, SceneVoice> = {}, known: readonly string[] = recordings.map(({ id }) => id)): VoiceView {
  const voice: StoryVoice = { ...EMPTY_VOICE, recordings: [...recordings], recordingsMade: 9, scenes };
  return { voice, transcripts: Object.fromEntries(known.map((id) => [id, { words: [], durationSeconds: 48 }])) };
}
