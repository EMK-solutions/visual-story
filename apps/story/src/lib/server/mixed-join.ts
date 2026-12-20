import type { Element, Project, Snapshot, Transition } from '@visual-flow/story-core';

/**
 * Joins the projects of a mixed story's scenes into one. Every id of a scene gets a prefix, each
 * scene lies to the right of the one before on the canvas, and the camera travels from the last
 * picture of a scene to the first of the next while the old scene leaves and the new one comes in.
 */

/** Room between two scenes on the canvas, in world units. */
const SCENE_GAP = 1200;
/** The move from one scene into the next. */
const SCENE_MOVE_SECONDS = 1.4;
/** Records keyed by an id. */
const ID_KEYED = new Set(['states', 'timing', 'scenes', 'targets']);

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Every id a project defines: elements, snapshots, transitions, scenes, beats, speech segments. */
function definedIds(project: Project): Set<string> {
  const { story, speech } = project;
  const beats = Object.values(story.scenes).flatMap((scene) => scene.beats.map((beat) => beat.id));
  return new Set([...story.elements.map((each) => each.id), ...story.snapshots.map((each) => each.id), ...story.transitions.map((each) => each.id), ...story.sceneIds, ...beats, ...speech.segments.map((each) => each.id)]);
}

/** A copy of a value with each id reference renamed: `id`, `…Id`, `…Ids` and the keys of id-keyed records. A `template` link (its `id` names a template, not an element) passes unchanged. */
export function renamed(value: unknown, rename: (id: string) => string, key = ''): unknown {
  if (Array.isArray(value)) return value.map((item) => (key.endsWith('Ids') && typeof item === 'string' ? rename(item) : renamed(item, rename)));
  if (typeof value === 'string') return key === 'id' || key.endsWith('Id') ? rename(value) : value;
  if (!isRecord(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([name, item]) => {
      if (ID_KEYED.has(name) && isRecord(item)) {
        return [name, Object.fromEntries(Object.entries(item).map(([inner, entry]) => [rename(inner), name === 'targets' && typeof entry === 'string' ? rename(entry) : renamed(entry, rename)]))];
      }
      return [name, name === 'template' ? item : renamed(item, rename, name)];
    }),
  );
}

/** The leftmost and rightmost world x of a project's cameras and top-level boxes. */
function extent(project: Project): [number, number] {
  const tops = new Set(project.story.elements.filter((each) => each.parentId == null).map((each) => each.id));
  const spans = project.story.snapshots.flatMap((snapshot) => [
    ...(snapshot.camera ? [[snapshot.camera.x, snapshot.camera.x + snapshot.camera.width] as const] : []),
    ...Object.entries(snapshot.states)
      .filter(([elementId]) => tops.has(elementId))
      .map(([, box]) => [box.x, box.x + box.width] as const),
  ]);
  if (spans.length === 0) return [0, project.frame.designWidth];
  return [Math.min(...spans.map(([left]) => left)), Math.max(...spans.map(([, right]) => right))];
}

/** A snapshot moved right by `dx`: its camera (the frame when it has none) and its top-level boxes. */
function shifted(snapshot: Snapshot, dx: number, tops: ReadonlySet<string>, frame: Project['frame']): Snapshot {
  const camera = snapshot.camera ?? { x: 0, y: 0, width: frame.designWidth, height: frame.designHeight };
  const states = Object.fromEntries(Object.entries(snapshot.states).map(([elementId, box]) => [elementId, tops.has(elementId) ? { ...box, x: box.x + dx } : box]));
  const areas = snapshot.areas?.map((area) => ({ ...area, box: { ...area.box, x: area.box.x + dx } }));
  return { ...snapshot, camera: { ...camera, x: camera.x + dx }, states, ...(areas ? { areas } : {}) };
}

/** An element moved right by `dx` where its content holds world points: a path is drawn through its points, not in its box. */
function shiftedContent(element: Element, dx: number): Element {
  if (element.content.kind !== 'path') return element;
  return { ...element, content: { ...element.content, points: element.content.points.map((point) => ({ ...point, x: point.x + dx })) } };
}

/** The element ids the stored areas of a snapshot list, renamed: `renamed` leaves the `ids` of an area alone. */
function withAreaIds(snapshot: Snapshot, rename: (id: string) => string): Snapshot {
  if (!snapshot.areas) return snapshot;
  return { ...snapshot, areas: snapshot.areas.map((area) => (area.ids ? { ...area, ids: area.ids.map(rename) } : area)) };
}

/** The snapshots of a project's beats, in story order. */
function beatSnapshots(project: Project): string[] {
  return project.story.sceneIds.flatMap((sceneId) => (project.story.scenes[sceneId]?.beats ?? []).map((beat) => beat.snapshotId));
}

/** One scene's project with prefixed ids, moved right by `dx`. */
function placed(project: Project, prefix: string, dx: number): Project {
  const ids = definedIds(project);
  const moved: Project = {
    ...project,
    story: { ...project.story, elements: project.story.elements.map((element) => shiftedContent(element, dx)), snapshots: project.story.snapshots.map((snapshot) => shifted(snapshot, dx, new Set(project.story.elements.filter((each) => each.parentId == null).map((each) => each.id)), project.frame)) },
  };
  const rename = (id: string): string => (ids.has(id) ? `${prefix}${id}` : id);
  const renamedProject = renamed(moved, rename) as Project;
  return { ...renamedProject, story: { ...renamedProject.story, snapshots: renamedProject.story.snapshots.map((snapshot) => withAreaIds(snapshot, rename)) } };
}

/** The move from the last picture of one scene to the first of the next. */
function sceneMove(from: Project, to: Project, index: number): Transition {
  const last = beatSnapshots(from).at(-1) as string;
  const first = beatSnapshots(to)[0] as string;
  return { id: `scene-move-${index}`, fromSnapshotId: last, toSnapshotId: first, durationSeconds: SCENE_MOVE_SECONDS, ease: 'settle', path: 'straight' };
}

/** The projects of the scenes, in order, as one project. */
export function joinParts(parts: readonly Project[], id: string, palette?: Json): Project {
  let right = 0;
  const projects = parts.map((part, index) => {
    const [left, end] = extent(part);
    const dx = index === 0 ? 0 : right + SCENE_GAP - left;
    right = end + dx;
    return placed(part, `m${index + 1}-`, dx);
  });
  const first = projects[0] as Project;
  const icons = Object.assign({}, ...projects.map((each) => each.assets?.icons ?? {})) as Record<string, unknown>;
  const theme = palette ? { ...(first.theme ?? {}), palette: { ...(first.theme?.palette ?? {}), ...palette } } : first.theme;
  return {
    schemaVersion: first.schemaVersion,
    frame: first.frame,
    ...(theme ? { theme } : {}),
    ...(Object.keys(icons).length > 0 ? { assets: { ...(first.assets ?? {}), icons } } : first.assets ? { assets: first.assets } : {}),
    speech: { ...first.speech, segments: projects.flatMap((each) => each.speech.segments) },
    story: {
      id,
      elements: projects.flatMap((each) => each.story.elements),
      snapshots: projects.flatMap((each) => each.story.snapshots),
      sceneIds: projects.flatMap((each) => each.story.sceneIds),
      scenes: Object.assign({}, ...projects.map((each) => each.story.scenes)),
      transitions: [...projects.flatMap((each) => each.story.transitions), ...projects.slice(1).map((each, index) => sceneMove(projects[index] as Project, each, index + 1))],
    },
  } as Project;
}
