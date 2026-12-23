import { describe, expect, it } from 'vitest';
import { frameLabels, type FrameLabels } from '../frame-labels';
import { getMap } from '../maps';
import { projectLonLat } from '../maps/projection';
import { projectOutlines } from '../maps/project-maps';
import { TILT, scaleAtFoot, seenBoxes, seenFrame, tiltPlane } from '../maps/tilt';
import { toRelative } from '../nesting';
import type { Staging } from '../staging/types';
import { frameOfViewport } from '../staging/viewport';
import { resolveTimeline, stateAt } from '../timeline';
import { DEMO_FRAME, SCHEMA_VERSION, VERTICAL_FRAME, type Camera, type Element, type ElementState, type Frame, type Project, type Snapshot } from '../types';
import { arrivingItems, shownIn } from '../voice/arrivals';
import { withVoice } from './voice-helpers';

const BESIDE: Staging = { kind: 'beside', side: 'left' };
const SPEAKER: Staging = { kind: 'speaker' };
const IN_BESIDE = 1080 / 1152;

const box = (x: number, y: number, width: number, height: number, extra: Partial<ElementState> = {}): ElementState => ({ x, y, width, height, opacity: 1, ...extra });
const card = (id: string): Element => ({ id, content: { kind: 'icon-label', icon: 'star', label: id } });

type Picture = Pick<Snapshot, 'states' | 'camera' | 'staging'>;

/** Pictures p1, p2, …, each held 2 s with a move of 1 s into the next. */
function story(elements: Element[], pictures: Picture[], frame: Frame = DEMO_FRAME): Project {
  const snapshots = pictures.map((picture, index): Snapshot => ({ id: `p${index + 1}`, title: `P${index + 1}`, ...picture }));
  return {
    schemaVersion: SCHEMA_VERSION,
    frame,
    speech: { segments: snapshots.map((_, index) => ({ id: `s${index + 1}`, text: 'Words.', durationSeconds: 2 })) },
    story: {
      id: 'readers',
      elements,
      snapshots,
      transitions: snapshots.slice(1).map(({ id }, index) => ({ id: `m${index + 1}`, fromSnapshotId: `p${index + 1}`, toSnapshotId: id, durationSeconds: 1 })),
      sceneIds: ['main'],
      scenes: { main: { id: 'main', beats: snapshots.map(({ id }, index) => ({ id: `b${index + 1}`, snapshotId: id, speechSegmentId: `s${index + 1}` })) } },
    },
  };
}

describe('the labels of a frame compare how close two pictures are', () => {
  const states = { a: box(200, 300, 300, 300), b: box(600, 300, 300, 300) };
  const labels = (...pictures: Array<Omit<Picture, 'states'>>): FrameLabels[] => frameLabels(story([card('a'), card('b')], pictures.map((picture) => ({ states, ...picture }))));
  const moves = (...pictures: Array<Omit<Picture, 'states'>>): string[] => labels(...pictures).map(({ moveIn }) => moveIn);

  it('does not call a wider viewport a zoom, or a narrower one', () => {
    expect(moves({ staging: BESIDE }, {}, { staging: BESIDE })).toEqual(['first', 'changes', 'changes']);
  });

  it('finds a zoom and a travel across the change', () => {
    expect(moves({ staging: BESIDE }, { camera: { x: 0, y: 0, width: 960, height: 540 } }, { staging: BESIDE })).toEqual(['first', 'zoom-in', 'zoom-out']);
    expect(moves({}, { staging: BESIDE, camera: { x: 2000, y: 0, width: 1152, height: 1080 } })).toEqual(['first', 'travel']);
  });

  it('gives the role by the zoom, not by the width of the camera', () => {
    const close: Camera = { x: 0, y: 0, width: 576, height: 576 * IN_BESIDE };
    expect(labels({}, { staging: BESIDE }, { staging: BESIDE, camera: close }, {}).map(({ role }) => role)).toEqual(['opening', 'overview', 'detail', 'closing']);
  });
});

