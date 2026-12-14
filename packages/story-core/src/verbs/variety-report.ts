import { motionIssues } from '../motion-lint';
import { speechReader } from '../speech';
import type { StoryboardSpec } from '../storyboard-spec';
import { resolveTimeline } from '../timeline';
import type { Camera, HoldSegment, Project, Snapshot, TimelineSegment } from '../types';
import { classify, isNear, type CameraMove, type ChangeKind, type VarietyChange } from './variety-changes';
import { areaOf, sampleAt, type VarietyItem, type VarietySample } from './variety-items';
import { scriptCounts, specCounts, type ScriptCounts, type SpecCounts } from './variety-source';
import type { StoryScript } from './script';

/** A hold is looked at this far into it: items that type or count are done by then. */
const HOLD_SAMPLE = 0.9;
/** Moves are looked at this many times inside, for the camera. */
const MOVE_SAMPLES = 3;
/** Items whose areas differ by at most this share of the larger one are even. */
const EVEN_SHARE = 0.1;
/** The largest item is at least this many times the second largest: it leads. */
const LEAD_RATIO = 2;
/** Moves are told apart at this many seconds. */
const MOVE_ROUND = 0.1;

export type { VarietyChange, ChangeKind, CameraMove } from './variety-changes';
export type { ScriptCounts, SpecCounts } from './variety-source';

export interface Share {
  count: number;
  /** Of the changes that are not builds or stills. */
  share: number;
}

export interface Spread {
  min: number;
  median: number;
  max: number;
}

/** What one held key snapshot shows. */
export interface VarietyStill {
  snapshotId: string;
  title: string;
  items: number;
  /** Largest item over the second largest; null with fewer than two. */
  ratio: number | null;
  isSpotlight: boolean;
  isAlone: boolean;
  leads: boolean;
  isEvenRow: boolean;
  /** Bounding box of the items, as a share of the frame. */
  fill: number;
}

/** How varied the motion and the pictures of a story are. Report only: nothing here refuses a story. */
export interface VarietyReport {
  seconds: number;
  keyStills: number;
  /** Moves between one spoken hold and the next. */
  changes: VarietyChange[];
  builds: number;
  /** Changes that are neither a build nor a still. */
  pictureChanges: number;
  carry: Share;
  transform: Share;
  camera: Share;
  replace: Share;
  carryOrTransformShare: number;
  transforms: { resized: number; counted: number; opened: number; emerged: number; emphasised: number };
  /** Stats that enter counting up. */
  countUps: number;
  moves: { zoomIn: number; zoomOut: number; pan: number; returns: number };
  stills: VarietyStill[];
  leads: number;
  evenRows: number;
  medianFill: number;
  pace: { hold: Spread; move: Spread; distinctMoveLengths: number; longestSameRun: number };
  palette: { tones: number; kinds: Record<string, number> };
  spec?: SpecCounts;
  script?: ScriptCounts;
  motionFaults: number;
}

const median = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length === 0) return 0;
  return sorted.length % 2 === 1 ? (sorted[middle] as number) : ((sorted[middle - 1] as number) + (sorted[middle] as number)) / 2;
};

const spread = (values: readonly number[]): Spread => ({ min: values.length > 0 ? Math.min(...values) : 0, median: median(values), max: values.length > 0 ? Math.max(...values) : 0 });

const count = <T extends string>(values: readonly T[]): Record<string, number> => values.reduce<Record<string, number>>((all, value) => ({ ...all, [value]: (all[value] ?? 0) + 1 }), {});

interface Held {
  hold: HoldSegment;
  sample: VarietySample;
  isSpoken: boolean;
}

/** The holds that last, each looked at late in its time. */
type Segments = readonly TimelineSegment[];

function heldPictures(project: Project, segments: Segments): Held[] {
  const read = speechReader(project.speech);
  return segments.flatMap((segment) => {
    if (segment.kind !== 'hold' || segment.durationSeconds <= 0) return [];
    return [{ hold: segment, sample: sampleAt(project, segment.startSeconds + segment.durationSeconds * HOLD_SAMPLE, project.story.snapshots.find(({ id }) => id === segment.snapshotId)), isSpoken: read(segment).some(({ text }) => text !== '') }];
  });
}

