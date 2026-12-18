import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  childLayout,
  compileScript,
  compositeLayout,
  measureStat,
  naturalSize,
  resolveWorldStates,
  statFit,
  withChildren,
  type Element,
  type ElementState,
  type Project,
  type StatContent,
} from '@visual-flow/story-core';

/** Folders under `apps/story` whose stored projects are read (recursively). */
const PROJECT_DIRS = ['frame-areas', 'use-cases/v2', 'gallery', 'src/components/box-demos'] as const;
const SCRIPT_DIR = 'scripts';
const PROJECT_SUFFIX = '.project.json';
const SCRIPT_SUFFIX = '.script.json';
const DIGEST_LENGTH = 16;

type Run = () => unknown;

/** The result of one call, or its error message: a throw is a result too. */
function attempt(run: Run): unknown {
  try {
    return run();
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
}

function digest(results: unknown): string {
  return createHash('sha256').update(JSON.stringify(results)).digest('hex').slice(0, DIGEST_LENGTH);
}

/** Paths from `storyDir`, with forward slashes, of the files under `dir` whose names end in `suffix`. */
async function filesIn(storyDir: string, dir: string, suffix: string, recursive: boolean): Promise<string[]> {
  const names = await readdir(path.join(storyDir, dir), { recursive });
  return names.filter((name) => name.endsWith(suffix)).map((name) => `${dir}/${name.split(path.sep).join('/')}`);
}

async function readJson(storyDir: string, file: string): Promise<unknown> {
  return JSON.parse(await readFile(path.join(storyDir, file), 'utf8'));
}

function boxStat(element: Element): StatContent | undefined {
  const { content } = element;
  return content.kind === 'stat' && content.sizedBy === 'box' ? content : undefined;
}

/** One result list per function, for one stored project, all on the estimate. */
function projectResults(project: Project): Record<string, unknown[]> {
  const { elements, snapshots } = project.story;
  const parents = elements.filter((element) => elements.some((other) => other.parentId === element.id));
  const stats = elements.flatMap((element) => {
    const content = boxStat(element);
    return content ? [{ id: element.id, content }] : [];
  });
  const keys = snapshots.filter((snapshot) => (snapshot.kind ?? 'key') === 'key');
  const tops = (states: Record<string, ElementState>): Record<string, ElementState> =>
    Object.fromEntries(Object.entries(states).filter(([id]) => elements.find((element) => element.id === id)?.parentId == null));
  return {
    naturalSize: elements.map((element) => [element.id, attempt(() => naturalSize(element, elements))]),
    compositeLayout: parents.map((parent) => [parent.id, attempt(() => compositeLayout(parent, elements))]),
    childLayout: parents.map((parent) => [parent.id, attempt(() => childLayout(parent, elements))]),
    withChildren: snapshots.map((snapshot) => [snapshot.id, attempt(() => withChildren(elements, tops(snapshot.states)))]),
    measureStat: stats.map(({ id, content }) => [id, attempt(() => measureStat(content))]),
    statFit: keys.flatMap((snapshot) => {
      const world = attempt(() => resolveWorldStates(elements, snapshot.states)) as Record<string, ElementState | undefined>;
      return stats.map(({ id, content }) => {
        const box = world[id];
        return [snapshot.id, id, box ? attempt(() => statFit(content, box.width, box.height)) : null];
      });
    }),
  };
}

/**
 * The digests of the estimate over every stored project and script of `storyDir` (`apps/story`):
 * one line `<path> <function> <digest>` per file and function, sorted, each ending in a newline.
 */
export async function estimateDigests(storyDir: string): Promise<string> {
  const lines: string[] = [];
  for (const dir of PROJECT_DIRS) {
    for (const file of await filesIn(storyDir, dir, PROJECT_SUFFIX, true)) {
      const project = (await readJson(storyDir, file)) as Project;
      for (const [name, results] of Object.entries(projectResults(project))) lines.push(`${file} ${name} ${digest(results)}`);
    }
  }
  for (const file of await filesIn(storyDir, SCRIPT_DIR, SCRIPT_SUFFIX, false)) {
    const script = await readJson(storyDir, file);
    lines.push(`${file} compileScript ${digest(attempt(() => compileScript(script)))}`);
  }
  return `${[...lines].sort().join('\n')}\n`;
}
