import { hasSameWords, joinVoice, wordDifferences, type RecordingPart, type SpokenWord, type Transcript } from '@visual-flow/story-core';
import { z } from 'zod';
import { SCENE_ID, SCENE_LIMITS } from '@/lib/version-record';
import { MAX_RECORDING_SECONDS } from '@/lib/wav';

/**
 * The voice of a storyboard: its recordings, and which parts of them each scene uses (ADR-018). A document of its own
 * beside the storyboard, shared by all variants. A recording is never changed. Client-safe.
 */

export const VOICE_SCHEMA = 1;
export const RECORDING_ID = /^r[1-9][0-9]{0,4}$/;
export const MAX_RECORDINGS = 200;
export const MAX_SCENE_PARTS = 50;
export const RECORDING_NAME_LIMIT = 200;
/** The sources of an author's own recording. */
export const FILE_SOURCES = ['microphone', 'sound-file', 'video-file'] as const;
export const ORIGINAL_EXTENSIONS = ['mp4', 'm4v', 'mov', 'webm', 'mkv', 'm4a', 'mp3', 'wav', 'ogg', 'opus', 'aac', 'flac'] as const;
export type OriginalExtension = (typeof ORIGINAL_EXTENSIONS)[number];

/** The largest file that is kept as the original of a recording. */
export const MAX_ORIGINAL_BYTES = 4 * 1024 ** 3;

/** A part may end this much after its recording: times are rounded on the way. */
const END_SLACK_SECONDS = 0.01;
const EPSILON = 1e-9;

export interface Recording {
  id: string;
  source: 'generated' | (typeof FILE_SOURCES)[number];
  name: string;
  durationSeconds: number;
  /** Only and always for 'generated': what was read, and who reads. */
  spokenText?: string;
  voiceName?: string;
  /** Only for 'video-file': seconds from its first picture to its first sound; add it to a time of the recording to get the time in the video. */
  videoOffsetSeconds?: number;
  /** `<id>.original.<extension>`; left out while there is none. */
  originalFile?: string;
}

/** The kind that is not used is kept. */
export interface SceneVoice {
  generated?: RecordingPart[];
  own?: RecordingPart[];
  use: 'generated' | 'own';
  /** The words of the scene the author kept the generated voice for, though it was made from other ones. */
  acceptedText?: string;
}

export interface StoryVoice {
  schema: typeof VOICE_SCHEMA;
  /** In the author's order. */
  recordings: Recording[];
  /** How many were ever made: the next id is one higher, so no id comes back after a deletion. */
  recordingsMade: number;
  /** By scene id; may hold scenes the script no longer has: older versions play them. */
  scenes: Record<string, SceneVoice>;
}

/** `transcripts`: by recording id, only of recordings that are transcribed. */
export interface VoiceView {
  voice: StoryVoice;
  transcripts: Record<string, Transcript>;
}

/** Left out: stays. Null or []: none. */
export interface SceneVoiceChange {
  generated?: RecordingPart[] | null;
  own?: RecordingPart[] | null;
  use?: SceneVoice['use'];
  /** Left out: stays, unless the generated parts change. Null: none. */
  acceptedText?: string | null;
}
export type SceneVoiceChanges = Record<string, SceneVoiceChange>;

export type OwnRecording = Pick<Recording, 'name' | 'videoOffsetSeconds'> & { source: (typeof FILE_SOURCES)[number] };
export type NewRecording = Omit<Recording, 'id' | 'durationSeconds' | 'originalFile'>;

export const EMPTY_VOICE: StoryVoice = { schema: VOICE_SCHEMA, recordings: [], recordingsMade: 0, scenes: {} };

const KINDS = ['generated', 'own'] as const satisfies readonly SceneVoice['use'][];

const recordingIdSchema = z.string().regex(RECORDING_ID);
const recordingName = z.string().min(1).max(RECORDING_NAME_LIMIT);
const videoOffset = z.number().min(-MAX_RECORDING_SECONDS).max(MAX_RECORDING_SECONDS);
const sceneIdSchema = z.string().regex(SCENE_ID);
const use = z.enum(KINDS);

