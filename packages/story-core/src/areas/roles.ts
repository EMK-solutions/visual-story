import { kindSpec } from '../kinds';
import { LABEL_HEIGHT } from '../verbs/card-text';
import { AREA_ROLES, type AreaRole, type AreaTrack } from './types';

/** What the engine does with an area of a role. One table, read by P3 and by the phases after it. */
export interface RoleFacts {
  /** Keeps its content when the next picture has the area and places nothing in it (D8). */
  keeps: boolean;
  /** Reading order: lower reads first (header, nav, main, section, aside, footer). */
  readingRank: number;
  /** Its text may be smaller than the usual minimum (D13). */
  smallText: boolean;
  /** Design pixels of one line of text, for `auto` tracks (P3.5). */
  autoTextHeight: number;
  /** Track of a row only this role fills, when the grid gives none (D6). */
  defaultRow?: AreaTrack;
  /** Track of a column only this role fills, when the grid gives none (D6). */
  defaultColumn?: AreaTrack;
  /** P5: stands still on screen while the camera moves (`Element.anchor: "view"`). */
  anchoredToView: boolean;
  /** P5: an element that moves in takes the compact look (icon and short label). */
  compactLook: boolean;
  /** P5: lights the entry of the current scene. */
  lightsCurrent: boolean;
  /** P5: a camera `zoom` without a target goes here. */
  zoomTarget: boolean;
  /** P5: the check that one element leads. */
  leads: boolean;
  /** P5: the move preset that targets this role. */
  presetTarget?: 'walkthrough' | 'pin';
}

/** One line of text in an area: as high as a text element is by default. */
const TEXT_HEIGHT = kindSpec('text').baseSize.height;

const QUIET: Omit<RoleFacts, 'keeps' | 'readingRank'> = {
  smallText: false,
  autoTextHeight: TEXT_HEIGHT,
  anchoredToView: false,
  compactLook: false,
  lightsCurrent: false,
  zoomTarget: false,
  leads: false,
};

export const ROLE_FACTS: Readonly<Record<AreaRole, RoleFacts>> = {
  header: { ...QUIET, keeps: true, readingRank: 0, defaultRow: 'auto', anchoredToView: true },
  nav: { ...QUIET, keeps: true, readingRank: 1, defaultRow: 'auto', defaultColumn: '22%', anchoredToView: true, compactLook: true, lightsCurrent: true },
  main: { ...QUIET, keeps: false, readingRank: 2, zoomTarget: true, leads: true },
  section: { ...QUIET, keeps: false, readingRank: 3 },
  aside: { ...QUIET, keeps: true, readingRank: 4, defaultColumn: '25%', compactLook: true, presetTarget: 'walkthrough' },
  footer: { ...QUIET, keeps: true, readingRank: 5, smallText: true, autoTextHeight: LABEL_HEIGHT, defaultRow: 'auto', anchoredToView: true, presetTarget: 'pin' },
};

/**
 * Design pixels: the line of a title card, a text alone in a `main` leaf that is the whole view (the picture has no
 * other leaf). Still one line, and still no higher than the leaf and the words' width allow.
 */
export const TITLE_CARD_LINE = 200;

/** Design pixels: one line of text in a header nested in another area (level 2 or 3), smaller than the top header's (G11); above the text minimum of 80. */
export const NESTED_HEADER_TEXT = 88;

/** Design pixels of one line of text in an area of a role at a level: a nested header's is smaller than the top one's (G11). */
export const textHeightOf = (role: AreaRole, level: 1 | 2 | 3): number => (role === 'header' && level > 1 ? NESTED_HEADER_TEXT : ROLE_FACTS[role].autoTextHeight);

/** A role word a name may stand for by itself; `section` is the role of every other name, never a word to match. */
const isNamedRole = (word: string): word is AreaRole => word !== 'section' && (AREA_ROLES as readonly string[]).includes(word);

/** The role of an area: set by hand, else its name or the word before its first "-", else `section`. */
export function areaRoleOf(name: string, roles?: Readonly<Record<string, AreaRole>>): AreaRole {
  const given = roles?.[name];
  if (given !== undefined) return given;
  if (isNamedRole(name)) return name;
  const head = name.split('-')[0] ?? '';
  return isNamedRole(head) ? head : 'section';
}

/** Areas in reading order: siblings by role rank (template order among equals), each area followed by the areas it holds. */
export function readingOrder<T extends { name: string; role: AreaRole; parent?: string }>(areas: readonly T[]): T[] {
  const children = new Map<string | undefined, T[]>();
  for (const area of areas) children.set(area.parent, [...(children.get(area.parent) ?? []), area]);
  const names = new Set(areas.map((area) => area.name));
  const emit = (group: readonly T[]): T[] =>
    [...group]
      .sort((a, b) => ROLE_FACTS[a.role].readingRank - ROLE_FACTS[b.role].readingRank)
      .flatMap((area) => [area, ...emit(children.get(area.name) ?? [])]);
  const top = areas.filter((area) => area.parent === undefined || !names.has(area.parent));
  return emit(top);
}
