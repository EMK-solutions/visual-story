/** From a transcript to the voice of a project: matches the words to the lines, and gives every beat its start. */
import { segmentSeconds, speechReader } from '../speech';
import { resolveTimeline } from '../timeline';
import type { HoldSegment, Project, ProjectVoice, VoiceBeat, VoiceWord } from '../types';
import { alignWords, type AlignedLine, type LineStatus } from './align';
import { matchedCues } from './cues';
import { LEAD_SECONDS } from './pacing';
import { withoutVoice } from './project-voice';
import { MOVE_SHARE } from './retime';
import type { SpokenWord, Transcript } from './transcript';

/** A shorter gap between two words of a line is closed, so that the mark on the word does not flicker. */
const CLOSED_GAP_SECONDS = 0.3;
const EPSILON = 1e-9;

/** One speech segment. `number` counts those with words only, from 1, as the voice panel shows them. */
export interface LineReport {
  beatId: string;
  number: number;
  text: string;
  status: LineStatus;
  /** The picture stays while this is said. Left out for the first segment of a beat. */
  continues?: true;
}

export interface VoiceMatch {
  voice: ProjectVoice;
  lines: LineReport[];
}

/** A speech segment of a hold, with the words that were found for it. */
interface HeldSegment {
  hold: HoldSegment;
  /** Not the first one of its hold: nothing moves, the picture stays. */
  isFurther: boolean;
  text: string;
  line: AlignedLine;
  /** Seconds on estimated time. */
  seconds: number;
}

/** A segment that gets a start: the first one of a beat with its moves, or a further one. "Natural" is the length on estimated time. */
interface ListedPart {
  beatId: string;
  /** A further segment: nothing moves, the picture stays. */
  isFurther: boolean;
  isSpoken: boolean;
  line: AlignedLine;
  /** Natural seconds between the hold of the listed beat before it and its own. 0 for a further segment. */
  moves: number;
  /** Natural seconds of this segment. */
  hold: number;
}

/** What was said: everything, and the words that are not in the story. */
interface Sound {
  durationSeconds: number;
  outside: readonly SpokenWord[];
}

/** The voice of a project, or null when no line at all was found in the transcript. */
export function matchVoice(project: Project, transcript: Transcript): VoiceMatch | null {
  const story = withoutVoice(project);
  const holds = resolveTimeline(story).segments.filter((segment): segment is HoldSegment => segment.kind === 'hold');
  const read = speechReader(story.speech);
  const spoken = holds.flatMap((hold) => read(hold).map((segment, index) => ({ hold, isFurther: index > 0, text: segment.text, seconds: segmentSeconds(segment) })));
  const alignment = alignWords(spoken.map(({ text }) => text), transcript.words);
  if (alignment.lines.every((line) => line.words.length === 0)) return null;

  const segments = spoken.map((segment, index): HeldSegment => ({ ...segment, line: alignment.lines[index] }));
  const parts = listedParts(story, holds, segments);
  const outside = transcript.words.filter((_, index) => alignment.lineOfWord[index] === null);
  const starts = partStarts(parts, { durationSeconds: transcript.durationSeconds, outside });
  const voice: ProjectVoice = { durationSeconds: transcript.durationSeconds, beats: voiceBeats(parts, starts, outside) };
  return { voice: withCues(story, voice), lines: lineReports(segments) };
}

/** The parts put together again: the first one of a beat gives its start and words, the others `more`. */
function voiceBeats(parts: readonly ListedPart[], starts: readonly number[], outside: readonly SpokenWord[]): VoiceBeat[] {
  const timed = parts.map(({ beatId, isFurther, line }, index) => ({
    beatId,
    isFurther,
    said: { startSeconds: starts[index], ...(line.words.length > 0 ? { words: withClosedGaps(line.words, outside) } : {}) },
  }));
  return timed.flatMap(({ beatId, isFurther, said }): VoiceBeat[] => {
    if (isFurther) return [];
    const more = timed.filter((part) => part.isFurther && part.beatId === beatId).map((part) => part.said);
    return [{ beatId, ...said, ...(more.length > 0 ? { more } : {}) }];
  });
}

function withCues(story: Project, voice: ProjectVoice): ProjectVoice {
  const cuesOf = matchedCues(story, voice);
  return {
    ...voice,
    beats: voice.beats.map((beat) => {
      const cues = cuesOf.get(beat.beatId);
      return cues ? { ...beat, cues } : beat;
    }),
  };
}

const isSpoken = (text: string): boolean => text.trim() !== '';

function lineReports(segments: readonly HeldSegment[]): LineReport[] {
  return segments
    .filter(({ text }) => isSpoken(text))
    .map(({ hold, text, line, isFurther }, index) => ({ beatId: hold.beatId, text, status: line.status, number: index + 1, ...(isFurther ? { continues: true } : {}) }));
}

