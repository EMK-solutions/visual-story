/** Invented sound for the tests: a mono 16-bit WAV of a chosen rate, and an answer of the service that holds it. */
export function wavOf(samples: Int16Array, rate: number): Uint8Array {
  const out = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(out.buffer);
  const text = (offset: number, value: string): void => [...value].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((value, i) => view.setInt16(44 + i * 2, value, true));
  return out;
}

export function tone24k(seconds: number): Int16Array {
  return Int16Array.from({ length: Math.round(seconds * 24_000) }, (_, i) => Math.round(8000 * Math.sin(i / 7)));
}

export function base64Of(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64');
}

export function speechReply(data: string): Record<string, unknown> {
  return {
    id: 'interaction-invented',
    status: 'completed',
    steps: [
      { type: 'user_input', content: [{ type: 'text', text: 'invented' }] },
      { type: 'thought' },
      { type: 'model_output', content: [{ type: 'text', text: 'note' }, { type: 'audio', mime_type: 'audio/wav', data }] },
    ],
  };
}
