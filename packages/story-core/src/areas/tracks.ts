import { ROLE_FACTS, areaRoleOf } from './roles';
import { AREA_LIMITS, type AreaRole, type AreaTrack } from './types';

/** Track sizes of an area grid along one axis (D1, D5), and the tracks a grid gets by role when it gives none (D6). */

/** An `auto` track whose contents say nothing takes this share of the room. */
export const AUTO_FALLBACK = 0.15;
/** An `auto` track takes at most this share of the room. */
export const AUTO_MOST = 0.5;

const PERCENT = 100;
/** Rounding slack when fixed tracks are compared with the room. */
const ROOM_SLACK = 1e-6;

/** Start (from the container's start) and length of a track, world units. */
export interface TrackSpan {
  start: number;
  size: number;
}

type ParsedTrack = { kind: 'auto' } | { kind: 'fr'; value: number } | { kind: 'percent'; value: number };

const parseTrack = (track: AreaTrack): ParsedTrack => {
  if (track === 'auto') return { kind: 'auto' };
  if (track.endsWith('fr')) return { kind: 'fr', value: Number(track.slice(0, -2)) };
  return { kind: 'percent', value: Number(track.slice(0, -1)) };
};

/** Faults of the tracks as written: a `%` below the least, `%` that add up past 100, a `0fr`. */
function writtenFaults(tracks: readonly AreaTrack[], parsed: readonly ParsedTrack[], where: string): string[] {
  const faults: string[] = [];
  parsed.forEach((track, i) => {
    if (track.kind === 'percent' && track.value < AREA_LIMITS.minPercent) faults.push(`${where}: a "%" track must be at least ${AREA_LIMITS.minPercent}%; "${tracks[i]}" is less.`);
    if (track.kind === 'fr' && track.value <= 0) faults.push(`${where}: a "fr" track must be above 0; "${tracks[i]}" is not.`);
  });
  const percent = parsed.reduce((sum, track) => sum + (track.kind === 'percent' ? track.value : 0), 0);
  if (percent > PERCENT) faults.push(`${where}: the "%" tracks add up to ${percent}%; at most 100%.`);
  return faults;
}

/**
 * World spans of the tracks along one axis. `free = total − gap × (n − 1)`; `%` is a share of `free`;
 * `auto` is `autoSizes[i]` (world units), or `free × AUTO_FALLBACK` when undefined, at most `free × AUTO_MOST`;
 * `fr` shares what is left. Space no track takes stays empty at the end. Gaps longer than `total` are a fault.
 */
export function trackSpans(tracks: readonly AreaTrack[], total: number, gap: number, autoSizes: readonly (number | undefined)[], where: string): { spans: TrackSpan[]; faults: string[] } {
  const parsed = tracks.map(parseTrack);
  const faults = writtenFaults(tracks, parsed, where);
  const gaps = gap * Math.max(0, tracks.length - 1);
  if (total + ROOM_SLACK < gaps) faults.push(`${where}: the gaps between the tracks (${Math.round(gaps)}) are longer than the area (${Math.round(total)}); use a smaller "gap" or "margin".`);
  const free = Math.max(0, total - gaps);
  const fixed = parsed.map((track, i) => {
    if (track.kind === 'percent') return (free * track.value) / PERCENT;
    if (track.kind === 'auto') return Math.min(autoSizes[i] ?? free * AUTO_FALLBACK, free * AUTO_MOST);
    return 0;
  });
  const fixedSum = fixed.reduce((sum, size) => sum + size, 0);
  const isOverRoom = fixedSum > free + ROOM_SLACK;
  if (isOverRoom && faults.length === 0) faults.push(`${where}: the tracks need more room than the area has; use fewer or smaller "%" tracks.`);
  const shares = parsed.reduce((sum, track) => sum + (track.kind === 'fr' ? Math.max(0, track.value) : 0), 0);
  const rest = isOverRoom || shares === 0 ? 0 : free - fixedSum;
  const sizes = parsed.map((track, i) => (track.kind === 'fr' ? (rest * Math.max(0, track.value)) / shares : (fixed[i] ?? 0)));
  let start = 0;
  const spans = sizes.map((size) => {
    const span = { start, size };
    start += size + gap;
    return span;
  });
  return { spans, faults };
}

