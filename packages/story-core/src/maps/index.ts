/**
 * The maps a story can show: names, boxes and label anchors per region, without outlines.
 * The outlines live in `packages/story-maps`, whose build writes both. To add a map, build it
 * there, then add an explicit import below (no file-system access, as for the data sets).
 */
import { z } from 'zod';
import type { MapIndex, MapRegion } from './types';
import cantons from './generated/ch/cantons.index.json';
import europe from './generated/europe.index.json';
import laender from './generated/de/laender.index.json';
import westernEurope from './generated/western-europe.index.json';
import world from './generated/world.index.json';

const pairSchema = z.tuple([z.number(), z.number()]);
const boxSchema = z.object({ x: z.number(), y: z.number(), width: z.number().positive(), height: z.number().positive() });

export const mapIndexSchema: z.ZodType<MapIndex> = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+(\/[a-z0-9-]+)*$/, 'id must be kebab-case, with "/" between levels'),
    title: z.string().min(1),
    source: z.string().min(1),
    attribution: z.string().min(1).optional(),
    hash: z.string().regex(/^[0-9a-f]{16}$/, 'hash must be 16 hex digits'),
    fineHash: z.string().regex(/^[0-9a-f]{16}$/, 'fineHash must be 16 hex digits').optional(),
    width: z.number().positive(),
    height: z.number().positive(),
    projection: z.object({
      type: z.enum(['lambert-azimuthal-equal-area', 'equal-earth']),
      centre: pairSchema,
      scale: z.number().positive(),
      translate: pairSchema,
    }),
    place: z.object({ map: z.string().min(1), region: z.string().min(1), box: boxSchema, isExact: z.boolean() }).optional(),
    regions: z
      .array(
        z.object({
          code: z.string().regex(/^[A-Za-z0-9-]+$/, 'code must be letters, digits or "-"'),
          name: z.string().min(1),
          box: boxSchema,
          anchor: z.object({ x: z.number(), y: z.number() }),
          labelRoom: z.number().nonnegative(),
          close: z.object({ zoom: z.number().min(1), y: z.number(), room: z.number().nonnegative(), smallRoom: z.number().nonnegative() }).optional(),
          land: z.array(pairSchema).min(1).optional(),
          labelSide: z.literal('below').optional(),
          shownCode: z.string().min(1).optional(),
        }),
      )
      .min(1),
  })
  .refine(({ regions }) => new Set(regions.map(({ code }) => code)).size === regions.length, { message: 'duplicate region code', path: ['regions'] });

/** The generated files; each new map is one `import` line and one entry here. */
const RAW_MAPS: readonly unknown[] = [world, westernEurope, europe, cantons, laender];

const MAPS: ReadonlyMap<string, MapIndex> = new Map(
  RAW_MAPS.map((raw) => {
    const index = mapIndexSchema.parse(raw);
    return [index.id, index];
  }),
);

export const MAP_IDS: readonly string[] = [...MAPS.keys()];

export function getMap(id: string): MapIndex | undefined {
  return MAPS.get(id);
}

/** `<map id>/<code>`, split at the last slash, because a map id can have levels (`ch/cantons`). */
export function splitRegionRef(ref: string): { mapId: string; code: string } | undefined {
  const slash = ref.lastIndexOf('/');
  if (slash <= 0 || slash === ref.length - 1) return undefined;
  return { mapId: ref.slice(0, slash), code: ref.slice(slash + 1) };
}

export function getRegion(ref: string): MapRegion | undefined {
  const parts = splitRegionRef(ref);
  return parts && getMap(parts.mapId)?.regions.find(({ code }) => code === parts.code);
}
