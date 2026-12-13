/** The generated files: JSON with one region per line, so they stay readable in an editor. */
import type { MapIndex } from '@visual-flow/story-core';
import type { MapOutlines } from '../../src/types';

const field = (key: string, value: unknown): string => `  ${JSON.stringify(key)}: ${JSON.stringify(value)}`;
const file = (fields: readonly string[]): string => `{\n${fields.join(',\n')}\n}\n`;

export function formatIndex({ regions, ...head }: MapIndex): string {
  const lines = regions.map((region) => `    ${JSON.stringify(region)}`);
  return file([...Object.entries(head).map(([key, value]) => field(key, value)), `  "regions": [\n${lines.join(',\n')}\n  ]`]);
}

export function formatOutlines({ id, detail, hash, regions, land }: MapOutlines): string {
  const lines = Object.entries(regions).map(([code, path]) => `  ${field(code, path)}`);
  return file([field('id', id), field('detail', detail), field('hash', hash), `  "regions": {\n${lines.join(',\n')}\n  }`, field('land', land)]);
}
