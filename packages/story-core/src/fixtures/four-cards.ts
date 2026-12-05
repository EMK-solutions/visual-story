import { DEMO_FRAME, SCHEMA_VERSION, type Project } from '../types';
import {
  focusStates,
  hiddenState,
  HIDDEN_HOLD_SECONDS,
  HIDDEN_SNAPSHOT_ID,
  OVERVIEW_SNAPSHOT_ID,
  overviewState,
  SPEECH_HOLD_SECONDS,
  statesFor,
  storyElements,
  TRANSITION_SECONDS,
} from './layout';

export const FOUR_CARDS_SNAPSHOTS = {
  hidden: HIDDEN_SNAPSHOT_ID,
  overview: OVERVIEW_SNAPSHOT_ID,
  card1: 'snap-card-1',
  card2: 'snap-card-2',
  card3: 'snap-card-3',
  card4: 'snap-card-4',
} as const;

/**
 * Hidden hold, then five speech holds, then the appear and four handoffs.
 * 0.5 + 2 * 5 + 1 * 5 = 15.5. The export page uses this length.
 */
export const FOUR_CARDS_DURATION_SECONDS =
  HIDDEN_HOLD_SECONDS + SPEECH_HOLD_SECONDS * 5 + TRANSITION_SECONDS * 5;

/** One scene. Four cards appear, hold as a row, then each spoken card zooms up. */
export function fourCardsStory(): Project {
  const sceneId = 'scene-four-cards';
  return {
    schemaVersion: SCHEMA_VERSION,
    frame: DEMO_FRAME,
    speech: {
      segments: [
        { id: 'seg-hidden', text: '', durationSeconds: HIDDEN_HOLD_SECONDS },
        { id: 'seg-intro', text: 'Here are four parts.', durationSeconds: SPEECH_HOLD_SECONDS },
        { id: 'seg-card-1', text: 'Light comes first.', durationSeconds: SPEECH_HOLD_SECONDS },
        { id: 'seg-card-2', text: 'Growth follows.', durationSeconds: SPEECH_HOLD_SECONDS },
        { id: 'seg-card-3', text: 'Energy carries it.', durationSeconds: SPEECH_HOLD_SECONDS },
        { id: 'seg-card-4', text: 'Home is where it lands.', durationSeconds: SPEECH_HOLD_SECONDS },
      ],
    },
    story: {
      id: 'story-four-cards',
      elements: storyElements(),
      snapshots: [
        { id: FOUR_CARDS_SNAPSHOTS.hidden, states: statesFor(hiddenState) },
        { id: FOUR_CARDS_SNAPSHOTS.overview, states: statesFor(overviewState) },
        { id: FOUR_CARDS_SNAPSHOTS.card1, states: focusStates(0) },
        { id: FOUR_CARDS_SNAPSHOTS.card2, states: focusStates(1) },
        { id: FOUR_CARDS_SNAPSHOTS.card3, states: focusStates(2) },
        { id: FOUR_CARDS_SNAPSHOTS.card4, states: focusStates(3) },
      ],
      sceneIds: [sceneId],
      scenes: {
        [sceneId]: {
          id: sceneId,
          beats: [
            { id: 'beat-hidden', snapshotId: FOUR_CARDS_SNAPSHOTS.hidden, speechSegmentId: 'seg-hidden' },
            { id: 'beat-overview', snapshotId: FOUR_CARDS_SNAPSHOTS.overview, speechSegmentId: 'seg-intro' },
            { id: 'beat-card-1', snapshotId: FOUR_CARDS_SNAPSHOTS.card1, speechSegmentId: 'seg-card-1' },
            { id: 'beat-card-2', snapshotId: FOUR_CARDS_SNAPSHOTS.card2, speechSegmentId: 'seg-card-2' },
            { id: 'beat-card-3', snapshotId: FOUR_CARDS_SNAPSHOTS.card3, speechSegmentId: 'seg-card-3' },
            { id: 'beat-card-4', snapshotId: FOUR_CARDS_SNAPSHOTS.card4, speechSegmentId: 'seg-card-4' },
          ],
        },
      },
      transitions: [
        {
          id: 'tx-appear',
          fromSnapshotId: FOUR_CARDS_SNAPSHOTS.hidden,
          toSnapshotId: FOUR_CARDS_SNAPSHOTS.overview,
          durationSeconds: TRANSITION_SECONDS,
        },
        {
          id: 'tx-to-card-1',
          fromSnapshotId: FOUR_CARDS_SNAPSHOTS.overview,
          toSnapshotId: FOUR_CARDS_SNAPSHOTS.card1,
          durationSeconds: TRANSITION_SECONDS,
        },
        {
          id: 'tx-card-1-to-2',
          fromSnapshotId: FOUR_CARDS_SNAPSHOTS.card1,
          toSnapshotId: FOUR_CARDS_SNAPSHOTS.card2,
          durationSeconds: TRANSITION_SECONDS,
        },
        {
          id: 'tx-card-2-to-3',
          fromSnapshotId: FOUR_CARDS_SNAPSHOTS.card2,
          toSnapshotId: FOUR_CARDS_SNAPSHOTS.card3,
          durationSeconds: TRANSITION_SECONDS,
        },
        {
          id: 'tx-card-3-to-4',
          fromSnapshotId: FOUR_CARDS_SNAPSHOTS.card3,
          toSnapshotId: FOUR_CARDS_SNAPSHOTS.card4,
          durationSeconds: TRANSITION_SECONDS,
        },
      ],
    },
  };
}
