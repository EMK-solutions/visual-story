import {
  beyondSlidesStory,
  branchStory,
  chaptersRailStory,
  chaptersStory,
  columnZoomStory,
  drawLinkStory,
  flowLinkStory,
  followRouteStory,
  fourCardsStory,
  gatherStory,
  goldWarehouseStory,
  lanesStory,
  panStripStory,
  pointsStory,
  quarterlyReviewStory,
  rowGrowthStory,
  shrinkRailNextStory,
  shrinkRailStory,
  shrinkRailSwapNextStory,
  shrinkRailSwapStory,
  slideOnStory,
  twoSceneStory,
  useCaseStory,
  verbsDemoStory,
  cameraMovesStory,
  zoomViewStory,
  type Project,
  type UseCaseDemoId,
} from '@visual-flow/story-core';
import { voiceDemo } from './voice-demos';
import { boxDemoStory, type BoxDemoFixtureId } from './box-demos';
import { VERB_DEMOS, verbDemoStory, type VerbDemoFixtureId } from './verb-demos';
import { MAP_DEMOS, mapDemoStory, type MapDemoFixtureId } from './map-demos';
import { FRAME_AREA_IDS, FRAME_AREA_STORIES, frameAreaStory, type FrameAreaId } from './frame-area-demos';
import { SPEAKER_IDS, SPEAKER_STORIES, speakerStory, type SpeakerId } from './speaker-demos';

/** The demo stories of the Player panel, by id. No React: scripts read them too. */
export type FixtureId =
  | 'beyond-slides'
  | 'gold-warehouse'
  | 'pan-strip'
  | 'zoom-view'
  | 'follow-route'
  | 'draw-link'
  | 'flow-link'
  | 'branch'
  | 'lanes'
  | 'four-cards'
  | 'slide-on'
  | 'shrink-rail'
  | 'shrink-rail-next'
  | 'shrink-rail-swap'
  | 'shrink-rail-swap-next'
  | 'chapters'
  | 'chapters-rail'
  | 'points'
  | 'gather'
  | 'two-scenes'
  | 'row-growth'
  | 'column-zoom'
  | 'quarterly-review'
  | 'verbs-demo'
  | 'camera-moves'
  | 'uc-voice-001'
  | 'uc-voice-002'
  | 'uc-voice-003'
  | 'uc-voice-005'
  | 'uc-voice-006'
  | 'uc-voice-007'
  | BoxDemoFixtureId
  | VerbDemoFixtureId
  | MapDemoFixtureId
  | FrameAreaId
  | SpeakerId
  | UseCaseDemoId;

