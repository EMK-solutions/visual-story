import { describe, expect, it } from 'vitest';
import { driftSettle, type DriftInputs } from '../drift-settle';

const READY: DriftInputs = { answer: 'ready', measured: 'ready', storedMaps: 'ready', measuredMaps: 'ready' };

describe('driftSettle', () => {
  it('reads a story once its answer, its measured layout and its maps are there', () => {
    expect(driftSettle(READY)).toEqual({ kind: 'read' });
  });

  it('waits for the answer and for the measured layout', () => {
    expect(driftSettle({ ...READY, answer: 'loading' })).toEqual({ kind: 'wait' });
    expect(driftSettle({ ...READY, measured: 'waiting', measuredMaps: null })).toEqual({ kind: 'wait' });
  });

  it('waits while a stage of either layout is still loading its map (it would show "Loading the map…" and no texts)', () => {
    expect(driftSettle({ ...READY, storedMaps: 'loading' })).toEqual({ kind: 'wait' });
    expect(driftSettle({ ...READY, measuredMaps: 'loading' })).toEqual({ kind: 'wait' });
  });

  it('reads the stored layout alone when there is no measured project to draw', () => {
    expect(driftSettle({ ...READY, measured: 'failed', measuredMaps: null })).toEqual({ kind: 'read' });
    expect(driftSettle({ ...READY, answer: 'failed', measured: 'none', measuredMaps: null })).toEqual({ kind: 'read' });
  });

  it('is an error when a map cannot be loaded, in either layout', () => {
    expect(driftSettle({ ...READY, storedMaps: 'failed' })).toEqual({ kind: 'error', message: 'The map could not be loaded' });
    expect(driftSettle({ ...READY, measuredMaps: 'failed' }).kind).toBe('error');
  });
});
