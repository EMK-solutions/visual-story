/** Diagonal lines over a region without data, in map units, and over its cell in the legend. */
const HATCH = { gap: 12, width: 4 };
/** How strong the lines are over the "no data" colour. */
export const HATCH_OPACITY = 0.45;

/** The fill `url(#id)`: lines that set "no data" apart from every colour step, also in greyscale. */
export function HatchPattern({ id, color }: { id: string; color: string }) {
  return (
    <pattern id={id} width={HATCH.gap} height={HATCH.gap} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <rect width={HATCH.width} height={HATCH.gap} fill={color} />
    </pattern>
  );
}
