import { stagingBoxes, type Staging, type ViewBox } from '@visual-flow/story-core';
import { frameOfShape, type StoryShape } from '@/lib/story-format';

export interface LayoutPictureProps {
  shape: StoryShape;
  staging: Staging;
  /** Its size: a width or a height, the other follows from the shape. */
  className?: string;
}

const GAP = 90;
const LINE = 44;

/** Something drawn: a heading, two lines and a block. */
function Animation({ x, y, width, height }: ViewBox) {
  const [left, room] = [x + GAP, width - 2 * GAP];
  const block = y + GAP + 4.6 * LINE + GAP * 0.8;
  return (
    <g data-part="animation">
      <rect x={x} y={y} width={width} height={height} className="fill-white" />
      <rect x={left} y={y + GAP} width={room * 0.55} height={LINE * 1.6} rx={16} className="fill-slate-500" />
      <rect x={left} y={y + GAP + 2.4 * LINE} width={room * 0.9} height={LINE * 0.7} rx={14} className="fill-slate-300" />
      <rect x={left} y={y + GAP + 3.9 * LINE} width={room * 0.7} height={LINE * 0.7} rx={14} className="fill-slate-300" />
      <rect x={left} y={block} width={room} height={y + height - GAP - block} rx={28} className="fill-slate-200" />
    </g>
  );
}

/** Head and shoulders at the bottom of the slot. Over the animation it has an edge of its own. */
function Speaker({ slot: { x, y, width, height }, isOver }: { slot: ViewBox; isOver: boolean }) {
  return (
    <g data-part="speaker">
      <rect x={x} y={y} width={width} height={height} rx={isOver ? 48 : 0} strokeWidth={isOver ? 28 : 0} className="fill-slate-700 stroke-white" />
      <svg x={x} y={y} width={width} height={height} viewBox="0 0 100 100" preserveAspectRatio="xMidYMax meet" className="fill-slate-200">
        <circle cx={50} cy={40} r={17} />
        <path d="M18 100V88A24 24 0 0 1 42 64H58A24 24 0 0 1 82 88V100Z" />
      </svg>
    </g>
  );
}

/** A layout as a small picture: where the animation is and where the speaker. The words beside it say the same. */
export function LayoutPicture({ shape, staging, className = 'w-full' }: LayoutPictureProps) {
  const frame = frameOfShape(shape);
  const { viewport, slot } = stagingBoxes(staging, frame);
  return (
    <svg aria-hidden="true" data-layout={staging.kind} viewBox={`0 0 ${frame.designWidth} ${frame.designHeight}`} className={`block shrink-0 rounded border border-slate-300 ${className}`}>
      {viewport === null ? null : <Animation {...viewport} />}
      {slot === null ? null : <Speaker slot={slot} isOver={staging.kind === 'over'} />}
    </svg>
  );
}
