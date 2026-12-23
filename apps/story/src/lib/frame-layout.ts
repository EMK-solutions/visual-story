import { DEMO_FRAME, PANEL_TYPES, PANEL_TYPE_NAMES, type Camera } from '@visual-flow/story-core';
import type { FrameOrigin } from './frame-origins';

/**
 * How the elements of one key frame were placed, for the player's inspector: the frame's own
 * layout (groups placed by `arrange`, elements placed by their own boxes, by band) and the
 * layouts inside panels. Read from what the model wrote, not from the compiled boxes.
 */
export interface FrameLayout {
  /** Who placed the frame: a built-in layout of the catalogue, the model (with or without `arrange`), or spec v3's areas (with the template's name). */
  placedBy: 'built-in layout' | 'arrange' | 'own boxes' | 'arrange and own boxes' | `frame areas (${string})` | `frame areas (${string}) and own boxes`;
  /** The frame's main layout, one line per part. */
  main: string[];
  /** Layouts inside panels, one line per panel, nested ones after their parent. */
  panels: string[];
}

type Json = Record<string, unknown>;

const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const idsOf = (value: unknown): string[] => list(value).flatMap((each) => (typeof each === 'string' ? [each] : idsOf(each)));
const num = (value: unknown, fallback: number): number => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);

/** The share of the frame's height at the top that counts as its title band, and at the bottom as its footer. */
const TITLE_BAND = 0.2;
const FOOTER_BAND = 0.82;

type View = Pick<Camera, 'y' | 'height'>;
const WHOLE_FRAME: View = { y: 0, height: DEMO_FRAME.designHeight };

/** `view`: what the camera of the frame shows (`viewOf`), for a frame that is written without a camera. */
export function frameLayout(origin: FrameOrigin | undefined, view: View = WHOLE_FRAME): FrameLayout | null {
  if (!origin || origin.mode === 'unknown') return null;
  if (origin.mode === 'layouts') {
    return { placedBy: 'built-in layout', main: [`Layout "${origin.layout}" of the catalogue: code placed every element and chose every move.`], panels: [] };
  }
  const source = isRecord(origin.source) ? origin.source : {};
  const snapshot = isRecord(source.snapshot) ? source.snapshot : {};
  const elements = list(source.elements).filter(isRecord);
  const arranges = list(snapshot.arrange).filter(isRecord);
  const arranged = new Set(arranges.flatMap((group) => idsOf(group.ids)));
  const main = arranges.map(arrangeLine);
  const own = ownBoxes(snapshot, arranged, view);
  main.push(...own.lines, ...typesLine(snapshot));
  const freely = arranges.length > 0 ? (own.count > 0 ? 'arrange and own boxes' : 'arrange') : 'own boxes';
  // Spec v3: the areas place what they hold; own boxes are the elements outside them.
  const inAreas = `frame areas (${origin.areas ?? ''})` as const;
  const placedBy: FrameLayout['placedBy'] = origin.areas === undefined ? freely : own.count > 0 ? `${inAreas} and own boxes` : inAreas;
  const cellOf = new Map(arranges.flatMap((group) => idsOf(group.ids).map((id) => [id, String(group.layout ?? 'row')] as const)));
  const panels = elements.flatMap((element) => panelLines(element, cellOf.has(String(element.id)) ? `in a cell of the ${cellOf.get(String(element.id))}` : 'placed by its own box', 0));
  return { placedBy, main, panels };
}

/** The panels a picture draws as another type from it on (`types`, TM P8.8): `types: audience bar, team tile`. */
function typesLine(snapshot: Json): string[] {
  const types = isRecord(snapshot.types) ? Object.entries(snapshot.types) : [];
  return types.length === 0 ? [] : [`types: ${types.map(([id, type]) => `${id} ${String(type)}`).join(', ')}`];
}

