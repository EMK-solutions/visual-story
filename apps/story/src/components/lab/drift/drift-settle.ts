import type { MeasuredLayout } from '@/lib/measure/measured-layout';
import type { FrameAreaAnswer } from '../../use-frame-area-answer';
import type { OutlinesStatus } from '../../use-map-outlines';

/** What one story of the drift check waits for before its stills are read. */
export interface DriftInputs {
  answer: FrameAreaAnswer['status'];
  measured: MeasuredLayout['status'];
  /** The map outlines of the stored layout's stills. */
  storedMaps: OutlinesStatus;
  /** The map outlines of the measured layout's stills; null while there is no measured project to draw. */
  measuredMaps: OutlinesStatus | null;
}

export type DriftSettle = { kind: 'wait' } | { kind: 'read' } | { kind: 'error'; message: string };

/**
 * When the stills of a story can be read: the answer is loaded (or missing), the measured layout is made (or failed),
 * and every map the drawn stills need is loaded, since a stage waiting for a map draws "Loading the map…" and no texts.
 * A map that cannot be loaded is an error, not a story without texts.
 */
export function driftSettle({ answer, measured, storedMaps, measuredMaps }: DriftInputs): DriftSettle {
  if (storedMaps === 'failed' || measuredMaps === 'failed') return { kind: 'error', message: 'The map could not be loaded' };
  if (answer === 'loading' || measured === 'waiting') return { kind: 'wait' };
  if (storedMaps !== 'ready' || (measuredMaps !== null && measuredMaps !== 'ready')) return { kind: 'wait' };
  return { kind: 'read' };
}
