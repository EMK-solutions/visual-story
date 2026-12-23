import { sameStaging, type Staging } from '@visual-flow/story-core';
import { speakerWords } from '@/lib/layout-words';
import { stagingOfScene, type StoryFormat, type StoryShape } from '@/lib/story-format';
import { layoutIdOf, layoutOptions, type LayoutId } from './layout-options';
import type { LayoutCard } from './LayoutOptions';

/** The layout of one scene against the usual one of the story. Pure. */

export type SceneLayoutId = 'story' | LayoutId;

export interface SceneLayoutView {
  shape: StoryShape;
  /** What the scene has now, fitted to the shape. */
  staging: Staging;
  /** 'speaker left' */
  words: string;
  /** It has no choice of its own. One that is the same as the usual layout is still its own: it stays when the usual one changes. */
  isAsStory: boolean;
  /** It is the usual layout, chosen for the scene or not. */
  isUsual: boolean;
}

export function sceneLayoutView(scene: { staging?: Staging }, format: StoryFormat): SceneLayoutView {
  const staging = stagingOfScene(scene, format);
  return { shape: format.shape, staging, words: speakerWords(staging), isAsStory: scene.staging === undefined, isUsual: sameStaging(staging, stagingOfScene({}, format)) };
}

/** The cards of a scene: as the story first, then every layout that is another one or the scene's own choice, *Speaker only* last. */
export function sceneLayoutCards(scene: { staging?: Staging }, format: StoryFormat): LayoutCard<SceneLayoutId>[] {
  const usual = stagingOfScene({}, format);
  const { staging: current, isAsStory } = sceneLayoutView(scene, format);
  const isOffered = (staging: Staging): boolean => !sameStaging(staging, usual) || (!isAsStory && sameStaging(staging, current));
  const others = layoutOptions(format.shape, current, { hasSpeakerOnly: true, shareOf: usual }).filter(({ staging }) => isOffered(staging));
  return [{ id: 'story', title: 'As the story', note: `(${speakerWords(usual)})`, staging: usual }, ...others];
}

export const chosenLayoutCard = ({ isAsStory, staging }: SceneLayoutView): SceneLayoutId => (isAsStory ? 'story' : layoutIdOf(staging));
