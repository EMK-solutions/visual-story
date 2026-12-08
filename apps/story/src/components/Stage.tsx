'use client';

import { useEffect, useRef, useState } from 'react';
import {
  blendSnapshots,
  blendedMenuOpacity,
  choiceForTrigger,
  menuOpacity,
  placeElement,
  cameraView,
  stateAt,
  type ElementState,
  type Project,
  type StoryMenu,
  type TransitionEase,
} from '@visual-flow/story-core';
import { SlotFace } from './SlotFace';
import { Strokes } from './Strokes';

const PALETTE = ['#2563eb', '#059669', '#d97706', '#7c3aed', '#0f766e', '#be123c'];

interface StageProps {
  project: Project;
  timeSeconds: number;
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
}: StageProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.4);
  const frame = pose
    ? blendSnapshots(project, pose.fromSnapshotId, pose.toSnapshotId, pose.progress, pose.motion)
    : stateAt(project, timeSeconds);
  const resting = restingBoxes(project);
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
          const bare = kind === 'icon' || kind === 'text' || kind === 'copy';
          const lane = kind === 'lane';
          const choice = menu ? choiceForTrigger(menu, element.id) : undefined;
          const rearrange = menu?.presentation === 'rearrange';
          const inRail = !rearrange || (box.width <= 280 && box.height <= 320);
          const canSelect = !!choice && box.opacity > 0.35 && inRail;
          const authored = box.visible ? box.opacity : 0;
          const opacity = pose
            ? authored
            : panelOpacity(menu, menuChoiceId, menuBlendFromChoiceId, menuBlend, menuEase, element.id, authored);
          const placed = placeElement({ ...box, opacity }, rest, element.fit);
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
                zIndex: stack(kind, box.width) + Math.round((box.selection ?? 0) * 80000),
                background: lane ? 'rgba(148, 163, 184, 0.16)' : bare ? 'transparent' : '#f8fafc',
                borderRadius: bare ? 0 : 28,
                boxShadow: lane || bare ? 'none' : cardShadow(kind === 'plate' ? (box.selection ?? 0) : 0),
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
                alignItems: kind === 'detail' || kind === 'copy' || kind === 'chapter' || kind === 'lane' ? 'stretch' : 'center',
                justifyContent: kind === 'lane' ? 'flex-start' : 'center',
                gap: 28,
                cursor: canSelect ? 'pointer' : 'default',
                pointerEvents: canSelect ? 'auto' : 'none',
                fontSize: kind === 'text' ? (element.fit === 'reflow' ? box.height : rest.height) * 0.52 : undefined,
              }}
            >
              <SlotFace
                content={element.content}
                accent={accentFor(element.id, index)}
                tone={kind === 'text' && element.content.kind === 'text' && element.content.tone !== 'dark' ? 'light' : 'dark'}
                layout={rest.width > rest.height * 1.6 ? 'row' : 'stack'}
              />
            </article>
          );
        })}
        </div>
      </div>
    </div>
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

function cardShadow(selection: number): string {
  const lift = '0 18px 50px rgba(0, 0, 0, 0.28)';
  if (selection <= 0.001) return lift;
  return `0 0 0 3px rgba(125, 211, 252, ${selection}), ${lift}`;
}

function stack(kind: string, width: number): number {
  const rank =
    kind === 'lane'
      ? 0
      : kind === 'icon' || kind === 'text'
        ? 4
        : kind === 'icon-label'
          ? 3
          : kind === 'copy' || kind === 'chapter' || kind === 'detail'
            ? 2
            : 1;
  // A wide plate is the backdrop. A smaller plate, such as a card, sits on top of it.
  const within = kind === 'plate' ? Math.round(2000 - Math.min(width, 1999)) : Math.round(width);
  return rank * 10000 + within;
}

function accentFor(id: string, index: number): string {
  const match = /(?:chapter|topic)-(\d+)/.exec(id);
  const paletteIndex = match ? Number(match[1]) - 1 : index;
  return PALETTE[paletteIndex % PALETTE.length] ?? '#334155';
}

function restingBoxes(project: Project): Record<string, ElementState> {
  const result: Record<string, ElementState> = {};
  for (const element of project.story.elements) {
    let sized: ElementState | undefined;
    for (const snapshot of project.story.snapshots) {
      const state = snapshot.states[element.id];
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
