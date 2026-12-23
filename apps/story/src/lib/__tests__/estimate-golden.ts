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
import { attempt, digest, goldenText, storedProjects, storedScripts } from './golden-files';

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
  for await (const { file, value } of storedProjects(storyDir)) {
    for (const [name, results] of Object.entries(projectResults(value))) lines.push(`${file} ${name} ${digest(results)}`);
  }
  for await (const { file, value } of storedScripts(storyDir)) lines.push(`${file} compileScript ${digest(attempt(() => compileScript(value)))}`);
  return goldenText(lines);
}
