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

export function twoSceneStory(): Project {
  const sceneA = 'scene-a';
  const sceneB = 'scene-b';
  return {
    schemaVersion: SCHEMA_VERSION,
    frame: DEMO_FRAME,
    speech: {
      segments: [
        { id: TWO_SCENE_SPEECH.hidden, text: '', durationSeconds: HIDDEN_HOLD_SECONDS },
        {
          id: TWO_SCENE_SPEECH.overview,
          text: 'Here are four parts.',
          durationSeconds: SPEECH_HOLD_SECONDS,
        },
        {
          id: TWO_SCENE_SPEECH.join,
          text: 'The next chapter keeps this picture.',
          durationSeconds: SPEECH_HOLD_SECONDS,
        },
        {
          id: TWO_SCENE_SPEECH.focus,
          text: 'Growth carries into the next scene.',
          durationSeconds: SPEECH_HOLD_SECONDS,
        },
        {
          id: TWO_SCENE_SPEECH.return,
          text: 'We come back to the whole picture.',
          durationSeconds: SPEECH_HOLD_SECONDS,
        },
      ],
    },
    story: {
      id: 'story-two-scenes',
      elements: storyElements(),
      snapshots: [
        { id: TWO_SCENE_SNAPSHOTS.hidden, states: statesFor(hiddenState) },
        { id: TWO_SCENE_SNAPSHOTS.overview, states: statesFor(overviewState) },
        { id: TWO_SCENE_SNAPSHOTS.card2, states: focusStates(1) },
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
