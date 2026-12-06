import { describe, expect, it } from 'vitest';
import { pointsPreset, pointsStory } from '../fixtures/points';
import { resolveTimeline, stateAt } from '../timeline';
import type { HoldSegment, Timeline } from '../types';

function boxAt(speechSegmentId: string, elementId: string) {
  const project = pointsStory();
  const timeline: Timeline = resolveTimeline(project);
  const hold = timeline.segments.find(
    (segment): segment is HoldSegment => segment.kind === 'hold' && segment.speechSegmentId === speechSegmentId,
  );
  if (!hold) throw new Error(`Missing ${speechSegmentId}`);
  const element = stateAt(project, hold.startSeconds + 0.05).elements.find((item) => item.elementId === elementId);
  if (!element) throw new Error(`Missing ${elementId}`);
  return element;
}

describe('points preset', () => {
  it('keeps the heading and brings each point in from the right', () => {
    const heading = boxAt('seg-points-heading', 'points-heading');
    const before = boxAt('seg-points-heading', 'point-1');
    const first = boxAt('seg-points-point-1', 'point-1');
    const secondStillWaiting = boxAt('seg-points-point-1', 'point-2');
    expect(heading.opacity).toBe(1);
    expect(boxAt('seg-points-point-2', 'points-heading').x).toBe(heading.x);
    expect(before.opacity).toBe(0);
    expect(first.opacity).toBe(1);
    expect(first.x).toBeLessThan(before.x);
    expect(secondStillWaiting.opacity).toBe(0);
  });

  it('replaces the point labels from the injected content', () => {
    const project = pointsPreset.create({
      heading: { kind: 'copy', title: 'Agenda', body: 'Three lines.' },
      'point-1': { kind: 'icon-label', icon: 'sun', label: 'Listen' },
      'point-2': { kind: 'icon-label', icon: 'leaf', label: 'Decide' },
      'point-3': { kind: 'icon-label', icon: 'bolt', label: 'Act' },
    });
    expect(project.story.elements.find((element) => element.id === 'point-2')?.content).toEqual({
      kind: 'icon-label',
      icon: 'leaf',
      label: 'Decide',
    });
    expect(project.story.snapshots.find((snapshot) => snapshot.id === 'snap-points-2')?.title).toBe('Decide');
  });
});
