import { compactIds, compactSize, type CompactHistory } from '../areas/compact';
import { placedOutside } from '../areas/picture';
import { pinTarget, type PinCorner } from '../areas/pin';
import type { AreaRole } from '../areas/types';
import { expandPanels, type Panels } from '../free/panel';
import { expandTemplates } from '../free/templates';
import type { Project } from '../types';
import type { BaseFrame } from './scene-run-elements';

/**
 * What a kept key frame has from the key frames before it although no area holds it: the types its panels are drawn as
 * (`types` hold from a picture on, over the whole story), its corner pins, and the compact look of panels that moved
 * into an aside or were pinned. Worked out from the base, by the engine's own rules, and written into the frame.
 * Pure; the inputs are never changed.
 */

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const recordOf = (value: unknown): Json => (isRecord(value) ? value : {});
const recordsOf = (value: unknown): Json[] => (Array.isArray(value) ? value.filter(isRecord) : []);
const stringsOf = (value: unknown): string[] => (Array.isArray(value) ? value.filter((one): one is string => typeof one === 'string') : []);

/** The panels of an answer, those of templates and inside other panels too. */
export const panelsOf = (answer: Json): Panels => expandPanels(expandTemplates(recordsOf(answer.elements), answer.templates).elements);

/** The base as the rules below read it. */
export interface CarriedBase {
  /** In story order. */
  frames: readonly BaseFrame[];
  project: Project;
  panels: Panels;
}

/**
 * A frame with the type of every panel that some `types` of the base names, as it is drawn there: a frame before may go or
 * come later now. `shown`: what the kept frames show. The same object when there is none.
 */
export function withCarriedTypes(written: Json, { frames, panels }: CarriedBase, index: number, shown: ReadonlySet<string>): Json {
  const typesOf = (some: readonly BaseFrame[]): Json => Object.assign({}, ...some.map((frame) => recordOf(frame.written.types))) as Json;
  const named = Object.keys(typesOf(frames)).filter((id) => shown.has(id) && panels.types.has(id));
  if (named.length === 0) return written;
  const inEffect = typesOf(frames.slice(0, index + 1));
  return { ...written, types: { ...recordOf(written.types), ...Object.fromEntries(named.map((id) => [id, inEffect[id] ?? panels.types.get(id)])) } };
}

/** How one frame of the base places its pinned and compact elements. */
interface Placed {
  /** The corner pins in effect, those of the frames before first. */
  corners: Readonly<Record<string, PinCorner>>;
  /** The panels in their compact look. */
  compact: ReadonlySet<string>;
  leafOf: ReadonlyMap<string, string>;
  roles: ReadonlyMap<string, AreaRole>;
  history: CompactHistory;
  /** Its own pin: the ids, and the area or corner they go to. */
  own: { ids: readonly string[]; to?: string };
}

/** One frame with areas, after the one before it in the chain (`areas/picture.ts`, `areas/compact.ts`). */
function placedFrame({ written, still }: BaseFrame, before: Placed | undefined, { project, panels }: CarriedBase): Placed {
  const leaves = (still.areas ?? []).filter((area) => area.ids !== undefined);
  const roles = new Map(leaves.map(({ name, role }) => [name, role]));
  const leafOf = new Map(leaves.flatMap(({ name, ids }) => (ids ?? []).map((id) => [id, name] as const)));
  const pin = recordOf(written.pin);
  const ids = stringsOf(pin.ids);
  const target = ids.length === 0 ? { faults: [] } : pinTarget({ leaves }, { ids, ...(typeof pin.to === 'string' ? { to: pin.to } : {}) }, '');
  const outside = placedOutside(written, '');
  const carried = Object.entries(before?.corners ?? {}).filter(([id]) => !leafOf.has(id) && !outside.has(id) && !ids.includes(id));
  const { corner } = target;
  const corners = Object.fromEntries([...carried, ...(corner === undefined ? [] : ids.map((id) => [id, corner] as const))]);
  const pinned = new Set([...(target.leaf === undefined ? [] : ids), ...Object.keys(corners)]);
  const roleOf = (leaf: string): AreaRole => roles.get(leaf) ?? 'section';
  const canBeCompact = (id: string): boolean => {
    const panel = project.story.elements.find((element) => element.id === id);
    return panel !== undefined && compactSize(panel, project.story.elements) !== null;
  };
  const compact = new Set([...compactIds(leafOf, roleOf, before?.history, pinned, panels.sizes)].filter(canBeCompact));
  const history = new Map([...(before?.history ?? []), ...[...leafOf].map(([id, leaf]) => [id, { role: roleOf(leaf), isCompact: compact.has(id) }] as const)]);
  return { corners, compact, leafOf, roles, history, own: { ids, to: target.leaf ?? corner } };
}

/** The frame at `index`, placed; a picture without areas breaks the chain and places nothing here. */
function placedAt(base: CarriedBase, index: number): Placed | undefined {
  return base.frames.slice(0, index + 1).reduce<Placed | undefined>((before, frame) => (isRecord(frame.written.areas) ? placedFrame(frame, before, base) : undefined), undefined);
}

const PIN_ROLES: ReadonlySet<AreaRole | undefined> = new Set<AreaRole | undefined>(['aside', 'footer']);

/** Whether a pin may add to an area of the frame: its entry lists ids, or its own walkthrough fills it. */
function takesPin(written: Json, area: string): boolean {
  const entry = recordOf(written.contents)[area];
  if (entry === undefined) return isRecord(written.walkthrough);
  return isRecord(entry) && Array.isArray(entry.ids) && !('diagram' in entry) && entry.arrange !== 'slots';
}

/**
 * A frame with a pin for what it holds from pins and moves before it: corner pins, and panels compact in an aside or a
 * footer. A picture has one pin, so it is written only when one is enough, with the frame's own; the rest is found by
 * `sceneRunDrift`. `written`: the frame with its areas written in (`withTakenOver`). `since`: the last frame up to this
 * one that comes after another frame now. What the frames from there on place is known from them; a later frame needs a
 * pin only for a panel that came from a frame before `since`.
 */
export function withCarriedPin(written: Json, base: CarriedBase, index: number, since: number): Json {
  const at = placedAt(base, index);
  if (at === undefined) return written;
  const { own } = at;
  const known = new Set(base.frames.slice(since, index).flatMap(({ still }) => (still.areas ?? []).flatMap((area) => area.ids ?? [])));
  const isCarried = (id: string): boolean => !own.ids.includes(id) && !known.has(id);
  const wanted: Array<[string, string]> = [
    ...Object.entries(at.corners).filter(([id]) => index === since && isCarried(id)),
    ...[...at.compact].filter(isCarried).flatMap((id): Array<[string, string]> => (at.leafOf.has(id) ? [[id, at.leafOf.get(id) ?? '']] : [])),
  ];
  const targets = [...new Set([...wanted.map(([, to]) => to), ...(own.to === undefined ? [] : [own.to])])];
  const [to] = targets;
  if (wanted.length === 0 || targets.length !== 1) return written;
  if (at.roles.has(to) && !(PIN_ROLES.has(at.roles.get(to)) && takesPin(written, to))) return written;
  return { ...written, pin: { ids: [...wanted.map(([id]) => id), ...own.ids], to } };
}
