import type { Frame } from '../types';
import { isLandscape } from './boxes';
import { STAGING_KINDS, type Staging } from './types';

/**
 * The `staging` a free answer writes on its snapshots, checked before anything is laid out: the picture is measured in
 * the viewport it gives. The faults go back to the model, so each says what to write.
 */

type Json = Readonly<Record<string, unknown>>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The fields of each kind beside `kind`. */
const KIND_FIELDS: Readonly<Record<Staging['kind'], readonly string[]>> = {
  content: [],
  speaker: [],
  beside: ['side', 'share'],
  stacked: ['speaker', 'share'],
  over: ['corner'],
};

/** What a kind must say: where the speaker is. */
const PLACES: Partial<Record<Staging['kind'], { field: string; values: readonly string[]; fault: string }>> = {
  beside: { field: 'side', values: ['left', 'right'], fault: 'staging "beside" needs "side": "left" or "right", the side the speaker is on.' },
  stacked: { field: 'speaker', values: ['top', 'bottom'], fault: 'staging "stacked" needs "speaker": "top" or "bottom", where the speaker is.' },
  over: { field: 'corner', values: ['bottom-left', 'bottom-right'], fault: 'staging "over" needs "corner": "bottom-left" or "bottom-right".' },
};

const SHARES: Partial<Record<Staging['kind'], readonly number[]>> = { beside: [60, 70], stacked: [50, 60] };

const isKind = (value: unknown): value is Staging['kind'] => STAGING_KINDS.some((kind) => kind === value);

function shapeFault(kind: Staging['kind'], frame: Frame): string | null {
  if (kind === 'beside' && !isLandscape(frame)) return 'staging "beside" is for 16:9 stories; this one is 9:16. Use "stacked", "over", "speaker" or "content".';
  if (kind === 'stacked' && isLandscape(frame)) return 'staging "stacked" is for 9:16 stories; this one is 16:9. Use "beside", "over", "speaker" or "content".';
  return null;
}

function faultsOf(staging: unknown, hasCamera: boolean, frame: Frame): string[] {
  if (!isRecord(staging) || !isKind(staging.kind)) return [`"staging" needs a "kind": one of ${STAGING_KINDS.join(', ')}.`];
  const { kind } = staging;
  // A kind that does not fit the story is replaced as a whole, so its fields are not judged.
  const shape = shapeFault(kind, frame);
  if (shape !== null) return [shape];
  const faults: string[] = [];
  const place = PLACES[kind];
  if (place && !place.values.some((value) => value === staging[place.field])) faults.push(place.fault);
  const shares = SHARES[kind];
  if (shares && staging.share !== undefined && !shares.some((share) => share === staging.share)) {
    faults.push(`staging "${kind}": "share" is the animation's part in percent: ${shares.join(' or ')}.`);
  }
  for (const field of Object.keys(staging)) {
    if (field !== 'kind' && !KIND_FIELDS[kind].includes(field)) faults.push(`staging "${kind}" has no field "${field}".`);
  }
  if (kind === 'speaker' && hasCamera) faults.push('the speaker fills this picture, so it has no camera; leave out "camera".');
  return faults;
}

/** The faults of every `staging` written on a snapshot. `frame`: the output. */
export function stagingFaults(snapshots: readonly Json[], frame: Frame): string[] {
  return snapshots.flatMap(({ id, staging, camera }, index) => {
    if (staging === undefined) return [];
    const name = typeof id === 'string' ? id : String(index + 1);
    return faultsOf(staging, camera !== undefined, frame).map((fault) => `Snapshot "${name}": ${fault}`);
  });
}
