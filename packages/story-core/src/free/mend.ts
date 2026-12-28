/**
 * Small mistakes of form in a model's answer, put right by code instead of by a paid correction (ADR-026): a grid
 * track, a colour of a drawing, an attribute written as in a style sheet, the old name of an icon, a stop of a move, a box without its opacity.
 * Only what has one meaning is changed; everything else stays for the checks. Pure: the answer given is not changed.
 */

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);

export interface MendOptions {
  /** The name the player knows for an icon: `lucide:funnel` for `lucide:filter`; the same name when there is no other. */
  iconName?: (icon: string) => string;
}

const TRACK = /^(?:auto|\d+(?:\.\d+)?(?:fr|%))$/;
/** A plain number up to this is a share (`2` is `2fr`); a larger one may be a size, which only the writer knows. */
const MOST_SHARE = 12;
const CONTENT_TRACKS = ['min-content', 'max-content', 'fit-content', 'content', 'min', 'max'];

function mendedTrack(track: unknown): unknown {
  if (typeof track === 'number') return track > 0 && track <= MOST_SHARE ? `${track}fr` : track;
  if (typeof track !== 'string') return track;
  const text = track.trim().toLowerCase().replace(/^minmax\(\s*(?:0|auto|0px)\s*,\s*([^)]+)\)$/, '$1');
  const tight = text.replace(/\s+/g, '').replace(/^\./, '0.');
  if (TRACK.test(tight)) return tight;
  if (CONTENT_TRACKS.includes(tight)) return 'auto';
  const share = Number(tight);
  return tight !== '' && share > 0 && share <= MOST_SHARE ? `${share}fr` : track;
}

/** A list of tracks; one string of several (`"auto 1fr"`) is the list. */
function mendedTracks(tracks: unknown): unknown {
  if (typeof tracks === 'string') return tracks.trim().split(/\s+(?![^(]*\))/).map(mendedTrack);
  return Array.isArray(tracks) ? tracks.map(mendedTrack) : tracks;
}

const mendedGrid = (grid: Json): Json => ({
  ...grid,
  ...('columns' in grid ? { columns: mendedTracks(grid.columns) } : {}),
  ...('rows' in grid ? { rows: mendedTracks(grid.rows) } : {}),
});

function mendedAreas(areas: unknown): unknown {
  if (!isRecord(areas)) return areas;
  const { split } = areas;
  const inner = isRecord(split) ? { split: Object.fromEntries(Object.entries(split).map(([name, grid]) => [name, isRecord(grid) ? mendedGrid(grid) : grid])) } : {};
  return { ...mendedGrid(areas), ...inner };
}

const TONES = ['primary', 'accent', 'neutral', 'ink', 'surface', 'positive', 'warning', 'negative', 'light', 'dark', 'stage'];
const NAMED_COLOURS: Readonly<Record<string, string>> = { white: '#ffffff', black: '#000000', transparent: 'none', 'tone:white': 'tone:light', 'tone:black': 'tone:dark' };
const RGB = /^rgba?\(\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*(?:[,/]\s*(\d*\.?\d+)\s*)?\)$/;

const hexOf = (part: number): string => Math.min(255, Math.max(0, Math.round(part))).toString(16).padStart(2, '0');

function mendedColour(colour: unknown): unknown {
  if (typeof colour !== 'string') return colour;
  const text = colour.trim();
  const lower = text.toLowerCase();
  if (TONES.includes(lower)) return `tone:${lower}`;
  if (NAMED_COLOURS[lower] !== undefined) return NAMED_COLOURS[lower];
  if (/^(?:[0-9a-f]{6}|[0-9a-f]{8})$/.test(lower)) return `#${lower}`;
  const [, red, green, blue, alpha] = RGB.exec(lower) ?? [];
  if (red === undefined || green === undefined || blue === undefined) return text;
  const hex = `#${[red, green, blue].map((part) => hexOf(Number(part))).join('')}`;
  return alpha === undefined || Number(alpha) >= 1 ? hex : `${hex}${hexOf(Number(alpha) * 255)}`;
}

const camel = (name: string): string => name.replace(/-([a-z])/g, (_match, char: string) => char.toUpperCase());
const COLOUR_ATTRIBUTES = ['fill', 'stroke'];

