import { describe, expect, it } from 'vitest';
import { fullFrameCamera } from '../camera';
import {
  branchStory,
  drawLinkStory,
  flowLinkStory,
  followRouteStory,
  lanesStory,
  panStripStory,
  zoomViewStory,
} from '../fixtures/camera-path';
import { rowGrowthStory } from '../fixtures/sequence-demos';
import { FLOW_PERIOD_SECONDS, boxCenter, boxEdgePoint, connectorPoints, flowPhase, strokePaint } from '../stroke';
import { projectDuration, resolveTimeline, stateAt } from '../timeline';
import { DEMO_FRAME, SCHEMA_VERSION, type ElementState, type Project, type TimelineSegment } from '../types';

function moveAt(project: Project, index = 0): TimelineSegment {
  const move = resolveTimeline(project).segments.filter((segment) => segment.kind === 'transition')[index];
  if (!move || move.kind !== 'transition') throw new Error(`missing move ${index}`);
  return move;
}

function midTime(project: Project, index = 0): number {
  const move = moveAt(project, index);
  return move.startSeconds + move.durationSeconds / 2;
}

function elementAt(project: Project, time: number, id: string): ElementState & { elementId: string; flowPhase?: number } {
  const element = stateAt(project, time).elements.find((item) => item.elementId === id);
  if (!element) throw new Error(`missing ${id}`);
  return element;
}

describe('camera', () => {
  it('uses the whole frame when a still omits the camera', () => {
    const project = rowGrowthStory();
    expect(stateAt(project, 0.4).camera).toEqual(fullFrameCamera(project.frame));
  });

  it('pans the window while the cards keep the boxes of the still they are not leaving', () => {
    const project = panStripStory();
    const start = stateAt(project, 0.2);
    const end = stateAt(project, projectDuration(project) - 0.2);
    const mid = stateAt(project, midTime(project));
    const startCenter = start.camera.x + start.camera.width / 2;
    const endCenter = end.camera.x + end.camera.width / 2;
    expect(mid.camera.x + mid.camera.width / 2).toBeCloseTo((startCenter + endCenter) / 2, 4);
    expect(mid.camera.width).toBe(1920);
    const card = elementAt(project, midTime(project), 'mile-1');
    const still = elementAt(project, 0.2, 'mile-1');
    expect(card).toMatchObject({ x: still.x, y: still.y, width: still.width, height: still.height });
  });

  it('shrinks the window onto the cluster and leaves the card boxes alone', () => {
    const project = zoomViewStory();
    const wide = elementAt(project, 0.2, 'cluster-2');
    const close = stateAt(project, midTime(project));
    const card = close.elements.find((item) => item.elementId === 'cluster-2');
    expect(close.camera.width).toBeLessThan(1920);
    expect(close.camera.width).toBeGreaterThan(960);
    expect(card).toMatchObject({ x: wide.x, y: wide.y, width: wide.width, height: wide.height });
  });

  it('keeps the window centered on the token while the other cards stay', () => {
    const project = followRouteStory();
    const before = elementAt(project, 0.2, 'stop-2');
    const mid = stateAt(project, midTime(project));
    const token = mid.elements.find((item) => item.elementId === 'token');
    const stop = mid.elements.find((item) => item.elementId === 'stop-2');
    const started = elementAt(project, 0.2, 'token');
    if (!token || !stop) throw new Error('missing follow pieces');
    expect(stop.x).toBe(before.x);
    expect(token.x).toBeGreaterThan(started.x);
    expect(mid.camera.x + mid.camera.width / 2).toBeCloseTo(token.x + token.width / 2, 4);
  });
});

