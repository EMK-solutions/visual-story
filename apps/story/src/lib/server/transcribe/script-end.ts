import { alignWords, hasSameWords, lineWords, wordUnits, type AlignedLine, type Alignment, type SpokenWord, type Transcript } from '@visual-flow/story-core';
import { encodeSamples, readVoiceWav, VOICE_SAMPLE_RATE } from '@/lib/wav';
import { FRAME_SECONDS, frameLevels, LEVEL_FLOOR_DB, LOUD_MARGIN_DB, speechLevels } from './sound-levels';

/** The sound is cut only in silence of at least this length, and this much of it stays. */
const PAUSE_FRAMES = 30;
/** The pause starts at most this long after the end of the last word, which can be given a little too early. */
const MAX_TAIL_FRAMES = 30;
/** Less loud sound than this after the pause is a breath or a noise, not speech. */
const MIN_SPEECH_FRAMES = 25;
/** Absorbs the float error of a time that lies on a frame. */
const FRAME_EPSILON = 1e-6;

export interface EndedVoice {
  /** The WAV, shorter than before. */
  bytes: Uint8Array;
  transcript: Transcript;
}

/**
 * The speech service sometimes says the last sentence twice, and the transcription can leave the repeat
 * out or hear it. Cuts the sound in the pause after the script's last word and drops the words after it.
 * Null when there is nothing to cut, or any doubt: a repeat that stays is better than a lost word.
 * For generated voices only: in an own recording everything is meant.
 */
export function endWithScript(bytes: Uint8Array, transcript: Transcript, lines: readonly string[]): EndedVoice | null {
  const read = readVoiceWav(bytes);
  if (!read.ok) return null;
  const last = scriptEnd(lines.filter(hasWords), transcript.words);
  if (last === null) return null;
  const end = cutFrame(read.sound.samples, transcript.words, transcript.words[last].endSeconds);
  if (end === null) return null;
  const samples = read.sound.samples.slice(0, Math.round(end * FRAME_SECONDS * VOICE_SAMPLE_RATE));
  return {
    bytes: new Uint8Array(encodeSamples(samples)),
    transcript: { words: transcript.words.slice(0, last + 1), durationSeconds: samples.length / VOICE_SAMPLE_RATE },
  };
}

/** A dash that stands alone is a word of a line, but nothing is said. */
const hasWords = (text: string): boolean => !hasSameWords(text, '');

// ---- Words -----------------------------------------------------------------

/**
 * The position of the spoken word that ends the script; null when the end was not heard. Of two copies of
 * the end the aligner takes the later one. The earlier one is found by leaving out words from the end, as
 * long as the rest still says as much of the script.
 */
function scriptEnd(lines: readonly string[], words: readonly SpokenWord[]): number | null {
  if (lines.length === 0) return null;
  const all = alignWords(lines, words);
  let end: number | null = null;
  for (let count = words.length; count > 0; count -= 1) {
    const said = words.slice(0, count);
    const alignment = count === words.length ? all : alignWords(lines, said);
    if (!saysAsMuch(alignment, all)) break;
    end = heardEnd(lines, said, alignment) ?? end;
  }
  return end;
}

function saysAsMuch(part: Alignment, all: Alignment): boolean {
  return part.lines.every((line, index) => line.status === all.lines[index].status && line.words.length >= all.lines[index].words.length);
}

/** Where the last word of the script is said, when it was clearly heard. */
function heardEnd(lines: readonly string[], words: readonly SpokenWord[], alignment: Alignment): number | null {
  const lastLine = lines.length - 1;
  const texts = lineWords(lines[lastLine]);
  const lastIndex = texts.findLastIndex(hasWords);
  // Where an earlier line is missing, its words can have been taken for those of the last one.
  if (alignment.lines.some(({ status }) => status !== 'found')) return null;
  // When the script says its end several times and the transcription has it less often, the rest is in the sound after it.
  const isEveryCopyHeard =
    isHeardAt(placesOf(texts[lastIndex], lines[lastLine]), alignment.lines[lastLine]) &&
    lines.slice(0, lastLine).every((line, index) => !holdsWords(line, lines[lastLine]) || isHeardAt(placesOfWords(line), alignment.lines[index]));
  const place = alignment.lines[lastLine].words.find((word) => word.index === lastIndex);
  if (!isEveryCopyHeard || !place) return null;
  const end = alignment.lineOfWord.lastIndexOf(lastLine);
  const start = words.findIndex((word, index) => word.startSeconds >= place.startSeconds && alignment.lineOfWord[index] === lastLine);
  // The aligner also takes an unknown word for a misheard one. Here it must be the word itself.
  const heard = words.slice(start, end + 1).map((word) => word.text).join(' ');
  return start >= 0 && hasSameWords(heard, texts[lastIndex]) ? end : null;
}

const isHeardAt = (places: readonly number[], { words }: AlignedLine): boolean => places.every((place) => words.some((word) => word.index === place));

/** Does a line say all words of another one, in their order? Other words may stand between them, and any two numbers count as the same. */
function holdsWords(line: string, part: string): boolean {
  const unitsOf = (text: string) => wordUnits(lineWords(text));
  const wanted = unitsOf(part);
  const found = unitsOf(line).reduce((count, { key, isNumber }) => {
    const next = wanted[count];
    return next && (key === next.key || (isNumber && next.isNumber)) ? count + 1 : count;
  }, 0);
  return found === wanted.length;
}

/** The positions of the words that are said. */
const placesOfWords = (line: string): number[] => lineWords(line).flatMap((word, index) => (hasWords(word) ? [index] : []));

/** The positions of a word in a line. */
function placesOf(text: string, line: string): number[] {
  return lineWords(line).flatMap((word, index) => (hasSameWords(word, text) ? [index] : []));
}

// ---- Sound -----------------------------------------------------------------

/** The frame to cut at: in the pause that follows the word, when there is speech after that pause. */
function cutFrame(samples: Int16Array, words: readonly SpokenWord[], endSeconds: number): number | null {
  const levels = frameLevels(samples);
  const found = speechLevels(words, levels);
  if (found === null) return null;
  const isQuiet = (frame: number): boolean => (levels[frame] ?? LEVEL_FLOOR_DB) <= found.silenceDb;
  const wordEnd = Math.ceil(endSeconds / FRAME_SECONDS - FRAME_EPSILON);
  let from = wordEnd;
  let to = from;
  while (to < levels.length && to - from < PAUSE_FRAMES) {
    if (!isQuiet(to)) from = to + 1;
    to += 1;
  }
  if (to - from < PAUSE_FRAMES || from - wordEnd > MAX_TAIL_FRAMES) return null;
  const loudDb = found.speechDb - LOUD_MARGIN_DB;
  const loud = levels.slice(to).filter((level) => level > loudDb).length;
  return loud >= MIN_SPEECH_FRAMES ? to : null;
}