const partSchema = z
  .strictObject({ recordingId: recordingIdSchema, fromSeconds: z.number().min(0), toSeconds: z.number().min(0) })
  .refine(({ fromSeconds, toSeconds }) => fromSeconds < toSeconds, 'A part must end after it starts');
const partsSchema = z.array(partSchema).max(MAX_SCENE_PARTS);

const OFFSET_ONLY_VIDEO = 'Only a video has an offset';
const hasFittingOffset = ({ source, videoOffsetSeconds }: Pick<Recording, 'source' | 'videoOffsetSeconds'>): boolean =>
  videoOffsetSeconds === undefined || source === 'video-file';

const isOriginalOf = ({ id, originalFile }: Recording): boolean =>
  originalFile === undefined || ORIGINAL_EXTENSIONS.some((extension) => originalFile === `${id}.original.${extension}`);

const recordingSchema = z
  .strictObject({
    id: recordingIdSchema,
    source: z.enum(['generated', ...FILE_SOURCES]),
    name: recordingName,
    durationSeconds: z.number().positive(),
    spokenText: z.string().min(1).max(SCENE_LIMITS.speech).optional(),
    voiceName: z.string().min(1).max(RECORDING_NAME_LIMIT).optional(),
    videoOffsetSeconds: videoOffset.optional(),
    originalFile: z.string().optional(),
  })
  .refine(
    ({ source, spokenText, voiceName }) => [spokenText, voiceName].every((field) => (field !== undefined) === (source === 'generated')),
    'A generated recording, and only that, has its text and its voice',
  )
  .refine(hasFittingOffset, OFFSET_ONLY_VIDEO)
  .refine(isOriginalOf, 'The original file is not named after its recording');

const acceptedText = z.string().min(1).max(SCENE_LIMITS.speech);

const sceneVoiceSchema = z
  .strictObject({ generated: partsSchema.optional(), own: partsSchema.optional(), use, acceptedText: acceptedText.optional() })
  .refine((scene) => hasParts(scene[scene.use]), 'The used kind has no parts');

const numberOf = (id: string): number => Number(id.slice(1));

/** Why a part of this kind cannot stand in a scene, or null. */
function partProblem(part: RecordingPart, kind: SceneVoice['use'], recordings: ReadonlyMap<string, Recording>): string | null {
  const recording = recordings.get(part.recordingId);
  if (recording === undefined) return 'A part of an unknown recording';
  if ((recording.source === 'generated') !== (kind === 'generated')) return 'A part of a recording of the other kind';
  return part.toSeconds > recording.durationSeconds + END_SLACK_SECONDS + EPSILON ? 'A part ends after its recording' : null;
}

export const storyVoiceSchema: z.ZodType<StoryVoice> = z
  .strictObject({
    schema: z.literal(VOICE_SCHEMA),
    recordings: z.array(recordingSchema).max(MAX_RECORDINGS),
    recordingsMade: z.number().int().min(0),
    scenes: z.record(sceneIdSchema, sceneVoiceSchema),
  })
  .superRefine(({ recordings, recordingsMade, scenes }, context) => {
    const issue = (message: string, path: (string | number)[]): void => {
      context.addIssue({ code: 'custom', message, path });
    };
    const byId = new Map(recordings.map((recording) => [recording.id, recording]));
    if (byId.size < recordings.length) issue('Two recordings have the same id', ['recordings']);
    if (recordings.some(({ id }) => numberOf(id) > recordingsMade)) issue('Fewer recordings were made than there are ids', ['recordingsMade']);
    for (const [scene, voice] of Object.entries(scenes)) {
      for (const kind of KINDS) {
        (voice[kind] ?? []).forEach((part, index) => {
          const problem = partProblem(part, kind, byId);
          if (problem !== null) issue(problem, ['scenes', scene, kind, index]);
        });
      }
    }
  });

export const sceneVoiceChangesSchema: z.ZodType<SceneVoiceChanges> = z
  .record(sceneIdSchema, z.strictObject({ generated: partsSchema.nullable().optional(), own: partsSchema.nullable().optional(), use: use.optional(), acceptedText: acceptedText.nullable().optional() }))
  .refine((changes) => {
    const count = Object.keys(changes).length;
    return count >= 1 && count <= SCENE_LIMITS.scenes;
  }, `From 1 to ${SCENE_LIMITS.scenes} scenes`);

