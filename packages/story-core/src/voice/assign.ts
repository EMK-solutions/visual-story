/**
 * Proposes which stretch of which recording says which scene. Every recording is
 * matched alone with the lines of all scenes, so recordings may come in any order
 * and cover any run of scenes.
 */
import { MISSING_SHARE, alignWords } from './align';
import { cutBefore, wordsOfPart, type RecordingPart } from './parts';
import type { SpokenWord, Transcript } from './transcript';
import { isFiller, lineWords, wordUnits } from './word-units';

/** `lines`: the speech segments of the scene, in order; [] for a scene without words. */
export interface SceneLines {
  sceneId: string;
  lines: readonly string[];
}

export interface RecordedWords {
  recordingId: string;
  transcript: Transcript;
}

/** Words no scene got. `text`: the words, with spaces between them. */
export interface UnusedPart extends RecordingPart {
  text: string;
}

export interface VoiceAssignment {
  /** Only scenes that got a part, in script order. */
  scenes: { sceneId: string; parts: RecordingPart[] }[];
  unused: UnusedPart[];
}

/** A scene as one recording says it. Lines and words are positions in their lists. */
interface HeardScene {
  scene: number;
  heardWords: number;
  firstLine: number;
  lastLine: number;
  firstWord: number;
  lastWord: number;
}

/** What one or several recordings give for a scene. */
interface Take {
  parts: RecordingPart[];
  heardWords: number;
  firstLine: number;
  lastLine: number;
}

interface CutRecording {
  takes: { scene: number; take: Take }[];
  unused: RecordingPart[];
}

const EPSILON = 1e-9;

export function assignRecordings(scenes: readonly SceneLines[], recordings: readonly RecordedWords[]): VoiceAssignment {
  const taken = new Map<number, Take>();
  const unused: UnusedPart[] = [];
  recordings.forEach((recording) => {
    const cut = cutRecording(scenes, recording);
    const lost = cut.takes.flatMap(({ scene, take }) => {
      const { kept, left } = betterTake(taken.get(scene), take);
      taken.set(scene, kept);
      return left;
    });
    unused.push(...[...cut.unused, ...lost].map((part) => withText(part, recordings)));
  });
  return {
    scenes: scenes.flatMap(({ sceneId }, scene) => {
      const take = taken.get(scene);
      return take ? [{ sceneId, parts: take.parts }] : [];
    }),
    unused: inOrder(unused, recordings),
  };
}

/** A second take goes on with the scene, or replaces it when it says at least as much: of two equal takes the later counts. */
function betterTake(before: Take | undefined, take: Take): { kept: Take; left: RecordingPart[] } {
  if (!before) return { kept: take, left: [] };
  if (take.firstLine > before.lastLine) {
    const both = { ...take, firstLine: before.firstLine, parts: [...before.parts, ...take.parts], heardWords: before.heardWords + take.heardWords };
    return { kept: both, left: [] };
  }
  return take.heardWords >= before.heardWords ? { kept: take, left: before.parts } : { kept: before, left: take.parts };
}

function withText(part: RecordingPart, recordings: readonly RecordedWords[]): UnusedPart {
  const recording = recordings.find(({ recordingId }) => recordingId === part.recordingId);
  const words = recording ? wordsOfPart(recording.transcript, part) : [];
  return { ...part, text: words.map(({ text }) => text).join(' ') };
}

function inOrder(unused: readonly UnusedPart[], recordings: readonly RecordedWords[]): UnusedPart[] {
  const place = new Map(recordings.map(({ recordingId }, index) => [recordingId, index]));
  const placeOf = ({ recordingId }: UnusedPart): number => place.get(recordingId) ?? 0;
  return [...unused].sort((a, b) => placeOf(a) - placeOf(b) || a.fromSeconds - b.fromSeconds);
}

// ---- One recording -----------------------------------------------------------

