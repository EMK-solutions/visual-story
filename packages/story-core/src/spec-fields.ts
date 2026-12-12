import { RELEASED_LAYOUTS, RELEASED_LOOKS, RELEASED_OTHERS } from './layouts/released';
import { viaName } from './layouts/via';
import { formatLabel, formatSpecItem, parseSpecItem, parseSpecItems, splitOutside, unclosedIssue, type ItemsResult } from './spec-items';
import type { SpecCell, SpecDirection, SpecItem, SpecKeySnapshot, SpecLayout, SpecLook, SpecOthers, SpecReveal, SpecSize, SpecVia } from './storyboard-spec';
import type { GridCell, TitleLayout } from './verbs/place-types';

/**
 * The fields of a key snapshot in the spec text: one entry per field, how to read
 * it and how to write it. Table order is the order in the formatted text. The lists
 * hold every word the text may use, also those that are not built yet: the checker
 * says when they arrive. A message that lists the words names the released ones.
 */

export const SPEC_LAYOUT_NAMES: readonly SpecLayout[] = ['center', 'row', 'column', 'columns', 'grid', 'sidebar', 'ring', 'sequence', 'timeline', 'tree', 'compare', 'sides', 'cycle'];
export const SPEC_TITLE_LAYOUTS: readonly TitleLayout[] = ['row', 'columns', 'grid'];
export const SPEC_LOOKS: readonly SpecLook[] = ['icon', 'icon-label', 'icon-top', 'icon-top-circle', 'icon-top-outline', 'icon-bare', 'text', 'box', 'container', 'stat'];
export const SPEC_SIZES: readonly SpecSize[] = ['hero', 'large', 'normal', 'small'];
export const SPEC_REVEALS: readonly SpecReveal[] = ['one-by-one', 'together', 'typing'];
export const SPEC_OTHERS: readonly SpecOthers[] = ['leave', 'keep', 'dim'];
export const SPEC_DIRECTIONS: readonly SpecDirection[] = ['across', 'down'];
export const SPEC_CELLS: readonly GridCell[] = ['top-left', 'top', 'top-right', 'left', 'center', 'right', 'bottom-left', 'bottom', 'bottom-right'];
export const MIN_GRID_COLUMNS = 2;
export const MAX_GRID_COLUMNS = 4;

/** `value` undefined: the text says "none", so the field stays out. */
export type FieldResult<Value> = { value: Value | undefined } | { issue: string };

export interface SpecField {
  text: string;
  key: keyof SpecKeySnapshot;
  /** Fields without a line of their own share the last one, joined by ` · `. */
  ownLine: boolean;
  /** An issue reads on from the field's name: `"sideways" is not one of …`. */
  read(value: string): FieldResult<unknown>;
  write(value: unknown): string;
}

function field<Key extends keyof SpecKeySnapshot>(
  text: string,
  key: Key,
  ownLine: boolean,
  read: (value: string) => FieldResult<SpecKeySnapshot[Key]>,
  write: (value: NonNullable<SpecKeySnapshot[Key]>) => string,
): SpecField {
  return { text, key, ownLine, read, write: (value) => write(value as NonNullable<SpecKeySnapshot[Key]>) };
}

const OWN_LINE = true;
const SHARED_LINE = false;
const words = (value: string): string => value.replace(/-/g, ' ');
const same = (value: string): string => value;

