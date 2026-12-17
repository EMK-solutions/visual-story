import { describe, expect, it } from 'vitest';
import { AUTO_FALLBACK, AUTO_MOST, trackSpans, tracksNeed } from '../areas/tracks';
import type { AreaTrack } from '../areas/types';

const where = 'Snapshot "p2": areas';
const spans = (tracks: AreaTrack[], total: number, gap: number, autoSizes: (number | undefined)[] = []) => trackSpans(tracks, total, gap, autoSizes, where);

describe('trackSpans', () => {
  it('shares the room after the gaps among fr tracks', () => {
    expect(spans(['1fr', '2fr', '1fr'], 1760, 40)).toEqual({
      spans: [
        { start: 0, size: 420 },
        { start: 460, size: 840 },
        { start: 1340, size: 420 },
      ],
      faults: [],
    });
  });

  it('takes "%" of the length less the gaps (D5)', () => {
    expect(spans(['25%', '1fr'], 1760, 40).spans).toEqual([
      { start: 0, size: 430 },
      { start: 470, size: 1290 },
    ]);
  });

  it('sizes auto tracks from the contents, else from the fallback, at most half', () => {
    expect(spans(['auto', '1fr'], 920, 40, [110]).spans).toEqual([
      { start: 0, size: 110 },
      { start: 150, size: 770 },
    ]);
    expect(spans(['auto', '1fr'], 920, 40).spans[0]?.size).toBeCloseTo(880 * AUTO_FALLBACK, 6);
    expect(spans(['auto', '1fr'], 920, 40, [800]).spans[0]?.size).toBeCloseTo(880 * AUTO_MOST, 6);
  });

  it('turns a "%" below 10 into a fault', () => {
    expect(spans(['9%', '1fr'], 1000, 0).faults).toEqual([`${where}: a "%" track must be at least 10%; "9%" is less.`]);
  });

  it('turns "%" that add up past 100 into a fault', () => {
    expect(spans(['50%', '60%'], 1000, 0).faults).toEqual([`${where}: the "%" tracks add up to 110%; at most 100%.`]);
    expect(spans(['60%', '60%', '1fr'], 1000, 0).faults).toEqual([`${where}: the "%" tracks add up to 120%; at most 100%.`]);
  });

  it('turns fixed tracks longer than the room into a fault, leaving fr at 0', () => {
    const result = spans(['auto', '60%', '1fr'], 1000, 0, [480]);
    expect(result.faults).toEqual([`${where}: the tracks need more room than the area has; use fewer or smaller "%" tracks.`]);
    expect(result.spans[2]?.size).toBe(0);
  });

  it('turns gaps longer than the length into a fault', () => {
    expect(spans(['1fr', '1fr', '1fr'], 280, 400).faults).toEqual(['Snapshot "p2": areas: the gaps between the tracks (800) are longer than the area (280); use a smaller "gap" or "margin".']);
    expect(spans(['1fr', '1fr', '1fr'], 80, 40).faults).toEqual([]);
  });

  it('gives a single track no gaps, so no gap fault', () => {
    expect(spans(['1fr'], 10, 400).faults).toEqual([]);
  });

  it('turns a 0fr track into a fault', () => {
    expect(spans(['0fr', '1fr'], 1000, 0).faults).toEqual([`${where}: a "fr" track must be above 0; "0fr" is not.`]);
  });

  it('leaves room no track takes empty at the end', () => {
    expect(spans(['20%', '30%'], 1040, 40).spans).toEqual([
      { start: 0, size: 200 },
      { start: 240, size: 300 },
    ]);
  });
});

describe('tracksNeed', () => {
  it('gives fr tracks the largest need per share times all shares, plus the gaps', () => {
    expect(tracksNeed(['1fr', '1fr'], [150, 250], 20)).toBe(520);
    expect(tracksNeed(['1fr', '2fr'], [100, 100], 0)).toBe(300);
  });

  it('adds auto tracks and divides a % need by its share', () => {
    expect(tracksNeed(['auto', '1fr'], [110, 200], 40)).toBe(350);
    expect(tracksNeed(['25%', '1fr'], [100, 100], 0)).toBe(400);
    expect(tracksNeed(['50%', '1fr'], [10, 100], 0)).toBe(200);
  });

  it('says nothing when no track needs anything, and counts a silent track as 0', () => {
    expect(tracksNeed(['1fr', '1fr'], [undefined, undefined], 40)).toBeUndefined();
    expect(tracksNeed(['1fr', '1fr'], [undefined, 60], 40)).toBe(160);
  });
});
