import { describe, expect, it } from 'vitest';
import type { Staging } from '../staging/types';
import { frameOfViewport, projectViews, stillView, viewFrame, viewOf, viewportOf, windowShift, zoomWidth, type StillView } from '../staging/viewport';
import { DEMO_FRAME, SCHEMA_VERSION, VERTICAL_FRAME, type Camera, type Frame, type Project, type Snapshot } from '../types';

interface Picture {
  id: string;
  staging?: Staging;
  camera?: Camera;
}

const SPEAKER: Staging = { kind: 'speaker' };
const BESIDE: Staging = { kind: 'beside', side: 'left' };
const BESIDE_VIEW = { x: 768, y: 0, width: 1152, height: 1080 };
const OUTPUT_VIEW = { x: 0, y: 0, width: 1920, height: 1080 };

/** A story whose scenes use the pictures as listed in `scenes`; the snapshots keep the order of `pictures`. */
function story(pictures: Picture[], scenes: string[][] = [pictures.map(({ id }) => id)], frame: Frame = DEMO_FRAME): Project {
  const sceneIds = scenes.map((_, index) => `scene-${index}`);
  return {
    schemaVersion: SCHEMA_VERSION,
    frame,
    speech: { segments: [{ id: 's', text: 'Words.', durationSeconds: 1 }] },
    story: {
      id: 'views',
      elements: [],
      snapshots: pictures.map((picture) => ({ title: picture.id, states: {}, ...picture })),
      sceneIds,
      scenes: Object.fromEntries(
        scenes.map((ids, scene) => [`scene-${scene}`, { id: `scene-${scene}`, beats: ids.map((snapshotId, beat) => ({ id: `b-${scene}-${beat}`, snapshotId, speechSegmentId: 's' })) }]),
      ),
      transitions: [],
    },
  };
}

function snapshotOf(project: Project, id: string): Snapshot {
  const snapshot = project.story.snapshots.find((each) => each.id === id);
  if (!snapshot) throw new Error(`missing ${id}`);
  return snapshot;
}

const viewIn = (project: Project, id: string): StillView => viewOf(project, snapshotOf(project, id));

describe('the view of a picture', () => {
  it('without a camera shows the size of its viewport', () => {
    const project = story([{ id: 'a' }, { id: 'b', staging: BESIDE }]);
    expect(viewIn(project, 'a')).toEqual({ viewport: OUTPUT_VIEW, camera: OUTPUT_VIEW });
    expect(viewIn(project, 'b')).toEqual({ viewport: BESIDE_VIEW, camera: { x: 0, y: 0, width: 1152, height: 1080 } });
  });

  it('keeps the camera of the picture', () => {
    const camera: Camera = { x: 10, y: 20, width: 576, height: 540 };
    expect(viewIn(story([{ id: 'b', staging: BESIDE, camera }]), 'b')).toEqual({ viewport: BESIDE_VIEW, camera });
  });
});

describe('the view of a picture that the speaker fills', () => {
  const zoomed: Camera = { x: 100, y: 0, width: 576, height: 540 };
  const beside: Picture = { id: 'beside', staging: BESIDE, camera: zoomed };
  const speaker: Picture = { id: 'speaker', staging: SPEAKER };
  const content: Picture = { id: 'content' };

  it('is that of the picture before it, with its camera', () => {
    expect(viewIn(story([beside, speaker, content]), 'speaker')).toEqual({ viewport: BESIDE_VIEW, camera: zoomed });
    expect(viewIn(story([content, speaker, beside]), 'speaker').viewport).toEqual(OUTPUT_VIEW);
  });

  it('is that of the picture after it at the opening, and of the one before at the end', () => {
    expect(viewIn(story([speaker, beside, content]), 'speaker')).toEqual({ viewport: BESIDE_VIEW, camera: zoomed });
    expect(viewIn(story([content, beside, speaker]), 'speaker')).toEqual({ viewport: BESIDE_VIEW, camera: zoomed });
  });

  it('is decided by its first use when several beats use it', () => {
    expect(viewIn(story([beside, speaker, content], [['content', 'speaker', 'beside', 'speaker']]), 'speaker').viewport).toEqual(OUTPUT_VIEW);
  });

  it('passes over other pictures that the speaker fills', () => {
    const second: Picture = { id: 'second', staging: SPEAKER };
    expect(viewIn(story([content, beside, speaker, second]), 'second').viewport).toEqual(BESIDE_VIEW);
    expect(viewIn(story([speaker, second, beside]), 'speaker').viewport).toEqual(BESIDE_VIEW);
  });

  it('goes by the list of stills when no beat uses it', () => {
    expect(viewIn(story([beside, speaker, content], [['content']]), 'speaker').viewport).toEqual(BESIDE_VIEW);
    expect(viewIn(story([speaker, beside, content], [['content']]), 'speaker').viewport).toEqual(BESIDE_VIEW);
  });

  it('is the whole output when the story has nothing else', () => {
    expect(viewIn(story([speaker]), 'speaker')).toEqual({ viewport: OUTPUT_VIEW, camera: OUTPUT_VIEW });
  });

  it('follows the order of the scenes, not that of the stills', () => {
    const project = story([content, speaker, beside], [['beside'], ['speaker', 'content']]);
    expect(viewIn(project, 'speaker').viewport).toEqual(BESIDE_VIEW);
  });

  it('is the only one that asks for the playing order', () => {
    const project = story([content, beside]);
    const source = { ...projectViews(project), playback: () => { throw new Error('asked'); } };
    expect(stillView(source, content).viewport).toEqual(OUTPUT_VIEW);
    expect(stillView(source, beside).viewport).toEqual(BESIDE_VIEW);
  });
});

