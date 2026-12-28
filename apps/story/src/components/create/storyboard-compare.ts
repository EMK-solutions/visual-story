import { compareKeyFrames } from '@visual-flow/story-core';
import type { FrameDifference, KeyFrameChangeKind, KeyFramesComparison, KeyFramesSheet, Project } from '@visual-flow/story-core';
import { shapeOfFrame } from '@/lib/story-format';
import type { StoryboardVersion } from '@/lib/storyboard-doc';
import { lookOfVersion } from '@/lib/version-look';
import type { VersionName } from '@/lib/version-names';
import { compareScenes, type SceneCounts } from './compare-scenes';
import { versionKind } from '@/lib/version-kind';
import { sheetOfVersion, storyboardView, type FrameView, type StoryboardView } from './storyboard-view';
import { lookWords } from './studio-steps';

/** *Compare* in words: two kept versions, frame by frame, as stored (read-only). Pure. */

export interface CompareSide {
  version: StoryboardVersion;
  project: Project;
  answer: string | null;
}

export interface CompareRow {
  frameId: string;
  label: string;
  title: string;
  change: KeyFrameChangeKind;
  /** The frame on the left ("before") side; null when it is not there. */
  left: FrameView | null;
  right: FrameView | null;
  lines: string[];
  /** The kinds of the differences. */
  kinds: FrameDifference['kind'][];
}

/** The key frames of one scene. */
export interface CompareGroup {
  key: string;
  /** 'Scene 2 · On the road', by the right side; by the left one for a scene that is gone. */
  label: string;
  /** 'New scene', 'Made again', 'Not in v4'; null: in both. */
  words: string | null;
  rows: CompareRow[];
}

export interface VersionComparison {
  rows: CompareRow[];
  /** The same rows, by scene. */
  groups: CompareGroup[];
  summary: string;
  /** 'Colours and font: Midnight, Inter → Daylight, Lora'; null when they are the same. */
  lookLine: string | null;
  /** 'Shape: 16:9 → 9:16'; null when it is the same. */
  shapeLine: string | null;
  keyVisualLines: string[];
}

/** A look difference (TT P5) in the author's words: the variant a frame shows now, or that its look changed. */
function lookText(name: string, before: string | null, after: string | null): string {
  if (before !== after) return after === null ? `${name} is back to its own look` : `${name} shows its "${after}" look`;
  return after === null ? `${name} has another look` : `${name}'s "${after}" look changed`;
}

/** In words, for the author. `names`: key-visual names by element id. */
export function differenceText(difference: FrameDifference, names: ReadonlyMap<string, string>): string {
  const nameOf = (elementId: string): string => names.get(elementId) ?? `"${elementId}"`;
  switch (difference.kind) {
    case 'missing':
      return 'Gone';
    case 'segments':
      return 'Covers other words';
    case 'staging':
      return 'Its layout changed';
    case 'camera':
      return 'The view changed';
    case 'hint':
      return 'The move into it changed';
    case 'move':
      return difference.reveal && difference.from.length === 0 ? 'The way it is revealed changed' : 'The move into it changed';
    case 'title':
      return 'Its title changed';
    case 'shown':
      return `${nameOf(difference.elementId)} is new here`;
    case 'hidden':
      return `${nameOf(difference.elementId)} is gone`;
    case 'state':
      return `${nameOf(difference.elementId)} moved or changed size`;
    case 'look':
      return lookText(nameOf(difference.elementId), difference.before, difference.after);
    case 'element':
      return `${nameOf(difference.elementId)} looks different`;
  }
}

/** `1 new scene · 2 scenes made again`: only the counts there are. */
function sceneParts({ added, madeAgain, gone }: SceneCounts): string[] {
  const scenes = (count: number): string => (count === 1 ? 'scene' : 'scenes');
  return [
    ...(added > 0 ? [`${added} new ${scenes(added)}`] : []),
    ...(madeAgain > 0 ? [`${madeAgain} ${scenes(madeAgain)} made again`] : []),
    ...(gone > 0 ? [`${gone} ${scenes(gone)} gone`] : []),
  ];
}

const SAME_SCENES: SceneCounts = { added: 0, madeAgain: 0, gone: 0 };

/** `1 of 4 key frames changed · 1 new · 1 gone · 1 new scene`, counted over the frames both sides have; `No key frame changed` when none differs. */
export function compareSummary(comparison: KeyFramesComparison, scenes: SceneCounts = SAME_SCENES): string {
  const count = (change: KeyFrameChangeKind): number => comparison.frames.filter((frame) => frame.change === change).length;
  const changed = count('changed');
  const added = count('new');
  const gone = count('gone');
  const isSame = changed === 0 && added === 0 && gone === 0;
  const parts = [isSame ? 'No key frame changed' : `${changed} of ${changed + count('same')} key frames changed`];
  if (added > 0) parts.push(`${added} new`);
  if (gone > 0) parts.push(`${gone} gone`);
  return [...parts, ...sceneParts(scenes)].join(' · ');
}

/** The versions other than `shownId`, newest first. */
export function compareCandidates(versions: readonly StoryboardVersion[], shownId: string): StoryboardVersion[] {
  return [...versions].reverse().filter((version) => version.id !== shownId);
}