/** The author's recordings in a new order: each id once. */
export const recordingOrderSchema: z.ZodType<string[]> = z
  .array(recordingIdSchema)
  .min(1)
  .max(MAX_RECORDINGS)
  .refine((ids) => new Set(ids).size === ids.length, 'A recording is named once');

/** What comes with the sound of an upload. */
export const ownRecordingSchema: z.ZodType<OwnRecording> = z
  .strictObject({ source: z.enum(FILE_SOURCES), name: recordingName, videoOffsetSeconds: videoOffset.optional() })
  .refine(hasFittingOffset, OFFSET_ONLY_VIDEO);

const hasParts = (parts: readonly RecordingPart[] | null | undefined): parts is RecordingPart[] => parts != null && parts.length > 0;

const sceneOf = ({ scenes }: StoryVoice, id: string): SceneVoice | undefined => (Object.hasOwn(scenes, id) ? scenes[id] : undefined);

/** The parts a scene plays; [] for a scene without a voice. */
export function partsInUse(voice: StoryVoice, sceneId: string): RecordingPart[] {
  const scene = sceneOf(voice, sceneId);
  return scene?.[scene.use] ?? [];
}

/** The scene with these parts: the wanted kind is used when it has parts, else the other one. Null without any parts. */
function sceneWith({ generated, own, acceptedText }: Omit<SceneVoiceChange, 'use'>, wanted: SceneVoice['use'] | undefined): SceneVoice | null {
  const kept = hasParts(generated) ? { generated, ...(acceptedText ? { acceptedText } : {}) } : {};
  const kinds: Omit<SceneVoice, 'use'> = { ...kept, ...(hasParts(own) ? { own } : {}) };
  const [fallback] = [wanted, 'own' as const, 'generated' as const].filter((kind) => kind !== undefined && hasParts(kinds[kind]));
  return fallback === undefined ? null : { ...kinds, use: fallback };
}

function changedScene(before: SceneVoice | undefined, change: SceneVoiceChange): SceneVoice | null {
  const generated = change.generated === undefined ? before?.generated : change.generated;
  const own = change.own === undefined ? before?.own : change.own;
  // Other generated parts were not accepted by anybody.
  const stays = change.generated === undefined ? before?.acceptedText : undefined;
  const accepted = change.acceptedText === undefined ? stays : change.acceptedText;
  return sceneWith({ generated, own, acceptedText: accepted }, change.use ?? before?.use);
}

const scenesFrom = (entries: readonly (readonly [string, SceneVoice | null])[]): Record<string, SceneVoice> =>
  Object.fromEntries(entries.filter((entry): entry is [string, SceneVoice] => entry[1] !== null));

/** The recordings that scenes have parts of, whether that kind is used or kept. */
export const heldRecordings = (scenes: Readonly<Record<string, SceneVoice>>): Set<string> =>
  new Set(Object.values(scenes).flatMap((scene) => KINDS.flatMap((kind) => (scene[kind] ?? []).map((part) => part.recordingId))));

/** The voice with other parts for some scenes, and all its recordings: a run keeps the replaced ones until it ends. */
export function withSceneParts(voice: StoryVoice, changes: SceneVoiceChanges): StoryVoice {
  const changed = Object.entries(changes).map(([id, change]) => [id, changedScene(sceneOf(voice, id), change)] as const);
  return { ...voice, scenes: scenesFrom([...new Map([...Object.entries(voice.scenes), ...changed])]) };
}

/**
 * The voice with other parts for some scenes. A generated recording that a scene had before and none has after it was
 * replaced, so it goes. An author's own recording always stays.
 */
export function withSceneChanges(voice: StoryVoice, changes: SceneVoiceChanges): StoryVoice {
  const changed = withSceneParts(voice, changes);
  const before = heldRecordings(voice.scenes);
  const after = heldRecordings(changed.scenes);
  const isReplaced = ({ id, source }: Recording): boolean => source === 'generated' && before.has(id) && !after.has(id);
  return { ...changed, recordings: voice.recordings.filter((recording) => !isReplaced(recording)) };
}

/**
 * The voice without the generated recordings that no scene has parts of; the same object when there are none.
 * `madeBefore`: only among the first so many that were ever made, so that newer ones can still be given to a scene.
 */
