import { narrationDraftSchema, segmentNumberIssues, type NarrationDraft } from '../narration-draft';
import { draftShapeIssues, toSpec } from '../spec-draft';
import type { StoryboardSpec } from '../storyboard-spec';
import { storyLines } from '../voice/lines';
import { withoutSpotlightLayouts } from './features/highlight';
import { compileStoryboardSpec, withLinesPerBeat } from './from-spec';
import { stripFence } from './generate';
import { checkWrittenSpec, withoutSlips } from './generate-spec';
import { withSegmentMarks, withSegmentTexts, withoutUnmarkedLines } from './segment-marks';
import { draftHints } from './spec-hints';
import { withLargerAlone } from './spec-tidy';

/**
 * From a model's answer in segment numbers to a checked spec with the author's words. The draft is
 * tidied with marks in place of the words, so the tidying, which joins lines and writes lines of its
 * own, can't change the script. The words are compared with the script once more at the end.
 */

export interface NarrationCheck {
  ok: boolean;
  spec?: StoryboardSpec;
  /** Spec text with the author's words; null when the words would not be those of the script. */
  text: string | null;
  issues: string[];
  /** Slips that compile (`draftHints`); a draft only. */
  hints: string[];
}

export interface NarrationCheckOptions {
  isKnownIcon?: (icon: string) => boolean;
  kind?: 'draft' | 'revision';
  /** How long the script is spoken. For a draft, whatever length the answer gives. */
  lengthSeconds?: number;
}

/** The lengths a spec can have, in seconds. */
const LENGTH = { min: 10, max: 600 };

const refused = (...issues: string[]): NarrationCheck => ({ ok: false, text: null, issues, hints: [] });

/** `segments`: the texts of the script's segments, in order. */
export function checkNarrationDraft(reply: string, segments: readonly string[], options: NarrationCheckOptions = {}): NarrationCheck {
  let json: unknown;
  try {
    json = JSON.parse(stripFence(reply));
  } catch {
    return refused('The reply is not valid JSON. Return one JSON object and nothing else.');
  }
  const shape = narrationDraftSchema.safeParse(json);
  if (!shape.success) return refused(...draftShapeIssues(shape.error));
  const { kind = 'draft', isKnownIcon } = options;
  const numberIssues = segmentNumberIssues(shape.data, segments.length);
  const marked = tidied(shape.data, kind);
  const spec = withLength(withSegmentTexts(marked, segments), options);
  // It compiles all the same, so the model hears everything at once.
  const checked = checkWrittenSpec(spec, { ...(isKnownIcon ? { isKnownIcon } : {}), kind, hasBreaks: true });
  if (numberIssues.length > 0) return refused(...numberIssues, ...checked.issues);
  if (!checked.ok || !checked.spec) return { ...checked, hints: [] };
  const changed = changedSegment(checked.spec, segments);
  if (changed !== undefined) return refused(changedWordsIssue(changed));
  // Taken from the marks: a sentence that the author repeats on purpose is no slip.
  return { ...checked, hints: kind === 'draft' ? draftHints(marked) : [] };
}

/** The spec of the draft without its slips, with marks for words, and no line that code made up. */
function tidied(draft: NarrationDraft, kind: 'draft' | 'revision'): StoryboardSpec {
  const written = toSpec(withSegmentMarks(draft));
  const spec = kind === 'draft' ? withoutSlips(written) : withLargerAlone(withoutSpotlightLayouts(written));
  return withLinesPerBeat(withoutUnmarkedLines(spec));
}

/** A draft is as long as the script is spoken, not as the model says. */
function withLength(spec: StoryboardSpec, { kind = 'draft', lengthSeconds }: NarrationCheckOptions): StoryboardSpec {
  if (kind === 'revision') return spec;
  const { lengthSeconds: _written, ...rest } = spec;
  const isLength = lengthSeconds !== undefined && lengthSeconds >= LENGTH.min && lengthSeconds <= LENGTH.max;
  return isLength ? { ...rest, lengthSeconds } : rest;
}

/** The number of the first segment that the story does not speak as it is. Undefined when it speaks the script. */
function changedSegment(spec: StoryboardSpec, segments: readonly string[]): number | undefined {
  const compiled = compileStoryboardSpec(spec);
  // A silent step has a blank line.
  const spoken = compiled.ok ? storyLines(compiled.project).map(({ text }) => text).filter((text) => text.trim() !== '') : [];
  const at = Array.from({ length: Math.max(spoken.length, segments.length) }, (_, index) => index).find((index) => spoken[index] !== segments[index]);
  return at === undefined ? undefined : at + 1;
}

const CHANGED_WORDS = 'The words of the draft are not those of the script';

const changedWordsIssue = (number: number): string => `${CHANGED_WORDS} (segment ${number}). This is a fault of the program, not of the answer.`;

/** The issue that no other answer can mend. */
export const isChangedWordsIssue = (issue: string): boolean => issue.startsWith(CHANGED_WORDS);
