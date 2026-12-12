import { hasBody } from '../layouts/via-picture';
import { bodyItems, layoutOf, type SpecKeySnapshot } from '../storyboard-spec';
import type { CastLook } from './spec-content';
import type { Marks } from './spec-marks';

/**
 * Where the camera stands in the cast: the pictures it left with a zoom or a move
 * on, which `back` returns to, and the elements pinned to a corner. It mirrors
 * what the engine keeps (`StoryDraft.views`), in stays instead of stills.
 */

/** How an element on screen shows. `inside`: the stay of the box it still sits in. */
export interface Shown {
  look: CastLook;
  inside?: number;
  /** The caption, status and number it has there. */
  marks?: Marks;
}

/** What is on screen, by stay. */
export type Screen = ReadonlyMap<number, Shown>;

/** A picture the camera left. */
export interface View {
  screen: Screen;
  pins: ReadonlySet<number>;
  /** Number of the key snapshot it shows, over the whole story. */
  picture: number;
  /** The stay the camera moved into. Omitted: it moved on. */
  into?: number;
}

/** What the camera did before a picture, as the steps and the checker need it. */
export interface Camera {
  move: 'zoom' | 'move-on' | 'back';
  into?: number;
  /** A `back` that lists nothing: the earlier picture itself. */
  isPlain?: true;
}

/** Where a picture starts from. */
export interface Opening {
  screen: Screen;
  views: readonly View[];
  pins: ReadonlySet<number>;
  /** Number of the picture it is compared with: the one before it, or the one the camera comes back to. */
  from: number;
  camera?: Camera;
  issues: string[];
}

interface Before {
  screen: Screen;
  views: readonly View[];
  pins: ReadonlySet<number>;
  /** Number of the picture on screen. */
  shown: number;
}

const sameLabel = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The stay on screen a label means: one that stands by itself, else one inside a box. */
export function stayOf(screen: Screen, label: string, labelOf: (stay: number) => string, taken: ReadonlySet<number> = new Set()): number | undefined {
  const matches = [...screen.keys()].sort((a, b) => a - b).filter((stay) => !taken.has(stay) && sameLabel(labelOf(stay), label));
  return matches.find((stay) => screen.get(stay)?.inside === undefined) ?? matches[0];
}

/** What to do about a zoom into something that is not on screen. An element that was shown before is the one that is meant, so no other is offered in its place. `lastIn`: the last key snapshot that showed it. */
function absentAdvice({ screen, views }: Before, label: string, labelOf: (stay: number) => string, lastIn: string | undefined): string {
  if (views.some((view) => stayOf(view.screen, label, labelOf) !== undefined)) return `${lastIn ? `it was in ${lastIn}; ` : ''}go back first: put a key snapshot with "via: back" before this one, or leave "via" out`;
  if (lastIn) return `it left after ${lastIn}. Do not zoom into anything else: list "${label}" in the key snapshot before this one too (several things in a row, with reveal together and one say line), or leave "via" out`;
  const names = [...new Set([...screen.keys()].map(labelOf))];
  return names.length > 0 ? `zoom into one of: ${names.join(', ')}` : 'nothing is, so leave "via" out';
}

/** What is on screen once the camera has moved, before the picture changes it. A move that cannot be made is an issue and counts as none. */
export function openingOf(before: Before, snapshot: SpecKeySnapshot, where: string, labelOf: (stay: number) => string, lastIn: (label: string) => string | undefined): Opening {
  const { screen, views, pins, shown } = before;
  const stay = { screen, views, pins, from: shown };
  const { via } = snapshot;
  if (!via) return { ...stay, issues: [] };
  const refuse = (issue: string): Opening => ({ ...stay, issues: [`${where}: ${issue}`] });
  if (shown < 0) return refuse('via: the story starts here; leave "via" out');
  const left: View = { screen, pins, picture: shown };
  switch (via.move) {
    case 'zoom': {
      const into = stayOf(screen, via.into, labelOf);
      if (into !== undefined) return { ...stay, views: [...views, { ...left, into }], camera: { move: 'zoom', into }, issues: [] };
      return refuse(`via: "${via.into}" is not on screen; ${absentAdvice(before, via.into, labelOf, lastIn(via.into))}`);
    }
    case 'move-on':
      return { ...stay, views: [...views, left], camera: { move: 'move-on' }, issues: hasBody(snapshot) || snapshot.title?.length ? [] : [`${where}: via: move on goes to empty space; list what is there`] };
    case 'back': {
      const view = views.at(-1);
      if (!view) return refuse('via: back needs an earlier "zoom into" or "move on"');
      const isPlain = !hasBody(snapshot);
      return {
        screen: view.screen,
        views: views.slice(0, -1),
        pins: view.pins,
        from: view.picture,
        camera: { move: 'back', ...(isPlain ? { isPlain } : {}) },
        issues: [],
      };
    }
  }
}

/** True when the picture keeps only what is pinned: with `others: keep`, and after every camera move that does not say `others: leave`. */
export const keepsPins = ({ others, via }: SpecKeySnapshot, pins: ReadonlySet<number>): boolean => pins.size > 0 && (others === 'keep' || (via !== undefined && others === undefined));

/** The picture has one element, in a named cell at a side: a logo in a corner. */
export const isPinning = (snapshot: SpecKeySnapshot): boolean => layoutOf(snapshot) === 'grid' && snapshot.at?.length === 1 && snapshot.at[0]?.cell !== 'center' && bodyItems(snapshot).length === 1;

/** What is pinned after a picture: what it pins, and what was pinned, still shows and is not listed elsewhere. */
export function pinsAfter(pins: ReadonlySet<number>, snapshot: SpecKeySnapshot, listed: { all: readonly number[]; body: readonly number[] }, screen: Screen): ReadonlySet<number> {
  const kept = [...pins].filter((stay) => screen.has(stay) && !listed.all.includes(stay));
  return new Set([...kept, ...(isPinning(snapshot) ? listed.body : [])]);
}

/** Whether the camera stands in the view of a zoom into this element. */
export const isZoomedInto = (views: readonly View[], stay: number): boolean => views.at(-1)?.into === stay;

/** In the view of a zoom, the element zoomed into stands alone, as large as the camera makes it: that place says nothing about the shape of its card. */
export const isAloneInView = (views: readonly View[], stay: number, snapshot: SpecKeySnapshot, region: 'title' | 'main' | 'header' | 'body'): boolean =>
  isZoomedInto(views, stay) && region === 'body' && layoutOf(snapshot) === 'center';

/** What was recorded after the picture this one is compared with, or the latest one that picture goes back to. */
export function stateBefore<Key, Value>(after: ReadonlyMap<number, ReadonlyMap<Key, Value>>, comesFrom: readonly number[], picture: number): ReadonlyMap<Key, Value> {
  const from = comesFrom[picture] ?? -1;
  return from < 0 ? new Map() : (after.get(from) ?? stateBefore(after, comesFrom, from));
}

export interface Span {
  from: number;
  to: number;
}

/** The times an element shows, with one more picture: `back` brings it back after pictures without it. */
export function withPicture(spans: readonly Span[], picture: number): readonly Span[] {
  const last = spans.at(-1);
  return last && last.to >= picture - 1 ? [...spans.slice(0, -1), { ...last, to: picture }] : [...spans, { from: picture, to: picture }];
}
