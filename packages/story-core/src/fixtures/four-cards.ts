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
type FourCardLine = 'intro' | FourCardSlot;

const FOUR_CARD_SLOTS = [
  { id: 'card-1' as const, role: 'Zooms first' },
  { id: 'card-2' as const, role: 'Zooms second' },
  { id: 'card-3' as const, role: 'Zooms third' },
  { id: 'card-4' as const, role: 'Zooms last' },
];

const FOUR_CARD_LINES = [
  { id: 'intro' as const, role: 'Opening still', text: 'Here are four parts.' },
  { id: 'card-1' as const, role: 'While the first card is zoomed', text: 'Light comes first.' },
  { id: 'card-2' as const, role: 'While the second card is zoomed', text: 'Growth follows.' },
  { id: 'card-3' as const, role: 'While the third card is zoomed', text: 'Energy carries it.' },
  { id: 'card-4' as const, role: 'While the fourth card is zoomed', text: 'Home is where it lands.' },
];

/** Four slots appear in a row, then each spoken slot zooms up as a sub-frame. */
export const fourCardsPreset: StoryPreset<FourCardSlot, FourCardLine> = {
  id: 'preset-four-cards',
  title: 'Four cards',
  summary: 'A row of four slots, then a zoom on each one.',
  slots: FOUR_CARD_SLOTS,
  lines: FOUR_CARD_LINES,
  create(content, lines) {
    return buildFourCards(requireFills(FOUR_CARD_SLOTS, content), lines);
  },
};

function buildFourCards(
  content: Record<FourCardSlot, SlotContent>,
  lines?: Partial<Record<FourCardLine, string>>,
): Project {
  const say = (id: FourCardLine) => applyLine(FOUR_CARD_LINES, id, lines);
  const sceneId = 'scene-four-cards';
  return {
    schemaVersion: SCHEMA_VERSION,
    frame: DEMO_FRAME,
    speech: {
      segments: [
        { id: 'seg-hidden', text: '', durationSeconds: HIDDEN_HOLD_SECONDS },
        { id: 'seg-intro', text: say('intro'), durationSeconds: SPEECH_HOLD_SECONDS },
        { id: 'seg-card-1', text: say('card-1'), durationSeconds: SPEECH_HOLD_SECONDS },
        { id: 'seg-card-2', text: say('card-2'), durationSeconds: SPEECH_HOLD_SECONDS },
        { id: 'seg-card-3', text: say('card-3'), durationSeconds: SPEECH_HOLD_SECONDS },
        { id: 'seg-card-4', text: say('card-4'), durationSeconds: SPEECH_HOLD_SECONDS },
      ],
    },
    story: {
      id: 'story-four-cards',
      elements: elementsInSlotOrder(FOUR_CARD_SLOTS, content),
      snapshots: [
        { id: FOUR_CARDS_SNAPSHOTS.hidden, title: 'Start', states: statesFor(hiddenState) },
        { id: FOUR_CARDS_SNAPSHOTS.overview, title: 'Four parts', states: statesFor(overviewState) },
        {
          id: FOUR_CARDS_SNAPSHOTS.card1,
          title: contentTitle(content['card-1']),
          parentSnapshotId: FOUR_CARDS_SNAPSHOTS.overview,
          states: focusStates(0),
        },
        {
          id: FOUR_CARDS_SNAPSHOTS.card2,
          title: contentTitle(content['card-2']),
          parentSnapshotId: FOUR_CARDS_SNAPSHOTS.overview,
          states: focusStates(1),
        },
        {
          id: FOUR_CARDS_SNAPSHOTS.card3,
          title: contentTitle(content['card-3']),
          parentSnapshotId: FOUR_CARDS_SNAPSHOTS.overview,
          states: focusStates(2),
        },
        {
          id: FOUR_CARDS_SNAPSHOTS.card4,
          title: contentTitle(content['card-4']),
          parentSnapshotId: FOUR_CARDS_SNAPSHOTS.overview,
          states: focusStates(3),
        },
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
          ease: 'arrive',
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

/** Demo fill: icon and label on every card. */
export function fourCardsStory(): Project {
  return fourCardsPreset.create(FOUR_CARD_CONTENT);
}