describe('viewFrame', () => {
  it.each<[string, Staging | undefined]>([
    ['none', undefined],
    ['content', { kind: 'content' }],
    ['over', { kind: 'over', corner: 'bottom-left' }],
  ])('is the very frame of the project for a picture with staging: %s', (_name, staging) => {
    const project = story([{ id: 'a', ...(staging ? { staging } : {}) }]);
    expect(viewFrame(project, snapshotOf(project, 'a'))).toBe(project.frame);
  });

  it('has the size of the viewport otherwise', () => {
    const wide = story([{ id: 'a', staging: BESIDE }]);
    expect(viewFrame(wide, snapshotOf(wide, 'a'))).toEqual({ aspectRatio: '1152:1080', designWidth: 1152, designHeight: 1080 });
    const tall = story([{ id: 'a', staging: { kind: 'stacked', speaker: 'top' } }], undefined, VERTICAL_FRAME);
    expect(viewFrame(tall, snapshotOf(tall, 'a'))).toEqual({ aspectRatio: '1080:960', designWidth: 1080, designHeight: 960 });
    expect(viewportOf(tall, snapshotOf(tall, 'a'))).toEqual({ x: 0, y: 960, width: 1080, height: 960 });
  });

  it('frameOfViewport gives the output back for a viewport of its size', () => {
    expect(frameOfViewport(OUTPUT_VIEW, DEMO_FRAME)).toBe(DEMO_FRAME);
  });
});

describe('comparing views', () => {
  const content = viewIn(story([{ id: 'a' }]), 'a');
  const beside = viewIn(story([{ id: 'b', staging: BESIDE }]), 'b');
  const at = (view: StillView, camera: Camera): StillView => ({ ...view, camera });

  it('zoomWidth is the width of the camera where the viewport has the width of the output', () => {
    expect(zoomWidth(at(content, { x: 0, y: 0, width: 777.7, height: 437.45 }), DEMO_FRAME)).toBe(777.7);
  });

  it('zoomWidth compares scale: a narrower viewport is no zoom', () => {
    expect(zoomWidth(beside, DEMO_FRAME)).toBeCloseTo(1920, 9);
    expect(zoomWidth(at(beside, { x: 0, y: 0, width: 576, height: 540 }), DEMO_FRAME)).toBeCloseTo(960, 9);
  });

  it('windowShift is 0 between beside and content without cameras', () => {
    expect(windowShift(beside, content)).toBe(0);
    expect(windowShift(content, beside)).toBe(0);
  });

  it('windowShift is the distance of the centres for viewports of one size', () => {
    expect(windowShift(at(content, { x: 0, y: 0, width: 960, height: 540 }), at(content, { x: 300, y: 400, width: 960, height: 540 }))).toBe(500);
  });

  it('windowShift is how far the smaller window reaches outside after a change of size', () => {
    expect(windowShift(content, at(beside, { x: 1068, y: 0, width: 1152, height: 1080 }))).toBe(300);
    expect(windowShift(at(beside, { x: -300, y: 400, width: 1152, height: 1080 }), content)).toBe(500);
  });
});
