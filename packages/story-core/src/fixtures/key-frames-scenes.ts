import type { FreeSegment } from '../free/faults';
import type { RunScene } from '../key-frames/scene-run';
import type { SceneNote } from '../voice/scene-notes';
import { KEY_FRAMES_FIXTURES, type KeyFramesFixture } from './key-frames';

/**
 * A run of scenes (SS P5) on the parcel storyboard: a new scene *At the sorting hall* between its two scenes, which
 * keep their key frames. Plain data, as a model would answer; for tests, the guide and the studio.
 */

export interface KeyFramesScenesFixture {
  base: KeyFramesFixture;
  /** The segments of the new story, `s1` to `s6`. */
  segments: FreeSegment[];
  /** The author's scenes of the new story. */
  scenes: SceneNote[];
  /** The scenes of the run: kept, made, kept. */
  run: RunScene[];
  /** The model's answer: its changes only, with the hint for `p3` in `hints`. */
  changes: Record<string, unknown>;
  /** The whole storyboard with the changes merged in. */
  answer: Record<string, unknown>;
}

type Json = Record<string, unknown>;
const PARCEL = KEY_FRAMES_FIXTURES.parcel;
const [WAREHOUSE_NOTE, DELIVERY_NOTE] = PARCEL.scenes;
const [P1, P2, P3, P4] = PARCEL.answer.snapshots as Json[];
const [WAREHOUSE] = PARCEL.answer.scenes as Json[];

const TEXTS = [
  PARCEL.segments[0].text,
  PARCEL.segments[1].text,
  'By evening it reaches the sorting hall.',
  'There it is loaded onto the right van.',
  PARCEL.segments[2].text,
  PARCEL.segments[3].text,
];

const icon = (id: string, name: string): Json => ({ id, tone: 'primary', content: { kind: 'icon', icon: `lucide:${name}`, shape: 'circle' } });
const beat = (id: string, snapshotId: string, speechSegmentId: string): Json => ({ id, snapshotId, speechSegmentId });
const row = (ids: string[]): Json => ({ main: { arrange: 'row', ids } });

const NEW_ELEMENTS = [icon('sorting-hall', 'factory'), icon('van', 'truck')];
const NEW_FRAMES: Json[] = [
  {
    id: 'h1',
    title: 'The sorting hall',
    areas: { template: 'header-main' },
    contents: row(['parcel', 'sorting-hall']),
    hint: { moves: ['move', 'replace'], text: "The parcel goes on while the sorting hall takes the warehouse's place.", keeps: ['parcel'] },
  },
  {
    id: 'h2',
    title: 'Onto the van',
    areas: { template: 'header-main' },
    contents: row(['sorting-hall', 'parcel', 'van']),
    hint: { moves: ['build'], text: 'The parcel moves between the hall and the van that appears.', keeps: ['parcel', 'sorting-hall'] },
  },
];
const NEW_SCENE: Json = { id: 'scene-1', title: 'At the sorting hall', beats: [beat('h1', 'h1', 's3'), beat('h2', 'h2', 's4')] };
const P3_HINT: Json = { moves: ['move', 'replace'], text: "The parcel leaves the hall while the customer's house takes the van's place.", keeps: ['parcel'] };

/** The parcel storyboard with a scene added between its two scenes. */
export const KEY_FRAMES_SCENES_FIXTURE: KeyFramesScenesFixture = {
  base: PARCEL,
  segments: TEXTS.map((text, index) => ({ id: `s${index + 1}`, text })),
  scenes: [
    WAREHOUSE_NOTE,
    { title: 'At the sorting hall', description: 'The parcel is sorted and loaded onto a van.', first: 3, last: 4 },
    { ...DELIVERY_NOTE, first: 5, last: 6 },
  ],
  run: [
    { kind: 'keep', sceneId: 'warehouse', first: 1 },
    { kind: 'make', sceneId: 'scene-1', title: 'At the sorting hall', first: 3, last: 4 },
    { kind: 'keep', sceneId: 'delivery', first: 5 },
  ],
  changes: { elements: NEW_ELEMENTS, snapshots: NEW_FRAMES, scenes: [NEW_SCENE], hints: { p3: P3_HINT } },
  answer: {
    ...PARCEL.answer,
    elements: [...(PARCEL.answer.elements as Json[]), ...NEW_ELEMENTS],
    // The header p3 took over from p1 is written into it.
    snapshots: [P1, P2, ...NEW_FRAMES, { ...P3, contents: { ...row(['parcel', 'house']), header: { ids: ['title'] } }, hint: P3_HINT }, P4],
    scenes: [WAREHOUSE, NEW_SCENE, { id: 'delivery', title: 'On the road', beats: [beat('b3', 'p3', 's5'), beat('b4', 'p4', 's6')] }],
  },
};
