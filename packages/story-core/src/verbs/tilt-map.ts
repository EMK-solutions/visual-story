import { getMap, splitRegionRef } from '../maps';
import { TILT } from '../maps/tilt';
import type { Camera, ElementState } from '../types';
import { commitStill, isVisible, requireElement, requireStill, type StoryDraft } from './builder';
import { stillTitle } from './common';
import { smallMap, type MapLook } from './map-look';
import { isSamePlace, mapsShown } from './map-return';

/**
 * A map tips back, as if it lay on a table in front of the viewer, or is laid flat again.
 * Nothing else changes: not the camera, not a box and no colour. Maps that lie on one another
 * tip together. It adds no picture for `back`: `"to": 0` is the way back.
 */
export interface TiltStep {
  map: string;
  /** 0 to 55 degrees. Omitted: 45. 0 lays it flat. */
  to?: number;
  line: string;
  title?: string;
  /** Omitted: 1.6. */
  seconds?: number;
}

const SECONDS = 1.6;
const VISIBLE = 0.01;

export function tiltMap(draft: StoryDraft, step: TiltStep): StoryDraft {
  const still = requireStill(draft, 'tilt');
  const { content } = requireElement(draft, step.map);
  if (content.kind !== 'map') throw new Error(`"tilt": "${step.map}" is a ${content.kind}, not a map`);
  assertOnItsOwn(draft, step.map, 'tilt');
  if (!isVisible(still, step.map)) throw new Error(`"tilt": the map "${step.map}" is not on screen`);
  const to = step.to ?? TILT.usual;
  if ((still.states[step.map]?.tilt ?? 0) === to) throw new Error(`"tilt": the map "${step.map}" ${to === 0 ? 'lies flat' : `is tipped back by ${to} degrees`} already`);
  return commitStill(draft, {
    title: stillTitle(draft, [step.map], draft.title, step.title),
    line: step.line,
    states: still.states,
    camera: still.camera,
    looks: tiltLooks(draft, { tilt: to, maps: mapsShown(draft.elements, still.states), camera: still.camera }, 'tilt'),
    isLeaning: false,
    move: { seconds: step.seconds ?? SECONDS, ease: 'glide', path: 'straight' },
  });
}

export function assertOnItsOwn(draft: StoryDraft, mapId: string, verb: string): void {
  const { parentId } = requireElement(draft, mapId);
  if (parentId !== undefined) throw new Error(`"${verb}": the map "${mapId}" is part of "${parentId}"; only a map on its own can be tipped back`);
}

interface Tilting {
  maps: readonly string[];
  /** The view after the step. */
  camera: Camera;
  /** Maps that the step makes larger in their half of the view. */
  grown?: Readonly<Record<string, ElementState>>;
}

/** The new tilt for all `maps` of the picture, as it has one. Refuses what `tiltProblem` finds. */
export function tiltLooks(draft: StoryDraft, { tilt, ...tilting }: Tilting & { tilt: number }, verb: string): Record<string, MapLook> {
  const problem = tilt === 0 ? undefined : tiltProblem(draft, tilting);
  if (problem !== undefined) throw new Error(`"${verb}": ${problem}`);
  return Object.fromEntries(tilting.maps.map((id) => [id, { tilt }]));
}

/** Why these maps can't be tipped back: one does not fill the view and would look like a card that falls over, or a country stands at its place off the map. */
export function tiltProblem(draft: StoryDraft, { maps, camera, grown = {} }: Tilting): string | undefined {
  const states = { ...requireStill(draft, 'tilt').states, ...grown };
  const small = smallMap(draft.elements, states, maps, camera);
  if (small !== undefined) return `a map is tipped back only when it fills the view or its half of it, and "${small}" does not; show it as large as the view first, or leave it flat`;
  const standing = standingAtHome(draft, states, maps);
  return standing === undefined ? undefined : `"${standing}" was taken off its map where it lies, as "explain" does, and would stand up on the tilted map; bring it back first ("recompose" into its map), or leave the map flat`;
}

/** A region that has left its map but shows in its place there. */
function standingAtHome({ elements }: StoryDraft, states: Readonly<Record<string, ElementState>>, maps: readonly string[]): string | undefined {
  return elements.find(({ id, parentId, content }) => {
    const [own, whole] = [states[id], states[parentId ?? '']];
    const at = content.kind === 'map-region' ? splitRegionRef(content.region) : undefined;
    const index = at && getMap(at.mapId);
    const box = index?.regions.find(({ code }) => code === at?.code)?.box;
    if (!own || own.opacity <= VISIBLE || !whole || !maps.includes(parentId ?? '') || !index || !box) return false;
    const scale = whole.width / index.width;
    return isSamePlace(own, { ...own, x: whole.x + box.x * scale, y: whole.y + box.y * scale, width: box.width * scale, height: box.height * scale });
  })?.id;
}
