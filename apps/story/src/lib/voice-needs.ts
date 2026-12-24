import { DEFAULT_SPEECH_VOICE, SPEECH_VOICES, type SpeechVoice } from '@/lib/narration';
import { hasSpokenWord } from '@/lib/speech-pieces';
import { partsInUse, sceneVoiceState, type SceneVoice, type SceneVoiceState, type StoryVoice, type VoiceView } from '@/lib/story-voice';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { sceneStats } from '@/lib/storyboard-scenes';

/** Which scenes need a generated voice, and what making it costs. Client-safe. */
export interface SceneVoiceRow {
  sceneId: string;
  hasWords: boolean;
  /** The scene uses the author's own voice: never made here. */
  isOwn: boolean;
  /** The kind of voice the scene has and does not use. */
  kept: SceneVoice['use'] | null;
  state: SceneVoiceState;
  /** Seconds of the parts in use; null without. */
  voiceSeconds: number | null;
  estimateSeconds: number;
  /** Who reads the parts in use; null without a generated voice, or with several names. */
  voiceName: string | null;
}

/** The price of 1 January 2027 with the transcription, for the slowest of the voices: an upper bound. */
export const VOICE_USD_PER_MINUTE = 0.035;

const SECONDS_PER_MINUTE = 60;
const CENTS = 100;
/** Keeps a rounding error of the multiplication from adding a cent. */
const EPSILON = 1e-9;

function readerOf(voice: StoryVoice, recordingIds: readonly string[]): string | null {
  const names = new Set(recordingIds.map((id) => voice.recordings.find((recording) => recording.id === id)?.voiceName ?? null));
  const [name] = names;
  return names.size === 1 ? (name ?? null) : null;
}

function keptKind({ scenes }: StoryVoice, sceneId: string): SceneVoice['use'] | null {
  if (!Object.hasOwn(scenes, sceneId)) return null;
  const { use, generated, own } = scenes[sceneId];
  const [kind, parts] = use === 'own' ? (['generated', generated] as const) : (['own', own] as const);
  return parts === undefined || parts.length === 0 ? null : kind;
}

/** Works out how the voice of a scene stands to its lines. */
export type StateOfScene = (scene: StoryboardScene, lines: readonly string[]) => SceneVoiceState;

function sceneVoiceRow(scene: StoryboardScene, view: VoiceView, stateOf: StateOfScene): SceneVoiceRow {
  const { seconds, segments } = sceneStats(scene);
  const parts = partsInUse(view.voice, scene.id);
  return {
    sceneId: scene.id,
    hasWords: segments.some(hasSpokenWord),
    isOwn: parts.length > 0 && view.voice.scenes[scene.id].use === 'own',
    kept: keptKind(view.voice, scene.id),
    state: stateOf(scene, segments),
    voiceSeconds: parts.length === 0 ? null : parts.reduce((sum, part) => sum + part.toSeconds - part.fromSeconds, 0),
    estimateSeconds: seconds,
    voiceName: readerOf(view.voice, parts.map((part) => part.recordingId)),
  };
}

/** `stateOf`: for a page that remembers states, because comparing an own voice with a long script is slow. */
export function sceneVoiceRows(scenes: readonly StoryboardScene[], view: VoiceView, stateOf: StateOfScene = ({ id }, lines) => sceneVoiceState(view, id, lines)): SceneVoiceRow[] {
  return scenes.map((scene) => sceneVoiceRow(scene, view, stateOf));
}

/** The rule for another reader: every scene that somebody else reads is made again, so that the story has one speaker. */
const isMadeAgainForReader = (row: SceneVoiceRow, voice: SpeechVoice): boolean => row.voiceName !== voice;

/** `needed`: no voice, words that changed, or read by somebody else. `all`: every scene that can be made. */
export function scenesToMake(rows: readonly SceneVoiceRow[], voice: SpeechVoice): { needed: string[]; all: string[] } {
  const all = rows.filter((row) => row.hasWords && !row.isOwn);
  const needed = all.filter((row) => row.state.kind === 'none' || row.state.kind === 'out-of-date' || isMadeAgainForReader(row, voice));
  return { needed: needed.map(({ sceneId }) => sceneId), all: all.map(({ sceneId }) => sceneId) };
}

/** The reader of the newest generated recording (highest id), else the default. */
export function lastSpeechVoice({ recordings }: StoryVoice): SpeechVoice {
  const numberOf = (id: string): number => Number(id.slice(1));
  const [newest] = recordings.filter(({ source }) => source === 'generated').sort((a, b) => numberOf(b.id) - numberOf(a.id));
  return SPEECH_VOICES.find((name) => name === newest?.voiceName) ?? DEFAULT_SPEECH_VOICE;
}

/** How long the speech of these scenes is, and what it costs at most, rounded up to a cent. */
export function voiceEstimate(rows: readonly SceneVoiceRow[], sceneIds: readonly string[]): { seconds: number; costUsd: number } {
  const seconds = rows.filter(({ sceneId }) => sceneIds.includes(sceneId)).reduce((sum, row) => sum + row.estimateSeconds, 0);
  return { seconds, costUsd: Math.max(0, Math.ceil((seconds / SECONDS_PER_MINUTE) * VOICE_USD_PER_MINUTE * CENTS - EPSILON)) / CENTS };
}
