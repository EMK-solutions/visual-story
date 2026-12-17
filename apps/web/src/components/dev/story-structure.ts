import {
  segmentSeconds,
  storylineOutline,
  type Element,
  type Project,
  type SlotContent,
} from '@visual-flow/story-core';

/** One row per element: what it is and how many stills show it. */
export interface ElementRow {
  id: string;
  kind: string;
  detail: string;
  tone: string;
  shownIn: number;
}

export interface SnapshotRow {
  id: string;
  title: string;
  kind: 'key' | 'interim';
  parent: string;
  camera: string;
  shownElements: number;
  usedBy: string[];
}

export interface TransitionRow {
  id: string;
  route: string;
  seconds: number;
  ease: string;
  path: string;
}

export interface SpeechRow {
  id: string;
  text: string;
  seconds: number;
  isEstimated: boolean;
}

/** Counts for the hierarchy diagram. */
export interface StructureCounts {
  scenes: number;
  beats: number;
  snapshots: number;
  keySnapshots: number;
  interimSnapshots: number;
  elements: number;
  transitions: number;
  segments: number;
  customIcons: number;
  toneRoles: number;
  durationSeconds: number;
}

const VISIBLE = 0.001;

export function contentDetail(content: SlotContent): string {
  switch (content.kind) {
    case 'shape':
      return content.label ? `${content.shape} · ${content.label}` : content.shape;
    case 'icon':
      return content.icon;
    case 'icon-label':
      return `${content.icon} · ${content.label}`;
    case 'detail':
    case 'chapter':
      return `${content.icon} · ${content.title}`;
    case 'text':
      return content.text;
    case 'copy':
    case 'lane':
      return content.title;
    case 'connector':
      return `${content.fromId} → ${content.toId}${content.flow ? ' (flow)' : ''}`;
    case 'path':
      return `${content.points.length} points`;
    case 'drawing':
      return `${content.parts.length} parts`;
    case 'plate':
      return '';
    case 'group':
      return content.titleId ? `title ${content.titleId}` : '';
    case 'card':
      return [content.variant, content.titleId].filter(Boolean).join(' · ');
    case 'stat':
      return `${content.prefix ?? ''}${content.value}${content.suffix ?? ''} · ${content.label}`;
    case 'list':
      return [content.marker, content.titleId].filter(Boolean).join(' · ');
    case 'chip':
      return content.text;
    case 'map':
      return content.map;
    case 'map-region':
      return content.region;
    case 'marker':
      return `${content.lon}, ${content.lat}`;
    case 'legend':
      return `legend of ${content.mapId}`;
  }
}

export function elementRows(project: Project): ElementRow[] {
  return project.story.elements.map((element: Element) => ({
    id: element.id,
    kind: element.content.kind,
    detail: contentDetail(element.content),
    tone: element.tone ?? '',
    shownIn: project.story.snapshots.filter((snapshot) => (snapshot.states[element.id]?.opacity ?? 0) > VISIBLE).length,
  }));
}

export function snapshotRows(project: Project): SnapshotRow[] {
  const beats = project.story.sceneIds.flatMap((sceneId) => project.story.scenes[sceneId]?.beats ?? []);
  return project.story.snapshots.map((snapshot) => {
    const camera = snapshot.camera;
    return {
      id: snapshot.id,
      title: snapshot.title,
      kind: snapshot.kind ?? 'key',
      parent: snapshot.parentSnapshotId ?? '',
      camera: camera ? `${camera.x}, ${camera.y} · ${camera.width}×${camera.height}` : '',
      shownElements: Object.values(snapshot.states).filter((state) => state.opacity > VISIBLE).length,
      usedBy: beats.filter((beat) => beat.snapshotId === snapshot.id).map((beat) => beat.id),
    };
  });
}

export function transitionRows(project: Project): TransitionRow[] {
  return project.story.transitions.map((transition) => ({
    id: transition.id,
    route: [transition.fromSnapshotId, ...(transition.via ?? []).map((via) => via.snapshotId), transition.toSnapshotId].join(' → '),
    seconds: transition.durationSeconds,
    ease: transition.ease ?? 'settle',
    path: transition.path ?? 'straight',
  }));
}

export function speechRows(project: Project): SpeechRow[] {
  return project.speech.segments.map((segment) => ({
    id: segment.id,
    text: segment.text,
    seconds: segmentSeconds(segment),
    isEstimated: segment.durationSeconds === undefined,
  }));
}

export function structureCounts(project: Project): StructureCounts {
  const { story } = project;
  const keySnapshots = story.snapshots.filter((snapshot) => (snapshot.kind ?? 'key') === 'key').length;
  return {
    scenes: story.sceneIds.length,
    beats: story.sceneIds.reduce((sum, sceneId) => sum + (story.scenes[sceneId]?.beats.length ?? 0), 0),
    snapshots: story.snapshots.length,
    keySnapshots,
    interimSnapshots: story.snapshots.length - keySnapshots,
    elements: story.elements.length,
    transitions: story.transitions.length,
    segments: project.speech.segments.length,
    customIcons: Object.keys(project.assets?.icons ?? {}).length,
    toneRoles: Object.keys(project.theme?.palette ?? {}).length,
    durationSeconds: storylineOutline(project).durationSeconds,
  };
}
