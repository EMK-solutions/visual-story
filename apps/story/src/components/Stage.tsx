'use client';

import { useEffect, useRef, useState } from 'react';
import {
  blendSnapshots,
  blendedMenuOpacity,
  choiceForTrigger,
  menuOpacity,
  nestingDepths,
  placeElement,
  restInShapeOf,
  resolveWorldStates,
  iconShapeOf,
  textAlignOf,
  textFont,
  cameraView,
  stateAt,
  type Element,
  type ElementState,
  type Project,
  type StoryMenu,
  type TextAlign,
  type TransitionEase,
} from '@visual-flow/story-core';
import { CustomIconsProvider } from './IconGlyph';
import { SlotFace } from './SlotFace';
import { Strokes } from './Strokes';
import { elementColor, isLightColor, toneColor } from './theme';

interface StageProps {
  project: Project;
  timeSeconds: number;
  /** Show typed texts whole: a still at rest (a storyboard frame, a paused stop), not the playhead. */
  wholeText?: boolean;
  menu?: StoryMenu;
  menuChoiceId?: string;
  /** When set with `menuBlend`, panel opacity eases from this choice to `menuChoiceId`. */
  menuBlendFromChoiceId?: string;
  /** 0 is the previous choice, 1 is `menuChoiceId`. */
  menuBlend?: number;
  menuEase?: TransitionEase;
  /** When set, draw this move instead of the playhead. Progress 0 is `fromSnapshotId`. */
  pose?: {
    fromSnapshotId: string;
    toSnapshotId: string;
    progress: number;
    motion?: 'direct' | 'return';
  };
  onSelect?: (elementId: string) => void;
}

