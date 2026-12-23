import { ProjectValidationError, parseProject } from '../load';
import { DEMO_FRAME, type Frame, type Project } from '../types';
import { splitSegments } from '../voice/narration';
import { freeFaults, type FreeSegment } from './faults';
import { compactPanels, expandFreeScene } from './helpers';
import { panelRooms } from './design-faults';

type Json = Record<string, unknown>;

/** The words as numbered segments `s1` to `sN`. */
export function freeSegments(words: string): FreeSegment[] {
  return splitSegments(words).map(({ text }, index) => ({ id: `s${index + 1}`, text }));
}

export type FreeAssembly = { ok: true; project: Project } | { ok: false; faults: string[] };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const KEYS = ['elements', 'snapshots', 'scenes', 'transitions'] as const;

/** The text of a model reply as a value: a code fence is stripped; null when it is not JSON. */
export function parseAnswer(text: string): unknown {
  const trimmed = text.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/.exec(trimmed);
  try {
    return JSON.parse(fenced?.[1] ?? trimmed);
  } catch {
    return null;
  }
}

/** The faults of the answer's outer shape: one object with the four lists. */
export function answerShapeFaults(answer: unknown): string[] {
  if (!isRecord(answer)) return ['The answer is not one JSON object.'];
  return KEYS.filter((key) => !Array.isArray(answer[key])).map((key) => `The answer has no "${key}" list.`);
}

/** Where an issue of the validation starts when it counts in a list of the story. */
const LIST_ISSUE = /^story\.(elements|snapshots|transitions)\.(\d+)(?=[.:])/;

/** An issue that names an entry by its id: the lists hold what the engine added or opened, so a position says nothing to the writer. An entry without an id keeps its position. */
function issueById(issue: string, piece: Json): string {
  return issue.replace(LIST_ISSUE, (start: string, field: string, index: string) => {
    const list = piece[field];
    const entry: unknown = Array.isArray(list) ? list[Number(index)] : undefined;
    return isRecord(entry) && typeof entry.id === 'string' && entry.id !== '' ? `story.${field}["${entry.id}"]` : start;
  });
}

/** Builds a schema-2 project around the model's answer and validates it. `frame`: the output (16:9 when omitted). */
export function assembleFreeProject(answer: unknown, segments: readonly FreeSegment[], id: string, options: { frame?: Frame } = {}): FreeAssembly {
  const faults = answerShapeFaults(answer);
  if (faults.length > 0 || !isRecord(answer)) return { ok: false, faults };
  const scenes = (answer.scenes as unknown[]).filter(isRecord);
  const { aspectRatio, designWidth, designHeight } = options.frame ?? DEMO_FRAME;
  const icons = isRecord(answer.icons) && Object.keys(answer.icons).length > 0 ? { assets: { icons: answer.icons } } : {};
  try {
    const project = parseProject({
      schemaVersion: 2,
      frame: { aspectRatio, designWidth, designHeight },
      ...(isRecord(answer.palette) ? { theme: { palette: answer.palette } } : {}),
      ...icons,
      speech: { segments: segments.map(({ id: segmentId, text }) => ({ id: segmentId, text })) },
      story: {
        id,
        elements: answer.elements,
        snapshots: answer.snapshots,
        sceneIds: scenes.map((scene) => scene.id),
        scenes: Object.fromEntries(scenes.map((scene) => [String(scene.id), scene])),
        transitions: answer.transitions,
      },
    });
    return { ok: true, project };
  } catch (error) {
    if (error instanceof ProjectValidationError) return { ok: false, faults: error.issues.slice(0, 30).map((issue) => `Invalid project: ${issueById(issue, answer)}`) };
    return { ok: false, faults: ['The answer could not be read as a project.'] };
  }
}

export interface FreeSceneOptions {
  /** Templates known beyond the scene (the whole answer's); the scene's own `templates` win. */
  templates?: Readonly<Json>;
  /** The answer's tone colours, for `theme.palette`. */
  palette?: Readonly<Json>;
  /** The answer's own icons, for `assets.icons`. */
  icons?: Readonly<Json>;
  /** The output of the project (16:9 when omitted). */
  frame?: Frame;
}

export interface FreeSceneAssembly {
  project: Project | null;
  /** Empty: the scene is done. */
  faults: string[];
}

/** One free scene (elements, snapshots, beats, transitions, helpers) as a checked project of its own. */
export function assembleFreeScene(written: Json, segments: readonly FreeSegment[], id: string, options: FreeSceneOptions = {}): FreeSceneAssembly {
  // Templates written for the whole answer are known in every scene; a scene's own win.
  const templates = { ...(options.templates ?? {}), ...(isRecord(written.templates) ? written.templates : {}) };
  const { scene, faults, choreographed = [], compact = {}, panels = [], units = {}, room = {} } = expandFreeScene({ ...written, templates }, { frame: options.frame });
  if (faults.length > 0) return { project: null, faults };
  const piece = {
    elements: scene.elements,
    snapshots: scene.snapshots,
    scenes: [{ id: 'main', title: typeof scene.title === 'string' ? scene.title : 'Scene', beats: scene.beats }],
    transitions: scene.transitions ?? [],
    ...(options.palette ? { palette: options.palette } : {}),
    ...(options.icons ? { icons: options.icons } : {}),
  };
  const assembled = assembleFreeProject(piece, segments, id, { frame: options.frame });
  if (!assembled.ok) return { project: null, faults: assembled.faults };
  return { project: assembled.project, faults: freeFaults(assembled.project, segments, new Set(choreographed), compactPanels(compact), undefined, undefined, new Set(panels), panelRooms(room), new Map(Object.entries(units))) };
}
