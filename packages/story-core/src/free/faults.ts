import { estimateMeasurer, type TextMeasurer } from '../measure';
import type { Project } from '../types';
import { pictureIssues } from '../lint';
import { describeMotionIssue, motionIssues, silences } from '../motion-lint';
import { areaFaults } from '../areas/checks';
import { isSpeakerOnly } from '../staging/types';
import { viewFrame } from '../staging/viewport';
import { designFaults, type CompactPanels, type PanelRooms } from './design-faults';
import { keepClearFaults, type PanelUnits } from './keep-clear';
import { stillFaults } from './still-faults';

/** One numbered segment of the words, as the model sees it. */
export interface FreeSegment {
  id: string;
  text: string;
}

export const MAX_FAULTS = 30;

/** `story`: every check. `stills`: without the motion faults (crossings, empty views) and the silences, for answers that write no moves (a storyboard of key frames, ADR-010). */
export type FaultScope = 'story' | 'stills';
const MAX_CUT_OFF_SHARE = 0.5;

/** The segment ids the beats use, in story order (scenes in `sceneIds` order, a beat's own id first). */
function usedSegmentIds(project: Project): string[] {
  const { sceneIds, scenes } = project.story;
  return sceneIds.flatMap((sceneId) => (scenes[sceneId]?.beats ?? []).flatMap((beat) => [beat.speechSegmentId, ...(beat.moreSegmentIds ?? [])]));
}

/** Missing, repeated, unknown and out-of-order segments. */
function segmentFaults(project: Project, segments: readonly FreeSegment[]): string[] {
  const known = segments.map(({ id }) => id);
  const used = usedSegmentIds(project);
  const counts = new Map<string, number>();
  for (const id of used) counts.set(id, (counts.get(id) ?? 0) + 1);
  const unknown = [...counts.keys()].filter((id) => !known.includes(id));
  const missing = known.filter((id) => !counts.has(id));
  const repeated = [...counts].filter(([id, count]) => count > 1 && known.includes(id)).map(([id, count]) => `${id} (${count}x)`);
  const firsts = [...new Set(used)].filter((id) => known.includes(id));
  const misplaced = firsts.filter((id, index) => index > 0 && known.indexOf(id) < known.indexOf(firsts[index - 1] as string));
  return [
    ...(missing.length > 0 ? [`Segments no beat speaks: ${missing.join(', ')}. Every segment must be spoken exactly once.`] : []),
    ...(repeated.length > 0 ? [`Segments spoken more than once: ${repeated.join(', ')}.`] : []),
    ...(unknown.length > 0 ? [`Beats name segments that do not exist: ${unknown.join(', ')}.`] : []),
    ...(misplaced.length > 0 ? [`Segments out of order: ${misplaced.join(', ')} come before an earlier segment. The beats must follow s1, s2, ... in order.`] : []),
  ];
}

/** Overlaps and cut-offs of the key snapshots, each in its own viewport, as `run-briefs measure` counts them. */
function pictureFaults(project: Project): string[] {
  const { story } = project;
  return story.snapshots
    .filter((snapshot) => (snapshot.kind ?? 'key') === 'key' && !isSpeakerOnly(snapshot))
    .flatMap((snapshot) =>
      pictureIssues(story.elements, snapshot, viewFrame(project, snapshot))
        .filter((issue) => issue.kind === 'overlap' || issue.share <= MAX_CUT_OFF_SHARE)
        .map((issue) => {
          const names = issue.ids.map((id) => `"${id}"`).join(' and ');
          const percent = `${Math.round(issue.share * 100)}%`;
          const what = issue.kind === 'overlap' ? `${names} overlap by ${percent}` : `${names} is ${percent} outside the view`;
          return `Picture "${snapshot.title || snapshot.id}": ${what}.`;
        }),
    );
}

/** An id without its numbers, so `parcel-12` and `parcel-45` are one kind. */
const kindOf = (id: string): string => id.replace(/[-_ ]?\d+/g, '') || id;

/** Crossings grouped by the kinds of the two elements, and the empty views counted. */
/**
 * `choreographed`: pictures whose move in a helper (`slots`, `stagger`) timed; their crossings are
 * the helper's and are not sent back to the model, which cannot change them.
 */
