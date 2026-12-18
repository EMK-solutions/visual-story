import { estimateMeasurer, measureStyle, measuringFor, type Measuring, type TextMeasurer } from '../measure';
import { TEXT_STYLES } from '../text-styles';
import type { Element, Project, Snapshot } from '../types';
import { seenElements } from './design-faults';

/**
 * Checks of every still of a free answer, key and interim: a camera keeps the frame's shape, and no text stands on
 * another text or an icon. Sizes are as seen, in design pixels of the frame.
 */

/** A camera's height may differ from its width × the frame's shape by this many world units. */
const CAMERA_SHAPE_TOLERANCE = 1;
/** Two boxes overlap when they share more than this share of the smaller one. */
const TEXT_OVERLAP_SHARE = 0.2;

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const nameOf = (snapshot: Snapshot): string => `Picture "${snapshot.title || snapshot.id}"`;

/** A camera whose height is not its width × the frame's shape (16:9: height = width × 9/16). */
export function cameraShapeFaults(project: Project): string[] {
  const shape = project.frame.designHeight / project.frame.designWidth;
  return project.story.snapshots.flatMap((snapshot) => {
    const { camera } = snapshot;
    if (camera === undefined || Math.abs(camera.height - camera.width * shape) <= CAMERA_SHAPE_TOLERANCE) return [];
    return [`${nameOf(snapshot)}: a camera keeps the frame's shape (height = width × 9/16); this one is ${camera.width} × ${camera.height}.`];
  });
}

/** The ids above an element, its parent first. */
function ancestorsOf(byId: ReadonlyMap<string, Element>, id: string): Set<string> {
  const found = new Set<string>();
  for (let parent = byId.get(id)?.parentId; parent != null && !found.has(parent); parent = byId.get(parent)?.parentId) found.add(parent);
  return found;
}

/** A part and its parent (at any depth), or two parts of one panel: their overlap is the panel's design. */
function isFamily(byId: ReadonlyMap<string, Element>, first: string, second: string): boolean {
  const parent = byId.get(first)?.parentId;
  return ancestorsOf(byId, first).has(second) || ancestorsOf(byId, second).has(first) || (parent != null && parent === byId.get(second)?.parentId);
}

const shared = (a: Box, b: Box): number => {
  const across = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const down = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  if (across <= 0 || down <= 0) return 0;
  return (across * down) / Math.min(a.width * a.height, b.width * b.height);
};

interface Mark {
  id: string;
  isText: boolean;
  box: Box;
}

/** The texts and icons a still shows, with their boxes as seen: a lane's title counts as a text of the lane, measured by `measuring`. */
function marksOf(project: Project, snapshot: Snapshot, measuring: Measuring): Mark[] {
  const camera = snapshot.camera ?? { x: 0, y: 0, width: project.frame.designWidth, height: project.frame.designHeight };
  const scale = project.frame.designWidth / camera.width;
  return seenElements(project, snapshot).flatMap(({ element, box }): Mark[] => {
    const { content } = element;
    if (content.kind === 'text') return [{ id: element.id, isText: true, box }];
    if (content.kind === 'icon') return [{ id: element.id, isText: false, box }];
    if (content.kind !== 'lane') return [];
    // A lane draws its title in its top left corner (`TEXT_STYLES.lane`: inset, letter size and line height, in the lane's units).
    const pad = TEXT_STYLES.lane.inset * scale;
    const width = measuring.measurer.lineWidth(content.title, measureStyle('lane', measuring.font, {}, { slack: 1 })) * scale;
    const label = { x: box.x + pad, y: box.y + pad, width, height: TEXT_STYLES.lane.size * TEXT_STYLES.lane.lineHeight * scale };
    return [{ id: element.id, isText: true, box: label }];
  });
}

/**
 * A text that covers more than 20% of the smaller box of another seen text or icon, in any still (key or interim). Two parts of one
 * panel, and a part and its parent, do not count. `measurer`: what measures a lane's title, in the project's font (the estimate by default).
 */
export function textOverlapFaults(project: Project, measurer: TextMeasurer = estimateMeasurer): string[] {
  const byId = new Map(project.story.elements.map((element) => [element.id, element]));
  const measuring = measuringFor(project.theme, measurer);
  return project.story.snapshots.flatMap((snapshot) => {
    const marks = marksOf(project, snapshot, measuring);
    return marks.flatMap((first, index) =>
      marks.slice(index + 1).flatMap((second) => {
        if ((!first.isText && !second.isText) || isFamily(byId, first.id, second.id)) return [];
        return shared(first.box, second.box) > TEXT_OVERLAP_SHARE ? [`${nameOf(snapshot)}: texts overlap: "${first.id}" and "${second.id}".`] : [];
      }),
    );
  });
}

/** The faults of every still: camera shape, then texts that overlap (lane titles measured by `measurer`). */
export function stillFaults(project: Project, measurer: TextMeasurer = estimateMeasurer): string[] {
  return [...cameraShapeFaults(project), ...textOverlapFaults(project, measurer)];
}