describe('strokes', () => {
  it('draws a connector partway between two stills', () => {
    const project = drawLinkStory();
    const mid = elementAt(project, midTime(project), 'link');
    expect(mid.draw).toBeGreaterThan(0);
    expect(mid.draw).toBeLessThan(1);
    expect(mid.draw).toBeCloseTo(0.5, 4);
    expect(mid.flowPhase).toBeUndefined();
  });

  it('follows the edges of the cards a connector joins, including while those cards move', () => {
    const project = movingLink();
    const mid = stateAt(project, midTime(project));
    const from = mid.elements.find((item) => item.elementId === 'from-card');
    const to = mid.elements.find((item) => item.elementId === 'to-card');
    const start = elementAt(project, 0.2, 'from-card');
    const end = elementAt(project, projectDuration(project) - 0.2, 'from-card');
    if (!from || !to) throw new Error('missing cards');
    expect(from.x).toBeGreaterThan(start.x);
    expect(from.x).toBeLessThan(end.x);
    expect(connectorPoints(mid.elements, 'from-card', 'to-card')).toEqual([
      boxEdgePoint(from, boxCenter(to)),
      boxEdgePoint(to, boxCenter(from)),
    ]);
  });

  it('anchors a connector on the facing edges of two boxes side by side', () => {
    const left = { elementId: 'a', x: 0, y: 0, width: 100, height: 50, opacity: 1 };
    const right = { elementId: 'b', x: 300, y: 0, width: 100, height: 50, opacity: 1 };
    expect(connectorPoints([left, right], 'a', 'b')).toEqual([
      { x: 100, y: 25 },
      { x: 300, y: 25 },
    ]);
  });

  it('keeps the centres when the boxes overlap', () => {
    const box = { x: 0, y: 0, width: 100, height: 100, opacity: 1 };
    expect(boxEdgePoint(box, { x: 60, y: 50 })).toEqual({ x: 50, y: 50 });
  });

  it('runs a connector current with the playhead and seeks it backward', () => {
    const project = flowLinkStory();
    const at = (time: number) => elementAt(project, time, 'link').flowPhase;
    expect(at(0)).toBeCloseTo(0, 5);
    expect(at(FLOW_PERIOD_SECONDS / 2)).toBeCloseTo(0.5, 5);
    expect(at(FLOW_PERIOD_SECONDS)).toBeCloseTo(0, 5);
    expect(at(FLOW_PERIOD_SECONDS * 1.5)).toBeCloseTo(0.5, 5);
    expect(at(0.3)).toBeLessThan(at(0.6) ?? 1);
    expect(flowPhase(-0.3)).toBeCloseTo(flowPhase(FLOW_PERIOD_SECONDS - 0.3), 5);
    expect(elementAt(drawLinkStory(), 0.4, 'link').flowPhase).toBeUndefined();
  });

  it('keeps dashes inside the drawn part of a stroke', () => {
    const open = strokePaint(280, 0.5, 0.25);
    expect(open.clipLength).toBeCloseTo(140, 4);
    expect(open.dashoffset).toBeLessThan(0);
    expect(strokePaint(280, 1, 0.25).clipLength).toBeUndefined();
    expect(strokePaint(280, 0.5).dasharray.startsWith('140')).toBe(true);
  });

  it('draws branches one after another and flows only the active one', () => {
    const project = branchStory();
    const first = elementAt(project, 0.2, 'link-1');
    expect(first.draw).toBe(0);
    expect(first.flowPhase).toBeUndefined();
    const lastHold = projectDuration(project) - 0.2;
    expect(elementAt(project, lastHold, 'link-1').flowPhase).toBeUndefined();
    expect(elementAt(project, lastHold, 'link-2').draw).toBe(1);
    expect(elementAt(project, lastHold, 'link-3').flowPhase).toBeCloseTo(flowPhase(lastHold), 5);
  });

  it('draws the lane handoff while the bands stay', () => {
    const project = lanesStory();
    const before = elementAt(project, 0.2, 'lane-2');
    const mid = elementAt(project, midTime(project, 1), 'route');
    const band = elementAt(project, midTime(project, 1), 'lane-2');
    expect(mid.draw).toBeGreaterThan(0.5);
    expect(mid.draw).toBeLessThan(1);
    expect(band).toMatchObject({ x: before.x, y: before.y, width: before.width, height: before.height });
  });
});

function movingLink(): Project {
  const fromStart: ElementState = { x: 100, y: 200, width: 200, height: 200, opacity: 1 };
  const fromEnd: ElementState = { x: 500, y: 200, width: 200, height: 200, opacity: 1 };
  const to: ElementState = { x: 1000, y: 500, width: 200, height: 200, opacity: 1 };
  const link: ElementState = { x: 0, y: 0, width: 0, height: 0, opacity: 1, draw: 1 };
  const sceneId = 'scene-moving-link';
  return {
    schemaVersion: SCHEMA_VERSION,
    frame: DEMO_FRAME,
    speech: {
      segments: [
        { id: 'say-a', text: 'Before.', durationSeconds: 1.6 },
        { id: 'say-b', text: 'After.', durationSeconds: 1.6 },
      ],
    },
    story: {
      id: 'story-moving-link',
      elements: [
        { id: 'from-card', content: { kind: 'icon-label', icon: 'sun', label: 'From' } },
        { id: 'to-card', content: { kind: 'icon-label', icon: 'leaf', label: 'To' } },
        { id: 'link', content: { kind: 'connector', fromId: 'from-card', toId: 'to-card' } },
      ],
      snapshots: [
        { id: 'snap-a', title: 'Before', states: { 'from-card': fromStart, 'to-card': to, link } },
        { id: 'snap-b', title: 'After', states: { 'from-card': fromEnd, 'to-card': to, link } },
      ],
      sceneIds: [sceneId],
      scenes: {
        [sceneId]: {
          id: sceneId,
          beats: [
            { id: 'beat-a', snapshotId: 'snap-a', speechSegmentId: 'say-a' },
            { id: 'beat-b', snapshotId: 'snap-b', speechSegmentId: 'say-b' },
          ],
        },
      },
      transitions: [
        {
          id: 'move',
          fromSnapshotId: 'snap-a',
          toSnapshotId: 'snap-b',
          durationSeconds: 1.2,
          ease: 'linear',
          path: 'straight',
        },
      ],
    },
  };
}
