/**
 * A story with areas laid out again in the browser (TM P4): the spec v3 answer of a stored project assembled with a
 * real measurer, its text boxes compared with the stored layout. Pure; text-and-fonts doc: `story/text-and-fonts.md`.
 */
import { assembleFreeStory, resolveWorldStates, themePresetOf, withThemePreset } from '@visual-flow/story-core';
import type { ElementState, FontId, FreeSegment, Project, TextMeasurer, ThemePresetId } from '@visual-flow/story-core';

/** What the browser lays out again: the answer, and the segments and id the stored project was assembled with. */
export interface LayoutSource {
  answer: unknown;
  segments: FreeSegment[];
  id: string;
  /** The preset the stored project is drawn in; omitted without one. The answer does not say it. */
  theme?: ThemePresetId;
}

/** Text boxes that differ between two layouts of one story, over its key snapshots. `ids`: `<snapshotId>/<elementId>`, in snapshot then element order. */
export interface TextBoxChanges {
  texts: number;
  changed: number;
  ids: string[];
}

export type MeasuredLayout =
  /** No answer: nothing to lay out here. */
  | { status: 'none' }
  /** The font's faces are loading: the estimate would only repeat the stored layout. */
  | { status: 'waiting'; font: FontId }
  /** Laid out here with `measurer`; `faults` are the checks of `assembleFreeStory`, shown, never blocking. */
  | { status: 'ready'; font: FontId; measurer: TextMeasurer; project: Project; faults: string[]; boxes: TextBoxChanges; ms: number }
  /** The answer did not assemble here; the stored layout is drawn. */
  | { status: 'failed'; font: FontId; faults: string[]; ms: number };

/** Least change of a text box's x, y, width or height (design px) that counts as changed. */
export const BOX_CHANGE = 0.5;

/** The source of a stored project and its answer; null without an answer, or when the project has a voice or timed segments (the assembly would not recreate them). */
export function layoutSourceOf(stored: Project, answer: unknown): LayoutSource | null {
  if (answer === undefined || answer === null) return null;
  if (stored.voice !== undefined) return null;
  if (stored.speech.segments.some((segment) => segment.durationSeconds !== undefined)) return null;
  const theme = themePresetOf(stored.theme);
  return { answer, segments: stored.speech.segments.map(({ id, text }) => ({ id, text })), id: stored.story.id, ...(theme ? { theme } : {}) };
}

function stringParts(value: unknown, parts: string[]): void {
  if (typeof value === 'string') {
    if (value !== '') parts.push(value);
  } else if (Array.isArray(value)) {
    for (const item of value) stringParts(item, parts);
  } else if (typeof value === 'object' && value !== null) {
    for (const item of Object.values(value)) stringParts(item, parts);
  }
}

/** Every string value inside `value` (arrays and object values, depth first, not keys), joined by one space: the sample whose scripts the font must load. */
export function answerText(value: unknown): string {
  const parts: string[] = [];
  stringParts(value, parts);
  return parts.join(' ');
}

const BOX_FIELDS = ['x', 'y', 'width', 'height'] as const;

const boxChanged = (a: ElementState, b: ElementState | undefined): boolean =>
  b === undefined || BOX_FIELDS.some((field) => Math.abs(a[field] - b[field]) >= BOX_CHANGE);

/** The kinds whose boxes hold measured words: texts, lanes and stats. */
const MEASURED_KINDS: ReadonlySet<string> = new Set(['text', 'lane', 'stat']);

/** Text, lane and stat boxes of `before`'s key snapshots compared with the same snapshot of `after` (world boxes). */
export function textBoxChanges(before: Project, after: Project): TextBoxChanges {
  const textIds = before.story.elements.filter((element) => MEASURED_KINDS.has(element.content.kind)).map((element) => element.id);
  const changes: TextBoxChanges = { texts: 0, changed: 0, ids: [] };
  for (const snapshot of before.story.snapshots) {
    if ((snapshot.kind ?? 'key') !== 'key') continue;
    const a = resolveWorldStates(before.story.elements, snapshot.states);
    const other = after.story.snapshots.find((one) => one.id === snapshot.id);
    const b = other === undefined ? {} : resolveWorldStates(after.story.elements, other.states);
    for (const id of textIds) {
      const state = a[id];
      if (state === undefined) continue;
      changes.texts += 1;
      if (boxChanged(state, b[id])) {
        changes.changed += 1;
        changes.ids.push(`${snapshot.id}/${id}`);
      }
    }
  }
  return changes;
}

/**
 * `assembleFreeStory` of the source with `measurer` and `font`, timed, in the shape of `stored` and the theme of the source.
 * Its text boxes are compared with `stored`; a throw is a failed layout.
 */
export function assembleMeasured(
  source: LayoutSource,
  stored: Project,
  measurer: TextMeasurer,
  font: FontId,
): Exclude<MeasuredLayout, { status: 'none' | 'waiting' }> {
  const started = performance.now();
  let result: ReturnType<typeof assembleFreeStory>;
  try {
    result = assembleFreeStory(source.answer, source.segments, source.id, { measurer, font, frame: stored.frame, theme: source.theme ?? null });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { status: 'failed', font, faults: [`The layout could not be made here: ${message}`], ms: performance.now() - started };
  }
  const ms = performance.now() - started;
  if (result.project === null) return { status: 'failed', font, faults: result.faults, ms };
  const project = withThemePreset(result.project, source.theme ?? null);
  return { status: 'ready', font, measurer, project, faults: result.faults, boxes: textBoxChanges(stored, project), ms };
}
