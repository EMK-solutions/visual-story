import { SCHEMA_VERSION, type Project } from './types';

/** Parse a project document from a JSON string. */
export function loadProject(json: string): Project {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error('Project JSON is not valid JSON');
  }
  assertProject(parsed);
  return parsed;
}

function assertProject(value: unknown): asserts value is Project {
  if (!isRecord(value)) throw new Error('Project must be an object');
  if (value.schemaVersion !== SCHEMA_VERSION) {
    throw new Error(`Unsupported schema version: ${String(value.schemaVersion)}`);
  }
  assertFrame(value.frame);
  assertStory(value.story);
  assertSpeech(value.speech);
}

function assertFrame(value: unknown): void {
  if (!isRecord(value)) throw new Error('Project.frame must be an object');
  if (typeof value.aspectRatio !== 'string' || value.aspectRatio.length === 0) {
    throw new Error('Frame.aspectRatio must be a string');
  }
  assertFiniteNumber(value.designWidth, 'Frame.designWidth');
  assertFiniteNumber(value.designHeight, 'Frame.designHeight');
}

function assertStory(value: unknown): void {
  if (!isRecord(value)) throw new Error('Project.story must be an object');
  if (typeof value.id !== 'string') throw new Error('Story.id must be a string');
  if (!Array.isArray(value.elements)) throw new Error('Story.elements must be an array');
  if (!Array.isArray(value.snapshots)) throw new Error('Story.snapshots must be an array');
  if (!Array.isArray(value.sceneIds)) throw new Error('Story.sceneIds must be an array');
  if (!Array.isArray(value.transitions)) throw new Error('Story.transitions must be an array');
  for (const transition of value.transitions) {
    if (!isRecord(transition)) throw new Error('Story.transitions must be objects');
    assertEase(transition.ease, typeof transition.id === 'string' ? transition.id : 'transition');
    assertPath(transition.path, typeof transition.id === 'string' ? transition.id : 'transition');
  }
  if (!isRecord(value.scenes)) throw new Error('Story.scenes must be an object');
  for (const sceneId of value.sceneIds) {
    if (typeof sceneId !== 'string') throw new Error('Story.sceneIds must be strings');
    const scene = value.scenes[sceneId];
    if (!isRecord(scene) || !Array.isArray(scene.beats)) {
      throw new Error(`Story is missing scene "${sceneId}"`);
    }
  }
}

function assertSpeech(value: unknown): void {
  if (!isRecord(value) || !Array.isArray(value.segments)) {
    throw new Error('Project.speech.segments must be an array');
  }
  for (const segment of value.segments) {
    if (!isRecord(segment) || typeof segment.id !== 'string') {
      throw new Error('Speech segment is missing an id');
    }
    assertFiniteNumber(segment.durationSeconds, `Speech segment "${segment.id}" duration`);
  }
}

const TRANSITION_EASES = new Set(['linear', 'arrive', 'settle', 'depart']);
const TRANSITION_PATHS = new Set(['straight', 'arc']);

function assertEase(value: unknown, id: string): void {
  if (value === undefined) return;
  if (typeof value !== 'string' || !TRANSITION_EASES.has(value)) {
    throw new Error(`Transition "${id}" has an unknown ease`);
  }
}

function assertPath(value: unknown, id: string): void {
  if (value === undefined) return;
  if (typeof value !== 'string' || !TRANSITION_PATHS.has(value)) {
    throw new Error(`Transition "${id}" has an unknown path`);
  }
}

function assertFiniteNumber(value: unknown, label: string): void {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${label} must be a finite number`);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
