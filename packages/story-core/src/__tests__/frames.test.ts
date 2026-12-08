import { describe, expect, it } from 'vitest';
import { FOUR_CARDS_SNAPSHOTS, fourCardsStory } from '../fixtures/four-cards';
import {
  GATHER_SNAPSHOTS,
  gatherStory,
  SHRINK_RAIL_SNAPSHOTS,
  shrinkRailNextStory,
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

  it('ends the intro on the topics and opens Cost on the next story', () => {
    const intro = shrinkRailStory();
    const detail = shrinkRailNextStory();
    const titles = intro.story.sceneIds.flatMap((sceneId) => {
      const scene = intro.story.scenes[sceneId];
      if (!scene) return [];
      return scene.beats.map((beat) => intro.story.snapshots.find((snapshot) => snapshot.id === beat.snapshotId)?.title);
    });
    expect(titles).toEqual(['Start', 'Topics']);
    expect(intro.story.menu).toBeUndefined();
    const before = boxAt(intro, 'seg-rail-topics', 'topic-1-card');
    const brief = detail.story.snapshots.find((snapshot) => snapshot.id === 'snap-rail-next-1');
    const after = brief?.states['topic-1-card'];
    const beforeIcon = boxAt(intro, 'seg-rail-topics', 'topic-1-icon');
    const afterIcon = brief?.states['topic-1-icon'];
    const note = brief?.states['topic-1-detail'];
    const stay = brief?.states['topic-1-stay-card'];
    if (!after || !afterIcon || !note || !stay || !brief) throw new Error('Missing brief');
    expect(brief.title).toBe('Cost');
    expect(after.width).toBeLessThan(before.width);
    expect(after.height).toBeLessThan(before.height);
    expect(beforeIcon.width).toBe(beforeIcon.height);
    expect(afterIcon.width).toBe(afterIcon.height);
    expect(afterIcon.width / beforeIcon.width).not.toBeCloseTo(after.width / before.width);
    expect(brief.states['topic-1-slide']?.opacity).toBe(0);
    expect(stay.opacity).toBe(1);
    expect(stay.selection).toBe(1);
    expect(brief.states['topic-1-stay-icon']?.opacity).toBe(1);
    expect(brief.states['topic-1-stay-label']?.opacity).toBe(1);
    expect(stay.width).toBeLessThan(after.width);
    expect(brief.states['topic-2-card']?.opacity).toBe(1);
    expect(brief.states['topic-3-card']?.opacity).toBe(1);
    expect(note.width).toBeGreaterThan(after.width);
    expect(note.opacity).toBe(1);
    expect(brief.states['topic-2-detail']?.opacity).toBe(0);
    expect(detail.story.menu?.snapshotId).not.toBe(SHRINK_RAIL_SNAPSHOTS.detail);
    const scene = detail.story.scenes[detail.story.sceneIds[0] ?? ''];
    expect(
      scene?.beats.map((beat) => detail.story.snapshots.find((snapshot) => snapshot.id === beat.snapshotId)?.kind ?? 'key'),
    ).toEqual(['interim', 'key', 'key', 'key']);
    const column = detail.story.snapshots.find((snapshot) => snapshot.id === SHRINK_RAIL_SNAPSHOTS.column);
    const costCard = brief.states['topic-1-card'];
    const columnCost = column?.states['topic-1-card'];
    const columnTime = column?.states['topic-2-card'];
    const columnRisk = column?.states['topic-3-card'];
    if (!column || !columnCost || !columnTime || !columnRisk || !costCard) throw new Error('Missing column');
    expect(column.title).toBe('Topics column');
    expect(column.states['rail-plate']?.opacity).toBe(0);
    expect(column.states['topic-1-detail']?.opacity).toBe(0);
    expect(column.states['topic-1-stay-card']?.opacity).toBe(0);
    expect(columnCost.width).toBe(columnTime.width);
    expect(columnCost.height).toBe(columnTime.height);
    expect(columnCost.width).toBeLessThan(before.width);
    expect(columnTime).toMatchObject({
      x: brief.states['topic-2-card']?.x,
      y: brief.states['topic-2-card']?.y,
      width: brief.states['topic-2-card']?.width,
      height: brief.states['topic-2-card']?.height,
      opacity: 1,
    });
    expect(columnRisk).toMatchObject({
      x: brief.states['topic-3-card']?.x,
      y: brief.states['topic-3-card']?.y,
      width: brief.states['topic-3-card']?.width,
      height: brief.states['topic-3-card']?.height,
    });
    expect(costCard.width).toBeGreaterThan(columnCost.width);
    expect(costCard.x).toBeGreaterThan(columnCost.x);
    expect(brief.states['topic-1-stay-card']).toMatchObject({
      x: columnCost.x,
      y: columnCost.y,
      width: columnCost.width,
      height: columnCost.height,
      opacity: 1,
    });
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
