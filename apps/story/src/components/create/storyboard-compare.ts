import { compareKeyFrames } from '@visual-flow/story-core';
import type { FrameDifference, KeyFrameChangeKind, KeyFramesComparison, Project } from '@visual-flow/story-core';
import type { StoryboardVersion } from '@/lib/storyboard-doc';
import { sheetOfVersion, storyboardView, type FrameView, type StoryboardView } from './storyboard-view';
import { VERSION_MODE_LABELS } from './studio-steps';

/** *Compare* in words: two kept storyboards, frame by frame, as stored (read-only). Pure. */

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

export interface VersionComparison {
  rows: CompareRow[];
  summary: string;
  keyVisualLines: string[];
}

/** `Storyboard`, `Animated draft`, `Update of v1`. */
export function versionModeText(version: StoryboardVersion): string {
  return version.mode === 'update' && version.basedOn !== undefined ? `Update of ${version.basedOn}` : VERSION_MODE_LABELS[version.mode];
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
    case 'camera':
      return 'The view changed';
    case 'hint':
      return 'The move into it changed';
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

/** `1 of 4 key frames changed · 1 new · 1 gone`, counted over the frames both sides have; `No key frame changed` when nothing differs. */
export function compareSummary(comparison: KeyFramesComparison): string {
  const count = (change: KeyFrameChangeKind): number => comparison.frames.filter((frame) => frame.change === change).length;
  const changed = count('changed');
  const added = count('new');
  const gone = count('gone');
  if (changed === 0 && added === 0 && gone === 0) return 'No key frame changed';
  const parts = [`${changed} of ${changed + count('same')} key frames changed`];
  if (added > 0) parts.push(`${added} new`);
  if (gone > 0) parts.push(`${gone} gone`);
  return parts.join(' · ');
}

/** Storyboard and update versions other than `shownId`, newest first. */
export function compareCandidates(versions: readonly StoryboardVersion[], shownId: string): StoryboardVersion[] {
  return [...versions].reverse().filter((version) => version.mode !== 'animated' && version.id !== shownId);
}

/** The version the shown one was made from, else the newest earlier storyboard or update, else the newest other one; null when none. */
export function defaultCompareWith(versions: readonly StoryboardVersion[], shown: StoryboardVersion): string | null {
  const candidates = compareCandidates(versions, shown.id);
  if (shown.basedOn !== undefined && candidates.some((version) => version.id === shown.basedOn)) return shown.basedOn;
  const shownAt = versions.findIndex((version) => version.id === shown.id);
  const earlier = candidates.find((candidate) => versions.findIndex((version) => version.id === candidate.id) < shownAt);
  return (earlier ?? candidates[0])?.id ?? null;
}

interface SideView {
  side: { project: Project; sheet: ReturnType<typeof sheetOfVersion> };
  view: StoryboardView;
  frames: Map<string, FrameView>;
}

function sideView({ project, answer }: CompareSide): SideView {
  const sheet = sheetOfVersion(project, answer);
  const view = storyboardView(project, sheet);
  const frames = new Map(view.scenes.flatMap((scene) => scene.frames.map((frame) => [frame.snapshotId, frame] as const)));
  return { side: { project, sheet }, view, frames };
}

const CHANGE_WORDS: Record<Exclude<KeyFrameChangeKind, 'same'>, string> = { changed: 'changed', new: 'is new', gone: 'is gone' };

function keyVisualLines(comparison: KeyFramesComparison, left: StoryboardView, right: StoryboardView): string[] {
  return comparison.keyVisuals.flatMap(({ id, change }) => {
    if (change === 'same') return [];
    const visual = right.keyVisuals.find((one) => one.id === id) ?? left.keyVisuals.find((one) => one.id === id);
    return [`${visual?.name ?? `"${id}"`} ${CHANGE_WORDS[change]}`];
  });
}

/** `left` is "before", `right` "after" (the shown version); rows as `compareKeyFrames` orders them, named by the right side (the left one for a gone frame). */
export function compareVersions(left: CompareSide, right: CompareSide): VersionComparison {
  const before = sideView(left);
  const after = sideView(right);
  const comparison = compareKeyFrames(before.side, after.side);
  const names = new Map([...before.view.keyVisuals, ...after.view.keyVisuals].map((visual) => [visual.elementId, visual.name] as const));
  const rows = comparison.frames.map(({ frameId, change, differences }): CompareRow => {
    const leftFrame = before.frames.get(frameId) ?? null;
    const rightFrame = after.frames.get(frameId) ?? null;
    const named = rightFrame ?? leftFrame;
    return { frameId, label: named?.label ?? '?', title: named?.title ?? '', change, left: leftFrame, right: rightFrame, lines: differences.map((difference) => differenceText(difference, names)), kinds: differences.map(({ kind }) => kind) };
  });
  return { rows, summary: compareSummary(comparison), keyVisualLines: keyVisualLines(comparison, before.view, after.view) };
}