function mendedNode(node: unknown): unknown {
  if (!isRecord(node)) return node;
  const attrs = isRecord(node.attrs)
    ? { attrs: Object.fromEntries(Object.entries(node.attrs).map(([name, value]) => [camel(name), COLOUR_ATTRIBUTES.includes(name) ? mendedColour(value) : value])) }
    : {};
  return { ...node, ...attrs, ...(Array.isArray(node.children) ? { children: node.children.map(mendedNode) } : {}) };
}

function mendedGradient(gradient: unknown): unknown {
  if (!isRecord(gradient) || !Array.isArray(gradient.stops)) return gradient;
  return { ...gradient, stops: gradient.stops.map((stop: unknown) => (isRecord(stop) && 'color' in stop ? { ...stop, color: mendedColour(stop.color) } : stop)) };
}

/** The content of an element, a panel's parts included. */
function mendedContent(content: unknown, options: MendOptions): unknown {
  if (!isRecord(content)) return content;
  const icon = typeof content.icon === 'string' && options.iconName !== undefined ? { icon: options.iconName(content.icon) } : {};
  const drawing =
    content.kind === 'drawing'
      ? {
          ...(Array.isArray(content.parts) ? { parts: content.parts.map(mendedNode) } : {}),
          ...(Array.isArray(content.gradients) ? { gradients: content.gradients.map(mendedGradient) } : {}),
        }
      : {};
  const children = Array.isArray(content.children) ? { children: content.children.map((child: unknown) => mendedElement(child, options)) } : {};
  return { ...content, ...icon, ...drawing, ...children };
}

/** An element, a template or a part of a panel. */
function mendedElement(element: unknown, options: MendOptions): unknown {
  if (!isRecord(element)) return element;
  const { with: words } = element;
  const icon = isRecord(words) && typeof words.icon === 'string' && options.iconName !== undefined ? { with: { ...words, icon: options.iconName(words.icon) } } : {};
  return { ...element, ...icon, ...('content' in element ? { content: mendedContent(element.content, options) } : {}) };
}

/** The seconds of a leg into a stop of a move that is written as a name only. */
const STOP_SECONDS = 0.6;

/** A move whose stops are names (`["half-way"]`) has them as stops. */
function mendedMove(move: unknown): unknown {
  if (!isRecord(move) || !Array.isArray(move.via)) return move;
  return { ...move, via: move.via.map((stop: unknown) => (typeof stop === 'string' ? { snapshotId: stop, durationSeconds: STOP_SECONDS } : stop)) };
}

const BOX = ['x', 'y', 'width', 'height'];
/** A whole box in a free picture is seen unless it says otherwise. */
const withOpacity = (state: unknown): unknown => (isRecord(state) && !('opacity' in state) && BOX.every((field) => typeof state[field] === 'number') ? { ...state, opacity: 1 } : state);

/** A picture: the tracks of its areas, or the boxes of a free one. */
function mendedSnapshot(snapshot: unknown): unknown {
  if (!isRecord(snapshot)) return snapshot;
  if ('areas' in snapshot || 'contents' in snapshot) return { ...snapshot, ...('areas' in snapshot ? { areas: mendedAreas(snapshot.areas) } : {}) };
  if (!isRecord(snapshot.states)) return snapshot;
  return { ...snapshot, states: Object.fromEntries(Object.entries(snapshot.states).map(([id, state]) => [id, withOpacity(state)])) };
}

const mendedList = (answer: Json, field: string, mended: (entry: unknown) => unknown): Json => (Array.isArray(answer[field]) ? { [field]: answer[field].map(mended) } : {});

/** The answer with its small mistakes of form put right; anything that is no object comes back as it is. */
export function mendAnswer(answer: unknown, options: MendOptions = {}): unknown {
  if (!isRecord(answer)) return answer;
  const { templates } = answer;
  return {
    ...answer,
    ...mendedList(answer, 'elements', (element) => mendedElement(element, options)),
    ...mendedList(answer, 'snapshots', mendedSnapshot),
    ...mendedList(answer, 'transitions', mendedMove),
    ...(isRecord(templates) ? { templates: Object.fromEntries(Object.entries(templates).map(([name, template]) => [name, mendedElement(template, options)])) } : {}),
  };
}
