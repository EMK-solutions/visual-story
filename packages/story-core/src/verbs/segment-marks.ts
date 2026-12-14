import type { NarrationDraft } from '../narration-draft';
import type { SpecDraft } from '../spec-draft';
import { lineSegments } from '../speech';
import type { StoryboardSpec } from '../storyboard-spec';
import { eachSnapshot } from './spec-tidy';

/**
 * Marks that stand for the segments of a given script while a draft is tidied. The tidying joins
 * say lines and writes lines of its own; with marks neither can change a word of the author. The
 * words are put in at the end.
 */

/** The mark of a segment, by its number from 1. */
export const markOf = (number: number): string => `⟦${number}⟧`;

/** One `split` gives the numbers of the marks of a line at its odd places. */
const MARK = /⟦(\d+)⟧/;

const marksIn = (line: string): number[] => line.split(MARK).filter((_, at) => at % 2 === 1).map(Number);

/** The draft with a mark for each number: `[4, 5]` is one line, its second segment after a line break. */
export function withSegmentMarks(draft: NarrationDraft): SpecDraft {
  return {
    ...draft,
    scenes: draft.scenes.map((scene) => ({
      ...scene,
      snapshots: scene.snapshots.map((snapshot) => ({ ...snapshot, say: snapshot.say.map((numbers) => numbers.map(markOf).join('\n')) })),
    })),
  };
}

/** The spec without say lines that have no mark: code made them up, and nobody wrote them. */
export function withoutUnmarkedLines(spec: StoryboardSpec): StoryboardSpec {
  return eachSnapshot(spec, (snapshot) => ({ ...snapshot, say: snapshot.say.filter((line) => marksIn(line).length > 0) }));
}

/**
 * The spec with the words in place of the marks, each segment after a line break, however the marks
 * were joined. A line without a mark goes. Each line is read once, so words that look like a mark
 * stay as they are. A number that the script does not have becomes `segment 14`.
 */
export function withSegmentTexts(spec: StoryboardSpec, texts: readonly string[]): StoryboardSpec {
  const textOf = (number: number): string => texts[number - 1] ?? `segment ${number}`;
  return eachSnapshot(withoutUnmarkedLines(spec), (snapshot) => ({ ...snapshot, say: snapshot.say.map((line) => marksIn(line).map(textOf).join('\n')) }));
}

/** The words of a spec: all segments of all its say lines, in order. */
export function spokenSegments(spec: StoryboardSpec): string[] {
  return spec.scenes.flatMap(({ snapshots }) => snapshots.flatMap(({ say }) => say.flatMap(lineSegments))).filter((segment) => segment !== '');
}
