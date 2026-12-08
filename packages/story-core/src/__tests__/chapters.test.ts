import { describe, expect, it } from 'vitest';
import { CHAPTER_SNAPSHOTS, chapterPieceId, chaptersPreset, chaptersProject, chaptersRailStory, chaptersStory } from '../fixtures/chapters';
import { choiceForTrigger } from '../menu';
import { placeElement } from '../interpolate';
import { blendSnapshots, directedMove, holdStart, projectDuration, resolveTimeline, stateAt } from '../timeline';
import { CHAPTERS_DURATION_SECONDS, CHAPTERS_RAIL_DURATION_SECONDS } from '../fixtures/chapters';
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

function beatTitles(project: ReturnType<typeof chaptersStory>): string[] {
  return project.story.sceneIds.flatMap((sceneId) => {
    const scene = project.story.scenes[sceneId];
    if (!scene) return [];
    return scene.beats.map((beat) => project.story.snapshots.find((snapshot) => snapshot.id === beat.snapshotId)?.title ?? beat.snapshotId);
  });
}

describe('chapters preset', () => {
  const project = chaptersStory();

  it('keeps one key frame per chapter', () => {
    expect(beatTitles(project)).toEqual([
      'Start',
      'The brief is fuzzy',
      'The brief is fuzzy',
      'Cut it into steps',
      'Each step has a name',
      'Summary',
    ]);
    const kinds = project.story.scenes[project.story.sceneIds[0] ?? '']?.beats.map(
      (beat) => project.story.snapshots.find((snapshot) => snapshot.id === beat.snapshotId)?.kind ?? 'key',
    );
    expect(kinds).toEqual(['key', 'key', 'interim', 'key', 'key', 'key']);
    expect(projectDuration(project)).toBeCloseTo(CHAPTERS_DURATION_SECONDS);
  });

  it('parks earlier icons beside the open chapter', () => {
    const icon1 = chapterPieceId('chapter-1', 'icon');
    const label1 = chapterPieceId('chapter-1', 'label');
    const copy2 = chapterPieceId('chapter-2', 'copy');
    const fullPlate = boxAt(project, 'seg-chapters-full', chapterPieceId('chapter-1', 'plate'));
    const inset = project.story.snapshots.find((snapshot) => snapshot.id === CHAPTER_SNAPSHOTS['chapter-1']);
    const steps = project.story.snapshots.find((snapshot) => snapshot.id === CHAPTER_SNAPSHOTS['chapter-2']);
    const insetPlate = inset?.states[chapterPieceId('chapter-1', 'plate')];
    if (!inset || !steps || !insetPlate) throw new Error('Missing inset');
    expect(fullPlate.x).toBeLessThan(insetPlate.x);
    expect(fullPlate.width).toBeGreaterThan(insetPlate.width);
    expect(fullPlate.x + fullPlate.width).toBeGreaterThan(insetPlate.x + insetPlate.width);
    expect(inset.states[chapterPieceId('chapter-1', 'plate')]).toEqual(steps.states[chapterPieceId('chapter-2', 'plate')]);
    expect(inset.states[chapterPieceId('chapter-1', 'copy')]).toEqual(steps.states[chapterPieceId('chapter-2', 'copy')]);
    expect(inset.states[chapterPieceId('chapter-1', 'icon')]).toEqual(steps.states[chapterPieceId('chapter-2', 'icon')]);
    expect(inset.states[label1]?.opacity).toBe(0);
    const interimHold = holdFor(resolveTimeline(project), 'seg-chapter-1');
    expect(interimHold.durationSeconds).toBe(0);
    expect(holdStart(project, CHAPTER_SNAPSHOTS['chapter-1'])).toBe(interimHold.startSeconds);
    const shown = stateAt(project, interimHold.startSeconds).elements.find(
      (item) => item.elementId === chapterPieceId('chapter-1', 'plate'),
    );
    expect(shown?.width).toBe(insetPlate.width);
    const drawIn = resolveTimeline(project).segments.find(
      (segment) =>
        segment.kind === 'transition' &&
        segment.fromSnapshotId === CHAPTER_SNAPSHOTS.full &&
        segment.toSnapshotId === CHAPTER_SNAPSHOTS['chapter-1'],
    );
    expect(drawIn?.kind === 'transition' ? drawIn.durationSeconds : 0).toBe(1);
    expect(directedMove(project.story, CHAPTER_SNAPSHOTS.full, CHAPTER_SNAPSHOTS['chapter-1']).durationSeconds).toBe(1);
    const copy = project.story.elements.find((element) => element.id === chapterPieceId('chapter-1', 'copy'));
    const resting = { x: 528, y: 260, width: 1244, height: 560, opacity: 1 };
    const placed = placeElement(inset.states[chapterPieceId('chapter-1', 'copy')] ?? resting, resting, copy?.fit);
    expect(copy?.fit).toBe('reflow');
    expect(placed.transform).toBe('none');
    expect(placed.width).toBe(steps.states[chapterPieceId('chapter-2', 'copy')]?.width);

    const openingIcon = inset.states[icon1];
    if (!openingIcon) throw new Error('Missing opening icon');
    const parkedIcon = boxAt(project, 'seg-chapter-2', icon1);

    expect(parkedIcon.x).toBeLessThan(openingIcon.x);
    expect(parkedIcon.width).toBeLessThan(openingIcon.width);
    expect(boxAt(project, 'seg-chapter-2', label1).opacity).toBe(1);
    expect(boxAt(project, 'seg-chapter-2', copy2).opacity).toBe(1);
    expect(boxAt(project, 'seg-chapter-3', chapterPieceId('chapter-2', 'icon')).width).toBe(parkedIcon.width);
    expect(boxAt(project, 'seg-chapter-3', chapterPieceId('chapter-3', 'icon')).width).toBe(openingIcon.width);
    expect(boxAt(project, 'seg-chapter-3', chapterPieceId('chapter-3', 'badge')).opacity).toBe(0);
    const settledIcon = boxAt(project, 'seg-chapters-settled', chapterPieceId('chapter-3', 'icon'));
    const settledBadge = boxAt(project, 'seg-chapters-settled', chapterPieceId('chapter-3', 'badge'));
    expect(settledIcon.width).toBe(parkedIcon.width);
    expect(settledBadge.opacity).toBe(0);
    expect(settledBadge.x).toBe(boxAt(project, 'seg-chapter-3', chapterPieceId('chapter-3', 'badge')).x);
    expect(boxAt(project, 'seg-chapters-settled', 'summary-copy').opacity).toBe(1);
    expect(boxAt(project, 'seg-chapters-settled', 'summary-copy').x).toBeLessThan(780);
    const summary = project.story.snapshots.find((snapshot) => snapshot.id === CHAPTER_SNAPSHOTS.settled);
    expect(summary?.layout?.display).toBe('grid');
    expect(summary?.states[icon1]?.y).toBeCloseTo(summary?.states['summary-plate']?.y ?? -1);
  });

  it('copies the chosen icon into the note and leaves the mini-card in place', () => {
    const menu = project.story.menu;
    if (!menu) throw new Error('Missing menu');
    expect(menu.presentation).toBe('rearrange');
    expect(menu.motion).toBe('return');
    expect(menu.snapshotId).toBe(CHAPTER_SNAPSHOTS.settled);
    expect(menu.defaultChoiceId).toBe('summary');
    expect(choiceForTrigger(menu, chapterPieceId('chapter-1', 'icon'))?.snapshotId).toBe(CHAPTER_SNAPSHOTS['static-1']);
    expect(choiceForTrigger(menu, chapterPieceId('chapter-3', 'icon'))?.snapshotId).toBe(CHAPTER_SNAPSHOTS['static-3']);
    expect(menu.choices.find((choice) => choice.id === 'summary')?.snapshotId).toBe(CHAPTER_SNAPSHOTS.settled);

    const boards = [CHAPTER_SNAPSHOTS['static-1'], CHAPTER_SNAPSHOTS['static-2'], CHAPTER_SNAPSHOTS['static-3'], CHAPTER_SNAPSHOTS.settled].map(
      (id) => project.story.snapshots.find((snapshot) => snapshot.id === id),
    );
    const icon1 = chapterPieceId('chapter-1', 'icon');
    const icon2 = chapterPieceId('chapter-2', 'icon');
    const icon3 = chapterPieceId('chapter-3', 'icon');
    const badge1 = chapterPieceId('chapter-1', 'badge');
    const badge3 = chapterPieceId('chapter-3', 'badge');
    const problem = boards[0];
    const result = boards[2];
    const summary = boards[3];
    if (!problem || !result || !summary) throw new Error('Missing static board');
    expect(summary.states[icon1]?.width).toBeLessThan(200);
    expect(problem.states[icon1]?.x).toBe(summary.states[icon1]?.x);
    expect(problem.states[icon1]?.width).toBeLessThan(200);
    expect(problem.states[badge1]?.width).toBeGreaterThan(200);
    expect(problem.states[badge1]?.opacity).toBe(1);
    expect(problem.states[icon2]?.x).toBe(summary.states[icon2]?.x);
    expect(result.states[icon3]?.width).toBeLessThan(200);
    expect(result.states[icon3]?.x).toBe(summary.states[icon3]?.x);
    expect(result.states[badge3]?.width).toBeGreaterThan(200);
    expect(result.states[chapterPieceId('chapter-3', 'copy')]?.opacity).toBe(1);
    expect(result.states['summary-copy']?.opacity).toBe(0);

    const leaving = 'summary-copy';
    const arriving = chapterPieceId('chapter-1', 'copy');
    const start = blendSnapshots(project, CHAPTER_SNAPSHOTS.settled, CHAPTER_SNAPSHOTS['static-1'], 0, 'return');
    const mid = blendSnapshots(project, CHAPTER_SNAPSHOTS.settled, CHAPTER_SNAPSHOTS['static-1'], 0.5, 'return');
    const end = blendSnapshots(project, CHAPTER_SNAPSHOTS.settled, CHAPTER_SNAPSHOTS['static-1'], 1, 'return');
    const at = (frame: typeof start, id: string) => frame.elements.find((item) => item.elementId === id);
    expect(at(mid, leaving)?.x).toBeGreaterThan(at(start, leaving)?.x ?? 0);
    expect(at(mid, arriving)?.x).toBeGreaterThan(at(end, arriving)?.x ?? 0);
    expect(at(start, icon1)?.x).toBe(at(end, icon1)?.x);
    expect(at(mid, badge1)?.x).toBeGreaterThan(at(start, badge1)?.x ?? 0);
    expect(at(mid, badge1)?.x).toBeLessThan(at(end, badge1)?.x ?? 0);
    expect(at(end, badge1)?.width).toBeGreaterThan(at(start, badge1)?.width ?? 0);
    const swapStart = blendSnapshots(project, CHAPTER_SNAPSHOTS['static-3'], CHAPTER_SNAPSHOTS['static-1'], 0, 'return');
    const swapEnd = blendSnapshots(project, CHAPTER_SNAPSHOTS['static-3'], CHAPTER_SNAPSHOTS['static-1'], 1, 'return');
    expect(at(swapStart, icon3)?.x).toBe(at(swapEnd, icon3)?.x);
    expect(at(swapEnd, badge3)?.x).toBeLessThan(at(swapStart, badge3)?.x ?? 0);
    expect(at(swapEnd, badge3)?.width).toBeLessThan(at(swapStart, badge3)?.width ?? 0);
    expect(at(swapEnd, badge1)?.width).toBeGreaterThan(at(swapStart, badge1)?.width ?? 0);
    const plate = chapterPieceId('chapter-1', 'plate');
    const railRight = (at(end, icon2)?.x ?? 0) + (at(end, icon2)?.width ?? 0);
    expect(at(start, plate)?.x ?? 0).toBeGreaterThan(railRight);
    expect(at(mid, plate)?.x ?? 0).toBeGreaterThan(railRight);
    expect(at(end, plate)?.x ?? 0).toBeGreaterThan(railRight);

    const back = directedMove(project.story, CHAPTER_SNAPSHOTS['chapter-3'], CHAPTER_SNAPSHOTS['chapter-2']);
    expect(back.reverse).toBe(true);
    const parkedStart = blendSnapshots(project, CHAPTER_SNAPSHOTS['chapter-3'], CHAPTER_SNAPSHOTS['chapter-2'], 0);
    const parkedEnd = blendSnapshots(project, CHAPTER_SNAPSHOTS['chapter-3'], CHAPTER_SNAPSHOTS['chapter-2'], 1);
    const icon = chapterPieceId('chapter-2', 'icon');
    expect(parkedStart.elements.find((item) => item.elementId === icon)?.width).toBeLessThan(200);
    expect(parkedEnd.elements.find((item) => item.elementId === icon)?.width).toBeGreaterThan(200);
  });

  it('keeps a rail variant where every icon stays and the note slides', () => {
    const rail = chaptersRailStory();
    expect(beatTitles(rail)).toEqual([
      'Start',
      'Who it is for',
      'Who it is for',
      'One line they remember',
      'What they should do',
      'Open one',
    ]);
    expect(rail.story.elements.find((element) => element.id === chapterPieceId('chapter-1', 'icon'))?.content).toEqual({
      kind: 'icon',
      icon: 'flag',
    });
    expect(projectDuration(rail)).toBeCloseTo(CHAPTERS_RAIL_DURATION_SECONDS);
    const menu = rail.story.snapshots.find((snapshot) => snapshot.id === CHAPTER_SNAPSHOTS.menu);
    const other = rail.story.snapshots.find((snapshot) => snapshot.id === CHAPTER_SNAPSHOTS['menu-1']);
    const icon3 = chapterPieceId('chapter-3', 'icon');
    const copy3 = chapterPieceId('chapter-3', 'copy');
    const copy1 = chapterPieceId('chapter-1', 'copy');
    expect(menu?.states[icon3]?.width).toBe(other?.states[icon3]?.width);
    expect(menu?.states[copy3]?.opacity).toBe(1);
    expect(other?.states[copy1]?.opacity).toBe(1);
    expect(other?.states[copy3]?.opacity).toBe(0);
    const plate1 = chapterPieceId('chapter-1', 'plate');
    const arriving = blendSnapshots(rail, CHAPTER_SNAPSHOTS.menu, CHAPTER_SNAPSHOTS['menu-1'], 0);
    const settled = blendSnapshots(rail, CHAPTER_SNAPSHOTS.menu, CHAPTER_SNAPSHOTS['menu-1'], 1);
    const plateAt = (frame: typeof arriving) => frame.elements.find((item) => item.elementId === plate1);
    const iconRight = (menu?.states[icon3]?.x ?? 0) + (menu?.states[icon3]?.width ?? 0);
    expect(plateAt(arriving)?.x ?? 0).toBeGreaterThan(iconRight);
    expect(plateAt(settled)?.x ?? 0).toBeGreaterThan(iconRight);
    expect(plateAt(arriving)?.x ?? 0).toBeGreaterThan(plateAt(settled)?.x ?? 0);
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
    expect(filled.story.menu?.choices.map((choice) => choice.label)).toEqual(['One', 'Two', 'Three', 'Summary']);
    expect(filled.story.snapshots.find((snapshot) => snapshot.id === CHAPTER_SNAPSHOTS['chapter-1'])?.title).toBe('Alpha');
    expect(holdStart(filled, CHAPTER_SNAPSHOTS['chapter-2'])).toBeGreaterThan(0);
  });

  it('fits a fourth mini-card in the same column', () => {
    const project = chaptersProject([
      { id: 'chapter-1', icon: 'sun', label: 'Problem', title: 'The brief is fuzzy', body: 'One paragraph.' },
      { id: 'chapter-2', icon: 'leaf', label: 'Approach', title: 'Cut it into steps', body: 'Three pictures.' },
      { id: 'chapter-3', icon: 'bolt', label: 'Result', title: 'Each step has a name', body: 'Named in order.' },
      { id: 'chapter-4', icon: 'pin', label: 'Next', title: 'Walk them in order', body: 'The team starts at the first step.' },
    ]);
    const summary = project.story.snapshots.find((snapshot) => snapshot.id === CHAPTER_SNAPSHOTS.settled);
    const paper = summary?.states['summary-plate'];
    const first = summary?.states[chapterPieceId('chapter-1', 'icon')];
    const last = summary?.states[chapterPieceId('chapter-4', 'icon')];
    if (!paper || !first || !last) throw new Error('Missing four-card summary');
    expect(summary?.layout?.display).toBe('grid');
    expect(first.y).toBeCloseTo(paper.y);
    expect(last.y).toBeGreaterThan(first.y);
    expect(last.y + last.height).toBeLessThanOrEqual(paper.y + paper.height + 1);
    expect(project.story.menu?.choices.map((choice) => choice.label)).toEqual(['Problem', 'Approach', 'Result', 'Next', 'Summary']);
    expect(project.story.menu?.choices.find((choice) => choice.id === 'chapter-4')?.snapshotId).not.toBe(CHAPTER_SNAPSHOTS.settled);
    const beats = project.story.scenes[project.story.sceneIds[0] ?? '']?.beats.length ?? 0;
    expect(beats).toBe(7);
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
