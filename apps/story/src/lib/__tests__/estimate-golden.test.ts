import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { estimateDigests } from './estimate-golden';

const STORY_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const STORED_PROJECTS = 132;
const STORED_SCRIPTS = 57;
const TIMEOUT_MS = 120_000;

function countOf(text: string, name: string): number {
  return text.split('\n').filter((line) => line.split(' ')[1] === name).length;
}

describe('estimate golden numbers', () => {
  it(
    'keeps the estimate of every stored project and script unchanged',
    async () => {
      const text = await estimateDigests(STORY_DIR);
      expect(countOf(text, 'naturalSize')).toBeGreaterThanOrEqual(STORED_PROJECTS);
      expect(countOf(text, 'compileScript')).toBeGreaterThanOrEqual(STORED_SCRIPTS);
      await expect(text).toMatchFileSnapshot('./__snapshots__/estimate-golden.txt');
    },
    TIMEOUT_MS,
  );
});
