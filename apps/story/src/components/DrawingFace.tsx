import { createElement, useId, type ReactNode } from 'react';
import {
  DEFAULT_BACKGROUND,
  drawingReveal,
  drawingToneColour,
  gradientLink,
  scopedGradientId,
  toneOfColour,
  type DrawingAttrs,
  type DrawingContent,
  type DrawingNode,
  type ToneRole,
} from '@visual-flow/story-core';

/**
 * A picture the model drew itself (ADR-007). Every node is made with `createElement` from
 * the checked tree, never from markup. Colours `tone:<role>` take the theme's colour, and
 * gradient ids get the element's id and an id of this picture in front, so two drawings never share one,
 * not even the same drawing shown twice on a page in two themes.
 * `stage` is the colour of the stage, what `tone:stage` is; `tone:light` and `tone:dark` are the theme's near-white and near-black.
 * `draw` (0 to 1) brings the top-level parts in one after another: lines draw, fills fade in.
 */
export function DrawingFace({ elementId, content, palette, stage = DEFAULT_BACKGROUND, draw = 1 }: { elementId: string; content: DrawingContent; palette?: Partial<Record<ToneRole, string>>; stage?: string; draw?: number }) {
  const pictureId = `${elementId}-${useId()}`;
  const colour = (value: string | undefined): string | undefined => {
    if (value === undefined) return undefined;
    const tone = toneOfColour(value);
    if (tone) return drawingToneColour(tone, palette, stage);
    const link = gradientLink(value);
    return link ? `url(#${scopedGradientId(pictureId, link)})` : value;
  };
  const reveal = drawingReveal(content.parts.length, draw);
  return (
    <svg data-testid="drawing" viewBox={`0 0 ${content.width} ${content.height}`} width="100%" height="100%" preserveAspectRatio="xMidYMid meet" style={{ display: 'block', overflow: 'visible' }}>
      {content.gradients?.length ? (
        <defs>
          {content.gradients.map((gradient) => {
            const stops = gradient.stops.map((stop, index) => <stop key={index} offset={stop.offset} stopColor={colour(stop.color)} stopOpacity={stop.opacity ?? 1} />);
            const id = scopedGradientId(pictureId, gradient.id);
            return gradient.kind === 'radial' ? (
              <radialGradient key={gradient.id} id={id}>
                {stops}
              </radialGradient>
            ) : (
              <linearGradient key={gradient.id} id={id} x1={gradient.x1 ?? 0} y1={gradient.y1 ?? 0} x2={gradient.x2 ?? 0} y2={gradient.y2 ?? 1}>
                {stops}
              </linearGradient>
            );
          })}
        </defs>
      ) : null}
      {content.parts.map((part, index) => {
        const shown = reveal[index] ?? 1;
        if (shown <= 0) return null;
        return (
          <g key={index} opacity={isLine(part) ? 1 : shown}>
            {drawNode(part, `${index}`, colour, isLine(part) && shown < 1 ? shown : undefined)}
          </g>
        );
      })}
    </svg>
  );
}

/** A part with a stroke and no fill draws itself as a line does. */
function isLine(part: DrawingNode): boolean {
  return part.tag !== 'g' && part.tag !== 'text' && part.attrs?.fill === 'none' && part.attrs.stroke !== undefined && part.attrs.strokeDasharray === undefined;
}

function drawNode(part: DrawingNode, key: string, colour: (value: string | undefined) => string | undefined, drawn?: number): ReactNode {
  const props: Record<string, unknown> = { key, ...attributes(part.attrs, colour) };
  if (drawn !== undefined) {
    props.pathLength = 1;
    props.strokeDasharray = '1 1';
    props.strokeDashoffset = 1 - drawn;
  }
  if (part.tag === 'text') return createElement('text', props, part.text ?? '');
  if (part.tag === 'g') return createElement('g', props, (part.children ?? []).map((child, index) => drawNode(child, `${key}.${index}`, colour)));
  return createElement(part.tag, props);
}

/** The checked attributes, with colours resolved. Only names of `DrawingAttrs` can reach here. */
function attributes(attrs: DrawingAttrs | undefined, colour: (value: string | undefined) => string | undefined): Record<string, unknown> {
  if (!attrs) return {};
  const out: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(attrs)) {
    if (value === undefined) continue;
    out[name] = name === 'fill' || name === 'stroke' ? colour(value as string) : value;
  }
  return out;
}
