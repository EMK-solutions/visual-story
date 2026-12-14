import { z } from 'zod';
import { checkZoomInto, draftSchema, notAppliedSchema, toDraft, type DraftSnapshot } from './spec-draft';
import { lineSegments } from './speech';
import { specLabel, type StoryboardSpec } from './storyboard-spec';

/**
 * The draft a model answers in for a script the author wrote: the JSON of `spec-draft.ts`,
 * but `say` holds the numbers of the script's segments, never words. So no answer can
 * change a word; code puts the words in (`verbs/check-narration.ts`).
 */

/** Three, as for a brief, are too few for two minutes of speech. */
const MAX_SCRIPT_SCENES = 6;
/** Explicit, because Zod writes the limits of safe integers into the schema otherwise. */
const MAX_SEGMENT_NUMBER = 999;

/** One inner list of `say` is one beat: something appears with its first segment, and the picture stays during the others. */
export type NarrationSnapshot = Omit<DraftSnapshot, 'say'> & { say: number[][] };

export interface NarrationDraft {
  title: string;
  style?: string | null;
  lengthSeconds?: number | null;
  scenes: Array<{ title: string; snapshots: NarrationSnapshot[] }>;
}

const segmentList = z.array(z.number().int().min(1).max(MAX_SEGMENT_NUMBER)).min(1);

/** Reads a reply: fields may be missing or null, and a key snapshot may have no list, so the checker can ask for one in plain words. */
export const narrationDraftSchema: z.ZodType<NarrationDraft> = draftSchema({
  optional: (schema) => schema.nullish(),
  minLines: 0,
  line: segmentList,
  maxScenes: MAX_SCRIPT_SCENES,
}).superRefine(checkZoomInto);

const strictDraft = () => draftSchema({ optional: (schema) => schema.nullable(), minLines: 1, line: segmentList, maxScenes: MAX_SCRIPT_SCENES });

/** The JSON Schema for models that constrain output to one. Every property is required; null means none. */
export function narrationDraftJsonSchema(): Record<string, unknown> {
  return z.toJSONSchema(strictDraft(), { unrepresentable: 'any' }) as Record<string, unknown>;
}

/** The reply of a revision: a whole draft, plus the notes it could not carry out. */
export function narrationRevisionJsonSchema(): Record<string, unknown> {
  return z.toJSONSchema(strictDraft().extend({ notApplied: notAppliedSchema }), { unrepresentable: 'any' }) as Record<string, unknown>;
}

/** A segment number in a draft, and the key snapshot it is in. */
interface SegmentUse {
  number: number;
  where: string;
}

/** What is wrong with the segment numbers of a draft: each of 1 to `count` has to be there once, in order. */
export function segmentNumberIssues(draft: NarrationDraft, count: number): string[] {
  const uses = draft.scenes.flatMap(({ snapshots }, scene) => snapshots.flatMap(({ say }, index) => say.flat().map((number): SegmentUse => ({ number, where: specLabel(scene, index) }))));
  const isKnown = ({ number }: SegmentUse): boolean => number >= 1 && number <= count;
  const known = uses.filter(isKnown);
  const unknown = uses.filter((use) => !isKnown(use)).map(({ number, where }) => `${where}: there is no segment ${number}; the script has segments 1 to ${count}`);
  return [...new Set([...unknown, ...doubledIssues(known), ...missingIssues(known, count), ...orderIssues(firstUses(known))])];
}

const firstUses = (uses: readonly SegmentUse[]): SegmentUse[] => uses.filter(({ number }, at) => uses.findIndex((use) => use.number === number) === at);

function doubledIssues(uses: readonly SegmentUse[]): string[] {
  return uses.flatMap(({ number, where }, at) => {
    const first = uses.slice(0, at).find((use) => use.number === number);
    if (!first) return [];
    return [first.where === where ? `segment ${number} is twice in ${where}; keep it once` : `segment ${number} is in ${first.where} and again in ${where}; keep it once`];
  });
}

/** Neighbours that are missing are one message. */
function missingIssues(uses: readonly SegmentUse[], count: number): string[] {
  const used = new Set(uses.map(({ number }) => number));
  const missing = Array.from({ length: count }, (_, index) => index + 1).filter((number) => !used.has(number));
  const firsts = missing.filter((number) => !missing.includes(number - 1));
  const lasts = missing.filter((number) => !missing.includes(number + 1));
  return firsts.map((first, at) => {
    const last = lasts[at] ?? first;
    const what = first === last ? `segment ${first} is in no key snapshot; put it in say where it is spoken` : `segments ${first} to ${last} are in no key snapshot; put them in say where they are spoken`;
    return `${what}${placeBetween(first > 1 ? first - 1 : undefined, last < count ? last + 1 : undefined)}`;
  });
}

function placeBetween(before: number | undefined, after: number | undefined): string {
  if (before !== undefined && after !== undefined) return `, between ${before} and ${after}`;
  if (after !== undefined) return `, before ${after}`;
  return before === undefined ? '' : `, after ${before}`;
}

/** Once per key snapshot, the first place found. */
function orderIssues(uses: readonly SegmentUse[]): string[] {
  const breaks = uses.flatMap((use, at) => {
    const before = uses[at - 1];
    return before !== undefined && before.number > use.number ? [{ ...use, after: before.number }] : [];
  });
  return breaks
    .filter(({ where }, at) => breaks.findIndex((each) => each.where === where) === at)
    .map(({ number, where, after }) => `${where}: segment ${number} comes after segment ${after}; give the segments in the order of the script`);
}

/** A spec in the shape of the draft, with its words counted from 1 through the whole story (`spokenSegments`). */
export function toNarrationDraft(spec: StoryboardSpec): NarrationDraft {
  const draft = toDraft(spec);
  let counted = 0;
  const numbersOf = (line: string): number[] => lineSegments(line).filter((segment) => segment !== '').map(() => (counted += 1));
  return {
    ...draft,
    scenes: draft.scenes.map((scene) => ({
      ...scene,
      snapshots: scene.snapshots.map((snapshot) => ({ ...snapshot, say: snapshot.say.map(numbersOf).filter((numbers) => numbers.length > 0) })),
    })),
  };
}
