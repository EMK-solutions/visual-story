/** The spoken sentence at a time, in parts short enough to read, with the word that is being said. */
import { resolveTimeline } from '../timeline';
import type { Project, ProjectVoice, VoiceWord } from '../types';
import { lineWords } from './word-units';

export const MAX_CAPTION_WORDS = 12;

export interface Caption {
  beatId: string;
  words: string[];
  /** Position in `words` of the word being said; null in a pause, and always on estimated time. */
  current: number | null;
}

/** What shows from `startSeconds` until the next one starts. No words: nothing shows. */
interface TimedCaption {
  startSeconds: number;
  beatId: string;
  words: string[];
  /** When its words are said; `index` is the position in `words`. */
  times: VoiceWord[];
}

/** A project is never changed in place, so what was computed for it stays right. */
const computed = new WeakMap<Project, readonly TimedCaption[]>();

export function captionAt(project: Project, timeSeconds: number): Caption | null {
  let captions = computed.get(project);
  if (!captions) {
    captions = project.voice ? spokenCaptions(project, project.voice) : estimatedCaptions(project);
    computed.set(project, captions);
  }
  const shown = captions.filter((caption) => caption.startSeconds <= timeSeconds).pop();
  if (!shown || shown.words.length === 0) return null;
  const said = shown.times.find((word) => word.startSeconds <= timeSeconds && timeSeconds < word.endSeconds);
  return { beatId: shown.beatId, words: shown.words, current: said?.index ?? null };
}

// ---- Splitting a line ----------------------------------------------------------

const PART_COST = 2;
const CLAUSE_END_COST = 1;
const BEFORE_JOINING_WORD_COST = 3;
const OTHER_BREAK_COST = 8;
const FEW_WORDS = 3;
const FEW_WORDS_COST = 4;
const UNEVEN_COST = 0.05;

const CLOSING_MARKS = /["'’”»)\]}]+$/;
const SENTENCE_END = /[.?!…]$/;
const CLAUSE_END = /[,;:\-–—]$/;
/** A reader can pause before one of these. */
const JOINING_WORDS: ReadonlySet<string> = new Set(
  'and or but so because while when where which that who if as than then to for with from by in on at of'.split(' '),
);

/** The words of a line in parts of at most `MAX_CAPTION_WORDS`, broken where a reader would pause. */
export function captionParts(text: string): string[][] {
  const words = lineWords(text);
  if (words.length === 0) return [];
  if (words.length <= MAX_CAPTION_WORDS) return [words];
  const average = words.length / Math.ceil(words.length / MAX_CAPTION_WORDS);
  // best[end]: the cheapest way to split the first `end` words, and where its last part starts.
  const best: { cost: number; from: number }[] = [{ cost: 0, from: 0 }];
  for (let end = 1; end <= words.length; end += 1) {
    best[end] = { cost: Infinity, from: 0 };
    for (let from = Math.max(0, end - MAX_CAPTION_WORDS); from < end; from += 1) {
      const cost = best[from].cost + partCost(words, from, end, average);
      if (cost < best[end].cost) best[end] = { cost, from };
    }
  }
  const parts: string[][] = [];
  for (let end = words.length; end > 0; end = best[end].from) parts.unshift(words.slice(best[end].from, end));
  return parts;
}

function partCost(words: readonly string[], from: number, end: number, average: number): number {
  const count = end - from;
  return PART_COST + breakCost(words, end) + (count < FEW_WORDS ? FEW_WORDS_COST : 0) + UNEVEN_COST * (count - average) ** 2;
}

/** How bad it is to break before the word at `end`. */
function breakCost(words: readonly string[], end: number): number {
  const last = words[end - 1].replace(CLOSING_MARKS, '');
  if (end === words.length || SENTENCE_END.test(last)) return 0;
  if (CLAUSE_END.test(last)) return CLAUSE_END_COST;
  return JOINING_WORDS.has(words[end].toLowerCase()) ? BEFORE_JOINING_WORD_COST : OTHER_BREAK_COST;
}

// ---- With a voice ----------------------------------------------------------------

function spokenCaptions(project: Project, voice: ProjectVoice): TimedCaption[] {
  const texts = lineTexts(project);
  const captions: TimedCaption[] = [];
  let silentFrom = 0;
  for (const { beatId, startSeconds, words = [] } of voice.beats) {
    const text = texts.get(beatId) ?? '';
    if (text.trim() === '') continue;
    if (words.length === 0) {
      // A line that was not heard has no caption and ends the one before, but not while that is still spoken.
      captions.push({ startSeconds: Math.max(startSeconds, silentFrom), beatId, words: [], times: [] });
      continue;
    }
    captions.push(...spokenParts(beatId, text, words));
    silentFrom = words[words.length - 1].endSeconds;
  }
  return captions;
}

function spokenParts(beatId: string, text: string, words: readonly VoiceWord[]): TimedCaption[] {
  let first = 0;
  // A part before the first word that was heard gives way to the part with that word.
  let silentFrom = words[0].startSeconds;
  return captionParts(text).map((part) => {
    const offset = first;
    first += part.length;
    const times = words.filter((word) => word.index >= offset && word.index < first).map((word) => ({ ...word, index: word.index - offset }));
    const startSeconds = times[0]?.startSeconds ?? silentFrom;
    silentFrom = times[times.length - 1]?.endSeconds ?? silentFrom;
    return { startSeconds, beatId, words: part, times };
  });
}

// ---- On estimated time -------------------------------------------------------------

/** The parts share the hold by their number of words; the move right before it already shows the first one. */
function estimatedCaptions(project: Project): TimedCaption[] {
  const texts = lineTexts(project);
  const { segments } = resolveTimeline(project);
  return segments.flatMap((segment, index): TimedCaption[] => {
    const hold = segment.kind === 'hold' ? segment : segments[index + 1];
    const beatId = hold?.kind === 'hold' ? hold.beatId : '';
    const parts = captionParts(texts.get(beatId) ?? '');
    if (parts.length === 0 || segment.kind !== 'hold') {
      return [{ startSeconds: segment.startSeconds, beatId, words: parts[0] ?? [], times: [] }];
    }
    const count = parts.reduce((sum, part) => sum + part.length, 0);
    let passed = 0;
    return parts.map((words) => {
      const startSeconds = segment.startSeconds + (segment.durationSeconds * passed) / count;
      passed += words.length;
      return { startSeconds, beatId, words, times: [] };
    });
  });
}

/** The line of each beat. */
function lineTexts(project: Project): Map<string, string> {
  const texts = new Map(project.speech.segments.map((segment) => [segment.id, segment.text]));
  const beats = project.story.sceneIds.flatMap((sceneId) => project.story.scenes[sceneId]?.beats ?? []);
  return new Map(beats.map((beat) => [beat.id, texts.get(beat.speechSegmentId) ?? '']));
}
