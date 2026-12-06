import { describe, expect, it } from 'vitest';
import {
  FOUR_CARDS_DURATION_SECONDS,
  FOUR_CARDS_SNAPSHOTS,
  fourCardsStory,
} from '../fixtures/four-cards';
import { interpolateElementState } from '../interpolate';
import { loadProject } from '../load';
import { resolveTimeline, stateAt } from '../timeline';
import type { ElementState, HoldSegment, Timeline } from '../types';

const CARD_IDS = ['card-1', 'card-2', 'card-3', 'card-4'];

function holdFor(timeline: Timeline, speechSegmentId: string): HoldSegment {
  const hold = timeline.segments.find(
    (segment): segment is HoldSegment =>
      segment.kind === 'hold' && segment.speechSegmentId === speechSegmentId,
  );
  if (!hold) throw new Error(`Missing hold for ${speechSegmentId}`);
  return hold;
}

function boxes(projectTime: ReturnType<typeof stateAt>): Record<string, ElementState> {
  const result: Record<string, ElementState> = {};
  for (const element of projectTime.elements) {
    result[element.elementId] = {
      x: element.x,
      y: element.y,
      width: element.width,
      height: element.height,
      opacity: element.opacity,
    };
  }
  return result;
}

describe('fourCardsStory', () => {
  const project = fourCardsStory();
  const timeline = resolveTimeline(project);

  it('keeps the same card ids on every snapshot', () => {
    expect(project.story.elements.map((element) => element.id)).toEqual(CARD_IDS);
    for (const snapshot of project.story.snapshots) {
      expect(Object.keys(snapshot.states).sort()).toEqual([...CARD_IDS].sort());
    }
  });

  it('matches each hold and the midpoint of the card-1 zoom', () => {
    expect(timeline.durationSeconds).toBe(FOUR_CARDS_DURATION_SECONDS);
    expect(FOUR_CARDS_DURATION_SECONDS).toBe(15.5);

    const snapshotBySpeech: Array<[string, string]> = [
      ['seg-hidden', FOUR_CARDS_SNAPSHOTS.hidden],
      ['seg-intro', FOUR_CARDS_SNAPSHOTS.overview],
      ['seg-card-1', FOUR_CARDS_SNAPSHOTS.card1],
      ['seg-card-2', FOUR_CARDS_SNAPSHOTS.card2],
      ['seg-card-3', FOUR_CARDS_SNAPSHOTS.card3],
      ['seg-card-4', FOUR_CARDS_SNAPSHOTS.card4],
    ];

    for (const [speechSegmentId, snapshotId] of snapshotBySpeech) {
      const hold = holdFor(timeline, speechSegmentId);
      const snapshot = project.story.snapshots.find((item) => item.id === snapshotId);
      const sample = hold.startSeconds + hold.durationSeconds / 2;
      expect(boxes(stateAt(project, sample))).toEqual(snapshot?.states);
    }

    const zoom = timeline.segments.find(
      (segment) => segment.kind === 'transition' && segment.toSnapshotId === FOUR_CARDS_SNAPSHOTS.card1,
    );
    if (!zoom || zoom.kind !== 'transition') throw new Error('Missing card-1 zoom');
    const overview = project.story.snapshots.find((item) => item.id === FOUR_CARDS_SNAPSHOTS.overview);
    const focus = project.story.snapshots.find((item) => item.id === FOUR_CARDS_SNAPSHOTS.card1);
    if (!overview || !focus) throw new Error('Missing snapshots');

    const midTime = zoom.startSeconds + zoom.durationSeconds / 2;
    const mid = boxes(stateAt(project, midTime));
    for (const cardId of CARD_IDS) {
      const from = overview.states[cardId];
      const to = focus.states[cardId];
      if (!from || !to) throw new Error(`Missing ${cardId}`);
      expect(mid[cardId]).toEqual(interpolateElementState(from, to, 0.5));
    }

    const card1From = overview.states['card-1'];
    const card1To = focus.states['card-1'];
    if (!card1From || !card1To) throw new Error('Missing card-1');
    expect(card1To.width).toBeGreaterThan(card1From.width);
    expect(card1To.height).toBeGreaterThan(card1From.height);
    expect(focus.states['card-2']?.opacity).toBeLessThan(1);
    const averageWidth = (card1From.width + card1To.width) / 2;
    expect(mid['card-1']?.width).toBeLessThan(averageWidth);
  });

  it('round-trips through JSON', () => {
    const restored = loadProject(JSON.stringify(project));
    const hold = holdFor(timeline, 'seg-intro');
    const sample = hold.startSeconds + 0.25;
    expect(stateAt(restored, sample)).toEqual(stateAt(project, sample));
  });
});