const titleOf = (project: Project, id: string): string => project.story.snapshots.find((snapshot) => snapshot.id === id)?.title ?? id;

/** The cameras from the end of one hold to the start of the next, with a few in the moves. */
function camerasBetween(project: Project, segments: Segments, from: Held, to: Held): Camera[] {
  const [start, end] = [segments.indexOf(from.hold), segments.indexOf(to.hold)];
  const between = segments.slice(start + 1, end);
  const inside = between.flatMap((segment) =>
    segment.durationSeconds <= 0
      ? []
      : segment.kind === 'hold'
        ? [sampleAt(project, segment.startSeconds + segment.durationSeconds / 2).camera]
        : Array.from({ length: MOVE_SAMPLES }, (_, index) => sampleAt(project, segment.startSeconds + (segment.durationSeconds * (index + 1)) / (MOVE_SAMPLES + 1)).camera),
  );
  return [from.sample.camera, ...inside, to.sample.camera];
}

/** The changes between spoken holds, each with its kinds. A camera that goes back to where an earlier zoom in or pan left is a return. */
function changesOf(project: Project, segments: Segments, held: readonly Held[]): VarietyChange[] {
  const spoken = held.filter(({ isSpoken }) => isSpoken);
  const left: Camera[] = [];
  return spoken.slice(1).map((to, index) => {
    const from = spoken[index] as Held;
    const found = classify(project.story.elements, from.sample, to.sample, camerasBetween(project, segments, from, to));
    const back = left.findIndex((camera) => isNear(to.sample.camera, camera));
    const isReturn = (found.camera === 'zoomOut' || found.camera === 'pan') && back >= 0;
    if (isReturn) left.length = back;
    else if (found.camera === 'zoomIn' || found.camera === 'pan') left.push(from.sample.camera);
    const [fromId, toId] = [from.hold.snapshotId, to.hold.snapshotId];
    return { fromSnapshotId: fromId, toSnapshotId: toId, fromTitle: titleOf(project, fromId), toTitle: titleOf(project, toId), ...found, isReturn };
  });
}

const share = (changes: readonly VarietyChange[], kind: ChangeKind, total: number): Share => {
  const found = changes.filter(({ kinds }) => kinds.includes(kind)).length;
  return { count: found, share: total === 0 ? 0 : found / total };
};

/** The longest run of changes with exactly the same set of kinds. */
function longestRun(changes: readonly VarietyChange[]): number {
  let [best, run, last] = [0, 0, ''];
  for (const { kinds } of changes) {
    const key = [...kinds].sort().join('+');
    run = key === last ? run + 1 : 1;
    last = key;
    best = Math.max(best, run);
  }
  return best;
}

const isKey = (snapshot: Snapshot | undefined): boolean => snapshot !== undefined && snapshot.kind !== 'interim';

function stillOf(project: Project, { hold, sample }: Held): VarietyStill {
  const areas = sample.items.map((item) => item.share).sort((a, b) => b - a);
  const [first, second] = [areas[0] ?? 0, areas[1] ?? 0];
  const ratio = areas.length >= 2 && second > 0 ? first / second : null;
  const isSpotlight = sample.items.some((item) => item.isDimmed) && sample.items.some((item) => !item.isDimmed);
  const isAlone = sample.items.length === 1;
  return {
    snapshotId: hold.snapshotId,
    title: titleOf(project, hold.snapshotId),
    items: sample.items.length,
    ratio,
    isSpotlight,
    isAlone,
    leads: isAlone || isSpotlight || (ratio !== null && ratio >= LEAD_RATIO),
    isEvenRow: areas.length >= 2 && ((first - (areas[areas.length - 1] as number)) / first) <= EVEN_SHARE,
    fill: fillOf(sample),
  };
}

/** The bounding box of the items inside the window, as a share of the window. */
function fillOf({ items, camera }: VarietySample): number {
  if (items.length === 0) return 0;
  const [left, top] = [Math.min(...items.map(({ seen }) => seen.x)), Math.min(...items.map(({ seen }) => seen.y))];
  const [right, bottom] = [Math.max(...items.map(({ seen }) => seen.x + seen.width)), Math.max(...items.map(({ seen }) => seen.y + seen.height))];
  return areaOf({ x: left, y: top, width: right - left, height: bottom - top }) / areaOf(camera);
}

