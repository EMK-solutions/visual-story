import { readRenamedField, type Element, type Project, type StoryboardSpec } from '@visual-flow/story-core';

/**
 * What the pictures of a story were made from, for the player's inspector:
 * a storyboard spec (the use cases' v1), or a mixed-mode answer of a model (v2).
 */
export type FrameSourceInput = { kind: 'spec'; spec: StoryboardSpec } | { kind: 'mixed'; answer: unknown } | { kind: 'v3'; answer: unknown };

/** How one key snapshot was made. */
export type FrameOrigin =
  /** Code placed it from a layout of the catalogue; `source` is the key snapshot the spec or the model wrote. */
  | { mode: 'layouts'; scene: number; sceneTitle: string; layout: string; source: unknown }
  /**
   * The model wrote it: `source` is its snapshot and the elements it shows, as the model wrote them.
   * `areas` (spec v3): the picture's areas as written, a template's name or "own grid"; left out when it has none.
   */
  | { mode: 'free'; scene: number; sceneTitle: string; source: unknown; areas?: string }
  /** Nothing is known of how it was made (a hand-made or scripted story). */
  | { mode: 'unknown' };

/** Whether an element is one of the engine's kinds or something the model made itself. */
export type ElementMaker = 'built-in' | 'custom';

export interface ElementOrigin {
  id: string;
  kind: string;
  maker: ElementMaker;
  /** Why it counts as custom: its own drawing, or its own icon. */
  note?: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

const MIXED_PREFIX = /^m(\d+)-/;

/** The key snapshots of a story in the order the beats first show them. */
export function keySnapshotIds(project: Project): string[] {
  const { story } = project;
  const kinds = new Map(story.snapshots.map((snapshot) => [snapshot.id, snapshot.kind ?? 'key']));
  const seen: string[] = [];
  for (const sceneId of story.sceneIds) {
    for (const beat of story.scenes[sceneId]?.beats ?? []) {
      if (kinds.get(beat.snapshotId) === 'key' && !seen.includes(beat.snapshotId)) seen.push(beat.snapshotId);
    }
  }
  return seen;
}

/** The origin of every key snapshot of a story; key snapshots without a known origin are left out. */
export function frameOrigins(project: Project, input: FrameSourceInput | null): Map<string, FrameOrigin> {
  if (input === null) return new Map();
  if (input.kind === 'spec') return specOrigins(project, input.spec);
  return input.kind === 'v3' ? v3Origins(project, input.answer) : mixedOrigins(project, input.answer);
}

/** A spec gives one key snapshot per key snapshot it writes, in order. When the counts differ, nothing is claimed. */
function specOrigins(project: Project, spec: StoryboardSpec): Map<string, FrameOrigin> {
  const written = spec.scenes.flatMap((scene, index) => scene.snapshots.map((snapshot) => ({ snapshot, scene: index + 1, sceneTitle: scene.title })));
  return layoutsByOrder(keySnapshotIds(project), written);
}

function layoutsByOrder(
  keys: readonly string[],
  written: ReadonlyArray<{ snapshot: unknown; scene: number; sceneTitle: string }>,
): Map<string, FrameOrigin> {
  const origins = new Map<string, FrameOrigin>();
  if (keys.length !== written.length) return origins;
  keys.forEach((id, index) => {
    const { snapshot, scene, sceneTitle } = written[index];
    const layout = isRecord(snapshot) && typeof snapshot.layout === 'string' ? snapshot.layout : '?';
    origins.set(id, { mode: 'layouts', scene, sceneTitle, layout, source: snapshot });
  });
  return origins;
}

/** Joined scenes carry the prefix `m<k>-`: a free scene keeps its own snapshot ids after it, a layouts scene is matched by order. */
function mixedOrigins(project: Project, answer: unknown): Map<string, FrameOrigin> {
  const origins = new Map<string, FrameOrigin>();
  if (!isRecord(answer) || !Array.isArray(answer.scenes)) return origins;
  const keys = keySnapshotIds(project);
  answer.scenes.forEach((scene: unknown, index: number) => {
    if (!isRecord(scene)) return;
    const number = index + 1;
    const sceneTitle = typeof scene.title === 'string' ? scene.title : `Scene ${number}`;
    const snapshots = Array.isArray(scene.snapshots) ? (scene.snapshots as unknown[]) : [];
    const inScene = keys.filter((id) => Number(MIXED_PREFIX.exec(id)?.[1]) === number);
    if (scene.mode === 'layouts') {
      const written = snapshots.map((snapshot) => ({ snapshot, scene: number, sceneTitle }));
      for (const [id, origin] of layoutsByOrder(inScene, written)) origins.set(id, origin);
      return;
    }
    const elements = Array.isArray(scene.elements) ? (scene.elements as unknown[]) : [];
    for (const id of inScene) {
      const ownId = id.replace(MIXED_PREFIX, '');
      const snapshot = snapshots.find((each) => isRecord(each) && each.id === ownId);
      if (!isRecord(snapshot)) continue;
      // Shown: in its states, placed by its arrange, or brought in by its reveal (or build).
      const revealed = readRenamedField(snapshot, 'reveal', '').value;
      const shown = new Set([...(isRecord(snapshot.states) ? Object.keys(snapshot.states) : []), ...writtenIds(snapshot.arrange), ...(isRecord(revealed) ? writtenIds(revealed.steps) : [])]);
      const used = elements.filter((element) => isRecord(element) && typeof element.id === 'string' && shown.has(element.id));
      origins.set(id, { mode: 'free', scene: number, sceneTitle, source: { snapshot, elements: used } });
    }
  });
  return origins;
}

/**
 * A spec v3 answer (ADR-008) keeps its snapshot ids in the project. Its pictures are free, with or without areas; the
 * scene of a picture is the scene whose beats first show it.
 */
function v3Origins(project: Project, answer: unknown): Map<string, FrameOrigin> {
  const origins = new Map<string, FrameOrigin>();
  if (!isRecord(answer) || !Array.isArray(answer.snapshots)) return origins;
  const snapshots = answer.snapshots.filter(isRecord);
  const elements = Array.isArray(answer.elements) ? answer.elements.filter(isRecord) : [];
  const scenes = Array.isArray(answer.scenes) ? answer.scenes.filter(isRecord) : [];
  for (const id of keySnapshotIds(project)) {
    const snapshot = snapshots.find((each) => each.id === id);
    if (!snapshot) continue;
    const index = scenes.findIndex((scene) => Array.isArray(scene.beats) && scene.beats.some((beat: unknown) => isRecord(beat) && beat.snapshotId === id));
    const scene = scenes[index];
    const sceneTitle = scene && typeof scene.title === 'string' ? scene.title : `Scene ${index + 1}`;
    const shown = new Set([...(isRecord(snapshot.states) ? Object.keys(snapshot.states) : []), ...writtenIds(snapshot.contents)]);
    const used = elements.filter((element) => typeof element.id === 'string' && shown.has(element.id));
    const areas = writtenAreas(snapshot.areas);
    origins.set(id, { mode: 'free', scene: index + 1, sceneTitle, source: { snapshot, elements: used }, ...(areas ? { areas } : {}) });
  }
  return origins;
}

/** A written `areas`: its template's name, or "own grid" for a grid written out. */
function writtenAreas(value: unknown): string | undefined {
  if (!isRecord(value)) return undefined;
  return typeof value.template === 'string' ? value.template : 'own grid';
}

/**
 * Every id in a written `arrange` (its groups' `ids`), `build` steps, or v3 `contents` (each area's `ids`, its `free`
 * boxes, a diagram's `main`, `inputs` and `outputs`), however deep.
 */
function writtenIds(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(writtenIds);
  if (!isRecord(value)) return [];
  if (!('ids' in value) && !('free' in value) && !('diagram' in value)) return Object.values(value).flatMap((entry) => (isRecord(entry) ? writtenIds(entry) : []));
  const free = isRecord(value.free) ? Object.keys(value.free) : [];
  return [...writtenIds(value.ids), ...free, ...writtenIds(value.main), ...writtenIds(value.inputs), ...writtenIds(value.outputs)];
}

/** One element: the engine's kind, or the model's own drawing or icon. */
export function elementOrigin(element: Element): ElementOrigin {
  const { content } = element;
  if (content.kind === 'drawing') return { id: element.id, kind: content.kind, maker: 'custom', note: 'its own drawing' };
  if ('icon' in content && typeof content.icon === 'string' && content.icon.startsWith('custom:')) {
    return { id: element.id, kind: content.kind, maker: 'custom', note: `its own icon ${content.icon}` };
  }
  return { id: element.id, kind: content.kind, maker: 'built-in' };
}

/** The elements a snapshot shows (opacity above 0), with how each was made. */
export function shownElements(project: Project, snapshotId: string): ElementOrigin[] {
  const snapshot = project.story.snapshots.find((each) => each.id === snapshotId);
  if (!snapshot) return [];
  return project.story.elements.filter((element) => (snapshot.states[element.id]?.opacity ?? 0) > 0).map(elementOrigin);
}