export const SPEC_FIELDS: readonly SpecField[] = [
  field('via', 'via', OWN_LINE, readVia, viaName),
  field('pattern', 'pattern', OWN_LINE, (value) => ({ value: value.toLowerCase() }), same),
  field('layout', 'layout', OWN_LINE, (value) => oneOf(value, SPEC_LAYOUT_NAMES, RELEASED_LAYOUTS), same),
  field('title', 'title', OWN_LINE, (value) => (/^none$/i.test(value) ? { value: undefined } : plainItems(value)), writeItems),
  field('title-layout', 'titleLayout', OWN_LINE, (value) => oneOf(value, SPEC_TITLE_LAYOUTS), same),
  field('main', 'main', OWN_LINE, readMain, formatSpecItem),
  field('main-look', 'mainLook', OWN_LINE, (value) => oneOf(value, SPEC_LOOKS, RELEASED_LOOKS), same),
  field('items', 'items', OWN_LINE, (value) => asValue(parseSpecItems(value)), writeItems),
  field('columns', 'columns', OWN_LINE, readGroups, writeGroups),
  field('rows', 'rows', OWN_LINE, readGroups, writeGroups),
  field('headers', 'headers', OWN_LINE, (value) => asValue(parseSpecItems(value)), writeItems),
  field('grid', 'gridColumns', OWN_LINE, readGridColumns, (count) => `${count} columns`),
  field('widths', 'widths', OWN_LINE, readPercents, writePercents),
  field('heights', 'heights', OWN_LINE, readPercents, writePercents),
  field('at', 'at', OWN_LINE, readCells, (cells) => cells.map(writeCell).join(', ')),
  field('bigger', 'bigger', OWN_LINE, readLabel, formatLabel),
  field('direction', 'direction', SHARED_LINE, (value) => oneOf(value, SPEC_DIRECTIONS), same),
  field('numbers', 'numbers', SHARED_LINE, readYesNo, writeYesNo),
  field('others', 'others', SHARED_LINE, (value) => oneOf(value, SPEC_OTHERS, RELEASED_OTHERS), same),
  field('look', 'look', SHARED_LINE, (value) => oneOf(value, SPEC_LOOKS, RELEASED_LOOKS), same),
  field('size', 'size', SHARED_LINE, (value) => oneOf(value, SPEC_SIZES), same),
  field('reveal', 'reveal', SHARED_LINE, (value) => oneOf(value, SPEC_REVEALS), words),
  field('lines', 'lines', SHARED_LINE, readYesNo, writeYesNo),
];

/** A field by its text name or its JSON name, in any case. */
export function findField(name: string): SpecField | undefined {
  const wanted = name.toLowerCase();
  return SPEC_FIELDS.find((item) => item.text === wanted || item.key.toLowerCase() === wanted);
}

/** `named`: the values a message lists. */
function oneOf<Value extends string>(value: string, allowed: readonly Value[], named: readonly Value[] = allowed): FieldResult<Value> {
  const wanted = value.toLowerCase().replace(/\s+/g, '-');
  const found = allowed.find((item) => item === wanted);
  return found ? { value: found } : { issue: `"${value}" is not one of ${named.join(', ')}` };
}

const asValue = (result: ItemsResult): FieldResult<SpecItem[]> => ('issue' in result ? result : { value: result.items });

/** `zoom into Sales`, `move on`, `back`. `in place` is the default and stays out. */
function readVia(value: string): FieldResult<SpecVia> {
  const label = /^zoom\s+(?:into|in\s+on|to)\s+(.+)$/i.exec(value)?.[1];
  if (label !== undefined) {
    const result = parseSpecItem(label);
    return 'issue' in result ? result : { value: { move: 'zoom', into: result.item.label } };
  }
  if (/^in[\s-]+place$/i.test(value)) return { value: undefined };
  if (/^move[\s-]+on$/i.test(value)) return { value: { move: 'move-on' } };
  if (/^(?:(?:go\s+)?back(?:\s+to\s+(?:the\s+)?overview)?|zoom[\s-]+out)$/i.test(value)) return { value: { move: 'back' } };
  return { issue: `"${value}" is not one of in place, zoom into <label>, move on, back` };
}

/** The label of an element of the picture. Its icon may stand behind it, as in the list. */
function readLabel(value: string): FieldResult<string> {
  if (/^none$/i.test(value)) return { value: undefined };
  const result = parseSpecItem(value);
  return 'issue' in result ? result : { value: result.item.label };
}

/** Items of the title: they hold no sub-items. */
function plainItems(value: string): FieldResult<SpecItem[]> {
  const result = parseSpecItems(value);
  return 'issue' in result ? result : (subItemsIssue(result.items) ?? { value: result.items });
}

function subItemsIssue(items: readonly SpecItem[]): { issue: string } | undefined {
  const holder = items.find((item) => item.subItems);
  return holder && { issue: `"${holder.label}" can't hold [sub-items] here; only body items can` };
}