// ---- Which beats are listed --------------------------------------------------

/**
 * The segments of the beats with a time of their own. A still without words that is only a step
 * on the way belongs to the move into the next picture, unless nothing follows it.
 */
function listedParts(project: Project, holds: readonly HoldSegment[], segments: readonly HeldSegment[]): ListedPart[] {
  const interim = new Set(project.story.snapshots.filter((snapshot) => snapshot.kind === 'interim').map((snapshot) => snapshot.id));
  const speaking = new Set(segments.filter(({ text }) => isSpoken(text)).map(({ hold }) => hold));
  const isListed = (hold: HoldSegment): boolean =>
    hold === holds[0] || hold === holds[holds.length - 1] || speaking.has(hold) || (hold.durationSeconds > 0 && !interim.has(hold.snapshotId));
  let lastEnd = 0;
  return segments.flatMap(({ hold, isFurther, text, line, seconds }): ListedPart[] => {
    if (!isListed(hold)) return [];
    const moves = isFurther ? 0 : hold.startSeconds - lastEnd;
    lastEnd = hold.startSeconds + hold.durationSeconds;
    return [{ beatId: hold.beatId, isFurther, isSpoken: isSpoken(text), line, moves, hold: seconds }];
  });
}

// ---- When they start ---------------------------------------------------------

function partStarts(parts: readonly ListedPart[], sound: Sound): number[] {
  const own = ownStarts(parts);
  const starts: number[] = [];
  let index = 0;
  while (index < parts.length) {
    const start = own[index];
    if (start !== null) {
      starts.push(start);
      index += 1;
      continue;
    }
    let end = index;
    while (end < parts.length && own[end] === null) end += 1;
    const gapEnd = end < parts.length ? (own[end] ?? 0) : sound.durationSeconds;
    const group = parts.slice(index, end);
    const before = index > 0 ? { part: parts[index - 1], startSeconds: starts[index - 1] } : null;
    starts.push(...sharedStarts(group, before ? gapStart(group, before, gapEnd, sound) : 0, gapEnd));
    index = end;
  }
  let last = 0;
  return starts.map((start) => (last = Math.min(Math.max(last, start), sound.durationSeconds)));
}

/** Segments whose words were heard start on them; null for the others. Nothing moves before the speaker starts, and nothing at all for a further segment: no lead. */
function ownStarts(parts: readonly ListedPart[]): (number | null)[] {
  const firstHeard = parts.findIndex((part) => part.line.words.length > 0);
  return parts.map(({ line, isFurther }, index) => {
    if (line.words.length === 0) return null;
    if (index === 0) return 0;
    return line.words[0].startSeconds - (isFurther || index === firstHeard ? 0 : LEAD_SECONDS);
  });
}

/** Where the parts between a timed part and the next one start: after its last word, or earlier when the gap is too short for their moves. */
function gapStart(group: readonly ListedPart[], before: { part: ListedPart; startSeconds: number }, gapEnd: number, { outside }: Sound): number {
  const { words } = before.part.line;
  const silentFrom = words[words.length - 1].endSeconds;
  let start = silentFrom;
  if (group[0].isSpoken) {
    // Words outside the story in place of a missing line are probably that line in other words.
    const other = outside.find((word) => word.startSeconds >= silentFrom && word.startSeconds < gapEnd);
    if (other) start = Math.max(silentFrom, other.startSeconds - LEAD_SECONDS);
  }
  const need = group.reduce((sum, part) => sum + part.moves, 0) / MOVE_SHARE;
  if (gapEnd - start >= need) return start;
  return Math.min(start, Math.max(gapEnd - need, (before.startSeconds + gapEnd) / 2));
}

/** Several parts share a gap in proportion to their natural length. */
function sharedStarts(group: readonly ListedPart[], from: number, to: number): number[] {
  const lengths = group.map((part) => part.moves + part.hold);
  const total = lengths.reduce((sum, length) => sum + length, 0);
  let passed = 0;
  return lengths.map((length) => {
    const start = total === 0 ? from : from + ((to - from) * passed) / total;
    passed += length;
    return start;
  });
}

// ---- Words ---------------------------------------------------------------------

function withClosedGaps(words: readonly VoiceWord[], outside: readonly SpokenWord[]): VoiceWord[] {
  return words.map((word, index) => {
    const next = words[index + 1];
    if (!next || next.startSeconds - word.endSeconds > CLOSED_GAP_SECONDS + EPSILON) return word;
    const isInterrupted = outside.some((other) => other.startSeconds >= word.endSeconds && other.startSeconds < next.startSeconds);
    return isInterrupted ? word : { ...word, endSeconds: next.startSeconds };
  });
}
