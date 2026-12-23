import { describe, expect, it } from 'vitest';
import { stagingBoxes } from '../staging/boxes';
import { sameStaging, STAGING_KINDS, stagingOf, type Staging } from '../staging/types';
import { DEMO_FRAME, VERTICAL_FRAME, type Frame, type ViewBox } from '../types';

const box = (x: number, y: number, width: number, height: number): ViewBox => ({ x, y, width, height });
const WIDE = box(0, 0, 1920, 1080);
const TALL = box(0, 0, 1080, 1920);

type Case = [name: string, staging: Staging, frame: Frame, viewport: ViewBox | null, slot: ViewBox | null];

const CASES: Case[] = [
  ['content in 16:9', { kind: 'content' }, DEMO_FRAME, WIDE, null],
  ['content in 9:16', { kind: 'content' }, VERTICAL_FRAME, TALL, null],
  ['speaker in 16:9', { kind: 'speaker' }, DEMO_FRAME, null, WIDE],
  ['speaker in 9:16', { kind: 'speaker' }, VERTICAL_FRAME, null, TALL],
  ['beside, speaker left, default share', { kind: 'beside', side: 'left' }, DEMO_FRAME, box(768, 0, 1152, 1080), box(0, 0, 768, 1080)],
  ['beside, speaker right, 60', { kind: 'beside', side: 'right', share: 60 }, DEMO_FRAME, box(0, 0, 1152, 1080), box(1152, 0, 768, 1080)],
  ['beside, speaker left, 70', { kind: 'beside', side: 'left', share: 70 }, DEMO_FRAME, box(576, 0, 1344, 1080), box(0, 0, 576, 1080)],
  ['beside, speaker right, 70', { kind: 'beside', side: 'right', share: 70 }, DEMO_FRAME, box(0, 0, 1344, 1080), box(1344, 0, 576, 1080)],
  ['stacked, speaker below, default share', { kind: 'stacked', speaker: 'bottom' }, VERTICAL_FRAME, box(0, 0, 1080, 960), box(0, 960, 1080, 960)],
  ['stacked, speaker above, 50', { kind: 'stacked', speaker: 'top', share: 50 }, VERTICAL_FRAME, box(0, 960, 1080, 960), box(0, 0, 1080, 960)],
  ['stacked, speaker below, 60', { kind: 'stacked', speaker: 'bottom', share: 60 }, VERTICAL_FRAME, box(0, 0, 1080, 1152), box(0, 1152, 1080, 768)],
  ['stacked, speaker above, 60', { kind: 'stacked', speaker: 'top', share: 60 }, VERTICAL_FRAME, box(0, 768, 1080, 1152), box(0, 0, 1080, 768)],
  ['over, bottom left in 16:9', { kind: 'over', corner: 'bottom-left' }, DEMO_FRAME, WIDE, box(48, 494, 538, 538)],
  ['over, bottom right in 16:9', { kind: 'over', corner: 'bottom-right' }, DEMO_FRAME, WIDE, box(1334, 494, 538, 538)],
  ['over, bottom left in 9:16', { kind: 'over', corner: 'bottom-left' }, VERTICAL_FRAME, TALL, box(48, 1224, 486, 648)],
  ['over, bottom right in 9:16', { kind: 'over', corner: 'bottom-right' }, VERTICAL_FRAME, TALL, box(546, 1224, 486, 648)],
];

describe('stagingBoxes', () => {
  it.each(CASES)('%s', (_name, staging, frame, viewport, slot) => {
    expect(stagingBoxes(staging, frame)).toEqual({ viewport, slot });
  });

  it('covers every kind', () => {
    expect(new Set(CASES.map(([, { kind }]) => kind))).toEqual(new Set(STAGING_KINDS));
  });

  it.each(CASES.filter(([, { kind }]) => kind === 'beside' || kind === 'stacked'))('viewport and slot tile the output: %s', (_name, staging, frame) => {
    const { viewport, slot } = stagingBoxes(staging, frame);
    if (!viewport || !slot) throw new Error('both boxes expected');
    const isBeside = staging.kind === 'beside';
    const [first, second] = (isBeside ? viewport.x < slot.x : viewport.y < slot.y) ? [viewport, slot] : [slot, viewport];
    expect([first.x, first.y]).toEqual([0, 0]);
    expect(isBeside ? [second.x, second.y] : [second.y, second.x]).toEqual([isBeside ? first.width : first.height, 0]);
    expect([second.x + second.width, second.y + second.height]).toEqual([frame.designWidth, frame.designHeight]);
  });

  it.each(CASES.filter(([, { kind }]) => kind === 'over'))('the corner lies inside the output: %s', (_name, staging, frame) => {
    const { slot } = stagingBoxes(staging, frame);
    if (!slot) throw new Error('a slot expected');
    expect(Math.min(slot.x, slot.y)).toBeGreaterThanOrEqual(48);
    expect(slot.x + slot.width).toBeLessThanOrEqual(frame.designWidth - 48);
    expect(slot.y + slot.height).toBe(frame.designHeight - 48);
  });
});

describe('sameStaging and stagingOf', () => {
  it('a share left out is the default one', () => {
    expect(sameStaging({ kind: 'beside', side: 'left' }, { kind: 'beside', side: 'left', share: 60 })).toBe(true);
    expect(sameStaging({ kind: 'beside', side: 'left' }, { kind: 'beside', side: 'left', share: 70 })).toBe(false);
    expect(sameStaging({ kind: 'stacked', speaker: 'top', share: 50 }, { kind: 'stacked', speaker: 'top' })).toBe(true);
    expect(sameStaging({ kind: 'stacked', speaker: 'top', share: 60 }, { kind: 'stacked', speaker: 'top' })).toBe(false);
  });

  it('tells sides, corners and kinds apart', () => {
    expect(sameStaging({ kind: 'beside', side: 'left' }, { kind: 'beside', side: 'right' })).toBe(false);
    expect(sameStaging({ kind: 'stacked', speaker: 'top' }, { kind: 'stacked', speaker: 'bottom' })).toBe(false);
    expect(sameStaging({ kind: 'over', corner: 'bottom-left' }, { kind: 'over', corner: 'bottom-right' })).toBe(false);
    expect(sameStaging({ kind: 'content' }, { kind: 'speaker' })).toBe(false);
    expect(sameStaging({ kind: 'speaker' }, { kind: 'speaker' })).toBe(true);
  });

  it('a picture without a staging is content', () => {
    expect(stagingOf({})).toEqual({ kind: 'content' });
    expect(stagingOf({ staging: { kind: 'speaker' } })).toEqual({ kind: 'speaker' });
  });
});
