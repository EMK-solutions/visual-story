import { expect } from 'vitest';
import { getDataSet, matchVoice, resolveTimeline, stateAt } from '../../index';
import type { Project, TransitionSegment, HoldSegment } from '../../types';
import type { LineReport } from '../../voice/match';
import type { SpokenWord } from '../../voice/transcript';
import { demo, linesOf } from './demo-scripts';

export const story = demo('uc-voice-001');
export const LINES = linesOf('uc-voice-001');
/** Silence after the last word: "Recording length" in the criteria. */
const TAIL_SECONDS = 1;

/** A word of a data set with the number of its line; null when it is not in the story. */
export interface Said extends SpokenWord {
  line: number | null;
}

export function saidIn(setId: string): Said[] {
  const rows = getDataSet(setId)?.rows;
  if (!rows) throw new Error(`No data set "${setId}"`);
  return rows.map((row) => ({ text: String(row.word), startSeconds: Number(row.start), endSeconds: Number(row.end), line: row.line === null ? null : Number(row.line) }));
}

export const wordsOf = (said: readonly Said[], line: number): Said[] => said.filter((word) => word.line === line);
export const lineStart = (said: readonly Said[], line: number): number => wordsOf(said, line)[0]!.startSeconds;
export const lineEnd = (said: readonly Said[], line: number): number => wordsOf(said, line).at(-1)!.endSeconds;
export const recordingLength = (said: readonly Said[]): number => said.at(-1)!.endSeconds + TAIL_SECONDS;

// ---- The story on a voice ------------------------------------------------------

export interface Voiced {
  project: Project;
  lines: LineReport[];
}

export function voiced(said: readonly Said[], project: Project = story): Voiced {
  const words = said.map(({ text, startSeconds, endSeconds }) => ({ text, startSeconds, endSeconds }));
  const match = matchVoice(project, { words, durationSeconds: recordingLength(said) });
  if (!match) throw new Error('No line of the story was found');
  return { project: { ...project, voice: match.voice }, lines: match.lines };
}

/** The time of one listed beat: its moves, then the hold of its picture. */
export interface Block {
  beatId: string;
  moves: TransitionSegment[];
  hold: HoldSegment;
  startSeconds: number;
}

export function blocksOf({ project }: Voiced): Block[] {
  const listed = new Set(project.voice!.beats.map((beat) => beat.beatId));
  const blocks: Block[] = [];
  let moves: TransitionSegment[] = [];
  let startSeconds = 0;
  for (const segment of resolveTimeline(project).segments) {
    if (segment.kind === 'transition') moves = [...moves, segment];
    else if (listed.has(segment.beatId)) {
      blocks.push({ beatId: segment.beatId, moves, hold: segment, startSeconds });
      moves = [];
      startSeconds = segment.startSeconds + segment.durationSeconds;
    }
  }
  return blocks;
}

export function blockOfLine(voice: Voiced, line: number): Block {
  const beatId = voice.lines.find(({ number }) => number === line)?.beatId;
  return blocksOf(voice).find((block) => block.beatId === beatId)!;
}

/** The picture without words, in which the lines run from the title to the icons. */
export function silentPicture(voice: Voiced): Block {
  const blocks = blocksOf(voice);
  return blocks[blocks.indexOf(blocks.find(({ beatId }) => beatId === blockOfLine(voice, 11).beatId)!) + 1]!;
}

export const movesEnd = ({ moves, startSeconds }: Block): number => {
  const last = moves.at(-1);
  return last ? last.startSeconds + last.durationSeconds : startSeconds;
};

// ---- Other ways to say it --------------------------------------------------------

export const without = (said: readonly Said[], line: number): Said[] => said.filter((word) => word.line !== line);

/** The words from `line` on, moved by `seconds`. */
export function movedFrom(said: readonly Said[], line: number, seconds: number): Said[] {
  const from = lineStart(said, line);
  return said.map((word) => (word.startSeconds < from ? word : { ...word, startSeconds: word.startSeconds + seconds, endSeconds: word.endSeconds + seconds }));
}

/** A sentence that is not in the story, spoken before `line`. Everything after it comes later. */
export function withSentenceBefore(said: readonly Said[], line: number, sentence: string): Said[] {
  const from = lineStart(said, line);
  const added = sentence.split(' ').map((text, index): Said => ({ text, startSeconds: from + index * 0.4, endSeconds: from + index * 0.4 + 0.35, line: null }));
  const later = movedFrom(said, line, added.length * 0.4 + 0.2);
  const at = said.findIndex((word) => word.line === line);
  return [...later.slice(0, at), ...added, ...later.slice(at)];
}

// ---- What shows at a time --------------------------------------------------------

export const STEP_SECONDS = 0.005;
const ROUNDING = 1e-6;
const LOOKS = 60;

/** When each item starts (opacity above 0), and when it is fully visible (opacity 1), between two moments. */
export function arrivalsIn(of: Project, ids: readonly string[], from: number, to: number): Record<string, { starts: number; visible: number }> {
  const found = Object.fromEntries(ids.map((id) => [id, { starts: Infinity, visible: Infinity }]));
  for (let step = 0; from + step * STEP_SECONDS <= to; step += 1) {
    const seconds = from + step * STEP_SECONDS;
    for (const { elementId, opacity } of stateAt(of, seconds).elements) {
      const times = found[elementId];
      if (!times) continue;
      if (opacity > 0) times.starts = Math.min(times.starts, seconds);
      if (opacity >= 1 - ROUNDING) times.visible = Math.min(times.visible, seconds);
    }
  }
  return found;
}

/** The numbers of a picture (boxes, opacity, letters, counted, camera), without differences that are only rounding. */
export const pictureAt = (project: Project, seconds: number): string => {
  const { camera, elements } = stateAt(project, seconds);
  return JSON.stringify({ camera, elements }, (_, value: unknown) => (typeof value === 'number' ? Math.round(value / ROUNDING) * ROUNDING : value));
};

/** The picture is the same from one moment to another, both included. */
export function expectNoChange(project: Project, from: number, to: number): void {
  expect(to).toBeGreaterThan(from);
  const picture = pictureAt(project, from);
  for (let look = 1; look <= LOOKS; look += 1) {
    const seconds = from + ((to - from) * look) / LOOKS;
    expect(pictureAt(project, seconds), `at ${seconds} s`).toBe(picture);
  }
}