function readMain(value: string): FieldResult<SpecItem> {
  const result = parseSpecItem(value);
  return 'issue' in result ? result : (subItemsIssue([result.item]) ?? { value: result.item });
}

function writeItems(items: readonly SpecItem[]): string {
  return items.map(formatSpecItem).join(', ');
}

/** Lists split by `|`: the items of each column or row. */
function readGroups(value: string): FieldResult<SpecItem[][]> {
  const unclosed = unclosedIssue(value);
  if (unclosed) return { issue: unclosed };
  const groups = splitOutside(value, '|').map((part) => parseSpecItems(part));
  const bad = groups.find((group) => 'issue' in group);
  if (bad && 'issue' in bad) return bad;
  return { value: groups.flatMap((group) => ('items' in group ? [group.items] : [])) };
}

function writeGroups(groups: readonly SpecItem[][]): string {
  return groups.map(writeItems).join(' | ');
}

function readGridColumns(value: string): FieldResult<number> {
  const count = Number(/^(\d+)(?:\s+columns?)?$/i.exec(value)?.[1]);
  const isKnown = count >= MIN_GRID_COLUMNS && count <= MAX_GRID_COLUMNS;
  return isKnown ? { value: count } : { issue: `"${value}" is not like "3 columns"; a grid has ${MIN_GRID_COLUMNS} to ${MAX_GRID_COLUMNS} columns` };
}

function readPercents(value: string): FieldResult<number[]> {
  const parts = value.split(',').map((part) => part.trim());
  const bad = parts.find((part) => !/^\d+(?:\.\d+)?\s*%?$/.test(part));
  if (bad !== undefined) return { issue: `"${bad}" is not a percentage; write one per track, like 25%, 75%` };
  return { value: parts.map((part) => Number.parseFloat(part)) };
}

function writePercents(values: readonly number[]): string {
  return values.map((value) => `${value}%`).join(', ');
}

/** `Alerts top-right, "Faster, cheaper" left`: the cell is the last word, or two: `top right`. */
const CELL_END = /^(.*?)\s+((?:top|bottom)[\s-]+(?:left|right)|top|bottom|left|right|center)$/i;

function readCells(value: string): FieldResult<SpecCell[]> {
  const unclosed = unclosedIssue(value);
  if (unclosed) return { issue: unclosed };
  const entries = splitOutside(value, ',').filter((part) => part !== '').map((part) => ({ part, cell: readCell(part) }));
  const bad = entries.find((entry) => entry.cell === undefined);
  if (bad) return { issue: `"${bad.part}" does not end in a cell; write the label and one of ${SPEC_CELLS.join(', ')}` };
  return { value: entries.flatMap((entry) => (entry.cell ? [entry.cell] : [])) };
}

function readCell(entry: string): SpecCell | undefined {
  const quoted = /^"([^"]*)"(.*)$/.exec(entry);
  // With the label in quotes, the rest is the cell; `x` stands in for the label.
  const match = CELL_END.exec(quoted ? `x${quoted[2] ?? ''}` : entry);
  const cell = SPEC_CELLS.find((name) => name === match?.[2]?.toLowerCase().replace(/[\s-]+/, '-'));
  if (!match || !cell || (quoted && match[1] !== 'x')) return undefined;
  return { label: (quoted?.[1] ?? match[1] ?? '').trim(), cell };
}

/** A label that ends in `top` or `bottom` would lend that word to its cell, so it goes in quotes. */
function writeCell({ label, cell }: SpecCell): string {
  return `${/\b(?:top|bottom)$/i.test(label) ? `"${label}"` : formatLabel(label)} ${cell}`;
}

function readYesNo(value: string): FieldResult<boolean> {
  if (/^(yes|true|on)$/i.test(value)) return { value: true };
  return /^(no|none|false|off)$/i.test(value) ? { value: false } : { issue: `"${value}" is not one of yes, no` };
}

function writeYesNo(isOn: boolean): string {
  return isOn ? 'yes' : 'no';
}
