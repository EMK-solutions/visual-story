import { describeIssue, keySnapshotIssues, type PictureIssue } from '../lint';
import { describeMotionIssue, motionIssues, silences } from '../motion-lint';
import { segmentIdsOf } from '../speech';
import type { StoryboardSpec } from '../storyboard-spec';
import type { Beat, Project } from '../types';
import { storyLines } from '../voice/lines';
import { splitSegments } from '../voice/narration';
import { stepTimes, timeHints, type StepTime } from './narration-times';
import { spokenSegments } from './segment-marks';

/** What can be counted in a draft from a script. Report only: nothing here refuses a draft. */
export interface NarrationReport {
  segments: number;
  /** The words are those of the script: every segment once, in order, in the spec and in the story. */
  hasAllWords: boolean;
  scenes: number;
  keyFrames: number;
  /** Interim frames with words; a silent step that the compiler adds is none. */
  interimFrames: number;
  /** The say line whose picture stays the longest. Null when the words are not those of the script: its times do not count then. */
  longestStill: StepTime | null;
  /** The say line that is over the soonest; null as above. */
  shortestStep: StepTime | null;
  /** Overlaps and the faults below start with the key snapshot: `1.2: …`. */
  overlaps: string[];
  cutOffs: string[];
  /** Elements that cross while the picture moves, and moves through an empty view. */
  crossings: string[];
  silences: string[];
  hints: string[];
}

/**
 * `text`: the script as the author wrote it. `project`: the story compiled from `spec`.
 * `seconds`: spoken seconds per segment of the script, heard or estimated.
 */
export function narrationReport(text: string, spec: StoryboardSpec, project: Project, seconds: readonly number[]): NarrationReport {
  const segments = splitSegments(text).map((segment) => segment.text);
  const hasAllWords = isSame(spokenSegments(spec), segments) && isSame(spokenLines(project), segments);
  const steps = hasAllWords ? stepTimes(spec, seconds) : [];
  const places = placesOf(spec, project);
  const placeOf = (id: string): string => places.get(id) ?? id;
  return {
    segments: segments.length,
    hasAllWords,
    scenes: spec.scenes.length,
    ...frameCounts(project),
    longestStill: pick(steps, (step, best) => step.seconds > best.seconds),
    shortestStep: pick(steps, (step, best) => step.seconds < best.seconds),
    ...pictureFaults(project, placeOf),
    crossings: motionIssues(project).map((issue) => `${placeOf(issue.toSnapshotId)}: ${describeMotionIssue(project, issue)}`),
    silences: silences(project).map((silence) => `${placeOf(silence.snapshotId)}: ${silence.length.toFixed(1)} s without a word before it, at ${silence.seconds.toFixed(1)} s`),
    hints: hasAllWords ? timeHints(spec, seconds) : [],
  };
}

const isSame = (spoken: readonly string[], segments: readonly string[]): boolean => spoken.length === segments.length && spoken.every((line, index) => line === segments[index]);

/** What the story speaks; a silent step has a blank line. */
const spokenLines = (project: Project): string[] => storyLines(project).map(({ text }) => text).filter((text) => text.trim() !== '');

/** The first of the best ones. */
const pick = (steps: readonly StepTime[], isBetter: (step: StepTime, best: StepTime) => boolean): StepTime | null =>
  steps.reduce<StepTime | null>((best, step) => (best === null || isBetter(step, best) ? step : best), null);

const beatsOf = ({ story }: Project): Beat[] => story.sceneIds.flatMap((id) => story.scenes[id]?.beats ?? []);

const interimIds = ({ story }: Project): ReadonlySet<string> => new Set(story.snapshots.filter(({ kind }) => kind === 'interim').map(({ id }) => id));

/** Where each still stands in the spec, `1.2`: a key snapshot, and the interim ones on the way to it. The first place of one that is used again. */
function placesOf(spec: StoryboardSpec, project: Project): ReadonlyMap<string, string> {
  const labels = spec.scenes.flatMap(({ snapshots }, scene) => snapshots.map((_, index) => `${scene + 1}.${index + 1}`));
  const interim = interimIds(project);
  const places = new Map<string, string>();
  let at = 0;
  for (const { snapshotId } of beatsOf(project)) {
    const label = labels[at];
    if (label !== undefined && !places.has(snapshotId)) places.set(snapshotId, label);
    if (!interim.has(snapshotId)) at += 1;
  }
  return places;
}

function frameCounts(project: Project): Pick<NarrationReport, 'keyFrames' | 'interimFrames'> {
  const spoken = new Set(project.speech.segments.filter(({ text }) => text.trim() !== '').map(({ id }) => id));
  const interim = interimIds(project);
  const beats = beatsOf(project);
  return {
    keyFrames: beats.filter(({ snapshotId }) => !interim.has(snapshotId)).length,
    interimFrames: beats.filter((beat) => interim.has(beat.snapshotId) && segmentIdsOf(beat).some((id) => spoken.has(id))).length,
  };
}

function pictureFaults(project: Project, placeOf: (id: string) => string): Pick<NarrationReport, 'overlaps' | 'cutOffs'> {
  const found = keySnapshotIssues(project);
  const textsOf = (kind: PictureIssue['kind']): string[] =>
    found.filter(({ issue }) => issue.kind === kind).map(({ snapshot, issue }) => `${placeOf(snapshot.id)}: ${describeIssue(project.story.elements, issue)}`);
  return { overlaps: textsOf('overlap'), cutOffs: textsOf('cut-off') };
}
