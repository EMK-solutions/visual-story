import { isSceneLine, spokenSentences, type RecordingPart, type Transcript } from '@visual-flow/story-core';
import { RUN_LIMITS, STORY_LIMITS } from '@/lib/run-limits';
import { MAX_SCENE_PARTS, type SceneVoiceChanges } from '@/lib/story-voice';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { newSceneId, oneLine, sceneStats } from '@/lib/storyboard-scenes';
import { SCENE_LIMITS } from '@/lib/version-record';

/**
 * Scenes the author makes from recordings (SN4), before they are in the storyboard. The scenes are cut out of the one
 * list of sentences, so every sentence is in exactly one of them. The draft holds only what the author changed, by the
 * id of a sentence: it stays right when recordings are added, moved or deleted. Client-safe.
 */

export interface DraftSentence {
  /** `<recordingId>:<firstWord>-<lastWord>`. */
  id: string;
  /** What was heard, on one line. */
  heard: string;
  /** What stands between it and the sentence before in the words of a scene: a line break. */
  before: string;
  /** Null: a sentence of a written script (P5). */
  part: RecordingPart | null;
  pauseSeconds: number;
  /** A scene starts here unless the author says otherwise: the first of a recording. */
  isStart: boolean;
}

export interface SceneDraft {
  /** By recording id: used or left out, where the author changed it. */
  ticks: Readonly<Record<string, boolean>>;
  /** By sentence id: a scene starts here or not, where the author said so. */
  starts: Readonly<Record<string, boolean>>;
  /** By the id of the sentence a scene starts with. */
  titles: Readonly<Record<string, string>>;
  /** By sentence id: corrected words. */
  texts: Readonly<Record<string, string>>;
}

export interface DraftScene {
  /** The id of its first sentence. */
  id: string;
  title: string;
  sentences: DraftSentence[];
  /** Its words as the scene gets them. */
  speech: string;
  /** One part for each recording it goes through, in order. */
  parts: RecordingPart[];
  seconds: number;
}

export const EMPTY_DRAFT: SceneDraft = { ticks: {}, starts: {}, titles: {}, texts: {} };

const givenIn = <T>(record: Readonly<Record<string, T>>, id: string): T | undefined => (Object.hasOwn(record, id) ? record[id] : undefined);

function without<T>(record: Readonly<Record<string, T>>, isGone: (id: string) => boolean): Record<string, T> {
  return Object.fromEntries(Object.entries(record).filter(([id]) => !isGone(id)));
}

/** One line that is spoken: without the signs at its start that would make it a scene line. */
function spokenLine(text: string): string {
  let line = oneLine(text);
  while (isSceneLine(line)) line = line.slice(1).trim();
  return line;
}

// ---- Sentences and scenes ------------------------------------------------------

/** Whether a recording with words is used: as the author ticked it, else when no scene has parts of it. */
export function isUsed(draft: SceneDraft, recordingId: string, isInScript: boolean): boolean {
  return givenIn(draft.ticks, recordingId) ?? !isInScript;
}

const idPrefix = (recordingId: string): string => `${recordingId}:`;

export function recordingSentences(recordingId: string, transcript: Transcript): DraftSentence[] {
  return spokenSentences(transcript).map(({ firstWord, lastWord, text, fromSeconds, toSeconds, pauseSeconds }, index) => ({
    id: `${idPrefix(recordingId)}${firstWord}-${lastWord}`,
    heard: spokenLine(text),
    before: '\n',
    part: { recordingId, fromSeconds, toSeconds },
    pauseSeconds,
    isStart: index === 0,
  }));
}

/** The words of a sentence as they are now. */
export function sentenceText(sentence: DraftSentence, draft: SceneDraft): string {
  return givenIn(draft.texts, sentence.id) ?? sentence.heard;
}

export function draftScenes(sentences: readonly DraftSentence[], draft: SceneDraft): DraftScene[] {
  const groups: DraftSentence[][] = [];
  sentences.forEach((sentence, index) => {
    const isStart = index === 0 || (givenIn(draft.starts, sentence.id) ?? sentence.isStart);
    if (isStart) groups.push([sentence]);
    else groups[groups.length - 1].push(sentence);
  });
  return groups.map((group) => sceneOf(group, draft));
}

function sceneOf(sentences: DraftSentence[], draft: SceneDraft): DraftScene {
  const parts = partsOf(sentences);
  return {
    id: sentences[0].id,
    title: givenIn(draft.titles, sentences[0].id) ?? '',
    sentences,
    speech: sentences.map((sentence, index) => (index === 0 ? '' : sentence.before) + sentenceText(sentence, draft)).join(''),
    parts,
    seconds: parts.reduce((sum, { fromSeconds, toSeconds }) => sum + toSeconds - fromSeconds, 0),
  };
}

/** From the start of the first sentence to the end of the last one, in each recording. */
function partsOf(sentences: readonly DraftSentence[]): RecordingPart[] {
  const parts: RecordingPart[] = [];
  for (const { part } of sentences) {
    if (part === null) continue;
    const last = parts.at(-1);
    if (last?.recordingId === part.recordingId) parts[parts.length - 1] = { ...last, toSeconds: part.toSeconds };
    else parts.push(part);
  }
  return parts;
}

// ---- What the author changes -----------------------------------------------------

