import type { Size } from '../verbs/arrange';
import { PANEL_TYPES, type AxisRule, type PanelType } from './panel-types';

/**
 * A panel's size in the cell its area gives it (TM P8, D3): the rule of its type on each axis, overridden by the `sizing`
 * it writes, and the units its words ask for (D5).
 */

/** A written axis: `shape`, `fill`, `hug` (shape, grown for its words: labels on width, bodies on height), or a share of the cell 0.1 to 1. */
export type AxisSizing = 'shape' | 'fill' | 'hug' | number;
export interface PanelSizing {
  width?: AxisSizing;
  height?: AxisSizing;
  match?: string;
}
export const SIZING_SHARE = { least: 0.1, most: 1 } as const;
export const MATCH_NAME_LENGTH = 40;

const SIZING_FIELDS = ['width', 'height', 'match'] as const;
const AXES = ['width', 'height'] as const;
const AXIS_WORDS: readonly AxisSizing[] = ['shape', 'fill', 'hug'];

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);

function readAxis(value: unknown): AxisSizing | undefined {
  if (typeof value === 'number') return Number.isFinite(value) && value >= SIZING_SHARE.least && value <= SIZING_SHARE.most ? value : undefined;
  return AXIS_WORDS.find((word) => word === value);
}

/** Reads a panel's `sizing`; `{}` reads as none. */
export function readPanelSizing(value: unknown, panelId: string): { sizing?: PanelSizing; faults: string[] } {
  if (value === undefined) return { faults: [] };
  if (!isRecord(value)) return { faults: [`Panel "${panelId}": "sizing" is an object such as { "width": "fill" }.`] };
  const faults = Object.keys(value)
    .filter((key) => !SIZING_FIELDS.some((field) => field === key))
    .map((key) => `Panel "${panelId}": "sizing" has no field "${key}"; its fields are width, height and match.`);
  const sizing: PanelSizing = {};
  for (const axis of AXES) {
    if (value[axis] === undefined) continue;
    const read = readAxis(value[axis]);
    if (read === undefined) faults.push(`Panel "${panelId}": "sizing.${axis}" is "shape", "fill", "hug" or a share of the cell from ${SIZING_SHARE.least} to ${SIZING_SHARE.most}.`);
    else sizing[axis] = read;
  }
  if (value.match !== undefined) {
    const { match } = value;
    if (typeof match !== 'string' || match.trim() === '' || match.length > MATCH_NAME_LENGTH) faults.push(`Panel "${panelId}": "sizing.match" is a name of at most ${MATCH_NAME_LENGTH} characters.`);
    else sizing.match = match;
  }
  if (faults.length > 0) return { faults };
  return Object.keys(sizing).length === 0 ? { faults } : { sizing, faults };
}

/** One axis as the engine uses it: a rule or a share, and whether its words may grow it. */
export interface AxisPlan {
  rule: AxisRule | { share: number };
  grows: boolean;
}

/** A panel as it is sized in one picture: its type in that picture (D7), its axes after `sizing`, its units and the units its words ask for (D5). */
export interface PanelPlan {
  type: PanelType;
  width: AxisPlan;
  height: AxisPlan;
  match?: string;
  units: Size;
  hugged: Size;
}
export type PanelPlans = ReadonlyMap<string, PanelPlan>;

function axisPlan(type: PanelType, axis: 'width' | 'height', written: AxisSizing | undefined): AxisPlan {
  if (typeof written === 'number') return { rule: { share: written }, grows: false };
  if (written === 'hug') return { rule: 'shape', grows: true };
  if (written !== undefined) return { rule: written, grows: false };
  const row = PANEL_TYPES[type];
  return { rule: row[axis], grows: row.grows[axis] !== undefined };
}

/** The plan of a panel: the type's row, each axis replaced by `sizing` where written (`shape` → shape; `fill` → fill; `hug` → shape, grows; share → share). */
export function panelPlan(type: PanelType, sizing: PanelSizing | undefined, units: Size, hugged: Size): PanelPlan {
  return {
    type,
    width: axisPlan(type, 'width', sizing?.width),
    height: axisPlan(type, 'height', sizing?.height),
    ...(sizing?.match !== undefined ? { match: sizing.match } : {}),
    units,
    hugged,
  };
}