describe('the eye of a tilted map', () => {
  const full = ({ designWidth, designHeight }: Frame): Camera => ({ x: 0, y: 0, width: designWidth, height: designHeight });
  const frameOf = (width: number, height: number): Frame => ({ aspectRatio: `${width}:${height}`, designWidth: width, designHeight: height });

  it('stands where it stood in a 16:9 frame', () => {
    for (const tilt of [20, 40, 45, 55]) {
      const angle = (tilt * Math.PI) / 180;
      expect(scaleAtFoot(DEMO_FRAME, tilt)).toBe(1 + (540 / 2200) * Math.tan(angle));
      expect(tiltPlane(full(DEMO_FRAME), DEMO_FRAME, tilt).toFrame({ x: 0, y: 1080 }).scale).toBe(2200 / (2200 - 540 * Math.sin(angle)));
    }
  });

  it('is as far away in a viewport beside the speaker', () => {
    const beside = frameOf(1152, 1080);
    expect(scaleAtFoot(beside, TILT.most)).toBe(scaleAtFoot(DEMO_FRAME, TILT.most));
    for (const y of [0, 300, 1080]) {
      expect(tiltPlane(full(beside), beside, 45).toFrame({ x: 576, y }).scale).toBe(tiltPlane(full(DEMO_FRAME), DEMO_FRAME, 45).toFrame({ x: 960, y }).scale);
    }
  });

  it.each([[1080, 960], [1080, 1920], [1152, 1080]])('sees no horizon in %i × %i at the greatest tilt', (width, height) => {
    const frame = frameOf(width, height);
    const plane = tiltPlane(full(frame), frame, TILT.most);
    const angle = (TILT.most * Math.PI) / 180;
    // The horizon is seen at eye / tan(tilt) above the middle: outside the frame.
    const eye = 1 / ((1 - 1 / plane.toFrame({ x: 0, y: height }).scale) / ((height / 2) * Math.sin(angle)));
    expect(eye / Math.tan(angle)).toBeGreaterThan(height / 2);
    const top = plane.toFrame({ x: 0, y: 0 });
    expect([top.x, top.y, top.scale].every(Number.isFinite)).toBe(true);
    expect(plane.nearEdge).toBeGreaterThan(height);
    expect(Number.isFinite(plane.nearEdge)).toBe(true);
  });
});

describe('a map through a change of layout', () => {
  const index = getMap('western-europe')!;
  const shape = index.height / index.width;
  const ELEMENTS: Element[] = [
    { id: 'europe', content: { kind: 'map', map: 'western-europe' } },
    { id: 'zurich', parentId: 'europe', content: { kind: 'marker', lon: 8.54, lat: 47.38, nameId: 'zurich-name' } },
    { id: 'zurich-name', parentId: 'europe', content: { kind: 'text', text: 'Zurich' } },
  ];
  const at = projectLonLat(index, 8.54, 47.38);
  /** The map with its left edge at x, the marker on Zurich and its name to the right. */
  function onMap(x: number, width: number, tilt?: number): Record<string, ElementState> {
    const place = { x: (at.x / index.width) * width, y: (at.y / index.height) * width * shape };
    const europe = box(x, 0, width, width * shape, tilt === undefined ? {} : { tilt });
    const inMap = (state: ElementState): ElementState => toRelative({ ...state, x: state.x + x }, europe);
    return { europe, zurich: inMap(box(place.x - 12, place.y - 12, 24, 24)), 'zurich-name': inMap(box(place.x + 20, place.y - 20, 160, 40)) };
  }
  const SAMPLES = Array.from({ length: 10 }, (_, sample) => 2 + (sample + 0.5) / 10);

  const boxesAt = (project: Project, seconds: number, isSeen = false): Map<string, ElementState> => {
    const frame = stateAt(project, seconds);
    return new Map((isSeen ? seenFrame(project, frame) : frame).elements.map((state) => [state.elementId, state]));
  };

  it('keeps a marker and its name on their place, there and back', () => {
    const project = story(ELEMENTS, [{ staging: BESIDE, states: onMap(0, 1152) }, { states: onMap(0, 1920) }, { staging: BESIDE, states: onMap(0, 1152) }]);
    for (const seconds of [...SAMPLES, ...SAMPLES.map((each) => each + 3)]) {
      const boxes = boxesAt(project, seconds);
      const [map, marker, name] = ['europe', 'zurich', 'zurich-name'].map((id) => boxes.get(id)!);
      expect(marker.x + marker.width / 2).toBeCloseTo(map.x + (at.x / index.width) * map.width, 6);
      expect(marker.y + marker.height / 2).toBeCloseTo(map.y + (at.y / index.height) * map.height, 6);
      // 32 at both ends; in between the two sizes blend, as in every move of a map.
      expect(name.x - marker.x).toBeGreaterThan(31.9);
      expect(name.x - marker.x).toBeLessThan(35);
    }
  });

  it('puts the marker of a tilted map at its place in the viewport of the moment', () => {
    const project = story(ELEMENTS, [{ staging: BESIDE, states: onMap(0, 1920, 45) }, { states: onMap(0, 1920, 45) }]);
    const resting = boxesAt(project, 1, true).get('zurich')!;
    const world = Object.fromEntries(boxesAt(project, 1));
    const camera = stateAt(project, 1).camera;
    expect(resting).toEqual(seenBoxes(ELEMENTS, world, camera, frameOfViewport({ x: 0, y: 0, width: 1152, height: 1080 }, DEMO_FRAME)).zurich);
    expect(resting.x).not.toBeCloseTo(seenBoxes(ELEMENTS, world, camera, DEMO_FRAME).zurich.x, 0);
    for (const seconds of SAMPLES) {
      const frame = stateAt(project, seconds);
      const boxes = Object.fromEntries(frame.elements.map((state) => [state.elementId, state]));
      const moment = frameOfViewport(frame.viewport, DEMO_FRAME);
      const expected = seenBoxes(ELEMENTS, boxes, frame.camera, moment).zurich;
      expect(boxesAt(project, seconds, true).get('zurich')).toEqual(expected);
    }
  });

  it('asks for fine outlines by the size on the output, and not for a picture under the speaker', () => {
    const detail = (picture: Omit<Picture, 'states'>, width: number): string => projectOutlines(story(ELEMENTS, [{ states: onMap(0, width), ...picture }, { states: onMap(0, 1000) }]))[0].detail;
    // 2500 px on the output is 1.3 times as wide as it, though more than twice as wide as the viewport.
    expect(detail({ staging: BESIDE }, 2500)).toBe('coarse');
    expect(detail({ staging: BESIDE }, 4000)).toBe('fine');
    expect(detail({ staging: BESIDE, camera: { x: 0, y: 0, width: 576, height: 540 } }, 2000)).toBe('fine');
    expect(detail({}, 4000)).toBe('fine');
    expect(detail({ staging: SPEAKER }, 4000)).toBe('coarse');
  });
});

