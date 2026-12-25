import {
  draftSheet,
  parseAnswer,
  splitUpdateAnswer,
  withColourSlots,
  withKeptAnchors,
  withoutStagings,
  withStagings,
  type FreeSegment,
  type KeyFramesSheet,
  type KeyFramesSide,
  type Project,
} from '@visual-flow/story-core';
import { checkV3Value, type V3CheckOptions } from './v3-story';

/**
 * The two sides of an update of an animated draft (ADR-022): the base answer assembled again, and the merged
 * answer checked with every check of a draft. No rough timing and no key-frame checks: the moves are the model's.
 */

const STORY_ID = 'v3-story';

export interface DraftSide extends KeyFramesSide {
  answerText: string;
  /** False when the draft was made before panels had types: its update is not held to them either. */
  requirePanelTypes: boolean;
}

export type DraftCheckOptions = Omit<V3CheckOptions, 'theme'>;

/** The anchors an answer writes itself, by element id. */
function writtenAnchors(answer: unknown): Map<unknown, unknown> {
  const elements = typeof answer === 'object' && answer !== null && 'elements' in answer && Array.isArray(answer.elements) ? (answer.elements as unknown[]) : [];
  return new Map(elements.flatMap((one) => (typeof one === 'object' && one !== null && 'id' in one && 'anchor' in one ? [[one.id, one.anchor] as const] : [])));
}

/**
 * The base answer without `notApplied` and layouts, assembled again; its elements keep the colours of the
 * `stored` project. Unthemed, as a storyboard's base. Null when it cannot be assembled.
 */
export function draftSide(answer: string | null, segments: readonly FreeSegment[], stored: Project, options: DraftCheckOptions = {}): DraftSide | null {
  const parsed = answer === null ? null : parseAnswer(answer);
  if (parsed === null) return null;
  const { answer: split } = splitUpdateAnswer(parsed, { notes: [], approved: [] });
  const rest = withoutStagings(withStagings(split, options.layout?.scenes ?? []).answer);
  const strict = checkV3Value(rest, segments, STORY_ID, { ...options, requirePanelTypes: true });
  const requirePanelTypes = strict.project !== null;
  const project = strict.project ?? checkV3Value(rest, segments, STORY_ID, { ...options, requirePanelTypes: false }).project;
  if (project === null) return null;
  const coloured = withKeptAnchors(stored, withColourSlots(stored, project));
  return { project: coloured, sheet: draftSheet(coloured, rest), answerText: JSON.stringify(rest), requirePanelTypes };
}

export interface DraftCheck {
  project: Project | null;
  sheet: KeyFramesSheet | null;
  faults: string[];
}

/** A merged answer (`mergeUpdateAnswer` with `isDraft`) checked against the base it came from. The faults are uncapped. */
export function checkDraftValue(base: Pick<DraftSide, 'project' | 'answerText' | 'requirePanelTypes'>, answer: unknown, segments: readonly FreeSegment[], options: V3CheckOptions = {}): DraftCheck {
  const { project, faults } = checkV3Value(answer, segments, STORY_ID, { ...options, requirePanelTypes: base.requirePanelTypes, isUncapped: true });
  if (project === null) return { project: null, sheet: null, faults };
  const [was, is] = [writtenAnchors(parseAnswer(base.answerText)), writtenAnchors(answer)];
  const coloured = withKeptAnchors(base.project, withColourSlots(base.project, project), (id) => was.get(id) !== is.get(id));
  return { project: coloured, sheet: draftSheet(coloured, answer), faults };
}