/** A story is built when it is opened, so the panel stays quick with many of them. */
export const DEMO_STORIES: Record<FixtureId, { label: string; build: () => Project }> = {
  'beyond-slides': { label: 'Beyond slides', build: beyondSlidesStory },
  'gold-warehouse': { label: 'Warehouse (gold, hand-made)', build: goldWarehouseStory },
  'quarterly-review': { label: 'Quarterly review (script)', build: quarterlyReviewStory },
  'verbs-demo': { label: 'Motion verbs in one story', build: verbsDemoStory },
  'camera-moves': { label: 'Camera moves', build: cameraMovesStory },
  'pan-strip': { label: 'Pan the strip', build: panStripStory },
  'zoom-view': { label: 'Zoom the view', build: zoomViewStory },
  'follow-route': { label: 'Follow the route', build: followRouteStory },
  'draw-link': { label: 'Draw the link', build: drawLinkStory },
  'flow-link': { label: 'Flow', build: flowLinkStory },
  branch: { label: 'Branch', build: branchStory },
  lanes: { label: 'Lanes', build: lanesStory },
  'four-cards': { label: 'Four cards', build: fourCardsStory },
  'slide-on': { label: 'Slide on', build: slideOnStory },
  'shrink-rail': { label: 'Topics', build: shrinkRailStory },
  'shrink-rail-next': { label: 'Topic details', build: shrinkRailNextStory },
  'shrink-rail-swap': { label: 'Topics (swap)', build: shrinkRailSwapStory },
  'shrink-rail-swap-next': { label: 'Topic details (swap)', build: shrinkRailSwapNextStory },
  chapters: { label: 'Chapters', build: chaptersStory },
  'chapters-rail': { label: 'Launch review', build: chaptersRailStory },
  points: { label: 'Points', build: pointsStory },
  gather: { label: 'Gather', build: gatherStory },
  'two-scenes': { label: 'Two scenes', build: twoSceneStory },
  'row-growth': { label: 'Row growth', build: rowGrowthStory },
  'column-zoom': { label: 'Column zoom', build: columnZoomStory },
  'c01-media-library': { label: 'AI Media Library', build: () => useCaseStory('c01-media-library') },
  'c02-departments-org': { label: 'Departments and org chart', build: () => useCaseStory('c02-departments-org') },
  'kl2-06-columns-now-next-later': { label: 'Now, next, later', build: () => useCaseStory('kl2-06-columns-now-next-later') },
  'kl2-13-grid-quadrants': { label: 'Four-corner assessment', build: () => useCaseStory('kl2-13-grid-quadrants') },
  'kl2-17-leftovers-logo-corner': { label: 'Logo in the corner', build: () => useCaseStory('kl2-17-leftovers-logo-corner') },
  'kl3-04-zoom-sidebar-biology': { label: 'Zoom into Genetics', build: () => useCaseStory('kl3-04-zoom-sidebar-biology') },
  'kl3-10-back-saas-whole': { label: 'Platform and back', build: () => useCaseStory('kl3-10-back-saas-whole') },
  'kl3-06-move-on-keep-goal': { label: 'Goal stays visible', build: () => useCaseStory('kl3-06-move-on-keep-goal') },
  'c05-quarterly-kpis': { label: 'Quarterly results', build: () => useCaseStory('c05-quarterly-kpis') },
  'kl4-05-workstream-status-risk': { label: 'Migration status', build: () => useCaseStory('kl4-05-workstream-status-risk') },
  'kl4-11-keep-pro-bright': { label: 'Keep Pro bright', build: () => useCaseStory('kl4-11-keep-pro-bright') },
  'c03-onboarding-steps': { label: 'Onboarding steps', build: () => useCaseStory('c03-onboarding-steps') },
  'kl5-02-timeline-history': { label: 'Food bank history', build: () => useCaseStory('kl5-02-timeline-history') },
  'kl5-16-cycle-feedback': { label: 'Feedback loop', build: () => useCaseStory('kl5-16-cycle-feedback') },
  'kl5-04-tree-org-chart': { label: 'Org chart', build: () => useCaseStory('kl5-04-tree-org-chart') },
  'kl5-08-compare-old-new': { label: 'Old way and new way', build: () => useCaseStory('kl5-08-compare-old-new') },
  'kl5-10-sides-pricing-engine': { label: 'Pricing engine', build: () => useCaseStory('kl5-10-sides-pricing-engine') },
  'kl5-14-bullets-agenda': { label: 'Agenda with sub-points', build: () => useCaseStory('kl5-14-bullets-agenda') },
  'uc-voice-001': { label: 'Follow the voice', build: () => voiceDemo('voice-clean-read') },
  'uc-voice-002': { label: 'Follow the voice, with pauses', build: () => voiceDemo('voice-pauses') },
  'uc-voice-003': { label: 'Items follow their words', build: () => voiceDemo('voice-quick-list') },
  'uc-voice-005': { label: 'Picture stays, speech goes on', build: () => voiceDemo('voice-still-picture', 'uc-voice-005') },
  'uc-voice-006': { label: 'Grows in steps', build: () => voiceDemo('voice-still-picture', 'uc-voice-006') },
  'uc-voice-007': { label: 'Sentence across scenes', build: () => voiceDemo('voice-across-scenes') },
  'boxes-fill': { label: 'Fill a container one by one', build: () => boxDemoStory('boxes-fill') },
  'boxes-fill-bare': { label: 'Fill without placeholders', build: () => boxDemoStory('boxes-fill-bare') },
  'boxes-grow': { label: 'A container that grows as it fills', build: () => boxDemoStory('boxes-grow') },
  'boxes-open': { label: 'One box opens, the others make room', build: () => boxDemoStory('boxes-open') },
  'boxes-kanban': { label: 'Items move between containers', build: () => boxDemoStory('boxes-kanban') },
  'boxes-share': { label: 'A share that fills (7 of 10)', build: () => boxDemoStory('boxes-share') },
  ...(Object.fromEntries(
    Object.entries(VERB_DEMOS).map(([id, { label }]) => [id, { label, build: () => verbDemoStory(id as VerbDemoFixtureId) }]),
  ) as Record<VerbDemoFixtureId, { label: string; build: () => Project }>),
  ...(Object.fromEntries(
    Object.entries(MAP_DEMOS).map(([id, { label }]) => [id, { label, build: () => mapDemoStory(id as MapDemoFixtureId) }]),
  ) as Record<MapDemoFixtureId, { label: string; build: () => Project }>),
  ...(Object.fromEntries(
    FRAME_AREA_IDS.map((id) => [id, { label: `${FRAME_AREA_STORIES[id].label}, v3 by hand`, build: () => frameAreaStory(id) }]),
  ) as Record<FrameAreaId, { label: string; build: () => Project }>),
  ...(Object.fromEntries(
    SPEAKER_IDS.map((id) => [id, { label: SPEAKER_STORIES[id].label, build: () => speakerStory(id) }]),
  ) as Record<SpeakerId, { label: string; build: () => Project }>),
};