/** The version the shown one was made from, else the newest earlier one of its kind, else the newest of its kind, else the newest earlier one, else the newest other one; null when none. */
export function defaultCompareWith(versions: readonly StoryboardVersion[], shown: StoryboardVersion): string | null {
  const candidates = compareCandidates(versions, shown.id);
  if (shown.basedOn !== undefined && candidates.some((version) => version.id === shown.basedOn)) return shown.basedOn;
  const shownAt = versions.findIndex((version) => version.id === shown.id);
  const earlier = candidates.filter((candidate) => versions.findIndex((version) => version.id === candidate.id) < shownAt);
  const isAlike = (candidate: StoryboardVersion): boolean => versionKind(candidate) === versionKind(shown);
  return (earlier.find(isAlike) ?? candidates.find(isAlike) ?? earlier[0] ?? candidates[0])?.id ?? null;
}

interface SideView {
  /** For the comparison: its segments by their words. */
  side: { project: Project; sheet: KeyFramesSheet };
  view: StoryboardView;
  frames: Map<string, FrameView>;
}

/**
 * The sheet with the words of the segments in the place of their ids, only to compare: the ids are positions in the
 * script, so every one after a new scene has another number though its words are the same.
 */
function bySpokenWords({ speech }: Project, sheet: KeyFramesSheet): KeyFramesSheet {
  const textOf = new Map(speech.segments.map(({ id, text }) => [id, text]));
  return { ...sheet, rows: sheet.rows.map((row) => ({ ...row, segmentIds: row.segmentIds.map((id) => textOf.get(id) ?? id) })) };
}

function sideView({ project, answer }: CompareSide): SideView {
  const sheet = sheetOfVersion(project, answer);
  const view = storyboardView(project, sheet);
  const frames = new Map(view.scenes.flatMap((scene) => scene.frames.map((frame) => [frame.snapshotId, frame] as const)));
  return { side: { project, sheet: bySpokenWords(project, sheet) }, view, frames };
}

const CHANGE_WORDS: Record<Exclude<KeyFrameChangeKind, 'same'>, string> = { changed: 'changed', new: 'is new', gone: 'is gone' };

function keyVisualLines(comparison: KeyFramesComparison, left: StoryboardView, right: StoryboardView): string[] {
  return comparison.keyVisuals.flatMap(({ id, change }) => {
    if (change === 'same') return [];
    const visual = right.keyVisuals.find((one) => one.id === id) ?? left.keyVisuals.find((one) => one.id === id);
    return [`${visual?.name ?? `"${id}"`} ${CHANGE_WORDS[change]}`];
  });
}

function lookLineOf(left: CompareSide, right: CompareSide): string | null {
  const [before, after] = [left, right].map(({ version, project }) => lookWords(lookOfVersion(version, project)));
  return before === after ? null : `Colours and font: ${before} → ${after}`;
}

function shapeLineOf(left: CompareSide, right: CompareSide): string | null {
  const [before, after] = [left, right].map(({ project }) => shapeOfFrame(project.frame));
  return before === after ? null : `Shape: ${before} → ${after}`;
}

/** Without what only a storyboard has, hints and key visuals: beside a draft they would all be changed or gone. */
const picturesOnly = ({ project, sheet }: SideView['side']): SideView['side'] => ({ project, sheet: { ...sheet, keyVisuals: [], rows: sheet.rows.map((row) => ({ ...row, hint: null })) } });

/** `left` is "before", `right` "after" (the shown version); rows as `compareKeyFrames` orders them, named by the right side (the left one for a gone frame). */
export function compareVersions(left: CompareSide, right: CompareSide, nameOf: VersionName = (versionId) => versionId): VersionComparison {
  const before = sideView(left);
  const after = sideView(right);
  const [leftKind, rightKind] = [versionKind(left.version), versionKind(right.version)];
  const isMixed = leftKind !== rightKind;
  const [from, to] = isMixed ? [picturesOnly(before.side), picturesOnly(after.side)] : [before.side, after.side];
  const comparison = compareKeyFrames(from, to, { moves: !isMixed && rightKind === 'animated' });
  const names = new Map([...before.view.keyVisuals, ...after.view.keyVisuals].map((visual) => [visual.elementId, visual.name] as const));
  const rows = comparison.frames.map(({ frameId, change, differences }): CompareRow => {
    const leftFrame = before.frames.get(frameId) ?? null;
    const rightFrame = after.frames.get(frameId) ?? null;
    const named = rightFrame ?? leftFrame;
    // Another number alone, after a new scene, is no change of the frame.
    const moved = leftFrame !== null && rightFrame !== null && leftFrame.label !== rightFrame.label ? [`Was ${leftFrame.label}`] : [];
    const lines = [...moved, ...differences.map((difference) => differenceText(difference, names))];
    return { frameId, label: named?.label ?? '?', title: named?.title ?? '', change, left: leftFrame, right: rightFrame, lines, kinds: differences.map(({ kind }) => kind) };
  });
  const { groups, counts } = compareScenes({ ...left, scenes: before.view.scenes }, { ...right, scenes: after.view.scenes }, rows, nameOf);
  return { rows, groups, summary: compareSummary(comparison, counts), lookLine: lookLineOf(left, right), shapeLine: shapeLineOf(left, right), keyVisualLines: keyVisualLines(comparison, before.view, after.view) };
}
