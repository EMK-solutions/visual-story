/** 24 kHz to 16 kHz: a low-pass at 7,600 Hz (windowed sinc), read every 1.5 samples. Pure. */
const SOURCE_RATE = 24_000;
const CUTOFF_HZ = 7_600;
const SIDE = 32;
const WINDOW_HALF_WIDTH = SIDE + 1;
const STEP_NUMERATOR = 3;
const STEP_DENOMINATOR = 2;
const PCM_SCALE = 32_768;

function sinc(x: number): number {
  return x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
}

/** Weights for the 65 samples around a position; `shift` is 0 on a sample, 0.5 between two. Scaled to the sum 1. */
function weights(shift: number): Float64Array {
  const cutoff = CUTOFF_HZ / SOURCE_RATE;
  const result = new Float64Array(2 * SIDE + 1);
  let sum = 0;
  for (let i = 0; i < result.length; i += 1) {
    const distance = i - SIDE - shift;
    const hann = 0.5 * (1 + Math.cos((Math.PI * distance) / WINDOW_HALF_WIDTH));
    const value = 2 * cutoff * sinc(2 * cutoff * distance) * hann;
    result[i] = value;
    sum += value;
  }
  return result.map((value) => value / sum);
}

const WHOLE = weights(0);
const HALF = weights(0.5);

/** Samples outside the sound count as 0. */
export function from24kTo16k(samples: Int16Array): Float32Array {
  const count = Math.floor((samples.length * STEP_DENOMINATOR) / STEP_NUMERATOR);
  const out = new Float32Array(count);
  const last = samples.length - 1;
  for (let k = 0; k < count; k += 1) {
    const isWhole = k % STEP_DENOMINATOR === 0;
    const centre = Math.floor((k * STEP_NUMERATOR) / STEP_DENOMINATOR);
    const kernel = isWhole ? WHOLE : HALF;
    // A whole position is `centre`; a half position is `centre + 0.5`. Both take the 65 samples from `centre - 32`.
    const first = centre - SIDE;
    let sum = 0;
    for (let i = 0; i < kernel.length; i += 1) {
      const index = first + i;
      if (index >= 0 && index <= last) sum += (kernel[i] ?? 0) * (samples[index] ?? 0);
    }
    out[k] = sum / PCM_SCALE;
  }
  return out;
}