/**
 * The length a grid needs along one axis so that each track gets what its contents need (`needs[i]`, world units;
 * undefined: nothing). `auto` tracks add their need; `fr` tracks need the largest need per share times all shares;
 * a `%` track needs its need divided by its share of what is left after the gaps. Undefined when no track needs anything.
 */
export function tracksNeed(tracks: readonly AreaTrack[], needs: readonly (number | undefined)[], gap: number): number | undefined {
  if (needs.every((need) => need === undefined)) return undefined;
  const parsed = tracks.map(parseTrack);
  const needOf = (i: number): number => needs[i] ?? 0;
  const autoSum = parsed.reduce((sum, track, i) => sum + (track.kind === 'auto' ? needOf(i) : 0), 0);
  const shares = parsed.reduce((sum, track) => sum + (track.kind === 'fr' ? Math.max(0, track.value) : 0), 0);
  const perShare = Math.max(0, ...parsed.map((track, i) => (track.kind === 'fr' && track.value > 0 ? needOf(i) / track.value : 0)));
  const percent = parsed.reduce((sum, track) => sum + (track.kind === 'percent' ? track.value : 0), 0) / PERCENT;
  const byPercent = Math.max(0, ...parsed.map((track, i) => (track.kind === 'percent' && track.value > 0 ? (needOf(i) * PERCENT) / track.value : 0)));
  const rest = autoSum + perShare * shares;
  const free = Math.max(byPercent, percent < 1 ? rest / (1 - percent) : rest);
  return free + gap * Math.max(0, tracks.length - 1);
}

/** D6: the track of a line whose named cells all have the same default for their role; else `1fr`. */
function defaultTrack(names: readonly string[], roles: Readonly<Record<string, AreaRole>> | undefined, pick: (role: AreaRole) => AreaTrack | undefined): AreaTrack {
  const tracks = names.filter((name) => name !== '.').map((name) => pick(areaRoleOf(name, roles)));
  const first = tracks[0];
  return first !== undefined && tracks.every((track) => track === first) ? first : '1fr';
}

/** The names that fill a whole line of the grid in one direction: every cell of some row (`across`) or of some column. */
function spanning(rows: readonly (readonly string[])[], across: boolean): Set<string> {
  const columnCount = rows[0]?.length ?? 0;
  const lines = across ? rows : Array.from({ length: columnCount }, (_, column) => rows.map((row) => row[column] ?? '.'));
  return new Set(lines.flatMap((line) => (line.length > 0 && line[0] !== '.' && line.every((name) => name === line[0]) ? [line[0] as string] : [])));
}

/**
 * D6: tracks by role for a grid that gives none. A cell whose area spans every column (a header or footer across the
 * whole width) takes no part in its column's default, and one that spans every row none in its row's (FA P5.8a), so
 * `["header header", "aside main"]` gives the aside its 25%.
 */
export function defaultTracks(rows: readonly (readonly string[])[], roles: Readonly<Record<string, AreaRole>> | undefined): { columns: AreaTrack[]; rows: AreaTrack[] } {
  const columnCount = rows[0]?.length ?? 0;
  const wide = spanning(rows, true);
  const tall = spanning(rows, false);
  const columns = Array.from({ length: columnCount }, (_, column) =>
    defaultTrack(rows.map((row) => row[column] ?? '.').filter((name) => !wide.has(name)), roles, (role) => ROLE_FACTS[role].defaultColumn),
  );
  return { columns, rows: rows.map((row) => defaultTrack(row.filter((name) => !tall.has(name)), roles, (role) => ROLE_FACTS[role].defaultRow)) };
}
