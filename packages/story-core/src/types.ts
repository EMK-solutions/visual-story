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

/**
 * What a slot shows. The preset places and moves the slot; this is the
 * content poured in. A React component is a renderer for one of these kinds,
 * not a value stored in the story.
 */
export type SlotContent =
  | { kind: 'icon'; icon: string }
  | { kind: 'icon-label'; icon: string; label: string }
  | { kind: 'detail'; icon: string; title: string; body: string }
  | { kind: 'text'; text: string }
  | { kind: 'copy'; title: string; body: string }
  | { kind: 'plate' }
  | { kind: 'chapter'; icon: string; label: string; title: string; body: string };

/**
 * A story element, also a filled preset slot. Identity lasts for the whole
 * story, so a transition can carry the same slot across scenes.
 *
 * `focusSnapshotId` names a still this element belongs to. A last frame that
 * stays put and swaps a side panel is `Story.menu`.
 */
export interface Element {
  id: string;
  content: SlotContent;
  focusSnapshotId?: string;
}

/**
 * One entry in a last-frame menu. The triggers stay where the frame left
 * them. Choosing an entry reveals its panels and hides the other entries' panels.
 */
export interface MenuChoice {
  id: string;
  label: string;
  triggerIds: string[];
  panelIds: string[];
}

/**
 * Built-in behaviour for the last still of a motion: playback arrives there
 * by animation, and once that still is held the triggers act as a menu.
 * Any frame layout can set this. It is not tied to one preset.
 */
export interface StoryMenu {
  snapshotId: string;
  defaultChoiceId: string;
  choices: MenuChoice[];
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
 * A held still, also called a frame. No scene id: several beats, including
 * beats in different scenes, may reference one snapshot.
 *
 * A sub-frame sets `parentSnapshotId`. The link is the story outline, not
 * the playback order. An opening frame can have one sub-frame per message
 * (a zoomed card), or a later chapter can be a sub-frame of the picture it
 * drills into. Sibling sub-frames share a parent. A chain of parents is a
 * deeper drill-down. Playback still follows beats.
 */
export interface Snapshot {
  id: string;
  title: string;
  parentSnapshotId?: string;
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

/**
 * How fast a move spends its time. Omitted means `settle`.
 *
 * - `settle` — already on screen, slow to leave and slow to land.
 * - `arrive` — enters or parks, fast then decelerates.
 * - `depart` — accelerates away. Rare for narration.
 * - `linear` — constant speed. Meters, locked groups, and very short blends.
 */
export type TransitionEase = 'linear' | 'arrive' | 'settle' | 'depart';

/** Travel path. Omitted means a straight line. `arc` is for a long relocation. */
export type TransitionPath = 'straight' | 'arc';

/** Move shared elements from one snapshot to another, including across a scene boundary. */
export interface Transition {
  id: string;
  fromSnapshotId: string;
  toSnapshotId: string;
  durationSeconds: number;
  /** Defaults to `settle` when omitted. */
  ease?: TransitionEase;
  /** Defaults to `straight` when omitted. */
  path?: TransitionPath;
}

export interface Story {
  id: string;
  elements: Element[];
  snapshots: Snapshot[];
  sceneIds: string[];
  scenes: Record<string, Scene>;
  transitions: Transition[];
  /**
   * When playback is paused on `snapshotId`, trigger elements stay in place
   * and swap `panelIds`. Earlier stills keep their authored motion.
   */
  menu?: StoryMenu;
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
  ease: TransitionEase;
  path: TransitionPath;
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
