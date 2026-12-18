import { fontStack, FONT_CATALOGUE } from '@visual-flow/story-core';
import type { FontId } from '@visual-flow/story-core';
import { SlotFace } from '@/components/SlotFace';
import { caseContent, caseStyle } from './measure-probes';
import type { MeasureCase, WrapCase } from './measure-probes';

/** Every case drawn by the stage's own text component, in a container that sets what the stage's `article` sets. Read by `measureFont`. */
export function MeasureProbes({ font, cases, wraps }: { font: FontId; cases: readonly MeasureCase[]; wraps: readonly WrapCase[] }) {
  const fontFamily = fontStack(FONT_CATALOGUE[font]);
  return (
    <div data-testid="measure-probes">
      {cases.map(({ probe, variant }, index) => (
        <div
          key={index}
          data-case={index}
          style={{ fontFamily, fontSize: caseStyle(probe, variant, font).size, width: 'max-content', display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}
        >
          <SlotFace content={caseContent(probe, variant.kind)} accent="#2563eb" tone="light" {...(variant.look ? { weight: variant.look } : {})} />
        </div>
      ))}
      {wraps.map(({ probe, width }, index) => (
        <div key={index} data-wrap={index} style={{ fontFamily, width, display: 'flex', flexDirection: 'column', alignItems: 'stretch' }}>
          <SlotFace content={caseContent(probe, 'body')} accent="#2563eb" tone="light" />
        </div>
      ))}
    </div>
  );
}
