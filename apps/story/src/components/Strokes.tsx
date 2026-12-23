import {
  connectorRoute,
  pointsToPath,
  polylineLength,
  strokePaint,
  type Frame,
  type FrameState,
  type Project,
} from '@visual-flow/story-core';
import { toneColor } from './theme';

const INK = '#7dd3fc';
const WIDTH = 10;
/** Length of an arrow head along its line. */
const HEAD_LENGTH = 36;
/** Where the line ends inside the head, from its back: there the head is wider than the line. */
const HEAD_COVER = 14;

/** Above backdrops (lanes, top-level group frames, z below 10000), below every card, so a line can run across a group to a part inside it. */
const STROKE_LAYER = 9999;

/** `frame`: what the camera fills. */
export function Strokes({ project, state, frame }: { project: Project; state: FrameState; frame: Frame }) {
  const storyId = project.story.id;
  const painted = project.story.elements.flatMap((element) => {
    const box = state.elements.find((item) => item.elementId === element.id);
    if (!box || box.opacity <= 0.001) return [];
    const draw = box.draw ?? 1;
    if (draw <= 0.001) return [];
    const points =
      element.content.kind === 'connector'
        ? connectorRoute(state.elements, element.content.fromId, element.content.toId, element.content.route)
        : element.content.kind === 'path' && element.content.points.length >= 2
          ? element.content.points
          : null;
    if (!points) return [];
    const arrow = element.content.kind === 'connector' && element.content.arrow === 'end' && draw > 0.98;
    const width = element.look?.lineWidth ?? WIDTH;
    // The head grows with a wider line.
    const head = Math.max(1, width / WIDTH);
    // Under a head the line stops where the head is wide enough to hide its end: no dot shows past the head.
    const drawn = arrow ? trimEnd(points, (HEAD_LENGTH - HEAD_COVER) * head) : points;
    const length = polylineLength(drawn);
    const paint = strokePaint(length, draw, box.flowPhase);
    return [
      {
        id: element.id,
        d: pointsToPath(drawn),
        length,
        paint,
        opacity: box.opacity,
        arrow,
        width,
        head,
        ink: element.tone ? toneColor(project, element.tone) : INK,
      },
    ];
  });
  if (painted.length === 0) return null;

  return (
    <svg
      data-testid="strokes"
      width={frame.designWidth}
      height={frame.designHeight}
      style={{ position: 'absolute', inset: 0, overflow: 'visible', pointerEvents: 'none', zIndex: STROKE_LAYER }}
    >
      <defs>
        {painted
          .filter((stroke) => stroke.arrow)
          .map((stroke) => (
            <marker
              key={stroke.id}
              id={`${storyId}-arrow-${stroke.id}`}
              markerWidth={HEAD_LENGTH * stroke.head}
              markerHeight={HEAD_LENGTH * stroke.head}
              refX={HEAD_COVER * stroke.head}
              refY={(HEAD_LENGTH * stroke.head) / 2}
              orient="auto"
              markerUnits="userSpaceOnUse"
            >
              <path d={`M0 0 L${HEAD_LENGTH * stroke.head} ${(HEAD_LENGTH * stroke.head) / 2} L0 ${HEAD_LENGTH * stroke.head} Z`} fill={stroke.ink} />
            </marker>
          ))}
        {painted
          .filter((stroke) => stroke.paint.clipLength != null)
          .map((stroke) => (
            <mask key={stroke.id} id={`${storyId}-clip-${stroke.id}`}>
              <path
                d={stroke.d}
                fill="none"
                stroke="white"
                strokeWidth={stroke.width}
                strokeLinecap="butt"
                strokeDasharray={`${stroke.paint.clipLength} ${stroke.length}`}
              />
            </mask>
          ))}
      </defs>
      {painted.map((stroke) => (
        <path
          key={stroke.id}
          data-stroke-id={stroke.id}
          d={stroke.d}
          fill="none"
          stroke={stroke.ink}
          strokeWidth={stroke.width}
          strokeLinecap={stroke.arrow ? 'butt' : 'round'}
          strokeLinejoin="round"
          strokeDasharray={stroke.paint.dasharray}
          strokeDashoffset={stroke.paint.dashoffset}
          opacity={stroke.opacity}
          mask={stroke.paint.clipLength != null ? `url(#${storyId}-clip-${stroke.id})` : undefined}
          markerEnd={stroke.arrow ? `url(#${storyId}-arrow-${stroke.id})` : undefined}
        />
      ))}
    </svg>
  );
}


/** The line without its last `by` units, so a head drawn at the new end has its tip at the old one. */
export function trimEnd(points: ReadonlyArray<{ x: number; y: number }>, by: number): Array<{ x: number; y: number }> {
  const last = points[points.length - 1];
  const before = points[points.length - 2];
  const length = Math.hypot(last.x - before.x, last.y - before.y);
  if (length <= by) return [...points];
  const share = (length - by) / length;
  return [...points.slice(0, -1), { x: before.x + (last.x - before.x) * share, y: before.y + (last.y - before.y) * share }];
}
