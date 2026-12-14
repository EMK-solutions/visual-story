import { useId } from 'react';
import { LEGEND, legendLayout, legendModel, mapColors, type Element, type Project } from '@visual-flow/story-core';
import { HATCH_OPACITY, HatchPattern } from './MapHatch';
import { stageInk } from './theme';

/** The colour scale of a map: a cell per step with the limits under the edges, and the colour of regions without data. Drawn at its natural size, scaled to its box. */
export function LegendFace({ project, element }: { project: Project; element: Element }) {
  const hatchId = useId();
  const model = legendModel(project, element.id);
  const { size, cells, labels, noData, heights } = legendLayout(element, project.story.elements);
  const { border } = mapColors(project);
  const ink = stageInk(project);
  const left = cells[0]?.x ?? 0;
  return (
    <svg viewBox={`0 0 ${size.width} ${size.height}`} role="img" aria-label={model.title} style={{ display: 'block', width: '100%', height: '100%', overflow: 'visible' }}>
      {model.title ? (
        <text x={left} y={LEGEND.titleFont} fontSize={LEGEND.titleFont} fontWeight={700} fill={ink.strong}>
          {model.title}
        </text>
      ) : null}
      {model.steps.map(({ step, color }, index) => (
        <rect key={step} data-step={step} {...cells[index]} fill={color} stroke={border} strokeWidth={1.5} />
      ))}
      <g fontSize={LEGEND.font} fontWeight={600} fill={ink.muted}>
        {model.labels.map((label, index) => (
          <text key={index} data-limit={index} x={labels.x[index]} y={labels.y + LEGEND.labelHeight / 2} textAnchor="middle" dominantBaseline="central">
            {label}
          </text>
        ))}
        {model.noData && noData ? (
          <>
            <HatchPattern id={hatchId} color={border} />
            <rect data-step="none" {...noData} fill={model.noData.color} stroke={border} strokeWidth={1.5} />
            <rect {...noData} fill={`url(#${hatchId})`} opacity={HATCH_OPACITY} />
            <text x={noData.x + noData.width + LEGEND.noDataTextGap} y={noData.y + noData.height / 2} dominantBaseline="central">
              {model.noData.label}
            </text>
          </>
        ) : null}
        {model.heights && heights ? (
          <text data-heights="" x={heights.x} y={heights.y} dominantBaseline="central">
            {model.heights}
          </text>
        ) : null}
      </g>
    </svg>
  );
}
