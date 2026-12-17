import { getMap, getRegion } from './maps';
import type { SlotContent } from './types';

export type ContentKind = SlotContent['kind'];

/** Content of one kind. */
export type ContentOf<K extends ContentKind> = Extract<SlotContent, { kind: K }>;

/**
 * What the engine knows about a content kind. One entry per kind, so a new kind
 * is added in one place for sizing, shrinking, strokes, titles and nesting.
 */
export interface KindSpec<K extends ContentKind = ContentKind> {
  /** Resting size at full-frame zoom, in design pixels. */
  baseSize: { width: number; height: number };
  /**
   * Cards lay their HTML out at their box size with fixed type and icon sizes,
   * so a card is never shrunk below its base size. Icons, shapes and text scale freely.
   */
  isCard: boolean;
  /** Drawn as a line between points (connector, path), not as a box. */
  isStroke: boolean;
  /** May be the parent of other elements (`Element.parentId`). */
  canHaveChildren: boolean;
  /** Short name for a still's title. Empty when the kind has none. */
  title: (content: ContentOf<K>) => string;
  /** Icon reference shown by the kind. Empty when it has none. */
  icon: (content: ContentOf<K>) => string;
}

const none = (): string => '';

type Registry = { [K in ContentKind]: KindSpec<K> };

export const KIND_REGISTRY: Registry = {
  icon: {
    baseSize: { width: 200, height: 200 },
    isCard: false,
    isStroke: false,
    canHaveChildren: false,
    title: (content) => content.icon,
    icon: (content) => content.icon,
  },
  shape: {
    baseSize: { width: 200, height: 200 },
    isCard: false,
    isStroke: false,
    canHaveChildren: false,
    title: (content) => content.label ?? '',
    icon: none,
  },
  'icon-label': {
    baseSize: { width: 440, height: 140 },
    isCard: true,
    isStroke: false,
    canHaveChildren: false,
    title: (content) => content.label,
    icon: (content) => content.icon,
  },
  detail: {
    baseSize: { width: 960, height: 460 },
    isCard: true,
    isStroke: false,
    canHaveChildren: false,
    title: (content) => content.title,
    icon: (content) => content.icon,
  },
  text: {
    baseSize: { width: 720, height: 110 },
    isCard: false,
    isStroke: false,
    canHaveChildren: false,
    title: (content) => content.text,
    icon: none,
  },
  copy: {
    baseSize: { width: 520, height: 300 },
    isCard: true,
    isStroke: false,
    canHaveChildren: false,
    title: (content) => content.title,
    icon: none,
  },
  plate: {
    baseSize: { width: 480, height: 320 },
    isCard: true,
    isStroke: false,
    // A panel of a free scene: paper that holds what the model puts on it.
    canHaveChildren: true,
    title: none,
    icon: none,
  },
  chapter: {
    baseSize: { width: 560, height: 320 },
    isCard: true,
    isStroke: false,
    canHaveChildren: false,
    title: (content) => content.title,
    icon: (content) => content.icon,
  },
  connector: {
    baseSize: { width: 0, height: 0 },
    isCard: false,
    isStroke: true,
    canHaveChildren: false,
    title: none,
    icon: none,
  },
  path: {
    baseSize: { width: 0, height: 0 },
    isCard: false,
    isStroke: true,
    canHaveChildren: false,
    title: none,
    icon: none,
  },
  lane: {
    baseSize: { width: 900, height: 200 },
    isCard: true,
    isStroke: false,
    canHaveChildren: false,
    title: (content) => content.title,
    icon: none,
  },
  group: {
    // Used only while a group has no children; otherwise its size comes from them (`compositeLayout`).
    baseSize: { width: 480, height: 240 },
    isCard: true,
    isStroke: false,
    canHaveChildren: true,
    title: none,
    icon: none,
  },
  stat: {
    baseSize: { width: 420, height: 260 },
    isCard: true,
    isStroke: false,
    canHaveChildren: false,
    title: (content) => content.label,
    icon: none,
  },
  list: {
    // Used only while a list has no rows; otherwise its rows set the size (`compositeLayout`).
    baseSize: { width: 560, height: 200 },
    isCard: true,
    isStroke: false,
    canHaveChildren: true,
    title: none,
    icon: none,
  },
  drawing: {
    baseSize: { width: 640, height: 480 },
    isCard: false,
    isStroke: false,
    canHaveChildren: false,
    title: () => 'Drawing',
    icon: none,
  },
  chip: {
    baseSize: { width: 200, height: 56 },
    isCard: true,
    isStroke: false,
    canHaveChildren: false,
    title: (content) => content.text,
    icon: (content) => content.icon ?? '',
  },
  card: {
    // Used only while a card has no parts; otherwise its variant sets the size (`compositeLayout`).
    baseSize: { width: 440, height: 140 },
    isCard: true,
    isStroke: false,
    canHaveChildren: true,
    title: none,
    icon: none,
  },
  map: {
    baseSize: { width: 1920, height: 1080 },
    isCard: false,
    isStroke: false,
    canHaveChildren: true,
    title: (content) => getMap(content.map)?.title ?? '',
    icon: none,
  },
  'map-region': {
    // Its size comes from the map index (`verbs/map-layout.ts`).
    baseSize: { width: 200, height: 200 },
    isCard: false,
    isStroke: false,
    canHaveChildren: true,
    title: (content) => getRegion(content.region)?.name ?? '',
    icon: none,
  },
  marker: {
    // Its size follows the camera, so that it is the same on the frame (`verbs/map-sizes.ts`).
    baseSize: { width: 16, height: 16 },
    isCard: false,
    isStroke: false,
    canHaveChildren: false,
    title: none,
    icon: none,
  },
  legend: {
    baseSize: { width: 420, height: 150 },
    isCard: true,
    isStroke: false,
    canHaveChildren: false,
    title: (content) => content.title ?? '',
    icon: none,
  },
};

export function kindSpec<K extends ContentKind>(kind: K): KindSpec<K> {
  return KIND_REGISTRY[kind];
}

export function isStrokeContent(content: SlotContent): boolean {
  return KIND_REGISTRY[content.kind].isStroke;
}

export function isCardContent(content: SlotContent): boolean {
  return KIND_REGISTRY[content.kind].isCard;
}

export function canHaveChildren(content: SlotContent): boolean {
  return KIND_REGISTRY[content.kind].canHaveChildren;
}

/** Short name for a still's title when it is about one element. */
export function kindTitle(content: SlotContent): string {
  return (KIND_REGISTRY[content.kind] as KindSpec).title(content);
}

/** Icon reference the content shows, or an empty string. */
export function kindIcon(content: SlotContent): string {
  return (KIND_REGISTRY[content.kind] as KindSpec).icon(content);
}

/** Kinds that were renamed: the old name, still read in stored stories and scripts, and the kind it is now. */
export const RENAMED_KINDS: ReadonlyMap<string, ContentKind> = new Map([['region', 'map-region']]);

/**
 * Element content with a renamed kind under its current name, as a new object; anything else
 * as it came. The schema runs it before it checks the kind.
 */
export function withCurrentKind(content: unknown): unknown {
  if (typeof content !== 'object' || content === null || Array.isArray(content)) return content;
  const { kind } = content as { kind?: unknown };
  const current = typeof kind === 'string' ? RENAMED_KINDS.get(kind) : undefined;
  return current === undefined ? content : { ...content, kind: current };
}
