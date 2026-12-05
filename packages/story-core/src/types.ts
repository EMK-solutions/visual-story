/** In-memory story document. Loadable from JSON. No database. */

export const SCHEMA_VERSION = 1;

export interface Frame {
  aspectRatio: string;
  designWidth: number;
  designHeight: number;
}

/** Desktop frame used by the first stories. */
export const DEMO_FRAME: Frame = {
  aspectRatio: '16:9',
  designWidth: 1920,
  designHeight: 1080,
};

export type ElementKind = 'card';

/**
 * A story element. Identity lasts for the whole story, so a transition can
 * carry the same card across scenes.
 */
export interface Element {
  id: string;
  kind: ElementKind;
  icon: string;
  label: string;
}

/** Box in the frame's coordinate space. The renderer turns a delta into translate and scale. */
export interface ElementState {
  x: number;
  y: number;
  width: number;
  height: number;
  opacity: number;
}

/**
 * A held still. No scene id: several beats, including beats in different
 * scenes, may reference one snapshot.
 */
export interface Snapshot {
  id: string;
  states: Record<string, ElementState>;
}

/** The place a still is used: one snapshot and one speech segment. */
export interface Beat {
  id: string;
  snapshotId: string;
  speechSegmentId: string;
}

export interface Scene {
  id: string;
  beats: Beat[];
}

export interface SpeechSegment {
  id: string;
  text: string;
  durationSeconds: number;
}

export interface Speech {
  segments: SpeechSegment[];
}

/** Move shared elements from one snapshot to another, including across a scene boundary. */
export interface Transition {
  id: string;
  fromSnapshotId: string;
  toSnapshotId: string;
  durationSeconds: number;
}

export interface Story {
  id: string;
  elements: Element[];
  snapshots: Snapshot[];
  sceneIds: string[];
  scenes: Record<string, Scene>;
  transitions: Transition[];
}

export interface Project {
  schemaVersion: number;
  frame: Frame;
  story: Story;
  speech: Speech;
}

export interface ElementFrameState extends ElementState {
  elementId: string;
  visible: boolean;
}

/** Every story element's box at one instant. Absent elements are hidden. */
export interface FrameState {
  timeSeconds: number;
  elements: ElementFrameState[];
}

export interface HoldSegment {
  kind: 'hold';
  snapshotId: string;
  speechSegmentId: string;
  beatId: string;
  sceneId: string;
  startSeconds: number;
  durationSeconds: number;
}

export interface TransitionSegment {
  kind: 'transition';
  transitionId: string;
  fromSnapshotId: string;
  toSnapshotId: string;
  startSeconds: number;
  durationSeconds: number;
}

export type TimelineSegment = HoldSegment | TransitionSegment;

export interface Timeline {
  segments: TimelineSegment[];
  durationSeconds: number;
}

/** Translate and scale from a resting box. Layout properties stay on the resting box. */
export interface RestingTransform {
  translateX: number;
  translateY: number;
  scaleX: number;
  scaleY: number;
  opacity: number;
}