function motionFaults(project: Project, choreographed: ReadonlySet<string>): string[] {
  let issues: ReturnType<typeof motionIssues>;
  try {
    issues = motionIssues(project).filter((issue) => !choreographed.has(issue.toSnapshotId.replace(/--step-\d+$/, '')));
  } catch {
    return [];
  }
  const groups = new Map<string, { count: number; worst: number; first: string }>();
  let empty = 0;
  for (const issue of issues) {
    if (issue.kind === 'empty') {
      empty += 1;
      continue;
    }
    const key = [...new Set(issue.elements.map(kindOf))].sort().join('" x "');
    const group = groups.get(key) ?? { count: 0, worst: 0, first: describeMotionIssue(project, issue) };
    groups.set(key, { count: group.count + 1, worst: Math.max(group.worst, issue.overlap ?? 0), first: group.first });
  }
  const lines = [...groups]
    .sort((a, b) => b[1].count - a[1].count)
    .map(([key, { count, worst, first }]) => `Motion: ${count} crossing${count === 1 ? '' : 's'} of "${key}" while moving (worst ${Math.round(worst * 100)}%; first: ${first}).`);
  return [...lines, ...(empty > 0 ? [`Motion: ${empty} move${empty === 1 ? '' : 's'} pass through an empty view.`] : [])];
}

function silenceFaults(project: Project): string[] {
  try {
    return silences(project).map(({ snapshotId, seconds, length }) => `Silence of ${length.toFixed(1)} s before the picture "${snapshotId}" speaks at ${seconds.toFixed(1)} s. Shorten the moves or add a beat.`);
  } catch {
    return [];
  }
}

/** At most `MAX_FAULTS` lines: the first ones, the last line `... and <n> more faults.` when there are more. */
export function capFaults(found: readonly string[]): string[] {
  return found.length <= MAX_FAULTS ? [...found] : [...found.slice(0, MAX_FAULTS - 1), `... and ${found.length - MAX_FAULTS + 1} more faults.`];
}

/**
 * Plain-English faults of an assembled project, one line each, most important first: all of them (`freeFaults` caps them).
 * `compact`: the panels each picture draws in the compact look (F7), for the design checks. `measurer`: what the design
 * and still checks measure texts with, in the project's font (the estimate by default). `scope`: `stills` leaves out the
 * motion and silence faults (`story` by default: every check). `panels`: the panels of the answer, which the shape check skips (TM P8.3) and whose cut words get the advice of panels (TM P8.10). `room`: the panels of each picture that could still grow in their cell (TM P8.fix, B2).
 * `units`: the units each panel's parts are written in, for the advice under a speaker (RS P5).
 */
export function allFreeFaults(
  project: Project,
  segments: readonly FreeSegment[],
  choreographed: ReadonlySet<string> = new Set(),
  compact: CompactPanels = new Map(),
  measurer: TextMeasurer = estimateMeasurer,
  scope: FaultScope = 'story',
  panels: ReadonlySet<string> = new Set(),
  room: PanelRooms = new Map(),
  units: PanelUnits['units'] = new Map(),
): string[] {
  const stills = [...segmentFaults(project, segments), ...pictureFaults(project), ...keepClearFaults(project, measurer, { units, compact }), ...designFaults(project, compact, measurer, panels, room), ...stillFaults(project, measurer, panels, room), ...areaFaults(project)];
  const moves = scope === 'story' ? [...motionFaults(project, choreographed), ...silenceFaults(project)] : [];
  return [...stills, ...moves];
}

/** `allFreeFaults`, at most `MAX_FAULTS` lines. */
export const freeFaults = (...args: Parameters<typeof allFreeFaults>): string[] => capFaults(allFreeFaults(...args));

/** The most a silence grows by rounding alone. */
const SILENCE_SLACK = 0.15;
/** Faults whose words hold a time or a count: what they are about, and how much of it. */
const MEASURED: readonly { words: RegExp; slack: number }[] = [
  { words: /^Silence of ([\d.]+) s (before the picture "[^"]*")/, slack: SILENCE_SLACK },
  { words: /^Motion: (\d+) crossings? (of ".*" while moving)/, slack: 0 },
  { words: /^Motion: (\d+) (?:move|moves) (pass through an empty view)/, slack: 0 },
];

function measured(fault: string): { about: string; size: number; slack: number } | null {
  for (const { words, slack } of MEASURED) {
    const [, size, about] = words.exec(fault) ?? [];
    if (size !== undefined && about !== undefined) return { about, size: Number(size), slack };
  }
  return null;
}

/**
 * The faults of `found` that `standing`, those of the story before a change, does not have. A silence or a crossing is
 * the same one though the story now runs later; it counts again only when it grew. Give both lists uncapped.
 */
export function newFaults(standing: readonly string[], found: readonly string[]): string[] {
  const known = new Set(standing);
  const sizes = new Map(standing.flatMap((fault) => { const one = measured(fault); return one === null ? [] : [[one.about, one.size] as const]; }));
  return found.filter((fault) => {
    if (known.has(fault)) return false;
    const one = measured(fault);
    const before = one === null ? undefined : sizes.get(one.about);
    return one === null || before === undefined || one.size > before + one.slack;
  });
}

/** The picture a silence stands before; null for any other fault. */
export const silenceBefore = (fault: string): string | null => /^Silence of [\d.]+ s before the picture "([^"]*)"/.exec(fault)?.[1] ?? null;