/** The first hold of each key snapshot that is held. */
function keyHolds(project: Project, held: readonly Held[]): Held[] {
  const seen = new Set<string>();
  return held.filter(({ hold }) => {
    const isNew = !seen.has(hold.snapshotId) && isKey(project.story.snapshots.find(({ id }) => id === hold.snapshotId));
    seen.add(hold.snapshotId);
    return isNew;
  });
}

function paletteOf(held: readonly Held[]): VarietyReport['palette'] {
  const items: VarietyItem[] = [...new Map(held.map((each) => [each.hold.snapshotId, each.sample])).values()].flatMap(({ items: found }) => found);
  return { tones: new Set(items.flatMap(({ tone }) => tone ?? [])).size, kinds: count(items.map(({ kind }) => kind)) };
}

function paceOf(segments: Segments, held: readonly Held[], changes: readonly VarietyChange[]): VarietyReport['pace'] {
  const moves = segments.flatMap((segment) => (segment.kind === 'transition' && segment.durationSeconds > 0 ? [segment.durationSeconds] : []));
  return {
    hold: spread(held.map(({ hold }) => hold.durationSeconds)),
    move: spread(moves),
    distinctMoveLengths: new Set(moves.map((seconds) => Math.round(seconds / MOVE_ROUND))).size,
    longestSameRun: longestRun(changes),
  };
}

function moveCounts(changes: readonly VarietyChange[]): VarietyReport['moves'] {
  const of = (move: CameraMove): number => changes.filter(({ camera }) => camera === move).length;
  return { zoomIn: of('zoomIn'), zoomOut: of('zoomOut'), pan: of('pan'), returns: changes.filter(({ isReturn }) => isReturn).length };
}

const total = (changes: readonly VarietyChange[], field: 'resized' | 'counted' | 'opened' | 'emerged' | 'emphasised' | 'countUps'): number => changes.reduce((all, change) => all + change[field], 0);

/**
 * How varied the motion and the pictures of a story are, as numbers: what each move from one
 * spoken hold to the next does (build, carry, transform, camera, replace), what leads each key
 * snapshot, how full it is, how the time is spent and how many tones and kinds it uses.
 * `source`: the spec and the script the story was made from, for what they say about it.
 * A report for the story as written: for a project with a voice, pass `withoutVoice(project)`.
 */
export function varietyReport(project: Project, source: { spec?: StoryboardSpec; script?: StoryScript } = {}): VarietyReport {
  const { segments, durationSeconds } = resolveTimeline(project);
  const held = heldPictures(project, segments);
  const changes = changesOf(project, segments, held);
  const pictureChanges = changes.filter(({ kinds }) => kinds.some((kind) => kind !== 'build')).length;
  const stills = keyHolds(project, held).map((each) => stillOf(project, each));
  return {
    seconds: durationSeconds,
    keyStills: stills.length,
    changes,
    builds: changes.filter(({ kinds }) => kinds.includes('build')).length,
    pictureChanges,
    carry: share(changes, 'carry', pictureChanges),
    transform: share(changes, 'transform', pictureChanges),
    camera: share(changes, 'camera', pictureChanges),
    replace: share(changes, 'replace', pictureChanges),
    carryOrTransformShare: pictureChanges === 0 ? 0 : changes.filter(({ kinds }) => kinds.includes('carry') || kinds.includes('transform')).length / pictureChanges,
    transforms: { resized: total(changes, 'resized'), counted: total(changes, 'counted'), opened: total(changes, 'opened'), emerged: total(changes, 'emerged'), emphasised: total(changes, 'emphasised') },
    countUps: total(changes, 'countUps'),
    moves: moveCounts(changes),
    stills,
    leads: stills.filter(({ leads }) => leads).length,
    evenRows: stills.filter(({ isEvenRow }) => isEvenRow).length,
    medianFill: median(stills.map(({ fill }) => fill)),
    pace: paceOf(segments, held, changes),
    palette: paletteOf(held),
    ...(source.spec ? { spec: specCounts(source.spec) } : {}),
    ...(source.script ? { script: scriptCounts(source.script) } : {}),
    motionFaults: motionIssues(project).length,
  };
}
