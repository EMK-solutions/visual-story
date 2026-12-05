'use client';

import { useEffect, useRef, useState } from 'react';
import {
  cssTransform,
  stateAt,
  transformFromRestingBox,
  OVERVIEW_SNAPSHOT_ID,
  type ElementState,
  type Project,
} from '@visual-flow/story-core';
import { CardIcon } from './icons';

const ACCENTS: Record<string, string> = {
  'card-1': '#2563eb',
  'card-2': '#059669',
  'card-3': '#d97706',
  'card-4': '#7c3aed',
};

interface StageProps {
  project: Project;
  timeSeconds: number;
}

export function Stage({ project, timeSeconds }: StageProps) {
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
    <div ref={frameRef} className="stage-frame" data-testid="stage">
      <div className="stage-canvas" style={{ transform: `scale(${scale})` }}>
        {project.story.elements.map((element) => {
          const box = frame.elements.find((item) => item.elementId === element.id);
          const rest = resting[element.id];
          if (!box || !rest) return null;
          const delta = transformFromRestingBox(box, rest);
          return (
            <article
              key={element.id}
              data-element-id={element.id}
              style={{
                position: 'absolute',
                left: rest.x,
                top: rest.y,
                width: rest.width,
                height: rest.height,
                opacity: box.visible ? delta.opacity : 0,
                transform: cssTransform(delta),
                transformOrigin: 'center center',
                zIndex: Math.round(box.width),
                background: '#f8fafc',
                borderRadius: 28,
                boxShadow: '0 18px 50px rgba(0, 0, 0, 0.28)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 28,
              }}
            >
              <span
                style={{
                  width: 120,
                  height: 120,
                  borderRadius: 999,
                  background: ACCENTS[element.id] ?? '#334155',
                  display: 'grid',
                  placeItems: 'center',
                }}
              >
                <CardIcon name={element.icon} />
              </span>
              <span style={{ fontSize: 48, fontWeight: 650, color: '#0f172a' }}>{element.label}</span>
            </article>
          );
        })}
      </div>
    </div>
  );
}

function restingBoxes(project: Project): Record<string, ElementState> {
  const overview = project.story.snapshots.find((snapshot) => snapshot.id === OVERVIEW_SNAPSHOT_ID);
  return overview?.states ?? {};
}