export function Stage({
  project,
  timeSeconds,
  menu,
  menuChoiceId,
  menuBlendFromChoiceId,
  menuBlend,
  menuEase,
  pose,
  onSelect,
  wholeText = false,
}: StageProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.4);
  const frame = pose
    ? blendSnapshots(project, pose.fromSnapshotId, pose.toSnapshotId, pose.progress, pose.motion)
    : stateAt(project, timeSeconds);
  const resting = restingBoxes(project);
  const depths = nestingDepths(project.story.elements);
  const view = cameraView(frame.camera, project.frame);

  useEffect(() => {
    const element = frameRef.current;
    if (!element) return;
    const measure = () => {
      const width = element.clientWidth;
      if (width > 0) setScale(width / project.frame.designWidth);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [project.frame.designWidth]);

  return (
    <CustomIconsProvider icons={project.assets?.icons}>
    <div ref={frameRef} className="stage-frame" data-testid="stage" data-menu-choice={menu && menuChoiceId ? menuChoiceId : undefined}>
      <div className="stage-canvas" style={{ transform: `scale(${scale})` }}>
        <div data-testid="camera" style={{ position: 'absolute', inset: 0, transform: view.transform, transformOrigin: '0 0' }}>
        <Strokes project={project} frame={frame} />
        {project.story.elements.map((element, index) => {
          const box = frame.elements.find((item) => item.elementId === element.id);
          const rest = resting[element.id];
          if (!box || !rest) return null;
          const kind = element.content.kind;
          if (kind === 'connector' || kind === 'path') return null;
          const bare = kind === 'icon' || kind === 'text' || kind === 'copy' || isSurfaceless(element);
          const color = elementColor(project, element, index);
          const shape = shapeLook(element, color);
          const lane = kind === 'lane';
          const group = kind === 'group';
          const chip = kind === 'chip';
          const parent = element.parentId ? project.story.elements.find((item) => item.id === element.parentId) : undefined;
          // A card that is a row of a list sits flat on the list's paper.
          const listRow = parent?.content.kind === 'list';
          const textStyle = element.content.kind === 'text' ? element.content.style : undefined;
          const textAlign = textStyle ? textAlignOf(project.story.elements, element) : undefined;
          const choice = menu ? choiceForTrigger(menu, element.id) : undefined;
          const rearrange = menu?.presentation === 'rearrange';
          const inRail = !rearrange || (box.width <= 280 && box.height <= 320);
          const canSelect = !!choice && box.opacity > 0.35 && inRail;
          const authored = box.visible ? box.opacity : 0;
          const opacity = pose
            ? authored
            : panelOpacity(menu, menuChoiceId, menuBlendFromChoiceId, menuBlend, menuEase, element.id, authored);
          const isLabel = kind === 'text' && textStyle !== 'body';
          // A box that gets room for its items changes shape: its frame is laid out anew, its title only scaled.
          const placed = placeElement({ ...box, opacity }, isLabel ? restInShapeOf(box, rest) : rest, group ? 'reflow' : element.fit);
          const lines = element.content.kind === 'text' ? element.content.lines : undefined;
          const ink = element.content.kind === 'text' && textStyle !== 'body' ? labelColor(project, frame.elements, element) : undefined;
          return (
            <article
              key={element.id}
              data-element-id={element.id}
              role={canSelect ? 'button' : undefined}
              tabIndex={canSelect ? 0 : undefined}
              aria-label={canSelect ? `Show ${choice?.label ?? 'item'}` : undefined}
              onClick={canSelect ? () => onSelect?.(element.id) : undefined}
              onKeyDown={
                canSelect
                  ? (event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        onSelect?.(element.id);
                      }
                    }
                  : undefined
              }
              style={{
                position: 'absolute',
                left: placed.left,
                top: placed.top,
                width: placed.width,
                height: placed.height,
                opacity,
                transform: placed.transform,
                transformOrigin: 'center center',
                zIndex: (depths[element.id] ?? 0) * NEST_LAYER + stack(kind, box.width) + Math.round((box.selection ?? 0) * 80000),
                background: shape
                  ? shape.background
                  : lane
                    ? 'rgba(148, 163, 184, 0.16)'
                    : group
                      ? `color-mix(in srgb, ${color} 14%, transparent)`
                      : chip
                        ? color
                        : bare
                          ? 'transparent'
                          : listRow
                            ? '#eef2f7'
                            : '#f8fafc',
                border: group ? `3px solid color-mix(in srgb, ${color} 55%, transparent)` : undefined,
                boxSizing: group ? 'border-box' : undefined,
                borderRadius: shape ? shape.radius : bare ? 0 : chip ? 999 : group ? 36 : listRow ? 20 : 28,
                boxShadow: shape
                  ? shape.shadow
                  : lane || bare || group || chip || listRow
                    ? 'none'
                    : cardShadow(kind === 'plate' ? (box.selection ?? 0) : 0),
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
                alignItems:
                  kind === 'detail' || kind === 'copy' || kind === 'chapter' || kind === 'lane' || textStyle === 'body'
                    ? 'stretch'
                    : textStyle === 'title'
                      ? FLEX_ALIGN[textAlign ?? 'left']
                      : 'center',
                justifyContent: kind === 'lane' || textStyle === 'body' ? 'flex-start' : 'center',
                gap: 28,
                cursor: canSelect ? 'pointer' : 'default',
                pointerEvents: canSelect ? 'auto' : 'none',
                fontSize:
                  isLabel
                    ? textFont(element.fit === 'reflow' ? box.height : rest.height, lines)
                    : kind === 'shape'
                      ? Math.min(rest.height * 0.36, 56)
                      : undefined,
              }}
            >
              <SlotFace
                content={element.content}
                accent={color}
                tone={
                  shape || chip
                    ? isLightColor(color)
                      ? 'light'
                      : 'dark'
                    : kind === 'text' && element.content.kind === 'text' && (element.content.tone !== 'dark' || !onPaper(project, frame.elements, element))
                      ? 'light'
                      : 'dark'
                }
                layout={rest.width > rest.height * 1.6 ? 'row' : 'stack'}
                {...(box.value != null ? { value: box.value } : {})}
                {...(box.letters != null && !wholeText ? { letters: box.letters } : {})}
                {...(textAlign ? { align: textAlign } : {})}
                {...(ink ? { ink } : {})}
                {...(kind === 'icon' ? { iconShape: iconShapeOf(project.story.elements, element) } : {})}
                {...(listRow && parent ? { marker: listMarker(project, parent, element) } : {})}
              />
            </article>
          );
        })}
        </div>
      </div>
    </div>
    </CustomIconsProvider>
  );
}

function panelOpacity(
  menu: StoryMenu | undefined,
  choiceId: string | undefined,
  fromChoiceId: string | undefined,
  blend: number | undefined,
  ease: TransitionEase | undefined,
  elementId: string,
  authored: number,
): number {
  if (!menu || !choiceId) return authored;
  if (fromChoiceId && blend !== undefined && ease && blend < 1) {
    return blendedMenuOpacity(menu, fromChoiceId, choiceId, elementId, authored, blend, ease);
  }
  return menuOpacity(menu, choiceId, elementId, authored);
}

/**
 * Dark text is written for a light card. Once its card has faded (the text left
 * it, or the card is leaving), the text sits on the dark stage and turns light.
 */
/** A card drawn without its fill: only its parts show. */
function isSurfaceless(element: Element): boolean {
  return element.content.kind === 'card' && element.content.surface === 'none';
}

function onPaper(project: Project, boxes: readonly { elementId: string; opacity: number }[], element: Element): boolean {
  if (element.parentId == null) return true;
  const parent = project.story.elements.find((item) => item.id === element.parentId);
  if (!parent || parent.content.kind === 'group') return true;
  if (isSurfaceless(parent)) return false;
  const box = boxes.find((item) => item.elementId === parent.id);
  return (box?.opacity ?? 0) >= 0.5;
}

