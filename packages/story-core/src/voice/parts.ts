/**
 * Joins the parts of scenes into one sound: a transcript for the matching, and
 * the stretches of the recordings to play. Parts that follow each other in their
 * recording stay one stretch, so that a sound cut into scenes is the sound itself.
 */
import type { SpokenWord, Transcript } from './transcript';

/** A piece of a recording. Times are those of the recording. */
export interface RecordingPart {
  recordingId: string;
  fromSeconds: number;
  toSeconds: number;
}

/** Silence between two parts that do not follow each other in one recording. */
export const JOIN_PAUSE_SECONDS = 0.5;

/** Two parts of one recording this close to each other are neighbours. */
const NEIGHBOUR_SECONDS = 0.001;
const EPSILON = 1e-9;

/** `silentSeconds`: how long the scene lasts when it has no parts. */
export interface JoinScene {
  parts: readonly RecordingPart[];
  silentSeconds: number;
}

/** A stretch of a recording and where it starts in the joined sound. */
export interface JoinedRun extends RecordingPart {
  startSeconds: number;
}

export interface JoinedVoice {
  transcript: Transcript;
  runs: JoinedRun[];
}

export function joinVoice(scenes: readonly JoinScene[], transcripts: Readonly<Record<string, Transcript>>): JoinedVoice {
  const { runs, durationSeconds } = joinedRuns(scenes);
  const words = runs.flatMap((run) => {
    const transcript = Object.hasOwn(transcripts, run.recordingId) ? transcripts[run.recordingId] : undefined;
    return transcript ? wordsOfRun(transcript, run) : [];
  });
  return { transcript: { words, durationSeconds }, runs };
}

/** The words whose middle lies in the part, with the times of the recording. A word on a cut is in exactly one of the two parts beside it. */
export function wordsOfPart(transcript: Transcript, { fromSeconds, toSeconds }: RecordingPart): SpokenWord[] {
  const isToTheEnd = toSeconds >= transcript.durationSeconds;
  return transcript.words.filter(({ startSeconds, endSeconds }) => {
    const middle = (startSeconds + endSeconds) / 2;
    return middle >= fromSeconds && (middle < toSeconds || isToTheEnd);
  });
}

/** Where a recording is cut before a word: the middle of the pause before it. */
export function cutBefore({ words, durationSeconds }: Transcript, index: number): number {
  if (index <= 0) return 0;
  if (index >= words.length) return durationSeconds;
  return (words[index - 1].endSeconds + words[index].startSeconds) / 2;
}

function joinedRuns(scenes: readonly JoinScene[]): { runs: JoinedRun[]; durationSeconds: number } {
  const runs: JoinedRun[] = [];
  let end = 0;
  /** The last thing in the sound is a part, not the silence of a scene. A silence of no length is not in the sound. */
  let isAfterPart = false;
  for (const { parts, silentSeconds } of scenes) {
    const heard = parts.filter(({ fromSeconds, toSeconds }) => toSeconds > fromSeconds);
    if (heard.length === 0 && silentSeconds > 0) {
      end += silentSeconds;
      isAfterPart = false;
    }
    for (const part of heard) {
      const last = isAfterPart ? runs[runs.length - 1] : undefined;
      const run = last && goesOn(last, part) ? { ...last, toSeconds: Math.max(last.toSeconds, part.toSeconds) } : null;
      if (run) runs[runs.length - 1] = run;
      else runs.push({ ...pieceOf(part), startSeconds: last ? end + JOIN_PAUSE_SECONDS : end });
      end = endOf(runs[runs.length - 1]);
      isAfterPart = true;
    }
  }
  return { runs, durationSeconds: end };
}

const goesOn = (run: RecordingPart, part: RecordingPart): boolean =>
  run.recordingId === part.recordingId && Math.abs(part.fromSeconds - run.toSeconds) <= NEIGHBOUR_SECONDS + EPSILON;

const pieceOf = ({ recordingId, fromSeconds, toSeconds }: RecordingPart): RecordingPart => ({ recordingId, fromSeconds, toSeconds });

/** A time of the recording in the joined sound. In this order of the sums a run from 0 at 0 keeps its times exactly. */
const joinedTime = (run: JoinedRun, seconds: number): number => run.startSeconds + (seconds - run.fromSeconds);

const endOf = (run: JoinedRun): number => joinedTime(run, run.toSeconds);

/** The words of a run in the joined sound, clipped to the run. */
function wordsOfRun(transcript: Transcript, run: JoinedRun): SpokenWord[] {
  return wordsOfPart(transcript, run).map(({ text, startSeconds, endSeconds }) => ({
    text,
    startSeconds: joinedTime(run, Math.max(startSeconds, run.fromSeconds)),
    endSeconds: joinedTime(run, Math.min(endSeconds, run.toSeconds)),
  }));
}