function arrangeLine(group: Json): string {
  const ids = idsOf(group.ids);
  const layout = String(group.layout ?? 'row');
  const columns = typeof group.columns === 'number' ? ` of ${group.columns} columns` : '';
  const area = isRecord(group.area) ? ` in ${Math.round(num(group.area.width, 0))} × ${Math.round(num(group.area.height, 0))} at (${Math.round(num(group.area.x, 0))}, ${Math.round(num(group.area.y, 0))})` : '';
  return `arrange: ${layout}${columns} of ${ids.length} (${ids.join(', ')})${area}`;
}

/** Elements the model placed by their own boxes in this frame, by band of the frame (title, body, footer). */
function ownBoxes(snapshot: Json, arranged: ReadonlySet<string>, view: View): { lines: string[]; count: number } {
  const camera = isRecord(snapshot.camera) ? snapshot.camera : {};
  const [top, height] = [num(camera.y, view.y), num(camera.height, view.height)];
  const bands = new Map<string, string[]>([['title band', []], ['body', []], ['footer', []]]);
  const states = isRecord(snapshot.states) ? snapshot.states : {};
  let count = 0;
  for (const [id, state] of Object.entries(states)) {
    if (arranged.has(id) || !isRecord(state) || num(state.opacity, 1) <= 0 || typeof state.y !== 'number' || typeof state.height !== 'number') continue;
    const middle = (state.y + state.height / 2 - top) / height;
    const band = middle < TITLE_BAND ? 'title band' : middle > FOOTER_BAND ? 'footer' : 'body';
    bands.get(band)?.push(id);
    count += 1;
  }
  const lines = [...bands].filter(([, ids]) => ids.length > 0).map(([band, ids]) => `own boxes, ${band}: ${ids.join(', ')}`);
  return { lines, count };
}

/** A panel's written `sizing` (TM P8.10): `sizing width hug, height fill, match teams`; a share is written `width 0.6`. */
function sizingPart(sizing: unknown): string | null {
  if (!isRecord(sizing)) return null;
  const parts = (['width', 'height', 'match'] as const).flatMap((key) => (sizing[key] === undefined ? [] : [`${key} ${String(sizing[key])}`]));
  return parts.length === 0 ? null : `sizing ${parts.join(', ')}`;
}

/** The paper a panel of this type has when it writes none (TM P8.fix, N11): its type's, else that of a `generic` panel. */
const defaultPaper = (type: unknown): string => PANEL_TYPES[PANEL_TYPE_NAMES.find((name) => name === type) ?? 'generic'].paper;

/** One line for a panel and one for each panel inside it. */
function panelLines(element: Json, where: string, depth: number): string[] {
  const content = isRecord(element.content) ? element.content : {};
  if (content.kind !== 'panel') return [];
  const children = list(content.children).filter(isRecord);
  const inner = list(content.arrange).filter(isRecord);
  const innerIds = new Set(inner.flatMap((group) => idsOf(group.ids)));
  const byBox = children.filter((child) => !innerIds.has(String(child.id))).length;
  const parts = [
    `${String(content.paper ?? defaultPaper(content.type))} paper ${Math.round(num(content.width, 0))} × ${Math.round(num(content.height, 0))}`,
    typeof content.type === 'string' ? `type ${content.type}` : null,
    typeof content.preset === 'string' ? `preset ${content.preset}` : null,
    sizingPart(content.sizing),
    inner.length > 0 ? inner.map((group) => `arrange ${String(group.layout ?? 'row')} of ${idsOf(group.ids).length}`).join(', ') : null,
    byBox > 0 ? `${byBox} by own boxes` : null,
  ].filter((part): part is string => part !== null);
  const line = `${'  '.repeat(depth)}panel ${String(element.id)} (${where}): ${parts.join('; ')}`;
  const cellOf = new Map(inner.flatMap((group) => idsOf(group.ids).map((id) => [id, String(group.layout ?? 'row')] as const)));
  return [line, ...children.flatMap((child) => panelLines(child, cellOf.has(String(child.id)) ? `in a cell of the ${cellOf.get(String(child.id))}` : 'by its own box', depth + 1))];
}