function cutRecording(scenes: readonly SceneLines[], { recordingId, transcript }: RecordedWords): CutRecording {
  const { words, durationSeconds } = transcript;
  const part = (fromSeconds: number, toSeconds: number): RecordingPart => ({ recordingId, fromSeconds, toSeconds });
  const heard = heardScenes(scenes, words);
  if (heard.length === 0) return { takes: [], unused: hasWords(words) ? [part(0, durationSeconds)] : [] };

  // One gap before every scene, and one after the last.
  const gaps = [...heard, undefined].map((next, index) => gapBetween(scenes, transcript, heard[index - 1], next));
  return {
    takes: heard.map(({ scene, heardWords, firstLine, lastLine }, index) => ({
      scene,
      take: { heardWords, firstLine, lastLine, parts: [part(gaps[index].toSeconds, gaps[index + 1].fromSeconds)] },
    })),
    unused: gaps.filter(({ isUnused }) => isUnused).map(({ fromSeconds, toSeconds }) => part(fromSeconds, toSeconds)),
  };
}

/** What lies between two scenes of the recording. A single cut has no length and is not `isUnused`. */
interface Gap {
  fromSeconds: number;
  toSeconds: number;
  isUnused: boolean;
}

/** Other words in place of a skipped scene are left out: probably that scene in other words. Else one cut, in the longest pause. The start and the end of the recording are gaps too. */
function gapBetween(scenes: readonly SceneLines[], transcript: Transcript, last: HeardScene | undefined, next: HeardScene | undefined): Gap {
  const { words, durationSeconds } = transcript;
  const firstFree = last ? last.lastWord + 1 : 0;
  const nextWord = next ? next.firstWord : words.length;
  const between = scenes.slice(last ? last.scene + 1 : 0, next ? next.scene : scenes.length);
  if (between.some(({ lines }) => wordCount(lines) > 0) && hasWords(words.slice(firstFree, nextWord))) {
    return { fromSeconds: cutBefore(transcript, firstFree), toSeconds: cutBefore(transcript, nextWord), isUnused: true };
  }
  const cutInside = (): number => cutBefore(transcript, longestPause(words, firstFree, nextWord));
  const cut = !last ? 0 : !next ? durationSeconds : cutInside();
  return { fromSeconds: cut, toSeconds: cut, isUnused: false };
}

/** The scenes this recording says, in order: those with enough of their words. */
function heardScenes(scenes: readonly SceneLines[], words: readonly SpokenWord[]): HeardScene[] {
  const sceneOfLine = scenes.flatMap(({ lines }, scene) => lines.map(() => scene));
  const alignment = alignWords(scenes.flatMap(({ lines }) => lines), words);
  const sceneOfWord = alignment.lineOfWord.map((line) => (line === null ? null : sceneOfLine[line]));
  return scenes.flatMap(({ lines }, scene): HeardScene[] => {
    const heardLines = alignment.lines.flatMap((line, index) => (sceneOfLine[index] === scene && line.words.length > 0 ? [index] : []));
    const heardWords = heardLines.reduce((sum, line) => sum + alignment.lines[line].words.length, 0);
    const firstWord = sceneOfWord.indexOf(scene);
    if (firstWord < 0 || heardWords < MISSING_SHARE * wordCount(lines)) return [];
    return [{ scene, heardWords, firstLine: heardLines[0], lastLine: heardLines[heardLines.length - 1], firstWord, lastWord: sceneOfWord.lastIndexOf(scene) }];
  });
}

const wordCount = (lines: readonly string[]): number => lines.reduce((sum, line) => sum + lineWords(line).length, 0);

/** Is there more than a sound of thinking? */
const hasWords = (words: readonly SpokenWord[]): boolean => words.some(({ text }) => wordUnits([text]).some(({ key }) => !isFiller(key)));

/** The word with the longest pause before it, from `first` to `last`; the first of equal ones. */
function longestPause(words: readonly SpokenWord[], first: number, last: number): number {
  const pauseBefore = (index: number): number => words[index].startSeconds - words[index - 1].endSeconds;
  let longest = first;
  for (let index = first + 1; index <= last; index += 1) if (pauseBefore(index) > pauseBefore(longest) + EPSILON) longest = index;
  return longest;
}
