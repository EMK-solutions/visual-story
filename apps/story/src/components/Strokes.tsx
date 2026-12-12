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
    const length = polylineLength(points);
    const paint = strokePaint(length, draw, box.flowPhase);
    return [
      {
        id: element.id,
        d: pointsToPath(points),
        length,
        paint,
        opacity: box.opacity,
        arrow: element.content.kind === 'connector' && element.content.arrow === 'end' && draw > 0.98,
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
              markerWidth="36"
              markerHeight="36"
              refX="30"
              refY="18"
              orient="auto"
              markerUnits="userSpaceOnUse"
            >
              <path d="M0 0 L36 18 L0 36 Z" fill={INK} />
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
          strokeLinecap="round"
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
