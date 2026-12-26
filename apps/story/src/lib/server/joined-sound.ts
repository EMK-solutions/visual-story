import type { JoinedRun } from '@visual-flow/story-core';
import { z } from 'zod';
import { RECORDING_ID } from '@/lib/story-voice';
import { VOICE_SAMPLE_RATE, encodeSamples } from '@/lib/wav';

/** The runs of `joinVoice` as one sound (ADR-018), so that the sound fits the joined transcript. */

export const MAX_JOINED_SECONDS = 3600;
const MAX_RUNS = 2000;
/** A run may end this much after the sound: times are rounded on the way. */
const END_SLACK_SECONDS = 0.01;
const EPSILON = 1e-9;

export interface JoinedSound {
  runs: JoinedRun[];
  durationSeconds: number;
}

const seconds = z.number().min(0);

const runSchema = z
  .strictObject({ recordingId: z.string().regex(RECORDING_ID), fromSeconds: seconds, toSeconds: seconds, startSeconds: seconds })
  .refine(({ fromSeconds, toSeconds }) => fromSeconds < toSeconds, 'A run must end after it starts');

/** The length is not limited here: the route answers 413 for a sound over `MAX_JOINED_SECONDS`. */
export const joinedSoundSchema: z.ZodType<JoinedSound> = z
  .strictObject({ runs: z.array(runSchema).min(1).max(MAX_RUNS), durationSeconds: z.number().positive() })
  .refine(
    ({ runs, durationSeconds }) => runs.every(({ startSeconds, fromSeconds, toSeconds }) => startSeconds + (toSeconds - fromSeconds) <= durationSeconds + END_SLACK_SECONDS + EPSILON),
    'A run ends after the sound',
  );

const sampleAt = (time: number): number => Math.round(time * VOICE_SAMPLE_RATE);

/** Copies the samples of a run to its place; what is past the end of either sound is left out. */
function copyRun(target: Int16Array, source: Int16Array, { fromSeconds, toSeconds, startSeconds }: JoinedRun): void {
  const start = sampleAt(startSeconds);
  if (start >= target.length) return;
  target.set(source.subarray(sampleAt(fromSeconds), sampleAt(toSeconds)).subarray(0, target.length - start), start);
}

/** The WAV: silence with the runs in it. Each recording is read once, one after the other. Null when a sound is missing. */
export async function joinSound(
  runs: readonly JoinedRun[],
  durationSeconds: number,
  soundOf: (recordingId: string) => Promise<Int16Array | null>,
): Promise<Uint8Array | null> {
  const samples = new Int16Array(sampleAt(durationSeconds));
  for (const recordingId of new Set(runs.map((run) => run.recordingId))) {
    const sound = await soundOf(recordingId);
    if (sound === null) return null;
    for (const run of runs) if (run.recordingId === recordingId) copyRun(samples, sound, run);
  }
  return new Uint8Array(encodeSamples(samples));
}
