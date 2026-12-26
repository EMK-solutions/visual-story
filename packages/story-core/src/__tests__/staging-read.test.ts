import { describe, expect, it } from 'vitest';
import { closestField, SNAPSHOT_FIELDS } from '../free/fields';
import { expandFreeScene } from '../free/helpers';
import { stagingFaults } from '../staging/read';
import { DEMO_FRAME, VERTICAL_FRAME, type Frame } from '../types';

type Json = Record<string, unknown>;

const faultsIn = (staging: unknown, frame: Frame = DEMO_FRAME, more: Json = {}): string[] => stagingFaults([{ id: 'p2', staging, ...more }], frame);

const KINDS = 'Snapshot "p2": "staging" needs a "kind": one of content, speaker, beside, stacked, over.';

describe('stagingFaults', () => {
  it.each<[string, unknown, Frame, string]>([
    ['not an object', 'beside', DEMO_FRAME, KINDS],
    ['null', null, DEMO_FRAME, KINDS],
    ['no kind', { side: 'left' }, DEMO_FRAME, KINDS],
    ['an unknown kind', { kind: 'split' }, DEMO_FRAME, KINDS],
    ['beside without a side', { kind: 'beside' }, DEMO_FRAME, 'Snapshot "p2": staging "beside" needs "side": "left" or "right", the side the speaker is on.'],
    ['stacked with a wrong place', { kind: 'stacked', speaker: 'left' }, VERTICAL_FRAME, 'Snapshot "p2": staging "stacked" needs "speaker": "top" or "bottom", where the speaker is.'],
    ['over with a wrong corner', { kind: 'over', corner: 'top-left' }, DEMO_FRAME, 'Snapshot "p2": staging "over" needs "corner": "bottom-left" or "bottom-right".'],
    ['beside with a wrong share', { kind: 'beside', side: 'left', share: 50 }, DEMO_FRAME, 'Snapshot "p2": staging "beside": "share" is the animation\'s part in percent: 60 or 70.'],
    ['stacked with a wrong share', { kind: 'stacked', speaker: 'top', share: 70 }, VERTICAL_FRAME, 'Snapshot "p2": staging "stacked": "share" is the animation\'s part in percent: 50 or 60.'],
    ['a field of another kind', { kind: 'over', corner: 'bottom-left', side: 'left' }, DEMO_FRAME, 'Snapshot "p2": staging "over" has no field "side".'],
    ['beside in 9:16', { kind: 'beside', side: 'left' }, VERTICAL_FRAME, 'Snapshot "p2": staging "beside" is for 16:9 stories; this one is 9:16. Use "stacked", "over", "speaker" or "content".'],
    ['stacked in 16:9', { kind: 'stacked', speaker: 'top' }, DEMO_FRAME, 'Snapshot "p2": staging "stacked" is for 9:16 stories; this one is 16:9. Use "beside", "over", "speaker" or "content".'],
  ])('names %s', (_name, staging, frame, fault) => {
    expect(faultsIn(staging, frame)).toEqual([fault]);
  });

  it('names a camera on a picture that the speaker fills', () => {
    const camera = { x: 0, y: 0, width: 960, height: 540 };
    expect(faultsIn({ kind: 'speaker' }, DEMO_FRAME, { camera })).toEqual(['Snapshot "p2": the speaker fills this picture, so it has no camera; leave out "camera".']);
    expect(faultsIn({ kind: 'over', corner: 'bottom-left' }, DEMO_FRAME, { camera })).toEqual([]);
  });

  it('gives none for every kind written well, and for a picture without a staging', () => {
    const wide = [{ kind: 'content' }, { kind: 'speaker' }, { kind: 'beside', side: 'right', share: 70 }, { kind: 'over', corner: 'bottom-right' }];
    expect(stagingFaults([{ id: 'p0' }, ...wide.map((staging, index) => ({ id: `p${index + 1}`, staging }))], DEMO_FRAME)).toEqual([]);
    expect(faultsIn({ kind: 'stacked', speaker: 'bottom', share: 60 }, VERTICAL_FRAME)).toEqual([]);
  });

  it('gives several faults of one answer, one after the other', () => {
    const faults = stagingFaults([{ id: 'p1', staging: { kind: 'beside', share: 80, corner: 'bottom-left' } }, { staging: { kind: 'corner' } }], DEMO_FRAME);
    expect(faults).toEqual([
      'Snapshot "p1": staging "beside" needs "side": "left" or "right", the side the speaker is on.',
      'Snapshot "p1": staging "beside": "share" is the animation\'s part in percent: 60 or 70.',
      'Snapshot "p1": staging "beside" has no field "corner".',
      KINDS.replace('"p2"', '"2"'),
    ]);
  });
});

describe('the field "staging" of a written snapshot', () => {
  it('stops a scene before anything is laid out, with the other field faults', () => {
    const { faults } = expandFreeScene({ elements: [], snapshots: [{ id: 'p2', states: {}, cam: {}, staging: { kind: 'over' }, areas: { template: 'nonsense' } }], beats: [], transitions: [] });
    expect(faults).toEqual(['Snapshot "p2": "cam" is not a field of a snapshot; did you mean "camera"?', 'Snapshot "p2": staging "over" needs "corner": "bottom-left" or "bottom-right".']);
  });

  it('is a known field, and "sta" still means "states"', () => {
    expect(SNAPSHOT_FIELDS).toContain('staging');
    expect(closestField('sta', SNAPSHOT_FIELDS)).toBe('states');
    expect(closestField('stagin', SNAPSHOT_FIELDS)).toBe('staging');
  });
});
