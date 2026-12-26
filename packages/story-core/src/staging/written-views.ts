import type { Camera, Frame } from '../types';
import { stagingSchema } from './schema';
import type { ViewSource } from './viewport';

/**
 * The views of an answer before it is a project (`expandFreeScene`), so its pictures are laid out in the viewport they
 * will play in. Tolerant: what is malformed counts as not written, and the validation reports it.
 */

type Json = Readonly<Record<string, unknown>>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const records = (value: unknown): Json[] => (Array.isArray(value) ? value.filter(isRecord) : []);
const isFiniteNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

function writtenCamera(camera: unknown): Camera | undefined {
  if (!isRecord(camera)) return undefined;
  const { x, y, width, height } = camera;
  if (!isFiniteNumber(x) || !isFiniteNumber(y) || !isFiniteNumber(width) || !isFiniteNumber(height)) return undefined;
  return width > 0 && height > 0 ? { x, y, width, height } : undefined;
}

export type WrittenStill = ViewSource['stills'][number];

/** A written snapshot, or a step of its reveal, as the views read it. */
export function writtenStill({ id, camera, staging }: Json): WrittenStill {
  const [seen, read] = [writtenCamera(camera), stagingSchema.safeParse(staging)];
  return { id: String(id), ...(seen ? { camera: seen } : {}), ...(read.success ? { staging: read.data } : {}) };
}

/** The views of a written scene (`snapshots`, and `beats` in playing order) in the output `frame`. */
export function writtenViews(scene: Json, frame: Frame): ViewSource {
  const stills = records(scene.snapshots).map(writtenStill);
  const played = records(scene.beats).map(({ snapshotId }) => String(snapshotId));
  return { frame, stills, playback: () => played };
}
