import { z } from 'zod';
import { TILT } from '../maps/tilt';
import { CORNERS } from './map-layout';
import { ease, id, ids, interim, line, seconds, why } from './script-fields';

/**
 * Schemas of the steps for maps. Strict, so a misspelled field is an issue. Maps are not for
 * an authoring model yet, so it does not get these steps.
 */

/** Degrees a map is tipped back. */
export const tiltAngle = z.number().min(0).max(TILT.most);

export const highlightStep = z.strictObject({
  verb: z.literal('highlight'),
  why,
  interim,
  on: ids,
  others: z.enum(['keep', 'dim']).optional(),
  label: z.enum(['none', 'name', 'figure']).optional(),
  raise: z.enum(['even', 'none']).optional(),
  legend: id.optional(),
  legendAt: z.enum(CORNERS).optional(),
  values: z.record(z.string(), z.number()).optional(),
  replace: z.record(id, id).optional(),
  line,
  title: z.string().optional(),
  seconds: seconds.optional(),
  ease: ease.optional(),
});

export const markStep = z.strictObject({
  verb: z.literal('mark'),
  why,
  interim,
  markers: ids,
  label: z.enum(['none', 'name', 'figure']).optional(),
  together: z.literal(true).optional(),
  line,
  title: z.string().optional(),
  seconds: seconds.optional(),
  ease: ease.optional(),
});

export const openStep = z.strictObject({
  verb: z.literal('open'),
  why,
  interim,
  region: id,
  into: id,
  line,
  title: z.string().optional(),
  seconds: seconds.optional(),
});

export const tiltStep = z.strictObject({
  verb: z.literal('tilt'),
  why,
  interim,
  map: id,
  to: tiltAngle.optional(),
  line,
  title: z.string().optional(),
  seconds: seconds.optional(),
});

export const swapStep = z.strictObject({
  verb: z.literal('swap'),
  why,
  interim,
  out: id,
  in: id,
  values: z.record(z.string(), z.number()).optional(),
  line,
  title: z.string().optional(),
  seconds: seconds.optional(),
});
