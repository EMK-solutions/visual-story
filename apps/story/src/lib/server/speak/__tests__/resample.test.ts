import { describe, expect, it } from 'vitest';
import { from24kTo16k } from '../resample';

const SOURCE_RATE = 24_000;
const TARGET_RATE = 16_000;
const EDGE = 100;

function tone(hertz: number, seconds: number, amplitude = 16_000): Int16Array {
  return Int16Array.from({ length: Math.round(seconds * SOURCE_RATE) }, (_, i) => Math.round(amplitude * Math.sin((2 * Math.PI * hertz * i) / SOURCE_RATE)));
}

function rms(samples: Float32Array, from: number, to: number): number {
  let sum = 0;
  for (let i = from; i < to; i += 1) sum += (samples[i] ?? 0) ** 2;
  return Math.sqrt(sum / (to - from));
}

describe('from24kTo16k', () => {
  it('gives two thirds of the samples, rounded down', () => {
    expect(from24kTo16k(new Int16Array(24_000)).length).toBe(16_000);
    expect(from24kTo16k(new Int16Array(10)).length).toBe(6);
    expect(from24kTo16k(new Int16Array(1)).length).toBe(0);
  });

  it('keeps silence silent', () => {
    expect(from24kTo16k(new Int16Array(3000)).every((value) => value === 0)).toBe(true);
  });

  it('gives nothing for no samples', () => {
    expect(from24kTo16k(new Int16Array(0)).length).toBe(0);
  });

  it('keeps a 1 kHz tone in size and place in time', () => {
    const out = from24kTo16k(tone(1000, 0.5));
    let largest = 0;
    for (let k = EDGE; k < out.length - EDGE; k += 1) {
      const ideal = (16_000 / 32_768) * Math.sin((2 * Math.PI * 1000 * k) / TARGET_RATE);
      largest = Math.max(largest, Math.abs((out[k] ?? 0) - ideal));
    }
    expect(largest).toBeLessThan(0.001);
  });

  it('lowers a 10 kHz tone by at least 60 dB, so it does not come back as 6 kHz', () => {
    const reference = from24kTo16k(tone(1000, 0.5));
    const high = from24kTo16k(tone(10_000, 0.5));
    const last = high.length - EDGE;
    const drop = 20 * Math.log10(rms(reference, EDGE, last) / rms(high, EDGE, last));
    expect(drop).toBeGreaterThanOrEqual(60);
  });
});
