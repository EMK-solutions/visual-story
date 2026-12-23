import {
  assembleKeyFrames,
  blendSnapshots,
  compareKeyFrames,
  compileScript,
  crowdedSnapshots,
  drawingContrast,
  frameLabels,
  frameParts,
  freeFaults,
  KEY_FRAMES_BLOCKS_FIXTURE,
  KEY_FRAMES_FIXTURES,
  KEY_FRAMES_SCENES_FIXTURE,
  KEY_FRAMES_UPDATE_FIXTURE,
  KEY_FRAMES_VARIANTS_FIXTURE,
  motionIssues,
  offFrameConnectors,
  projectOutlines,
  resolveTimeline,
  stateAt,
  type FrameState,
  type FreeSegment,
  type Project,
} from '@visual-flow/story-core';
import { FRAME_AREA_STORIES, type FrameAreaId } from '@/components/frame-area-demos';
import { compileFrameAreaStory } from '@/lib/server/frame-areas';
import { attempt, goldenText, steadyDigest, storedProjects, storedScripts } from './golden-files';

/** Where each hold and each move is sampled, as a share of its length. */
const PLAY_SHARES = [0, 0.25, 0.5, 0.75] as const;
/** Where each stored transition is posed, in both directions. */
const POSE_SHARES = [0.3, 0.7] as const;

interface KeyFramesVersion {
  answer: unknown;
  segments: readonly FreeSegment[];
}

type Assembly = ReturnType<typeof assembleKeyFrames>;

/** One golden line: the source, then `<name>=<digest>` per result. */
const lineOf = (source: string, results: Record<string, unknown>): string =>
  [source, ...Object.entries(results).map(([name, result]) => `${name}=${steadyDigest(result)}`)].join(' ');

/** The fields that playback has today, by name: a field added to `FrameState` later does not change a digest. */
const drawn = ({ timeSeconds, elements, camera }: FrameState): Pick<FrameState, 'timeSeconds' | 'elements' | 'camera'> => ({ timeSeconds, elements, camera });

/** The states of every hold and move at `PLAY_SHARES`, and the last one. */
function playOf(project: Project): unknown {
  const { segments, durationSeconds } = resolveTimeline(project);
  const times = segments.flatMap((segment) => PLAY_SHARES.map((share) => segment.startSeconds + share * segment.durationSeconds));
  return [...times, durationSeconds].map((time) => drawn(stateAt(project, time)));
}

/** Every stored transition at `POSE_SHARES`, forward and backward. */
function posesOf(project: Project): unknown {
  return project.story.transitions.flatMap(({ fromSnapshotId, toSnapshotId }) =>
    POSE_SHARES.flatMap((share) => [
      attempt(() => drawn(blendSnapshots(project, fromSnapshotId, toSnapshotId, share))),
      attempt(() => drawn(blendSnapshots(project, toSnapshotId, fromSnapshotId, share))),
    ]),
  );
}

/** What the checks and the readers of a still say about a project. */
function faultsOf(project: Project): unknown {
  return {
    freeFaults: attempt(() => freeFaults(project, project.speech.segments)),
    motionIssues: attempt(() => motionIssues(project)),
    crowdedSnapshots: attempt(() => crowdedSnapshots(project)),
    offFrameConnectors: attempt(() => offFrameConnectors(project)),
    frameLabels: attempt(() => frameLabels(project)),
    drawingContrast: attempt(() => drawingContrast(project)),
    projectOutlines: attempt(() => projectOutlines(project)),
  };
}

const projectLine = (source: string, project: Project): string =>
  lineOf(source, { play: attempt(() => playOf(project)), pose: attempt(() => posesOf(project)), faults: faultsOf(project) });

/** A script that does not compile keeps its error as its only result. */
function scriptLine(source: string, script: unknown): string {
  let project: Project;
  try {
    project = compileScript(script);
  } catch (error) {
    return lineOf(source, { error: error instanceof Error ? error.message : String(error) });
  }
  return projectLine(source, project);
}

const frameAreaIds = Object.keys(FRAME_AREA_STORIES) as FrameAreaId[];

async function frameAreaLine(id: FrameAreaId, storyDir: string): Promise<string> {
  const { project, faults } = await compileFrameAreaStory(id, storyDir);
  return lineOf(`answer:${id}`, { project, faults });
}

const assemblyLine = (source: string, { project, sheet, faults }: Assembly): string => lineOf(source, { project, sheet, faults });

/** The parts of every key frame of a storyboard. */
function partsOf({ project, sheet }: Assembly): unknown {
  if (project === null || sheet === null) return null;
  return sheet.rows.map(({ snapshotId }) => [snapshotId, frameParts({ project, sheet }, snapshotId)]);
}

function comparisonOf(before: Assembly, after: Assembly): unknown {
  if (before.project === null || before.sheet === null || after.project === null || after.sheet === null) return null;
  return compareKeyFrames({ project: before.project, sheet: before.sheet }, { project: after.project, sheet: after.sheet });
}

const assembled = ({ answer, segments }: KeyFramesVersion, name: string): Assembly => assembleKeyFrames(answer, segments, name);

/** A fixture with two versions: the later one, what changed, and the parts of the frames of both. */
function versionLines(name: string, before: KeyFramesVersion, after: KeyFramesVersion): string[] {
  const [was, is] = [assembled(before, name), assembled(after, name)];
  return [
    assemblyLine(`key-frames:${name}`, is),
    lineOf(`key-frames:${name}:versions`, { compare: comparisonOf(was, is), partsBefore: partsOf(was), partsAfter: partsOf(is) }),
  ];
}

function keyFramesLines(): string[] {
  const single = { ...KEY_FRAMES_FIXTURES, blocks: KEY_FRAMES_BLOCKS_FIXTURE, variants: KEY_FRAMES_VARIANTS_FIXTURE };
  const { base, answer } = KEY_FRAMES_UPDATE_FIXTURE;
  return [
    ...Object.entries(single).map(([name, fixture]) => assemblyLine(`key-frames:${name}`, assembled(fixture, name))),
    ...versionLines('update', base, { answer, segments: base.segments }),
    ...versionLines('scenes', KEY_FRAMES_SCENES_FIXTURE.base, KEY_FRAMES_SCENES_FIXTURE),
  ];
}

/**
 * Today's playback and faults of every stored story of `storyDir` (`apps/story`), as digests: one sorted line per
 * stored project, script, hand answer of the frame areas and key-frames fixture.
 */
export async function timelineGolden(storyDir: string): Promise<string> {
  const lines = keyFramesLines();
  for await (const { file, value } of storedProjects(storyDir)) lines.push(projectLine(file, value));
  for await (const { file, value } of storedScripts(storyDir)) lines.push(scriptLine(file, value));
  for (const id of frameAreaIds) lines.push(await frameAreaLine(id, storyDir));
  return goldenText(lines);
}
