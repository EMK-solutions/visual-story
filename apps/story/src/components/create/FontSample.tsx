import { FONT_CATALOGUE, fontStack, type FontId } from '@visual-flow/story-core';

/** The chosen font in the sizes a story uses. No italic: the stage has no italic font files. */
export function FontSample({ font }: { font: FontId }) {
  return (
    <div aria-hidden="true" data-testid="font-sample" style={{ fontFamily: fontStack(FONT_CATALOGUE[font]) }} className="flex flex-col gap-1.5 text-slate-900">
      <span className="text-[34px] leading-[1.1] font-bold">Large heading</span>
      <span className="text-[19px]">Text and numbers, 0123456789</span>
      <span className="text-sm">Small text for labels and captions</span>
      <span className="text-[17px] font-bold">Bold text</span>
    </div>
  );
}
