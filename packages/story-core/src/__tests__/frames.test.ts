import { describe, expect, it } from 'vitest';
import { FOUR_CARDS_SNAPSHOTS, fourCardsStory } from '../fixtures/four-cards';
import {
  GATHER_SNAPSHOTS,
  gatherStory,
  SHRINK_RAIL_SNAPSHOTS,
  shrinkRailStory,
  slideOnStory,
} from '../fixtures/travel';
import { assertFrameParents, subframesOf } from '../frames';
import { frameAt, resolveTimeline, stateAt } from '../timeline';
import type { ElementState, HoldSegment, Project, Timeline } from '../types';

function holdFor(timeline: Timeline, speechSegmentId: string): HoldSegment {
  const hold = timeline.segments.find(
    (segment): segment is HoldSegment =>
      segment.kind === 'hold' && segment.speechSegmentId === speechSegmentId,
  );
  if (!hold) throw new Error(`Missing hold for ${speechSegmentId}`);
  return hold;
}

function boxAt(project: Project, speechSegmentId: string, elementId: string): ElementState {
  const hold = holdFor(resolveTimeline(project), speechSegmentId);
  const element = stateAt(project, hold.startSeconds + 0.05).elements.find(
    (item) => item.elementId === elementId,
  );
  if (!element) throw new Error(`Missing ${elementId}`);
  return element;
}

describe('sub-frames', () => {
  it('treats each card zoom as a sub-frame of the opening still', () => {
    const project = fourCardsStory();
    const children = subframesOf(project.story, FOUR_CARDS_SNAPSHOTS.overview).map((snapshot) => snapshot.id);
    expect(children).toEqual([
      FOUR_CARDS_SNAPSHOTS.card1,
      FOUR_CARDS_SNAPSHOTS.card2,
      FOUR_CARDS_SNAPSHOTS.card3,
      FOUR_CARDS_SNAPSHOTS.card4,
    ]);
    const overview = holdFor(resolveTimeline(project), 'seg-intro');
    const opening = frameAt(project, overview.startSeconds + 0.1);
    expect(opening?.snapshot.title).toBe('Four parts');
    expect(opening?.parent).toBeNull();

    const zoom = holdFor(resolveTimeline(project), 'seg-card-1');
    const light = frameAt(project, zoom.startSeconds + 0.1);
    expect(light?.snapshot.title).toBe('Light');
    expect(light?.parent?.id).toBe(FOUR_CARDS_SNAPSHOTS.overview);
  });

  it('rejects a parent cycle', () => {
    const project = fourCardsStory();
    const overview = project.story.snapshots.find((snapshot) => snapshot.id === FOUR_CARDS_SNAPSHOTS.overview);
    if (!overview) throw new Error('missing overview');
    overview.parentSnapshotId = FOUR_CARDS_SNAPSHOTS.card1;
    expect(() => assertFrameParents(project.story)).toThrow(/cycle/);
  });
});

describe('travel stories', () => {
  it('slides the row and brings Notes in at the same size', () => {
    const project = slideOnStory();
    const before = boxAt(project, 'seg-slide-row', 'shift');
    const after = boxAt(project, 'seg-slide-on', 'shift');
    const notes = boxAt(project, 'seg-slide-on', 'notes');
    expect(after.width).toBe(before.width);
    expect(after.height).toBe(before.height);
    expect(after.x).toBeLessThan(before.x);
    expect(notes.opacity).toBe(1);
    expect(notes.width).toBe(before.width);
  });

  it('shrinks topics into a rail and opens the first note beside them', () => {
    const project = shrinkRailStory();
    const before = boxAt(project, 'seg-rail-topics', 'topic-1');
    const after = boxAt(project, 'seg-rail-detail', 'topic-1');
    const note = boxAt(project, 'seg-rail-detail', 'topic-1-detail');
    expect(after.width).toBeLessThan(before.width);
    expect(after.height).toBeLessThan(before.height);
    expect(note.width).toBeGreaterThan(after.width);
    expect(note.opacity).toBe(1);
    expect(boxAt(project, 'seg-rail-detail', 'topic-2-detail').opacity).toBe(0);
    expect(project.story.menu?.snapshotId).toBe(SHRINK_RAIL_SNAPSHOTS.detail);
    expect(project.story.menu?.defaultChoiceId).toBe('topic-1');
    const detail = project.story.snapshots.find((snapshot) => snapshot.id === SHRINK_RAIL_SNAPSHOTS.detail);
    expect(detail?.parentSnapshotId).toBe(SHRINK_RAIL_SNAPSHOTS.topics);
  });

  it('travels corner tokens into a row, then grows North as a sub-frame', () => {
    const project = gatherStory();
    const westApart = boxAt(project, 'seg-gather-apart', 'west');
    const westRow = boxAt(project, 'seg-gather-row', 'west');
    const northApart = boxAt(project, 'seg-gather-apart', 'north');
    const northLead = boxAt(project, 'seg-gather-lead', 'north');
    expect(westRow.x).toBeGreaterThan(westApart.x);
    expect(northLead.width).toBeGreaterThan(northApart.width);
    const lead = project.story.snapshots.find((snapshot) => snapshot.id === GATHER_SNAPSHOTS.lead);
    expect(lead?.parentSnapshotId).toBe(GATHER_SNAPSHOTS.gathered);
  });
});
