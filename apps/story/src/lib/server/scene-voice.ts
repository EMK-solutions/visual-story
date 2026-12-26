import type { RecordingPart } from '@visual-flow/story-core';
import type { SpeechVoice } from '@/lib/narration';
import { speechPieces, type SpeechPiece } from '@/lib/speech-pieces';
import { MAX_RECORDINGS, withSceneParts, withoutRecording, withoutUnusedGenerated, type NewRecording } from '@/lib/story-voice';
import { MAX_RECORDING_SECONDS } from '@/lib/wav';
import { GateStopped, type RequestGate } from './request-gate';
import { SpeakError, speakText } from './speak';
import { checkSpeechSound } from './speak/sound-check';
import { addRecording, changeVoice, saveRecordingWords, type VoiceWrite } from './story-voices';
import { TranscribeError, transcribeWav, type TranscribeResult } from './transcribe';
import { endWithScript } from './transcribe/script-end';
import { UsageError, type UsageMeter } from './usage/usage-meter';

/** The voice of one scene: read, transcribed, saved and given to the scene. */

export interface VoiceRunScene {
  id: string;
  name: string;
  speech: string;
}

/** What the scenes of one run share. */
export interface VoiceRunContext {
  storyboardId: string;
  voice: SpeechVoice;
  gate: RequestGate;
  /** Counts each request by itself. It is used inside the gate, so that a waiting piece holds no credits. */
  meter: UsageMeter;
  /** How many recordings were ever made when the run started. Of these, the ones no scene has may go; newer ones are the run's own. */
  madeBefore: Promise<number>;
}

export type SceneVoiceOutcome =
  | { kind: 'done' }
  /** Only this scene has no new voice. */
  | { kind: 'failed'; message: string }
  /** No other scene can work either. */
  | { kind: 'ends-run'; message: string }
  /** The run was stopped while the scene waited. */
  | { kind: 'stopped' };

const NOT_SAVED = 'The voice could not be saved.';
const NO_STORYBOARD = 'The storyboard is no longer there.';
const NO_ROOM = `This storyboard has ${MAX_RECORDINGS} recordings, and there is no room for more.`;

class EndsRun extends Error {}

const isServiceError = (error: unknown): error is SpeakError | TranscribeError => error instanceof SpeakError || error instanceof TranscribeError;

export const isRateLimit = (error: unknown): boolean => isServiceError(error) && error.kind === 'rate-limit';

/** After these, asking for another scene makes no sense. A `rate-limit` only comes here after the gate has waited in vain. */
const ENDING_KINDS: readonly string[] = ['rate-limit', 'no-key', 'unreachable'];

function outcomeOf(error: unknown): SceneVoiceOutcome {
  if (error instanceof GateStopped) return { kind: 'stopped' };
  // At the limit, the scenes under way still finish when their credits fit.
  if (error instanceof EndsRun || error instanceof UsageError) return { kind: 'ends-run', message: error.message };
  if (!isServiceError(error)) return { kind: 'failed', message: NOT_SAVED };
  return { kind: ENDING_KINDS.includes(error.kind) ? 'ends-run' : 'failed', message: error.message };
}

/** The service may do better the second time. A limit is the gate's business, and without a key nothing helps. */
const REPEATED_KINDS: readonly string[] = ['timeout', 'bad-reply'];

/** A sound that can be used. Asked for once more after a silent or unusable one; that is paid again. */
async function soundOfText(text: string, { voice, gate, meter }: VoiceRunContext): ReturnType<typeof speakText> {
  const ask = async (): ReturnType<typeof speakText> => {
    const sound = await gate.run(() => speakText(text, voice, meter));
    checkSpeechSound(sound.wav, text);
    return sound;
  };
  try {
    return await ask();
  } catch (error) {
    if (error instanceof SpeakError && error.kind === 'bad-reply') return ask();
    throw error;
  }
}

/** The words of a sound. Asked for once more after a slow or bad answer: the speech is paid for already. */
async function wordsOf(wav: Uint8Array, { gate, meter }: VoiceRunContext): Promise<TranscribeResult> {
  const ask = (): Promise<TranscribeResult> => gate.run(() => transcribeWav(wav, meter, MAX_RECORDING_SECONDS));
  try {
    return await ask();
  } catch (error) {
    if (error instanceof TranscribeError && REPEATED_KINDS.includes(error.kind)) return ask();
    throw error;
  }
}

interface MadePiece {
  piece: SpeechPiece;
  wav: Uint8Array;
  words: TranscribeResult;
  /** Where the script ends: the service sometimes says the last sentence twice. */
  endSeconds: number;
}

async function makePiece(piece: SpeechPiece, run: VoiceRunContext): Promise<MadePiece> {
  const { wav, durationSeconds } = await soundOfText(piece.text, run);
  const words = await wordsOf(wav, run);
  const ended = endWithScript(wav, words.transcript, piece.lines);
  return { piece, wav, words, endSeconds: ended?.transcript.durationSeconds ?? durationSeconds };
}

/** The value of a write, or an error that says what it means for the run. */
function written<T>(result: VoiceWrite<T>): T {
  if (result.kind === 'ok') return result.value;
  if (result.kind === 'missing') throw new EndsRun(NO_STORYBOARD);
  if (result.kind === 'full') throw new EndsRun(NO_ROOM);
  throw new Error(NOT_SAVED);
}

/** Adds a recording. Without room, the recordings that the run has replaced so far go before its end. */
async function addWithRoom({ storyboardId, madeBefore }: VoiceRunContext, recording: NewRecording, wav: Uint8Array): Promise<string> {
  const add = () => addRecording(storyboardId, recording, wav);
  const first = await add();
  if (first.kind !== 'full') return written(first).recordingId;
  const before = await madeBefore;
  written(await changeVoice(storyboardId, (voice) => withoutUnusedGenerated(voice, before)));
  return written(await add()).recordingId;
}

/**
 * Saves all pieces and gives them to the scene in one change, so it never plays half new. After a failure nothing of
 * them stays. The recordings they replace stay: a page may still play them. The end of the run removes them.
 */
async function saveScene(run: VoiceRunContext, scene: VoiceRunScene, made: readonly MadePiece[]): Promise<void> {
  const { storyboardId, voice } = run;
  const added: string[] = [];
  try {
    const parts: RecordingPart[] = [];
    for (const { piece, wav, words, endSeconds } of made) {
      const recording = { source: 'generated', name: scene.name, spokenText: piece.text, voiceName: voice } as const;
      const recordingId = await addWithRoom(run, recording, wav);
      added.push(recordingId);
      if (!(await saveRecordingWords(storyboardId, recordingId, words))) throw new Error(NOT_SAVED);
      parts.push({ recordingId, fromSeconds: 0, toSeconds: endSeconds });
    }
    // `use` is left out: a scene that uses the author's own voice goes on using it.
    written(await changeVoice(storyboardId, (before) => withSceneParts(before, { [scene.id]: { generated: parts } })));
  } catch (error) {
    if (added.length > 0) await changeVoice(storyboardId, (before) => added.reduce(withoutRecording, before)).catch(() => undefined);
    throw error;
  }
}

/** Never throws. Sounds and words are held in memory until all pieces of the scene are there. */
export async function makeSceneVoice(run: VoiceRunContext, scene: VoiceRunScene): Promise<SceneVoiceOutcome> {
  try {
    const made: MadePiece[] = [];
    for (const piece of speechPieces(scene.speech)) made.push(await makePiece(piece, run));
    await saveScene(run, scene, made);
    return { kind: 'done' };
  } catch (error) {
    return outcomeOf(error);
  }
}
