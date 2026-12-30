import type { FontId, Staging } from '@visual-flow/story-core';
import { studioUrl, type StudioStep } from '@/components/create/studio-steps';
import type { PacePresetId, StoryGoal, StylePresetId } from '@/lib/guide-presets';
import { withRoomOf, type StoryShape } from '@/lib/story-format';
import type { EditionView } from '@/lib/server/storyboards';
import type { PresetChoice, StoryboardDoc, StoryboardScene, ThemeChoice } from '@/lib/storyboard-doc';
import { sceneProblems, sceneStats } from '@/lib/storyboard-scenes';

/** The short forms that tools answer with. */

export interface BriefAnswer {
  name: string;
  goal: StoryGoal;
  style: PresetChoice<StylePresetId>;
  pace: PresetChoice<PacePresetId>;
  colours: ThemeChoice;
  font: FontId;
  format: { shape: StoryShape; layout: Staging };
}

/** A scene without its texts. */
export interface SceneLine {
  id: string;
  position: number;
  title: string;
  words: number;
  /** Estimated speaking time, whole seconds. */
  seconds: number;
  /** Only when the scene has a layout of its own; never with a share. */
  layout?: Staging;
  /** Why no pictures could be made from its words; left out when there is nothing. */
  warnings?: string[];
}

export function briefAnswer({ name, settings }: Pick<StoryboardDoc, 'name' | 'settings'>): BriefAnswer {
  const { goal, style, pace, themeId, font, format } = settings;
  return { name, goal, style, pace, colours: themeId, font, format: { shape: format.shape, layout: format.staging } };
}

export function sceneLine(scene: StoryboardScene, index: number): SceneLine {
  const { words, seconds } = sceneStats(scene);
  const warnings = sceneProblems(scene, index);
  return {
    id: scene.id,
    position: index + 1,
    title: scene.title,
    words,
    seconds: Math.round(seconds),
    // The room for the animation is the story's: a share stored on a scene counts for nothing.
    ...(scene.staging === undefined ? {} : { layout: withRoomOf(scene.staging, { kind: 'content' }) }),
    ...(warnings.length === 0 ? {} : { warnings }),
  };
}

/** The variant a link names: the one the call named, else the one worked on when the storyboard has several, so that the link never opens another. */
export const linkEdition = ({ editions, editionId }: Pick<EditionView, 'editions' | 'editionId'>, named?: string): string | undefined =>
  named ?? (editions.length > 1 ? editionId : undefined);

/** The studio page of a storyboard. `editionId`: only when the call named one, or as `linkEdition` says. */
export const studioLink = (origin: string, storyboardId: string, step: StudioStep, editionId?: string): string =>
  `${origin}${studioUrl(storyboardId, step, editionId ?? null)}`;
