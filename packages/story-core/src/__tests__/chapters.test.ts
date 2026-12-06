import { describe, expect, it } from 'vitest';
import { CHAPTER_SNAPSHOTS, chapterPieceId, chaptersPreset, chaptersStory } from '../fixtures/chapters';
import { choiceForTrigger, menuOpacity } from '../menu';
import { holdStart, resolveTimeline, stateAt } from '../timeline';
import type { ElementState, HoldSegment, Timeline } from '../types';

function holdFor(timeline: Timeline, speechSegmentId: string): HoldSegment {
  const hold = timeline.segments.find(
    (segment): segment is HoldSegment => segment.kind === 'hold' && segment.speechSegmentId === speechSegmentId,
  );
  if (!hold) throw new Error(`Missing hold for ${speechSegmentId}`);
  return hold;
}

function boxAt(project: ReturnType<typeof chaptersStory>, speechSegmentId: string, elementId: string): ElementState {
  const hold = holdFor(resolveTimeline(project), speechSegmentId);
  const element = stateAt(project, hold.startSeconds + 0.05).elements.find((item) => item.elementId === elementId);
  if (!element) throw new Error(`Missing ${elementId}`);
  return element;
}

describe('chapters preset', () => {
  const project = chaptersStory();

  it('parks the first icon in the rail and slides the next card in', () => {
    const icon1 = chapterPieceId('chapter-1', 'icon');
    const label1 = chapterPieceId('chapter-1', 'label');
    const copy1 = chapterPieceId('chapter-1', 'copy');
    const icon2 = chapterPieceId('chapter-2', 'icon');
    const copy2 = chapterPieceId('chapter-2', 'copy');

    const openingIcon = boxAt(project, 'seg-chapter-1', icon1);
    const parkedIcon = boxAt(project, 'seg-chapter-2', icon1);
    const openingCopy = boxAt(project, 'seg-chapter-1', copy1);
    const parkedCopy = boxAt(project, 'seg-chapter-2', copy1);
    const nextIcon = boxAt(project, 'seg-chapter-2', icon2);

    expect(parkedIcon.x).toBeLessThan(openingIcon.x);
    expect(parkedIcon.width).toBeLessThan(openingIcon.width);
    expect(boxAt(project, 'seg-chapter-1', label1).opacity).toBe(0);
    const settledIcon = boxAt(project, 'seg-settle-1', icon1);
    expect(settledIcon.width).toBe(parkedIcon.width);
    expect(boxAt(project, 'seg-settle-1', label1).opacity).toBe(0);
    expect(boxAt(project, 'seg-chapter-2', label1).opacity).toBe(1);
    expect(parkedCopy.opacity).toBe(0);
    expect(openingCopy.opacity).toBe(1);
    expect(nextIcon.width).toBe(openingIcon.width);
    expect(boxAt(project, 'seg-chapter-2', copy2).opacity).toBe(1);
    expect(boxAt(project, 'seg-chapter-3', chapterPieceId('chapter-2', 'icon')).width).toBe(parkedIcon.width);
    const menuIcon = boxAt(project, 'seg-chapters-menu', chapterPieceId('chapter-3', 'icon'));
    expect(menuIcon.width).toBe(parkedIcon.width);
    expect(boxAt(project, 'seg-settle-3', chapterPieceId('chapter-3', 'label')).opacity).toBe(0);
    expect(boxAt(project, 'seg-chapters-menu', chapterPieceId('chapter-3', 'label')).opacity).toBe(1);
    expect(boxAt(project, 'seg-chapters-menu', chapterPieceId('chapter-1', 'copy')).opacity).toBe(0);
    expect(boxAt(project, 'seg-chapters-menu', chapterPieceId('chapter-3', 'copy')).opacity).toBe(1);
  });

  it('keeps the last frame as a menu that swaps the note', () => {
    const menu = project.story.menu;
    if (!menu) throw new Error('Missing menu');
    expect(menu.snapshotId).toBe(CHAPTER_SNAPSHOTS.menu);
    expect(menu.defaultChoiceId).toBe('chapter-3');
    expect(choiceForTrigger(menu, chapterPieceId('chapter-1', 'icon'))?.id).toBe('chapter-1');
    expect(menuOpacity(menu, 'chapter-1', chapterPieceId('chapter-1', 'copy'), 0)).toBe(1);
    expect(menuOpacity(menu, 'chapter-1', chapterPieceId('chapter-3', 'plate'), 1)).toBe(0);
    expect(menuOpacity(menu, 'chapter-1', chapterPieceId('chapter-2', 'icon'), 1)).toBe(1);
  });

  it('injects one chapter into the plate, icon, label, and copy', () => {
    const filled = chaptersPreset.create({
      'chapter-1': { kind: 'chapter', icon: 'sun', label: 'One', title: 'Alpha', body: 'First note.' },
      'chapter-2': { kind: 'chapter', icon: 'leaf', label: 'Two', title: 'Beta', body: 'Second note.' },
      'chapter-3': { kind: 'chapter', icon: 'bolt', label: 'Three', title: 'Gamma', body: 'Third note.' },
    });
    const copy = filled.story.elements.find((element) => element.id === chapterPieceId('chapter-1', 'copy'));
    const label = filled.story.elements.find((element) => element.id === chapterPieceId('chapter-1', 'label'));
    const icon = filled.story.elements.find((element) => element.id === chapterPieceId('chapter-1', 'icon'));
    expect(copy?.content).toEqual({ kind: 'copy', title: 'Alpha', body: 'First note.' });
    expect(label?.content).toEqual({ kind: 'text', text: 'One' });
    expect(icon?.content).toEqual({ kind: 'icon', icon: 'sun' });
    expect(icon?.focusSnapshotId).toBeUndefined();
    expect(filled.story.menu?.choices.map((choice) => choice.label)).toEqual(['One', 'Two', 'Three']);
    expect(filled.story.snapshots.find((snapshot) => snapshot.id === CHAPTER_SNAPSHOTS['chapter-1'])?.title).toBe(
      'Alpha',
    );
    expect(holdStart(filled, CHAPTER_SNAPSHOTS['chapter-2'])).toBeGreaterThan(0);
  });

  it('rejects a fill that is not a chapter', () => {
    expect(() =>
      chaptersPreset.create({
        'chapter-1': { kind: 'icon', icon: 'sun' },
        'chapter-2': { kind: 'icon', icon: 'leaf' },
        'chapter-3': { kind: 'icon', icon: 'bolt' },
      }),
    ).toThrow(/chapter/);
  });
});
