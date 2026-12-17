import { checkNarrationDraft, compileStoryboardSpec, parseProject, ProjectValidationError, type Project } from '@visual-flow/story-core';
import { assembleFreeProject, type FreeSegment } from './free-story';
import { freeFaults } from './free-faults';
import { expandFreeScene } from './free-helpers';
import { joinParts } from './mixed-join';

/**
 * A mixed answer: scenes the model writes in one of two ways. A `layouts` scene is one scene of the
 * storyboard spec draft (segment numbers in `say`), which the engine places and moves. A `free`
 * scene is a piece of a free project (boxes, drawings, camera, moves). Each scene is checked on its
 * own; the scenes are then joined into one project (`mixed-join.ts`).
 */

export type MixedMode = 'layouts' | 'free';

export interface MixedPart {
  index: number;
  mode: MixedMode;
  title: string;
  /** The first and last segment number the scene speaks (1-based). */
  first: number;
  last: number;
  project: Project | null;
  faults: string[];
}

export interface MixedAssembly {
  project: Project | null;
  parts: MixedPart[];
  /** Every fault, each with the scene it belongs to. Empty: the story is done. */
  faults: string[];
}

export interface MixedOptions {
  isKnownIcon?: (icon: string) => boolean;
  /** The author's scenes: the answer must have these, speaking these segments. */
  scenes?: ReadonlyArray<{ title: string; first: number; last: number }>;
}

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const SEGMENT_ID = /^s(\d+)$/;

/** The segment numbers a scene speaks, in the order it names them. */
export function sceneNumbers(scene: Json): number[] {
  if (scene.mode === 'layouts') {
    const snapshots = Array.isArray(scene.snapshots) ? scene.snapshots.filter(isRecord) : [];
    return snapshots.flatMap((snapshot) => (Array.isArray(snapshot.say) ? snapshot.say.flat() : [])).filter((value): value is number => Number.isInteger(value));
  }
  const beats = Array.isArray(scene.beats) ? scene.beats.filter(isRecord) : [];
  return beats
    .flatMap((beat) => [beat.speechSegmentId, ...(Array.isArray(beat.moreSegmentIds) ? beat.moreSegmentIds : [])])
    .map((id) => (typeof id === 'string' ? SEGMENT_ID.exec(id)?.[1] : undefined))
    .filter((digits): digits is string => digits !== undefined)
    .map(Number);
}

/** The scenes of an answer, or the faults of its shape. */
function scenesOf(answer: unknown): { scenes: Json[]; faults: string[] } {
  if (!isRecord(answer) || !Array.isArray(answer.scenes)) return { scenes: [], faults: ['The answer is not one JSON object with a "scenes" list.'] };
  const scenes = answer.scenes.filter(isRecord);
  const faults = scenes.flatMap((scene, index) => (scene.mode === 'layouts' || scene.mode === 'free' ? [] : [`Scene ${index + 1}: "mode" must be "layouts" or "free".`]));
  return { scenes, faults: scenes.length === 0 ? ['The answer has no scenes.'] : faults };
}

/** Each scene speaks the next run of segments: its first follows the last of the scene before, and the last scene ends the script. */
function rangeFaults(ranges: ReadonlyArray<readonly [number, number] | null>, count: number): string[] {
  let next = 1;
  const faults: string[] = [];
  ranges.forEach((range, index) => {
    if (range === null) {
      faults.push(`Scene ${index + 1} speaks no segment. Every scene speaks at least one.`);
      return;
    }
    if (range[0] !== next) faults.push(`Scene ${index + 1} starts with segment ${range[0]}, but the next segment to speak is ${next}. Scenes take the segments in order, with none left out.`);
    next = range[1] + 1;
  });
  if (next !== count + 1 && faults.length === 0) faults.push(`The scenes end with segment ${next - 1}, but the script has ${count}. Every segment must be spoken.`);
  return faults;
}

const rangeOf = (numbers: readonly number[]): [number, number] | null => (numbers.length === 0 ? null : [Math.min(...numbers), Math.max(...numbers)]);

/** The answer keeps the author's scenes: as many, each speaking the segments the author gave it. */
export function authorSceneFaults(ranges: ReadonlyArray<readonly [number, number] | null>, scenes: MixedOptions['scenes'] = []): string[] {
  if (scenes.length === 0) return [];
  const wanted = scenes.map((scene, index) => `${index + 1} "${scene.title}": s${scene.first} to s${scene.last}`).join('; ');
  if (ranges.length !== scenes.length) return [`The author gave ${scenes.length} scenes and the answer has ${ranges.length}. Make exactly the author's scenes: ${wanted}.`];
  return scenes.flatMap((scene, index) => {
    const range = ranges[index];
    return range && range[0] === scene.first && range[1] === scene.last ? [] : [`Scene ${index + 1} must speak the segments of the author's scene "${scene.title}": s${scene.first} to s${scene.last}.`];
  });
}

