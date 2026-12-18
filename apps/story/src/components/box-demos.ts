import { parseProject, type Project } from '@visual-flow/story-core';
import fill from './box-demos/boxes-fill.project.json';
import fillBare from './box-demos/boxes-fill-bare.project.json';
import grow from './box-demos/boxes-grow.project.json';
import kanban from './box-demos/boxes-kanban.project.json';
import open from './box-demos/boxes-open.project.json';
import share from './box-demos/boxes-share.project.json';

/** The box demos, *Patterns / Containers*: projects assembled by `scripts/box-demos.ts` from `lib/server/box-demos.ts`. */
export const BOX_DEMO_PROJECTS = {
  'boxes-fill': fill,
  'boxes-fill-bare': fillBare,
  'boxes-grow': grow,
  'boxes-open': open,
  'boxes-kanban': kanban,
  'boxes-share': share,
} as const;

export type BoxDemoFixtureId = keyof typeof BOX_DEMO_PROJECTS;

export function boxDemoStory(id: BoxDemoFixtureId): Project {
  return parseProject(BOX_DEMO_PROJECTS[id]);
}
