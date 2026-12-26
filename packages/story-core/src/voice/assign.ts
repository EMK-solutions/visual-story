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
  /** The scene has a voice of the author already: words that fit another scene as well go there. */
  hasOwnVoice?: boolean;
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
  /** How many of its lines were said with enough of their words, not only in part. */
  foundLines: number;
  firstLine: number;
  lastLine: number;
  firstWord: number;
  lastWord: number;
}

/** What one recording gives for a scene. */
interface Take {
  part: RecordingPart;
  heardWords: number;
  foundLines: number;
  firstLine: number;
  lastLine: number;
}

interface CutRecording {
  takes: { scene: number; take: Take }[];
  unused: RecordingPart[];
}

const EPSILON = 1e-9;

export function assignRecordings(scenes: readonly SceneLines[], recordings: readonly RecordedWords[]): VoiceAssignment {
  const steps = assignmentSteps(scenes, recordings);
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

/** `assignRecordings` with a stop between two recordings: a long one takes a while, and a page can draw meanwhile. */
export function* assignmentSteps(allScenes: readonly SceneLines[], recordings: readonly RecordedWords[]): Generator<void, VoiceAssignment, void> {
  // One without words can neither be said nor skipped.
  const scenes = allScenes.filter(({ lines }) => wordCount(lines) > 0);
  const taken = new Map<number, Take[]>();
  const unused: UnusedPart[] = [];
  // Of two files with the same words, one for each scene that has them, the second is for the scene that is still without.
  const isVoiced = (scene: number): boolean => scenes[scene].hasOwnVoice === true || isWhole(scenes[scene], taken.get(scene) ?? []);
  for (const [index, recording] of recordings.entries()) {
    if (index > 0) yield;
    const cut = cutRecording(scenes, recording, isVoiced);
    const lost = cut.takes.flatMap(({ scene, take }) => {
      const { kept, left } = betterTakes(taken.get(scene) ?? [], take);
      taken.set(scene, kept);
      return left.map(({ part }) => part);
    });
    unused.push(...[...cut.unused, ...lost].map((part) => withText(part, recordings)));
  }
  return {
    scenes: scenes.flatMap(({ sceneId }, scene) => {
      const takes = taken.get(scene);
      return takes ? [{ sceneId, parts: takes.map(({ part }) => part) }] : [];
    }),
    unused: inOrder(unused, recordings),
  };
}

/** Do these takes say every line of the scene? */
function isWhole({ lines }: SceneLines, takes: readonly Take[]): boolean {
  return takes.reduce((sum, { foundLines }) => sum + foundLines, 0) === lines.filter((line) => wordCount([line]) > 0).length;
}

/** A take of other lines joins the ones before it, in the order of the lines. Else it replaces them when it says at least as much: of two equal takes the later counts. */
function betterTakes(before: readonly Take[], take: Take): { kept: Take[]; left: Take[] } {
  if (before.every(({ firstLine, lastLine }) => take.firstLine > lastLine || take.lastLine < firstLine)) {
    return { kept: [...before, take].sort((a, b) => a.firstLine - b.firstLine), left: [] };
  }
  const heardBefore = before.reduce((sum, { heardWords }) => sum + heardWords, 0);
  return take.heardWords >= heardBefore ? { kept: [take], left: [...before] } : { kept: [...before], left: [take] };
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

function cutRecording(scenes: readonly SceneLines[], { recordingId, transcript }: RecordedWords, isVoiced: IsVoiced): CutRecording {
  const { words, durationSeconds } = transcript;
  const part = (fromSeconds: number, toSeconds: number): RecordingPart => ({ recordingId, fromSeconds, toSeconds });
  const heard = inEqualScenes(scenes, words, heardScenes(scenes, words), isVoiced);
  if (heard.length === 0) return { takes: [], unused: hasWords(words) ? [part(0, durationSeconds)] : [] };

  // One gap before every scene, and one after the last.
  const gaps = [...heard, undefined].map((next, index) => gapBetween(scenes, transcript, heard[index - 1], next));
  return {
    takes: heard.map(({ scene, heardWords, foundLines, firstLine, lastLine }, index) => ({
      scene,
      take: { heardWords, foundLines, firstLine, lastLine, part: part(gaps[index].toSeconds, gaps[index + 1].fromSeconds) },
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
  const skipped = (next ? next.scene : scenes.length) - (last ? last.scene + 1 : 0);
  if (skipped > 0 && hasWords(words.slice(firstFree, nextWord))) {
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
    const foundLines = heardLines.filter((line) => alignment.lines[line].status === 'found').length;
    const [firstLine, lastLine] = [heardLines[0], heardLines[heardLines.length - 1]];
    return [{ scene, heardWords, foundLines, firstLine, lastLine, firstWord, lastWord: sceneOfWord.lastIndexOf(scene) }];
  });
}

// ---- Words that stand in several scenes --------------------------------------

/** Heard scenes that follow each other in the script too. */
type HeardRun = readonly HeardScene[];

/** Has the scene (its position) a voice already, of the author or from a file before this one? */
type IsVoiced = (scene: number) => boolean;

function runsOf(heard: readonly HeardScene[]): HeardRun[] {
  return heard.reduce<HeardRun[]>((runs, scene) => {
    const run = runs.at(-1);
    return run?.at(-1)?.scene === scene.scene - 1 ? [...runs.slice(0, -1), [...run, scene]] : [...runs, [scene]];
  }, []);
}

/**
 * The matching takes the last of several places with the same words. The author means a scene that has no voice yet,
 * else the first. A run moves as a whole, only to scenes with the very same words (similar ones are another scene, however
 * well they fit), and never past its neighbours: what was read beside it belongs to the fit.
 */
function inEqualScenes(scenes: readonly SceneLines[], words: readonly SpokenWord[], heard: readonly HeardScene[], isVoiced: IsVoiced): HeardScene[] {
  const runs = runsOf(heard);
  const texts = scenes.map(({ lines }) => comparableText(lines));
  const voicedAt = (run: HeardRun, place: number): number => run.filter((_, at) => isVoiced(place + at)).length;
  return runs.reduce<HeardScene[]>((placed, run, index) => {
    // After the run before it, where that one stands now.
    const from = (placed.at(-1)?.scene ?? -1) + 1;
    const to = (runs[index + 1]?.[0].scene ?? scenes.length) - run.length;
    let best = run[0].scene;
    // From the last place to the first, so that the first of equal ones stays.
    for (let place = to; place >= from; place -= 1) {
      const isEqual = run.every(({ scene }, at) => texts[scene] === texts[place + at]);
      if (isEqual && voicedAt(run, place) <= voicedAt(run, best)) best = place;
    }
    return [...placed, ...(best === run[0].scene ? run : movedRun(scenes, words, run, best))];
  }, []);
}

/** The run at `place`, where the same words stand. They can be divided into other lines there, so they are matched again. */
function movedRun(scenes: readonly SceneLines[], words: readonly SpokenWord[], run: HeardRun, place: number): HeardRun {
  const firstWord = run[0].firstWord;
  const moved = heardScenes(scenes.slice(place, place + run.length), words.slice(firstWord, run[run.length - 1].lastWord + 1));
  if (moved.length !== run.length) return run;
  const linesBefore = scenes.slice(0, place).reduce((sum, { lines }) => sum + lines.length, 0);
  return moved.map((heard) => ({
    ...heard,
    scene: heard.scene + place,
    firstLine: heard.firstLine + linesBefore,
    lastLine: heard.lastLine + linesBefore,
    firstWord: heard.firstWord + firstWord,
    lastWord: heard.lastWord + firstWord,
  }));
}

/** The words of a scene as they are compared, whatever its lines, case and punctuation. */
const comparableText = (lines: readonly string[]): string => lines.flatMap((line) => wordUnits(lineWords(line)).map(({ key }) => key)).join(' ');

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
