import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { parseProject, type Project } from '@visual-flow/story-core';

/** The mixed-mode v2 of the player's use cases: `use-cases/v2/<demo id>.project.json`. */

const SUFFIX = '.project.json';
const ID = /^[a-z0-9-]+$/;

export const v2Dir = (root = process.cwd()): string => path.join(root, 'use-cases', 'v2');

/** The demo ids that have a v2, sorted. */
export async function v2Ids(dir = v2Dir()): Promise<string[]> {
  try {
    return (await readdir(dir)).filter((name) => name.endsWith(SUFFIX)).map((name) => name.slice(0, -SUFFIX.length)).sort();
  } catch {
    return [];
  }
}

/** A v2 project, or null when there is none or the id is not a plain name. */
export async function readV2(id: string, dir = v2Dir()): Promise<Project | null> {
  if (!ID.test(id)) return null;
  try {
    return parseProject(JSON.parse(await readFile(path.join(dir, `${id}${SUFFIX}`), 'utf8')));
  } catch {
    return null;
  }
}

/** The model's answer a v2 was made from (`<demo id>.answer.json`), or null when there is none. */
export async function readV2Answer(id: string, dir = v2Dir()): Promise<unknown> {
  if (!ID.test(id)) return null;
  try {
    const saved: unknown = JSON.parse(await readFile(path.join(dir, `${id}.answer.json`), 'utf8'));
    return typeof saved === 'object' && saved !== null && 'answer' in saved ? saved.answer : null;
  } catch {
    return null;
  }
}