/** Tones that mean something. The others are backgrounds and plain ink. */
const TELLING_TONES: ReadonlySet<string> = new Set(['primary', 'accent', 'positive', 'warning', 'negative']);
/** A palette colour for fills is this much lighter as text, to read well on the dark stage. */
const TONED_TEXT = 70;

/** The colour of words that carry a tone: their own, or that of the card they are the only part left of. Words on a card keep its ink. */
function labelColor(project: Project, boxes: readonly { elementId: string; opacity: number }[], element: Element): string | undefined {
  const parent = element.parentId ? project.story.elements.find((item) => item.id === element.parentId) : undefined;
  if (parent && parent.content.kind !== 'group' && onPaper(project, boxes, element)) return undefined;
  const tone = element.tone ?? (parent?.content.kind === 'card' ? parent.tone : undefined);
  return tone && TELLING_TONES.has(tone) ? `color-mix(in srgb, ${toneColor(project, tone)} ${TONED_TEXT}%, white)` : undefined;
}

/** The marker before a text row of a list: a bullet, its number, or none. Card rows carry their own icon. */
function listMarker(project: Project, list: Element, row: Element): string | undefined {
  if (list.content.kind !== 'list' || row.content.kind !== 'text') return undefined;
  const marker = list.content.marker ?? 'bullet';
  if (marker === 'none' || row.id === list.content.titleId) return undefined;
  if (marker === 'bullet') return '•';
  const titleId = list.content.titleId;
  const rows = project.story.elements.filter((item) => item.parentId === list.id && item.id !== titleId);
  return `${rows.indexOf(row) + 1}.`;
}

const FLEX_ALIGN: Record<TextAlign, 'flex-start' | 'center' | 'flex-end'> = { left: 'flex-start', center: 'center', right: 'flex-end' };

/** z-index step per nesting level, above any kind rank and the selection lift, so a child sits on its parent. */
const NEST_LAYER = 200000;

function cardShadow(selection: number): string {
  const lift = '0 18px 50px rgba(0, 0, 0, 0.28)';
  if (selection <= 0.001) return lift;
  return `0 0 0 3px rgba(125, 211, 252, ${selection}), ${lift}`;
}

function stack(kind: string, width: number): number {
  const rank =
    kind === 'lane' || kind === 'group'
      ? 0
      : kind === 'shape'
        ? 1
      : kind === 'icon' || kind === 'text'
        ? 4
        : kind === 'icon-label'
          ? 3
          : kind === 'copy' || kind === 'chapter' || kind === 'detail'
            ? 2
            : 1;
  // A wide plate or shape is the backdrop. A smaller one, such as a card or a bar, sits on top of it.
  const within = kind === 'plate' || kind === 'shape' ? Math.round(2000 - Math.min(width, 1999)) : Math.round(width);
  return rank * 10000 + within;
}

const SHAPE_RADIUS = { rect: 10, rounded: 28, circle: '50%', pill: 9999, line: 9999 } as const;

/** Fill, corners and shadow for a `shape` element. Null for every other kind. */
function shapeLook(element: Element, color: string): { background: string; radius: number | string; shadow: string } | null {
  if (element.content.kind !== 'shape') return null;
  const { shape } = element.content;
  const shadow =
    shape === 'circle'
      ? `0 0 48px ${color}99, 0 0 12px ${color}`
      : shape === 'line' || shape === 'pill'
        ? 'none'
        : '0 18px 50px rgba(0, 0, 0, 0.28)';
  return { background: color, radius: SHAPE_RADIUS[shape], shadow };
}

/** World boxes per snapshot; a nested child's stored state is relative to its parent. */
const worldCache = new WeakMap<object, Record<string, ElementState>>();

function worldStatesOf(project: Project, snapshot: Project['story']['snapshots'][number]): Record<string, ElementState> {
  const cached = worldCache.get(snapshot);
  if (cached) return cached;
  const world = resolveWorldStates(project.story.elements, snapshot.states);
  worldCache.set(snapshot, world);
  return world;
}

function restingBoxes(project: Project): Record<string, ElementState> {
  const result: Record<string, ElementState> = {};
  for (const element of project.story.elements) {
    let sized: ElementState | undefined;
    for (const snapshot of project.story.snapshots) {
      const state = worldStatesOf(project, snapshot)[element.id];
      if (!state || state.width <= 0 || state.height <= 0) continue;
      if (!sized) sized = state;
      if (state.opacity > 0.001) {
        result[element.id] = state;
        break;
      }
    }
    if (!result[element.id] && sized) result[element.id] = sized;
  }
  return result;
}
