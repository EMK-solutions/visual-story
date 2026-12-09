import { describe, expect, it } from 'vitest';
import { windowProgress } from '../interpolate';
import { blendSnapshots, resolveTimeline, stateAt } from '../timeline';
import { DEMO_FRAME, SCHEMA_VERSION, type Project, type TimingWindow } from '../types';
import { validateProject } from '../validate';
import { staggerWindows } from '../verbs/common';

function project(timing?: Record<string, TimingWindow>, via = false): Project {
  const box = (x: number) => ({ x, y: 0, width: 100, height: 100, opacity: 1 });
  return {
    schemaVersion: SCHEMA_VERSION,
    frame: DEMO_FRAME,
    speech: {
      segments: [
        { id: 's1', text: 'One.', durationSeconds: 1 },
        { id: 's2', text: 'Two.', durationSeconds: 1 },
      ],
    },
    story: {
      id: 'story',
      elements: [
        { id: 'a', content: { kind: 'icon', icon: 'lucide:star' } },
        { id: 'b', content: { kind: 'icon', icon: 'lucide:moon' } },
      ],
      snapshots: [
        { id: 'from', title: 'From', states: { a: box(0), b: box(0) } },
        ...(via ? [{ id: 'mid', title: 'Mid', kind: 'interim' as const, states: { a: box(0), b: box(0) } }] : []),
        { id: 'to', title: 'To', states: { a: box(1000), b: box(1000) } },
      ],
      sceneIds: ['scene'],
      scenes: {
        scene: {
          id: 'scene',
          beats: [
            { id: 'b1', snapshotId: 'from', speechSegmentId: 's1' },
            { id: 'b2', snapshotId: 'to', speechSegmentId: 's2' },
          ],
        },
      },
      transitions: [
        {
          id: 'move',
          fromSnapshotId: 'from',
          toSnapshotId: 'to',
          durationSeconds: 2,
          ease: 'linear',
          ...(via ? { via: [{ snapshotId: 'mid', durationSeconds: 1 }] } : {}),
          ...(timing ? { timing } : {}),
        },
      ],
    },
  };
}

const x = (p: Project, id: string, time: number) => stateAt(p, time).elements.find((item) => item.elementId === id)!.x;

describe('timing windows', () => {
  it('maps move progress into an element window', () => {
    expect(windowProgress(0.2, { start: 0.5, end: 1 })).toBe(0);
    expect(windowProgress(0.75, { start: 0.5, end: 1 })).toBeCloseTo(0.5);
    expect(windowProgress(0.9, { start: 0, end: 0.5 })).toBe(1);
    expect(windowProgress(0.3)).toBeCloseTo(0.3);
  });

  it('holds an element before its window and finishes it after', () => {
    const p = project({ b: { start: 0.5, end: 1 } });
    // The move runs from 1 s to 3 s.
    expect(x(p, 'a', 2)).toBeCloseTo(500);
    expect(x(p, 'b', 1.8)).toBe(0);
    expect(x(p, 'b', 2.5)).toBeCloseTo(500);
    expect(x(p, 'b', 3)).toBeCloseTo(1000);
  });

  it('reuses the windows on the stored progress when a move plays backward', () => {
    const p = project({ b: { start: 0, end: 0.5 } });
    const backward = blendSnapshots(p, 'to', 'from', 0.25).elements.find((item) => item.elementId === 'b')!;
    // A quarter of the way back is three quarters of the stored move: b has already arrived.
    expect(backward.x).toBeCloseTo(1000);
    const later = blendSnapshots(p, 'to', 'from', 0.75).elements.find((item) => item.elementId === 'b')!;
    expect(later.x).toBeCloseTo(500);
  });

  it('applies windows to the last leg of a move with a via still', () => {
    const p = project({ b: { start: 0.5, end: 1 } }, true);
    const legs = resolveTimeline(p).segments.filter((segment) => segment.kind === 'transition');
    expect(legs).toHaveLength(2);
    expect(legs[0]!.kind === 'transition' && legs[0]!.timing).toBeFalsy();
    expect(legs[1]!.kind === 'transition' && legs[1]!.timing?.b).toEqual({ start: 0.5, end: 1 });
  });

  it('rejects a window that ends before it starts, or names an unknown element', () => {
    expect(validateProject(project({ a: { start: 0.6, end: 0.2 } })).ok).toBe(false);
    const unknown = validateProject(project({ nope: { start: 0, end: 1 } }));
    expect(unknown.ok).toBe(false);
    expect(unknown.ok ? [] : unknown.issues.join('\n')).toMatch(/unknown element "nope"/);
  });

  it('spreads stagger windows over a span with overlap', () => {
    const windows = staggerWindows(['a', 'b', 'c'], { from: 0, to: 1, overlap: 0.5 });
    expect(windows.a!.start).toBe(0);
    expect(windows.c!.end).toBeCloseTo(1);
    expect(windows.b!.start).toBeGreaterThan(windows.a!.start);
    expect(windows.b!.start).toBeLessThan(windows.a!.end);
  });
});
