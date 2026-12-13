/** Width of the ring on the frame, at every zoom. */
const RING = 2;

/** A place on a map: a dot that fills its box. Its ring, inside the dot, parts it from the country and from a dot that touches it. */
export function MarkerFace({ color, ring, size }: { color: string; ring: string; /** Width of the dot on the frame, in frame pixels. */ size: number }) {
  if (size <= 0) return null;
  return (
    <svg viewBox={`0 0 ${size} ${size}`} aria-hidden style={{ display: 'block', width: '100%', height: '100%' }}>
      <circle cx={size / 2} cy={size / 2} r={Math.max(0, (size - RING) / 2)} fill={color} stroke={ring} strokeWidth={RING} />
    </svg>
  );
}