export function withTick(draft: SceneDraft, recordingId: string, isTicked: boolean): SceneDraft {
  return { ...draft, ticks: { ...draft.ticks, [recordingId]: isTicked } };
}

export function withStart(draft: SceneDraft, sentenceId: string, isStart: boolean): SceneDraft {
  return { ...draft, starts: { ...draft.starts, [sentenceId]: isStart } };
}

/** Spaces stay as they are typed, for the field; `scenesToAdd` takes them off the ends. */
export function withTitle(draft: SceneDraft, sceneId: string, title: string): SceneDraft {
  const line = title.replace(/\s*[\r\n\u2028\u2029]\s*/g, ' ').slice(0, SCENE_LIMITS.title);
  const others = without(draft.titles, (id) => id === sceneId);
  return { ...draft, titles: line === '' ? others : { ...others, [sceneId]: line } };
}

/** A blank text, or the one that was heard, takes the correction away. */
export function withText(draft: SceneDraft, sentence: DraftSentence, text: string): SceneDraft {
  const line = spokenLine(text);
  const others = without(draft.texts, (id) => id === sentence.id);
  return { ...draft, texts: line === '' || line === sentence.heard ? others : { ...others, [sentence.id]: line } };
}

/** What is left of the draft after its scenes were made: that of the recordings that were not used. */
export function withoutRecordings(draft: SceneDraft, recordingIds: readonly string[]): SceneDraft {
  const isOfThem = (sentenceId: string): boolean => recordingIds.some((id) => sentenceId.startsWith(idPrefix(id)));
  return {
    ticks: without(draft.ticks, (id) => recordingIds.includes(id)),
    starts: without(draft.starts, isOfThem),
    titles: without(draft.titles, isOfThem),
    texts: without(draft.texts, isOfThem),
  };
}

// ---- The scenes to make ------------------------------------------------------------

const storyboardScene = ({ title, speech }: DraftScene, id: string): StoryboardScene => ({ id, title: oneLine(title), shows: '', speech });

/** The scenes to add, with new ids, and the voice of each. */
export function scenesToAdd(
  drafted: readonly DraftScene[],
  taken: ReadonlySet<string>,
  newId: (taken: ReadonlySet<string>) => string = (ids) => newSceneId(ids),
): { scenes: StoryboardScene[]; changes: SceneVoiceChanges } {
  const ids = new Set(taken);
  const scenes = drafted.map((scene) => {
    const id = newId(ids);
    ids.add(id);
    return storyboardScene(scene, id);
  });
  return { scenes, changes: Object.fromEntries(scenes.map(({ id }, index) => [id, { own: drafted[index].parts, use: 'own' as const }])) };
}

const written = (count: number): string => count.toLocaleString('en-US');

/** `faults`: why the scenes cannot be made. `hints`: what the author should know. */
export function draftReport(drafted: readonly DraftScene[], existing: readonly StoryboardScene[]): { faults: string[]; hints: string[] } {
  if (drafted.length === 0) return { faults: [], hints: [] };
  const counts = drafted.map((scene) => sentencesOf(storyboardScene(scene, scene.id)));
  const sceneCount = drafted.length + existing.length;
  const sentenceCount = [...counts, ...existing.map(sentencesOf)].reduce((sum, count) => sum + count, 0);
  const runs = runsOf(counts);
  return {
    faults: [
      ...(sceneCount > STORY_LIMITS.scenes
        ? [`That makes ${sceneCount} scenes${existing.length > 0 ? ` with the ${existing.length} you have` : ''}. A storyboard holds at most ${STORY_LIMITS.scenes}, so join some.`]
        : []),
      ...drafted.flatMap(sceneFaults),
    ],
    hints: [
      ...counts.flatMap((count, index) =>
        count > RUN_LIMITS.segments
          ? [`Scene ${index + 1} has ${count} sentences. Key frames can be made for at most ${RUN_LIMITS.segments} at a time, so start another scene in it.`]
          : [],
      ),
      ...(sentenceCount > STORY_LIMITS.segments
        ? [`The story would have ${sentenceCount} sentences. Key frames can be made for at most ${STORY_LIMITS.segments}.`]
        : []),
      ...(runs > 1 ? [`In Create, these scenes take at least ${runs} runs.`] : []),
    ],
  };
}

const sentencesOf = (scene: StoryboardScene): number => sceneStats(scene).segments.length;

function sceneFaults({ speech, parts }: DraftScene, index: number): string[] {
  return [
    ...(speech.length > SCENE_LIMITS.speech ? [`Scene ${index + 1} has more than ${written(SCENE_LIMITS.speech)} characters. Start another scene in it.`] : []),
    ...(parts.length > MAX_SCENE_PARTS ? [`Scene ${index + 1} goes through more than ${MAX_SCENE_PARTS} recordings. Start another scene in it.`] : []),
  ];
}

/** How many runs the scenes take, in order, by the number of their sentences. */
function runsOf(counts: readonly number[]): number {
  let runs = 0;
  let scenes = 0;
  let sentences = 0;
  for (const count of counts) {
    const isFull = scenes === RUN_LIMITS.scenes || sentences + count > RUN_LIMITS.segments;
    if (runs === 0 || isFull) {
      runs += 1;
      scenes = 0;
      sentences = 0;
    }
    scenes += 1;
    sentences += count;
  }
  return runs;
}
