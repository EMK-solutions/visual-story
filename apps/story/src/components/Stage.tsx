'use client';

import { useEffect, useRef, useState } from 'react';
import {
  choiceForTrigger,
  cssTransform,
  menuOpacity,
  stateAt,
  transformFromRestingBox,
  type ElementState,
  type Project,
  type StoryMenu,
} from '@visual-flow/story-core';
import { SlotFace } from './SlotFace';

const PALETTE = ['#2563eb', '#059669', '#d97706', '#7c3aed', '#0f766e', '#be123c'];

interface StageProps {
  project: Project;
  timeSeconds: number;
  menu?: StoryMenu;
  menuChoiceId?: string;
  onSelect?: (elementId: string) => void;
}

export function Stage({ project, timeSeconds, menu, menuChoiceId, onSelect }: StageProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.4);
  const frame = stateAt(project, timeSeconds);
  const resting = restingBoxes(project);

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
        {project.story.elements.map((element, index) => {
          const box = frame.elements.find((item) => item.elementId === element.id);
          const rest = resting[element.id];
          if (!box || !rest) return null;
          const delta = transformFromRestingBox(box, rest);
          const kind = element.content.kind;
          const bare = kind === 'icon' || kind === 'text' || kind === 'copy';
          const choice = menu ? choiceForTrigger(menu, element.id) : undefined;
          const canSelect = !!choice && box.opacity > 0.35;
          const authored = box.visible ? delta.opacity : 0;
          const opacity = menu && menuChoiceId ? menuOpacity(menu, menuChoiceId, element.id, authored) : authored;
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
                left: rest.x,
                top: rest.y,
                width: rest.width,
                height: rest.height,
                opacity,
                transform: cssTransform(delta),
                transformOrigin: 'center center',
                zIndex: stack(kind, box.width),
                background: bare ? 'transparent' : '#f8fafc',
                borderRadius: bare ? 0 : 28,
                boxShadow: bare ? 'none' : '0 18px 50px rgba(0, 0, 0, 0.28)',
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
                alignItems: kind === 'detail' || kind === 'copy' || kind === 'chapter' ? 'stretch' : 'center',
                justifyContent: 'center',
                gap: 28,
                cursor: canSelect ? 'pointer' : 'default',
                pointerEvents: canSelect ? 'auto' : 'none',
              }}
            >
              <SlotFace
                content={element.content}
                accent={accentFor(element.id, index)}
                tone={kind === 'text' ? 'light' : 'dark'}
                layout={rest.width > rest.height * 1.6 ? 'row' : 'stack'}
              />
            </article>
          );
        })}
      </div>
    </div>
  );
}

function stack(kind: string, width: number): number {
  const rank =
    kind === 'icon' || kind === 'text'
      ? 4
      : kind === 'icon-label'
        ? 3
        : kind === 'copy' || kind === 'chapter' || kind === 'detail'
          ? 2
          : 1;
  return rank * 10000 + Math.round(width);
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