describe('items that wait for their word', () => {
  const ITEMS = [card('one'), card('two')];
  const waiting = { one: box(200, 300, 300, 300, { opacity: 0 }), two: box(600, 300, 300, 300, { opacity: 0 }) };
  const there = { one: box(200, 300, 300, 300), two: box(600, 300, 300, 300) };
  const move = { fromSnapshotId: 'p1', toSnapshotId: 'p2' };
  const idsOf = (project: Project): string[] => arrivingItems(project, move, 'p1').map(({ id }) => id);

  it('are not shown beside the viewport, or under the speaker', () => {
    const outside = { one: there.one, two: box(1300, 300, 300, 300) };
    const project = story(ITEMS, [{ staging: BESIDE, states: outside }, { states: outside }, { staging: SPEAKER, states: outside }, { staging: { kind: 'stacked', speaker: 'top' }, states: { one: there.one, two: box(200, 1000, 300, 300) } }]);
    expect(project.story.snapshots.slice(0, 3).map((snapshot) => [...shownIn(project, snapshot)])).toEqual([['one'], ['one', 'two'], []]);
    const tall = { ...project, frame: VERTICAL_FRAME };
    expect([...shownIn(tall, project.story.snapshots[3])]).toEqual(['one']);
  });

  it('arrive one by one in one layout, and with the layout when it changes', () => {
    expect(idsOf(story(ITEMS, [{ staging: BESIDE, states: waiting }, { staging: { ...BESIDE, share: 60 }, states: there }]))).toEqual(['one', 'two']);
    expect(idsOf(story(ITEMS, [{ staging: BESIDE, states: waiting }, { states: there }]))).toEqual([]);
    expect(idsOf(story(ITEMS, [{ staging: SPEAKER, states: waiting }, { states: there }]))).toEqual([]);
  });

  it('never stretch a change of layout, whatever the cues say', () => {
    const cues = [{ elementId: 'one', startSeconds: 4.6, endSeconds: 5.2 }, { elementId: 'two', startSeconds: 6, endSeconds: 6.6 }];
    const moveSeconds = (staging: Staging | undefined): number | undefined => {
      const project = story(ITEMS, [{ staging: BESIDE, states: waiting }, { ...(staging ? { staging } : {}), states: there }]);
      const spoken = withVoice(project, { durationSeconds: 10, beats: [{ beatId: 'b1', startSeconds: 0 }, { beatId: 'b2', startSeconds: 4, cues }] });
      return resolveTimeline(spoken).segments.find(({ kind }) => kind === 'transition')?.durationSeconds;
    };
    expect(moveSeconds(BESIDE)).toBeCloseTo(2.6, 9);
    expect(moveSeconds(undefined)).toBeCloseTo(1, 9);
  });
});
