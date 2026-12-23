import { withThemePreset, type ThemePresetId } from '../theme-presets';
import { DEFAULT_FONT_ID, isFontId, withFont, type FontId } from '../fonts';
import { estimateMeasurer, type Measuring, type TextMeasurer } from '../measure';
import type { Frame } from '../types';
import { answerShapeFaults, assembleFreeProject, type FreeSceneAssembly } from './assemble';
import { allFreeFaults, freeFaults, type FaultScope, type FreeSegment } from './faults';
import { compactPanels, expandFreeScene } from './helpers';
import { panelRooms } from './design-faults';

/**
 * A free answer with several story scenes, assembled as one project. All pictures are expanded as one
 * free scene (one element set, one chain of area pictures in written order), so a header stays across
 * a scene boundary and an element moves from one scene into the next; the beats are then grouped back
 * into the scenes the answer wrote.
 */

/** How `assembleFreeStory` measures texts: the measurer (the estimate by default) and the project's font (Inter by default). */
export interface FreeStoryOptions {
  measurer?: TextMeasurer;
  /** The font the layout is measured in; when given, the assembled project is drawn in it (`theme.font`). */
  font?: FontId;
  /** The theme preset the story will be drawn in. The checks see the story in it (the colours of a drawing's words are judged on its stage); the project returned is not changed. */
  theme?: ThemePresetId | null;
  /** Which checks run (`freeFaults`); omitted: `story`, every check. */
  faults?: FaultScope;
  /** Give every fault found, not the first ones only: to compare two lists. Cap what is sent to a model (`capFaults`). */
  isUncapped?: boolean;
  /**
   * Whether every panel must name its `type` (TM P8.7); omitted: true (spec v3). The storyboard studio's answers
   * (`key-frames/assemble.ts`) pass false: a missing type is then `generic`, as in mixed mode.
   */
  requirePanelTypes?: boolean;
  /** The output of the project (16:9 when omitted); a picture with a `staging` is laid out in its part of it. */
  frame?: Frame;
}

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);

interface StoryScene {
  id: string;
  title?: string;
  beatIds: string[];
}

interface StoryScenes {
  scenes: StoryScene[];
  /** All beats of all scenes, in story order. */
  beats: Json[];
  faults: string[];
}

const nonEmpty = (value: unknown): value is string => typeof value === 'string' && value.length > 0;

/** The beats of one scene, or the first fault found in them. */
function sceneBeats(id: string, written: unknown, seen: Set<string>): { beats: Json[]; fault?: string } {
  if (!Array.isArray(written) || written.length === 0) return { beats: [], fault: `Scene "${id}" has no beats.` };
  const beats: Json[] = [];
  for (const beat of written) {
    if (!isRecord(beat) || !nonEmpty(beat.id)) return { beats, fault: `Scene "${id}": every beat needs an "id".` };
    if (seen.has(beat.id)) return { beats, fault: `Beat "${beat.id}" is listed twice.` };
    seen.add(beat.id);
    beats.push(beat);
  }
  return { beats };
}

/** The answer's scenes in order, with their beat ids, and the faults of their shape (each once). */
function storyScenes(written: unknown): StoryScenes {
  const list = Array.isArray(written) ? written : [];
  if (list.length === 0) return { scenes: [], beats: [], faults: ['The answer has no scenes.'] };
  const scenes: StoryScene[] = [];
  const beats: Json[] = [];
  const faults = new Set<string>();
  const sceneIds = new Set<string>();
  const beatIds = new Set<string>();
  list.forEach((scene, index) => {
    const id = isRecord(scene) ? scene.id : undefined;
    if (!isRecord(scene) || !nonEmpty(id)) {
      faults.add(`Scene ${index + 1} has no "id".`);
      return;
    }
    if (sceneIds.has(id)) {
      faults.add(`Scene "${id}" is listed twice.`);
      return;
    }
    sceneIds.add(id);
    const read = sceneBeats(id, scene.beats, beatIds);
    if (read.fault) faults.add(read.fault);
    beats.push(...read.beats);
    scenes.push({ id, ...(typeof scene.title === 'string' ? { title: scene.title } : {}), beatIds: read.beats.map((beat) => String(beat.id)) });
  });
  return { scenes, beats, faults: [...faults] };
}

/** Each scene with its expanded beats, in expanded order: its own beats and the steps a reveal split from them. */
function regrouped(scenes: readonly StoryScene[], beats: readonly Json[]): Json[] {
  return scenes.map(({ id, title, beatIds }) => {
    const own = beats.filter((beat) => {
      const beatId = String(beat.id);
      return beatIds.some((written) => beatId === written || beatId.startsWith(`${written}--step-`));
    });
    return { id, ...(title !== undefined ? { title } : {}), beats: own };
  });
}

/**
 * A whole free answer with several story scenes as one checked project: one element set, the
 * pictures expanded in written order (areas kept across scene boundaries), the beats grouped back
 * into their scenes. Returns `{ project: null, faults }` when it cannot be built. `options`: the measurer the layout and the
 * checks measure texts with (the estimate by default) and the font they measure in (Inter by default; when given, the
 * project's `theme.font` is set to it, the palette kept; a font outside the catalogue counts as none).
 */
export function assembleFreeStory(answer: unknown, segments: readonly FreeSegment[], id: string, options: FreeStoryOptions = {}): FreeSceneAssembly {
  /** A font outside the catalogue (untyped callers) counts as none. */
  const font = isFontId(options.font) ? options.font : undefined;
  const measuring: Measuring = { measurer: options.measurer ?? estimateMeasurer, font: font ?? DEFAULT_FONT_ID };
  const shape = answerShapeFaults(answer);
  if (shape.length > 0 || !isRecord(answer)) return { project: null, faults: shape };
  const read = storyScenes(answer.scenes);
  if (read.faults.length > 0) return { project: null, faults: read.faults };
  const { scene, faults, choreographed = [], compact = {}, panels = [], units = {}, room = {} } = expandFreeScene({
    elements: answer.elements,
    snapshots: answer.snapshots,
    transitions: answer.transitions,
    beats: read.beats,
    ...(isRecord(answer.templates) ? { templates: answer.templates } : {}),
  }, { measuring, requirePanelTypes: options.requirePanelTypes ?? true, frame: options.frame });
  if (faults.length > 0) return { project: null, faults };
  const piece = {
    elements: scene.elements,
    snapshots: scene.snapshots,
    scenes: regrouped(read.scenes, Array.isArray(scene.beats) ? scene.beats.filter(isRecord) : []),
    transitions: scene.transitions ?? [],
    ...(isRecord(answer.palette) ? { palette: answer.palette } : {}),
    ...(isRecord(answer.icons) ? { icons: answer.icons } : {}),
  };
  const assembled = assembleFreeProject(piece, segments, id, { frame: options.frame });
  if (!assembled.ok) return { project: null, faults: assembled.faults };
  const project = font === undefined ? assembled.project : withFont(assembled.project, font);
  const seen = withThemePreset(project, options.theme ?? null);
  const faultsOf = options.isUncapped === true ? allFreeFaults : freeFaults;
  return { project, faults: faultsOf(seen, segments, new Set(choreographed), compactPanels(compact), measuring.measurer, options.faults, new Set(panels), panelRooms(room), new Map(Object.entries(units))) };
}
