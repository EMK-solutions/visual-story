import { mixColors, stageBackground, type Frame, type Project, type SpeakerView, type ViewBox } from '@visual-flow/story-core';
import { boxStyle } from './stage-view';
import { isPortrait } from './stage-shape';
import { stageInk } from './theme';

/** How far the backdrop and the person go from the colour of the stage to its ink. */
const BACKDROP_INK = 0.12;
const PERSON_INK = 0.6;

/** The corners of a speaker who stands clear of all edges, and the distance from an edge at which they have it, in px of the output. */
const CORNER_RADIUS = 28;
const CLEAR_OF_EDGE = 48;

interface Figure {
  width: number;
  height: number;
  head: { cx: number; cy: number; rx: number; ry: number };
  neck: { x: number; y: number; width: number; height: number };
  shoulders: string;
}

/** A person as a camera of the output's shape would see them. Head and shoulders are in the middle, which every slot shows. */
const LANDSCAPE: Figure = {
  width: 1920,
  height: 1080,
  head: { cx: 960, cy: 400, rx: 130, ry: 160 },
  neck: { x: 910, y: 500, width: 100, height: 180 },
  shoulders: 'M600 1080V860A220 220 0 0 1 820 640H1100A220 220 0 0 1 1320 860V1080Z',
};
const PORTRAIT: Figure = {
  width: 1080,
  height: 1920,
  head: { cx: 540, cy: 820, rx: 150, ry: 185 },
  neck: { x: 480, y: 940, width: 120, height: 200 },
  shoulders: 'M140 1920V1350A260 260 0 0 1 400 1090H680A260 260 0 0 1 940 1350V1920Z',
};

/** Square at an edge of the output or past it, round when clear of all: even in between, so a move has no jump. */
export function slotRadius({ x, y, width, height }: ViewBox, { designWidth, designHeight }: Frame): number {
  const distance = Math.min(x, y, designWidth - x - width, designHeight - y - height);
  return CORNER_RADIUS * Math.min(1, Math.max(0, distance / CLEAR_OF_EDGE));
}

/** Stands in for the video of the speaker. It fills its slot as footage would: cropped, never stretched. */
export function SpeakerPlaceholder({ speaker: { slot, opacity }, project }: { speaker: SpeakerView; project: Project }) {
  const { width, height, head, neck, shoulders } = isPortrait(project.frame) ? PORTRAIT : LANDSCAPE;
  const stage = stageBackground(project);
  const ink = stageInk(project).strong;
  return (
    <div
      role="img"
      aria-label="Speaker"
      data-testid="speaker"
      className="stage-speaker"
      style={{ position: 'absolute', ...boxStyle(slot), opacity, overflow: 'hidden', borderRadius: slotRadius(slot, project.frame), background: mixColors(stage, ink, BACKDROP_INK) }}
    >
      <svg aria-hidden="true" width="100%" height="100%" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMid slice" fill={mixColors(stage, ink, PERSON_INK)} style={{ display: 'block' }}>
        <ellipse {...head} />
        <rect {...neck} />
        <path d={shoulders} />
      </svg>
    </div>
  );
}
