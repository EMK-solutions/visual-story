import { applyLine, contentTitle, elementsInSlotOrder, requireFills, type StoryPreset } from '../preset';
import { DEMO_FRAME, SCHEMA_VERSION, type Project, type SlotContent } from '../types';
import {
  CARD_IDS,
  focusStates,
  FOUR_CARD_CONTENT,
  hiddenState,
  HIDDEN_HOLD_SECONDS,
  HIDDEN_SNAPSHOT_ID,
  OVERVIEW_SNAPSHOT_ID,
  overviewState,
  SPEECH_HOLD_SECONDS,
  statesFor,
  TRANSITION_SECONDS,
} from './layout';

type FourCardSlot = (typeof CARD_IDS)[number];
type TwoSceneLine = 'overview' | 'join' | 'focus' | 'return';

const TWO_SCENE_SLOTS = [
  { id: 'card-1' as const, role: 'Stays in the row' },
  { id: 'card-2' as const, role: 'Zooms across the scene boundary' },
  { id: 'card-3' as const, role: 'Stays in the row' },
  { id: 'card-4' as const, role: 'Stays in the row' },
];

const TWO_SCENE_LINES = [
  { id: 'overview' as const, role: 'Opening still, shared by both scenes', text: 'Here are four parts.' },
  { id: 'join' as const, role: 'Spoken on the shared still, not replayed', text: 'The next chapter keeps this picture.' },
  { id: 'focus' as const, role: 'While the second card is zoomed', text: 'Growth carries into the next scene.' },
  { id: 'return' as const, role: 'Back on the opening still', text: 'We come back to the whole picture.' },
];

export const TWO_SCENE_SNAPSHOTS = {
  hidden: HIDDEN_SNAPSHOT_ID,
  overview: OVERVIEW_SNAPSHOT_ID,
  card2: 'snap-card-2',
} as const;

export const TWO_SCENE_SPEECH = {
  hidden: 'seg-a-hidden',
  overview: 'seg-a-overview',
  join: 'seg-b-join',
  focus: 'seg-b-focus',
  return: 'seg-b-return',
} as const;

/**
 * Scene A ends on the overview. Scene B's first beat points at that same
 * snapshot, so the join does not add another hold. The return beat holds the
 * overview again under its own sentence.
 *
 * Counted holds: hidden, overview, focus, return. Transitions: appear, zoom, return.
 * 0.5 + 2 * 3 + 1 * 3 = 9.5. The join sentence is not added.
 */
export const TWO_SCENE_DURATION_SECONDS =
  HIDDEN_HOLD_SECONDS + SPEECH_HOLD_SECONDS * 3 + TRANSITION_SECONDS * 3;

/** The opening still is shared by two scenes. One slot zooms across that boundary. */
export const twoScenePreset: StoryPreset<FourCardSlot, TwoSceneLine> = {
  id: 'preset-two-scenes',
  title: 'Two scenes',
  summary: 'One still ends a scene and starts the next, then one slot zooms.',
  slots: TWO_SCENE_SLOTS,
  lines: TWO_SCENE_LINES,
  create(content, lines) {
    return buildTwoScenes(requireFills(TWO_SCENE_SLOTS, content), lines);
  },
};

/** Demo fill: the same four icon-and-label cards as the four-card preset. */
export function twoSceneStory(): Project {
  return twoScenePreset.create(FOUR_CARD_CONTENT);
}

function buildTwoScenes(
  content: Record<FourCardSlot, SlotContent>,
  lines?: Partial<Record<TwoSceneLine, string>>,
): Project {
  const say = (id: TwoSceneLine) => applyLine(TWO_SCENE_LINES, id, lines);
  const sceneA = 'scene-a';
  const sceneB = 'scene-b';
  return {
    schemaVersion: SCHEMA_VERSION,
    frame: DEMO_FRAME,
    speech: {
      segments: [
        { id: TWO_SCENE_SPEECH.hidden, text: '', durationSeconds: HIDDEN_HOLD_SECONDS },
        { id: TWO_SCENE_SPEECH.overview, text: say('overview'), durationSeconds: SPEECH_HOLD_SECONDS },
        { id: TWO_SCENE_SPEECH.join, text: say('join'), durationSeconds: SPEECH_HOLD_SECONDS },
        { id: TWO_SCENE_SPEECH.focus, text: say('focus'), durationSeconds: SPEECH_HOLD_SECONDS },
        { id: TWO_SCENE_SPEECH.return, text: say('return'), durationSeconds: SPEECH_HOLD_SECONDS },
      ],
    },
    story: {
      id: 'story-two-scenes',
      elements: elementsInSlotOrder(TWO_SCENE_SLOTS, content),
      snapshots: [
        { id: TWO_SCENE_SNAPSHOTS.hidden, title: 'Start', states: statesFor(hiddenState) },
        { id: TWO_SCENE_SNAPSHOTS.overview, title: 'Four parts', states: statesFor(overviewState) },
        {
          id: TWO_SCENE_SNAPSHOTS.card2,
          title: contentTitle(content['card-2']),
          parentSnapshotId: TWO_SCENE_SNAPSHOTS.overview,
          states: focusStates(1),
        },
      ],
      sceneIds: [sceneA, sceneB],
      scenes: {
        [sceneA]: {
          id: sceneA,
          beats: [
            {
              id: 'beat-a-hidden',
              snapshotId: TWO_SCENE_SNAPSHOTS.hidden,
              speechSegmentId: TWO_SCENE_SPEECH.hidden,
            },
            {
              id: 'beat-a-overview',
              snapshotId: TWO_SCENE_SNAPSHOTS.overview,
              speechSegmentId: TWO_SCENE_SPEECH.overview,
            },
          ],
        },
        [sceneB]: {
          id: sceneB,
          beats: [
            {
              id: 'beat-b-join',
              snapshotId: TWO_SCENE_SNAPSHOTS.overview,
              speechSegmentId: TWO_SCENE_SPEECH.join,
            },
            {
              id: 'beat-b-focus',
              snapshotId: TWO_SCENE_SNAPSHOTS.card2,
              speechSegmentId: TWO_SCENE_SPEECH.focus,
            },
            {
              id: 'beat-b-return',
              snapshotId: TWO_SCENE_SNAPSHOTS.overview,
              speechSegmentId: TWO_SCENE_SPEECH.return,
            },
          ],
        },
      },
      transitions: [
        {
          id: 'tx-appear',
          fromSnapshotId: TWO_SCENE_SNAPSHOTS.hidden,
          toSnapshotId: TWO_SCENE_SNAPSHOTS.overview,
          durationSeconds: TRANSITION_SECONDS,
          ease: 'arrive',
        },
        {
          id: 'tx-overview-to-card-2',
          fromSnapshotId: TWO_SCENE_SNAPSHOTS.overview,
          toSnapshotId: TWO_SCENE_SNAPSHOTS.card2,
          durationSeconds: TRANSITION_SECONDS,
        },
        {
          id: 'tx-card-2-to-overview',
          fromSnapshotId: TWO_SCENE_SNAPSHOTS.card2,
          toSnapshotId: TWO_SCENE_SNAPSHOTS.overview,
          durationSeconds: TRANSITION_SECONDS,
        },
      ],
    },
  };
}
