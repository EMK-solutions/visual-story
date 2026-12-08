import { SCHEMA_VERSION, type Project } from './types';
import { validateProject } from './validate';

/** A project document that failed validation. `issues` lists every problem found. */
export class ProjectValidationError extends Error {
  readonly issues: string[];

  constructor(issues: string[]) {
    const shown = issues.slice(0, 5).join('; ');
    const more = issues.length > 5 ? ` (+${issues.length - 5} more)` : '';
    super(`Project is not valid: ${shown}${more}`);
    this.name = 'ProjectValidationError';
    this.issues = issues;
  }
}

/** Parse, migrate and validate a project document from a JSON string. */
export function loadProject(json: string): Project {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error('Project JSON is not valid JSON');
  }
  return parseProject(parsed);
}

/** Migrate and validate an already parsed project document. */
export function parseProject(value: unknown): Project {
  const result = validateProject(migrateProject(value));
  if (!result.ok) throw new ProjectValidationError(result.issues);
  return result.project;
}

/**
 * Bring an older document to the current schema. Version 1 stored `kind` on the
 * beat; version 2 stores it on the snapshot. A snapshot becomes interim only when
 * every beat that uses it was interim.
 */
export function migrateProject(value: unknown): unknown {
  if (!isRecord(value) || value.schemaVersion !== 1) return value;
  const story = isRecord(value.story) ? value.story : null;
  if (!story || !isRecord(story.scenes) || !Array.isArray(story.snapshots)) {
    return { ...value, schemaVersion: SCHEMA_VERSION };
  }
  const uses = new Map<string, boolean[]>();
  const scenes: Record<string, unknown> = {};
  for (const [sceneId, scene] of Object.entries(story.scenes)) {
    if (!isRecord(scene) || !Array.isArray(scene.beats)) {
      scenes[sceneId] = scene;
      continue;
    }
    const beats = scene.beats.map((beat: unknown) => {
      if (!isRecord(beat)) return beat;
      const { kind, ...rest } = beat;
      if (typeof rest.snapshotId === 'string') {
        uses.set(rest.snapshotId, [...(uses.get(rest.snapshotId) ?? []), kind === 'interim']);
      }
      return rest;
    });
    scenes[sceneId] = { ...scene, beats };
  }
  const snapshots = story.snapshots.map((snapshot: unknown) => {
    if (!isRecord(snapshot) || typeof snapshot.id !== 'string') return snapshot;
    const interim = uses.get(snapshot.id);
    return interim && interim.length > 0 && interim.every(Boolean) ? { ...snapshot, kind: 'interim' } : snapshot;
  });
  return { ...value, schemaVersion: SCHEMA_VERSION, story: { ...story, scenes, snapshots } };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
