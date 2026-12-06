import {
  chaptersRailStory,
  chaptersStory,
  shrinkRailNextStory,
  shrinkRailStory,
  shrinkRailSwapNextStory,
  shrinkRailSwapStory,
  type Project,
} from '@visual-flow/story-core';

export const STORY_DEMOS = [
  { id: 'shrink-rail', label: 'Topics', project: shrinkRailStory() },
  { id: 'shrink-rail-next', label: 'Topic details', project: shrinkRailNextStory() },
  { id: 'shrink-rail-swap', label: 'Topics', project: shrinkRailSwapStory() },
  { id: 'shrink-rail-swap-next', label: 'Topic details', project: shrinkRailSwapNextStory() },
  { id: 'chapters', label: 'Chapters', project: chaptersStory() },
  { id: 'chapters-rail', label: 'Launch review', project: chaptersRailStory() },
] as const;

export type StoryDemoId = (typeof STORY_DEMOS)[number]['id'];

export interface StoryGroup {
  id: string;
  label: string;
  storyIds: readonly StoryDemoId[];
}

/** Stories that play as one sequence. The order inside a group is the playback order. */
export const STORY_GROUPS: readonly StoryGroup[] = [
  { id: 'shrink-rail', label: 'Shrink rail', storyIds: ['shrink-rail', 'shrink-rail-next'] },
  { id: 'shrink-rail-swap', label: 'Shrink rail swap', storyIds: ['shrink-rail-swap', 'shrink-rail-swap-next'] },
];

export function storyGroup(storyId: StoryDemoId): StoryGroup | undefined {
  return STORY_GROUPS.find((group) => group.storyIds.includes(storyId));
}

/** Every demo, group by group, then any story that is not in a group. */
export function allStoryIds(): StoryDemoId[] {
  const grouped = STORY_GROUPS.flatMap((group) => [...group.storyIds]);
  const rest = STORY_DEMOS.map((demo) => demo.id).filter((id) => !grouped.includes(id));
  return [...grouped, ...rest];
}

export function storyDemo(id: StoryDemoId): { id: StoryDemoId; label: string; project: Project } {
  const demo = STORY_DEMOS.find((item) => item.id === id);
  if (!demo) throw new Error(`Unknown story demo "${id}"`);
  return demo;
}
