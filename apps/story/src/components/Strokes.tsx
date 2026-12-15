import {
  connectorRoute,
  pointsToPath,
  polylineLength,
  strokePaint,
  type FrameState,
  type Project,
} from '@visual-flow/story-core';

const INK = '#7dd3fc';
const WIDTH = 10;
/** Length of an arrow head along its line. */
const HEAD_LENGTH = 36;
/** Where the line ends inside the head, from its back: there the head is wider than the line. */
const HEAD_COVER = 14;

/** Above backdrops (lanes, top-level group frames, z below 10000), below every card, so a line can run across a group to a part inside it. */
const STROKE_LAYER = 9999;

export function Strokes({ project, frame }: { project: Project; frame: FrameState }) {
  const storyId = project.story.id;
  const painted = project.story.elements.flatMap((element) => {
    const box = frame.elements.find((item) => item.elementId === element.id);
    if (!box || box.opacity <= 0.001) return [];
    const draw = box.draw ?? 1;
    if (draw <= 0.001) return [];
    const points =
      element.content.kind === 'connector'
        ? connectorRoute(frame.elements, element.content.fromId, element.content.toId, element.content.route)
        : element.content.kind === 'path' && element.content.points.length >= 2
          ? element.content.points
          : null;
    if (!points) return [];
    const arrow = element.content.kind === 'connector' && element.content.arrow === 'end' && draw > 0.98;
    // Under a head the line stops where the head is wide enough to hide its end: no dot shows past the head.
    const drawn = arrow ? trimEnd(points, HEAD_LENGTH - HEAD_COVER) : points;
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
      },
    ];
  });
  if (painted.length === 0) return null;

  return (
    <svg
      data-testid="strokes"
      width={project.frame.designWidth}
      height={project.frame.designHeight}
      style={{ position: 'absolute', inset: 0, overflow: 'visible', pointerEvents: 'none', zIndex: STROKE_LAYER }}
    >
      <defs>
        {painted
          .filter((stroke) => stroke.arrow)
          .map((stroke) => (
            <marker
              key={stroke.id}
              id={`${storyId}-arrow-${stroke.id}`}
              markerWidth={HEAD_LENGTH}
              markerHeight={HEAD_LENGTH}
              refX={HEAD_COVER}
              refY={HEAD_LENGTH / 2}
              orient="auto"
              markerUnits="userSpaceOnUse"
            >
              <path d={`M0 0 L${HEAD_LENGTH} ${HEAD_LENGTH / 2} L0 ${HEAD_LENGTH} Z`} fill={INK} />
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
                strokeWidth={WIDTH}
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
          stroke={INK}
          strokeWidth={WIDTH}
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
