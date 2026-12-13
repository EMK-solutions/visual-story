/** From a transcript to the voice of a project: matches the words to the lines, and gives every beat its start. */
import { resolveTimeline } from '../timeline';
import type { HoldSegment, Project, ProjectVoice, VoiceWord } from '../types';
import { alignWords, type AlignedLine, type Alignment, type LineStatus } from './align';
import { matchedCues } from './cues';
import { LEAD_SECONDS } from './pacing';
import { withoutVoice } from './project-voice';
import { MOVE_SHARE } from './retime';
import type { SpokenWord, Transcript } from './transcript';

/** A shorter gap between two words of a line is closed, so that the mark on the word does not flicker. */
const CLOSED_GAP_SECONDS = 0.3;
const EPSILON = 1e-9;

/** `number` counts spoken lines only, from 1, as the voice panel shows them. */
export interface LineReport {
  beatId: string;
  number: number;
  text: string;
  status: LineStatus;
}

export interface VoiceMatch {
  voice: ProjectVoice;
  lines: LineReport[];
}

/** A beat that gets a start. "Natural" is the length on estimated time. */
interface ListedBeat {
  beatId: string;
  isSpoken: boolean;
  line: AlignedLine;
  /** Natural seconds between the hold of the listed beat before it and its own. */
  moves: number;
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
  const texts = new Map(story.speech.segments.map((segment) => [segment.id, segment.text]));
  const lines = holds.map((hold) => texts.get(hold.speechSegmentId) ?? '');
  const alignment = alignWords(lines, transcript.words);
  if (alignment.lines.every((line) => line.words.length === 0)) return null;

  const beats = listedBeats(story, holds, lines, alignment);
  const outside = transcript.words.filter((_, index) => alignment.lineOfWord[index] === null);
  const starts = beatStarts(beats, { durationSeconds: transcript.durationSeconds, outside });
  const voice: ProjectVoice = {
    durationSeconds: transcript.durationSeconds,
    beats: beats.map(({ beatId, line }, index) => ({
      beatId,
      startSeconds: starts[index],
      ...(line.words.length > 0 ? { words: withClosedGaps(line.words, outside) } : {}),
    })),
  };
  return { voice: withCues(story, voice), lines: lineReports(holds, lines, alignment) };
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

function lineReports(holds: readonly HoldSegment[], lines: readonly string[], alignment: Alignment): LineReport[] {
  return lines
    .map((text, index) => ({ beatId: holds[index].beatId, text, status: alignment.lines[index].status }))
    .filter(({ text }) => isSpoken(text))
    .map((line, index) => ({ ...line, number: index + 1 }));
}

// ---- Which beats are listed --------------------------------------------------

/**
 * The beats with a time of their own. A still without words that is only a step
 * on the way belongs to the move into the next picture, unless nothing follows it.
 */
function listedBeats(project: Project, holds: readonly HoldSegment[], lines: readonly string[], alignment: Alignment): ListedBeat[] {
  const interim = new Set(project.story.snapshots.filter((snapshot) => snapshot.kind === 'interim').map((snapshot) => snapshot.id));
  const isListed = (hold: HoldSegment, index: number): boolean =>
    index === 0 || index === holds.length - 1 || isSpoken(lines[index]) || (hold.durationSeconds > 0 && !interim.has(hold.snapshotId));
  let lastEnd = 0;
  return holds.flatMap((hold, index) => {
    if (!isListed(hold, index)) return [];
    const beat: ListedBeat = {
      beatId: hold.beatId,
      isSpoken: isSpoken(lines[index]),
      line: alignment.lines[index],
      moves: hold.startSeconds - lastEnd,
      hold: hold.durationSeconds,
    };
    lastEnd = hold.startSeconds + hold.durationSeconds;
    return [beat];
  });
}

// ---- When they start ---------------------------------------------------------

function beatStarts(beats: readonly ListedBeat[], sound: Sound): number[] {
  const own = ownStarts(beats);
  const starts: number[] = [];
  let index = 0;
  while (index < beats.length) {
    const start = own[index];
    if (start !== null) {
      starts.push(start);
      index += 1;
      continue;
    }
    let end = index;
    while (end < beats.length && own[end] === null) end += 1;
    const gapEnd = end < beats.length ? (own[end] ?? 0) : sound.durationSeconds;
    const group = beats.slice(index, end);
    const before = index > 0 ? { beat: beats[index - 1], startSeconds: starts[index - 1] } : null;
    starts.push(...sharedStarts(group, before ? gapStart(group, before, gapEnd, sound) : 0, gapEnd));
    index = end;
  }
  let last = 0;
  return starts.map((start) => (last = Math.min(Math.max(last, start), sound.durationSeconds)));
}

/** Beats whose words were heard start on them; null for the others. Nothing moves before the speaker starts. */
function ownStarts(beats: readonly ListedBeat[]): (number | null)[] {
  const firstHeard = beats.findIndex((beat) => beat.line.words.length > 0);
  return beats.map(({ line }, index) => {
    if (line.words.length === 0) return null;
    if (index === 0) return 0;
    return line.words[0].startSeconds - (index === firstHeard ? 0 : LEAD_SECONDS);
  });
}

/** Where the beats between a timed beat and the next one start: after its last word, or earlier when the gap is too short for their moves. */
function gapStart(group: readonly ListedBeat[], before: { beat: ListedBeat; startSeconds: number }, gapEnd: number, { outside }: Sound): number {
  const { words } = before.beat.line;
  const silentFrom = words[words.length - 1].endSeconds;
  let start = silentFrom;
  if (group[0].isSpoken) {
    // Words outside the story in place of a missing line are probably that line in other words.
    const other = outside.find((word) => word.startSeconds >= silentFrom && word.startSeconds < gapEnd);
    if (other) start = Math.max(silentFrom, other.startSeconds - LEAD_SECONDS);
  }
  const need = group.reduce((sum, beat) => sum + beat.moves, 0) / MOVE_SHARE;
  if (gapEnd - start >= need) return start;
  return Math.min(start, Math.max(gapEnd - need, (before.startSeconds + gapEnd) / 2));
}

/** Several beats share a gap in proportion to their natural length. */
function sharedStarts(group: readonly ListedBeat[], from: number, to: number): number[] {
  const lengths = group.map((beat) => beat.moves + beat.hold);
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