/** A layouts scene as a draft of its own, its segments counted from 1, checked and compiled. */
function layoutsPart(scene: Json, first: number, texts: readonly string[], options: MixedOptions, id: string): Pick<MixedPart, 'project' | 'faults'> {
  const snapshots = (Array.isArray(scene.snapshots) ? scene.snapshots.filter(isRecord) : []).map((snapshot) => ({
    ...snapshot,
    say: Array.isArray(snapshot.say) ? snapshot.say.map((line) => (Array.isArray(line) ? line.map((value) => (typeof value === 'number' ? value - first + 1 : value)) : line)) : snapshot.say,
  }));
  const draft = { title: typeof scene.title === 'string' ? scene.title : 'Scene', scenes: [{ title: scene.title, snapshots }] };
  const checked = checkNarrationDraft(JSON.stringify(draft), texts, options.isKnownIcon ? { isKnownIcon: options.isKnownIcon } : {});
  if (!checked.ok || !checked.spec) return { project: null, faults: checked.issues };
  const compiled = compileStoryboardSpec(checked.spec, { id });
  return compiled.ok ? { project: compiled.project, faults: [] } : { project: null, faults: compiled.issues };
}

/** A free scene as a free project of its own, with the script's segment ids. Its helpers (cards, `arrange`, `build`) are applied first. */
function freePart(written: Json, answer: Json, segments: readonly FreeSegment[], id: string): Pick<MixedPart, 'project' | 'faults'> {
  // Templates written for the whole answer are known in every scene; a scene's own win.
  const templates = { ...(isRecord(answer.templates) ? answer.templates : {}), ...(isRecord(written.templates) ? written.templates : {}) };
  const { scene, faults, choreographed = [] } = expandFreeScene({ ...written, templates });
  if (faults.length > 0) return { project: null, faults };
  const piece = {
    elements: scene.elements,
    snapshots: scene.snapshots,
    scenes: [{ id: 'main', title: typeof scene.title === 'string' ? scene.title : 'Scene', beats: scene.beats }],
    transitions: scene.transitions ?? [],
    ...(isRecord(answer.palette) ? { palette: answer.palette } : {}),
    ...(isRecord(answer.icons) ? { icons: answer.icons } : {}),
  };
  const assembled = assembleFreeProject(piece, segments, id);
  if (!assembled.ok) return { project: null, faults: assembled.faults };
  return { project: assembled.project, faults: freeFaults(assembled.project, segments, new Set(choreographed)) };
}

const header = (part: Pick<MixedPart, 'index' | 'mode' | 'title' | 'first'>): string => {
  const numbering = part.mode === 'layouts' && part.first > 1 ? `; in these messages its segment 1 is the script's segment ${part.first}` : '';
  return `Scene ${part.index + 1} "${part.title}" (${part.mode}${numbering}):`;
};

/** Checks every scene of a mixed answer and joins them into one project. */
export function assembleMixedProject(answer: unknown, segments: readonly FreeSegment[], id: string, options: MixedOptions = {}): MixedAssembly {
  const shape = scenesOf(answer);
  if (shape.faults.length > 0 || !isRecord(answer)) return { project: null, parts: [], faults: shape.faults };
  const ranges = shape.scenes.map((scene) => rangeOf(sceneNumbers(scene)));
  const faults = [...rangeFaults(ranges, segments.length), ...authorSceneFaults(ranges, options.scenes)];
  if (faults.length > 0) return { project: null, parts: [], faults };
  const parts = shape.scenes.map((scene, index): MixedPart => {
    const [first, last] = ranges[index] as [number, number];
    const mode = scene.mode as MixedMode;
    const own = segments.slice(first - 1, last);
    const built = mode === 'layouts' ? layoutsPart(scene, first, own.map(({ text }) => text), options, `${id}-${index + 1}`) : freePart(scene, answer, own, `${id}-${index + 1}`);
    return { index, mode, title: typeof scene.title === 'string' ? scene.title : `Scene ${index + 1}`, first, last, ...built };
  });
  const partFaults = parts.flatMap((part) => (part.faults.length === 0 ? [] : [header(part), ...part.faults.map((fault) => `- ${fault}`)]));
  if (partFaults.length > 0 || parts.some((part) => part.project === null)) return { project: null, parts, faults: partFaults };
  return joined(parts, answer, id);
}

function joined(parts: MixedPart[], answer: Json, id: string): MixedAssembly {
  try {
    const project = parseProject(joinParts(parts.map((part) => part.project as Project), id, isRecord(answer.palette) ? answer.palette : undefined));
    return { project, parts, faults: [] };
  } catch (error) {
    const issues = error instanceof ProjectValidationError ? error.issues.slice(0, 20) : [String(error)];
    return { project: null, parts, faults: ['The scenes could not be joined into one story. This is a fault of the program, not of the answer:', ...issues] };
  }
}
