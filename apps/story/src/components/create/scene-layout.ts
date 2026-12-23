import { sameStaging, type Staging } from '@visual-flow/story-core';
import { layoutWords, speakerWords } from '@/lib/layout-words';
import { stagingOfScene, type StoryFormat, type StoryShape } from '@/lib/story-format';
import { layoutIdOf, layoutOptions, shareChoices, type LayoutId } from './layout-options';
import type { LayoutCard } from './LayoutOptions';

/** The layout of one scene against the usual one of the story. Pure. */

export type SceneLayoutId = 'story' | LayoutId;

export interface SceneLayoutView {
  shape: StoryShape;
  /** What the scene has now, fitted to the shape. */
  staging: Staging;
  /** 'speaker left' */
  words: string;
  /** It has no choice of its own, or one that is the same as the usual layout. */
  isAsStory: boolean;
}

export function sceneLayoutView(scene: { staging?: Staging }, format: StoryFormat): SceneLayoutView {
  const [staging, usual] = [stagingOfScene(scene, format), stagingOfScene({}, format)];
  return { shape: format.shape, staging, words: wordsBeside(staging, usual), isAsStory: sameStaging(staging, usual) };
}

/** The animation's part in percent; undefined for a layout without a choice of it. */
const roomOf = (staging: Staging): number | undefined => shareChoices(staging).find((choice) => sameStaging(choice.staging, staging))?.share;

/** A layout chosen before the story's room for the animation changed keeps its own: then the words say it. */
function wordsBeside(staging: Staging, usual: Staging): string {
  if (staging.kind !== usual.kind || roomOf(staging) === roomOf(usual)) return speakerWords(staging);
  const words = layoutWords(staging);
  return words.charAt(0).toLowerCase() + words.slice(1);
}

/** The cards of a scene: as the story first, then every layout that is another one, *Speaker only* last. */
export function sceneLayoutCards(scene: { staging?: Staging }, format: StoryFormat): LayoutCard<SceneLayoutId>[] {
  const usual = stagingOfScene({}, format);
  const others = layoutOptions(format.shape, stagingOfScene(scene, format), { hasSpeakerOnly: true, shareOf: usual }).filter(({ staging }) => !sameStaging(staging, usual));
  return [{ id: 'story', title: 'As the story', note: `(${speakerWords(usual)})`, staging: usual }, ...others];
}

export const chosenLayoutCard = ({ isAsStory, staging }: SceneLayoutView): SceneLayoutId => (isAsStory ? 'story' : layoutIdOf(staging));
