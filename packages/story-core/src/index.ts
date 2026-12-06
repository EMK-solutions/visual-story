export {
  SCHEMA_VERSION,
  DEMO_FRAME,
} from './types';
export type {
  Beat,
  Element,
  ElementFrameState,
  ElementState,
  Frame,
  FrameState,
  HoldSegment,
  Project,
  RestingTransform,
  Scene,
  Snapshot,
  SlotContent,
  Speech,
  SpeechSegment,
  MenuChoice,
  Story,
  StoryMenu,
  Timeline,
  TimelineSegment,
  Transition,
  TransitionEase,
  TransitionPath,
  TransitionSegment,
} from './types';

export { STORY_PRESETS, presetById } from './catalog';
export { cssTransform, easeProgress, interpolateElementState, transformFromRestingBox } from './interpolate';
export type { MotionSample } from './interpolate';
export {
  applyLine,
  contentIcon,
  contentTitle,
  elementsInSlotOrder,
  requireFills,
} from './preset';
export type { PresetLine, PresetSlot, StoryPreset } from './preset';
export { loadProject } from './load';
export { assertFrameParents, subframesOf } from './frames';
export { frameAt, heldSnapshotId, holdStart, projectDuration, resolveTimeline, speechAt, stateAt } from './timeline';
export { choiceForTrigger, menuOpacity } from './menu';
export type { FrameAt } from './timeline';

export { fourCardsPreset, fourCardsStory, FOUR_CARDS_DURATION_SECONDS, FOUR_CARDS_SNAPSHOTS } from './fixtures/four-cards';
export { twoScenePreset, twoSceneStory, TWO_SCENE_DURATION_SECONDS, TWO_SCENE_SNAPSHOTS, TWO_SCENE_SPEECH } from './fixtures/two-scenes';
export {
  gatherPreset,
  gatherStory,
  GATHER_SNAPSHOTS,
  shrinkRailPreset,
  shrinkRailStory,
  SHRINK_RAIL_SNAPSHOTS,
  slideOnPreset,
  slideOnStory,
  SLIDE_ON_SNAPSHOTS,
} from './fixtures/travel';
export {
  CHAPTER_CONTENT,
  CHAPTER_SNAPSHOTS,
  CHAPTERS_DURATION_SECONDS,
  chapterPieceId,
  chaptersPreset,
  chaptersStory,
} from './fixtures/chapters';
export { POINT_SNAPSHOTS, pointsPreset, pointsStory } from './fixtures/points';
export { OVERVIEW_SNAPSHOT_ID } from './fixtures/layout';