export function withoutUnusedGenerated(voice: StoryVoice, madeBefore = voice.recordingsMade): StoryVoice {
  const held = heldRecordings(voice.scenes);
  const recordings = voice.recordings.filter(({ id, source }) => source !== 'generated' || held.has(id) || numberOf(id) > madeBefore);
  return recordings.length === voice.recordings.length ? voice : { ...voice, recordings };
}

/** The voice without a recording and its parts; the same object when there is no such recording. */
export function withoutRecording(voice: StoryVoice, recordingId: string): StoryVoice {
  if (!voice.recordings.some(({ id }) => id === recordingId)) return voice;
  const others = (parts: RecordingPart[] | undefined): RecordingPart[] | undefined => parts?.filter((part) => part.recordingId !== recordingId);
  const changed = (scene: SceneVoice): SceneVoice | null => {
    const generated = others(scene.generated);
    const acceptedText = generated?.length === scene.generated?.length ? scene.acceptedText : undefined;
    return sceneWith({ generated, own: others(scene.own), acceptedText }, scene.use);
  };
  const scenes = Object.entries(voice.scenes).map(([id, scene]) => [id, changed(scene)] as const);
  return { ...voice, recordings: voice.recordings.filter(({ id }) => id !== recordingId), scenes: scenesFrom(scenes) };
}

/**
 * The voice with its own recordings in this order, own ones that are not named after them, then the generated ones.
 * Unknown ids are ignored. The same object when nothing moves.
 */
export function withRecordingOrder(voice: StoryVoice, order: readonly string[]): StoryVoice {
  const own = voice.recordings.filter(({ source }) => source !== 'generated');
  const named = order.flatMap((id) => own.find((recording) => recording.id === id) ?? []);
  const isNamed = new Set(order);
  const recordings = [...named, ...own.filter(({ id }) => !isNamed.has(id)), ...voice.recordings.filter(({ source }) => source === 'generated')];
  return recordings.every((recording, index) => recording === voice.recordings[index]) ? voice : { ...voice, recordings };
}

/**
 * The words that a scene plays; those of a recording that is not transcribed are left out. Joined, so that the times go on
 * from one recording to the next: pauses decide where a number ends.
 */
export const saidWords = ({ voice, transcripts }: VoiceView, sceneId: string): SpokenWord[] =>
  joinVoice([{ parts: partsInUse(voice, sceneId), silentSeconds: 0 }], transcripts).transcript.words;

/** The words the generated voice of a scene was made from; its pieces as paragraphs. */
export function generatedText(voice: StoryVoice, sceneId: string): string {
  const ids = [...new Set((sceneOf(voice, sceneId)?.generated ?? []).map((part) => part.recordingId))];
  return ids.map((id) => voice.recordings.find((recording) => recording.id === id)?.spokenText ?? '').join('\n\n');
}

export type SceneVoiceState =
  | { kind: 'none' }
  | { kind: 'fits' }
  /** Generated from other words. */
  | { kind: 'out-of-date' }
  /** Own, words not known yet. */
  | { kind: 'not-transcribed' }
  /** Own: how many words differ from the script. */
  | { kind: 'differs'; words: number };

/**
 * Whether the voice a scene uses says its lines. A generated one is judged by the text it was made from, not by its
 * transcript: a misheard word never makes it out of date. It also fits the words the author kept it for.
 */
export function sceneVoiceState({ voice, transcripts }: VoiceView, sceneId: string, lines: readonly string[]): SceneVoiceState {
  const parts = partsInUse(voice, sceneId);
  if (parts.length === 0) return { kind: 'none' };
  const scene = sceneOf(voice, sceneId);
  if (scene?.use === 'generated') {
    const texts = [generatedText(voice, sceneId), ...(scene.acceptedText === undefined ? [] : [scene.acceptedText])];
    return { kind: texts.some((text) => hasSameWords(text, lines.join(' '))) ? 'fits' : 'out-of-date' };
  }
  if (parts.some((part) => !Object.hasOwn(transcripts, part.recordingId))) return { kind: 'not-transcribed' };
  const words = wordDifferences(lines, saidWords({ voice, transcripts }, sceneId));
  return words === 0 ? { kind: 'fits' } : { kind: 'differs', words };
}
