/** The spoken sentence at a time, in parts short enough to read, with the word that is being said. */
import { speechReader } from '../speech';
import { resolveTimeline } from '../timeline';
import type { HoldSegment, Project, ProjectVoice, VoiceWord } from '../types';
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
  // One text per speech segment, each with its own words and start.
  const parts = voice.beats.flatMap((beat) => [beat, ...(beat.more ?? [])].map((part, index) => ({ ...part, beatId: beat.beatId, text: texts.get(beat.beatId)?.[index] ?? '' })));
  parts.forEach(({ beatId, text, startSeconds, words = [] }, index) => {
    if (text.trim() === '') return;
    if (words.length === 0) {
      // A segment that was not heard ends the caption before, but not while that is still spoken.
      const from = Math.max(startSeconds, silentFrom);
      const end = parts[index + 1]?.startSeconds ?? voice.durationSeconds;
      captions.push(...(voice.captionsUnheard ? sharedParts(beatId, text, from, Math.max(0, end - from)) : [{ startSeconds: from, beatId, words: [], times: [] }]));
      return;
    }
    captions.push(...spokenParts(beatId, text, words));
    silentFrom = words[words.length - 1].endSeconds;
  });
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

/** The move right before a hold already shows the first part of what is said in it. */
function estimatedCaptions(project: Project): TimedCaption[] {
  const texts = lineTexts(project);
  const { segments } = resolveTimeline(project);
  return segments.flatMap((segment, index): TimedCaption[] => {
    if (segment.kind === 'hold') return heldCaptions(segment, texts.get(segment.beatId) ?? []);
    const next = segments[index + 1];
    const beatId = next?.kind === 'hold' ? next.beatId : '';
    const [words = []] = captionParts(texts.get(beatId)?.[0] ?? '');
    return [{ startSeconds: segment.startSeconds, beatId, words, times: [] }];
  });
}

/** The parts of a speech segment share its time by their number of words. */
function sharedParts(beatId: string, text: string, from: number, seconds: number): TimedCaption[] {
  const parts = captionParts(text);
  if (parts.length === 0) return [{ startSeconds: from, beatId, words: [], times: [] }];
  const count = parts.reduce((sum, part) => sum + part.length, 0);
  let passed = 0;
  return parts.map((words) => {
    const startSeconds = from + (seconds * passed) / count;
    passed += words.length;
    return { startSeconds, beatId, words, times: [] };
  });
}

function heldCaptions(hold: HoldSegment, texts: readonly string[]): TimedCaption[] {
  const starts = [hold.startSeconds, ...(hold.moreStartSeconds ?? [])];
  return texts.flatMap((text, index): TimedCaption[] => {
    const from = starts[index];
    const seconds = index + 1 < starts.length ? starts[index + 1] - from : hold.durationSeconds - (from - hold.startSeconds);
    return sharedParts(hold.beatId, text, from, seconds);
  });
}

/** What is said in each beat, one text per speech segment. */
function lineTexts(project: Project): Map<string, string[]> {
  const read = speechReader(project.speech);
  const beats = project.story.sceneIds.flatMap((sceneId) => project.story.scenes[sceneId]?.beats ?? []);
  return new Map(beats.map((beat) => [beat.id, read(beat).map(({ text }) => text)]));
}
